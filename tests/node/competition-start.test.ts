import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { startCompetition } from '@/actions/competition'
import type { CompetitionConfig, Player, Race, RaceParticipant, Team } from '@/types/database'
import { createSupabaseDouble, fail, respond } from '../support/supabase-double'

const { createClient, revalidatePath } = vi.hoisted(() => ({
    createClient: vi.fn<() => Promise<ReturnType<typeof createSupabaseDouble>['client']>>(),
    revalidatePath: vi.fn<(path: string) => void>(),
}))

vi.mock('@/lib/supabase', () => ({ createClient }))
vi.mock('next/cache', () => ({ revalidatePath }))

type StartConfig = CompetitionConfig & { drivers_per_team?: number; total_races?: number }
type Roster = Pick<Team, 'id'> & { players: Pick<Player, 'id'>[] }
type CreatedRace = Pick<Race, 'id' | 'order_index'>
type ParticipantLink = Pick<RaceParticipant, 'race_id' | 'team_id' | 'player_id'>

const competitionId = 'competition-1'

function roster(id: string, playerOrder = [2, 1]): Roster {
    return { id, players: playerOrder.map(number => ({ id: `${id}-${number}` })) }
}

const classicTeams = [roster('red'), roster('blue')]
const multiDriverTeams = [roster('red', [3, 1, 2]), roster('blue', [2, 3, 1])]

let db: ReturnType<typeof createSupabaseDouble>

beforeEach(() => {
    db = createSupabaseDouble()
    createClient.mockResolvedValue(db.client)
})

afterEach(() => {
    vi.resetAllMocks()
    vi.restoreAllMocks()
    db.assertExhausted()
})

function queueReads(config: StartConfig, teams: Roster[]) {
    db.queue(respond('competitions', 'select', { config }), respond('teams', 'select', teams))
}

function queueCreatedRaces(count: number): CreatedRace[] {
    const races = Array.from({ length: count }, (_, index) => ({
        id: `race-${count - index}`,
        order_index: index + 1,
    }))
    db.queue(respond('races', 'insert', races))
    return races
}

function queueSuccessfulStart(config: StartConfig, teams: Roster[], count: number) {
    queueReads(config, teams)
    const races = queueCreatedRaces(count)
    db.queue(respond('race_participants', 'insert'), respond('competitions', 'update'))
    return races
}

function expectRaceInsert(count: number) {
    expect(db.calls[2]).toMatchObject({
        table: 'races',
        operation: 'insert',
        columns: 'id, order_index',
        orders: [['order_index']],
    })
    expect(db.calls[2].payload).toStrictEqual(Array.from({ length: count }, (_, index) => ({
        competition_id: competitionId,
        order_index: index + 1,
        status: 'pending',
    })))
}

function expectActiveConfig(config: StartConfig) {
    expect(db.calls[4]).toMatchObject({
        table: 'competitions',
        operation: 'update',
        filters: [['id', competitionId]],
    })
    expect(db.calls[4].payload).toStrictEqual({ status: 'active', config })
    expect(revalidatePath).toHaveBeenCalledExactlyOnceWith(`/competition/${competitionId}`)
}

function expectParticipantGrids(races: CreatedRace[], teams: Roster[], fielded: number) {
    const links = db.calls[3].payload as ParticipantLink[]
    expect(links).toHaveLength(races.length * teams.length * fielded)

    for (const race of races) {
        const grid = links.filter(link => link.race_id === race.id)
        expect(grid).toHaveLength(teams.length * fielded)
        for (const team of teams) {
            const starters = grid.filter(link => link.team_id === team.id).map(link => link.player_id)
            const rosterIds = team.players.map(player => player.id)
            expect(starters).toHaveLength(fielded)
            expect(new Set(starters).size).toBe(fielded)
            expect(rosterIds).toEqual(expect.arrayContaining(starters))
        }
    }

    return links
}

function expectStartsPerPlayer(links: ParticipantLink[], teams: Roster[], expected: number) {
    for (const team of teams) {
        for (const player of team.players) {
            expect(links.filter(link => link.team_id === team.id && link.player_id === player.id)).toHaveLength(expected)
        }
    }
}

describe('startCompetition', () => {
    test('classic mode inserts four races despite an explicit larger race count', async () => {
        const config = { drivers_per_team: 2, total_races: 9, points_structure: [5, 3] }
        const races = queueSuccessfulStart(config, classicTeams, 4)

        await expect(startCompetition(competitionId, { driversPerTeam: 1, totalRaces: 12 })).resolves.toStrictEqual({
            success: true,
            warning: null,
        })

        expect(db.calls.slice(0, 2)).toStrictEqual([
            {
                table: 'competitions',
                operation: 'select',
                columns: 'config',
                filters: [['id', competitionId]],
                orders: [],
                single: true,
            },
            {
                table: 'teams',
                operation: 'select',
                columns: 'id, players(id)',
                filters: [['competition_id', competitionId]],
                orders: [],
            },
        ])
        expectRaceInsert(4)
        const links = expectParticipantGrids(races, classicTeams, 1)
        expectStartsPerPlayer(links, classicTeams, 2)
        expectActiveConfig({ ...config, drivers_per_team: 1, total_races: 12 })
    })

    test('multi-driver mode maps sorted team and player IDs into five four-driver grids', async () => {
        const config = { drivers_per_team: 1, total_races: 12, points_structure: [6, 4, 2, 1] }
        const races = queueSuccessfulStart(config, multiDriverTeams, 5)

        await expect(startCompetition(competitionId, { driversPerTeam: 2, totalRaces: 5 })).resolves.toStrictEqual({
            success: true,
            warning: null,
        })

        expectRaceInsert(5)
        const links = expectParticipantGrids(races, multiDriverTeams, 2)
        const driversFor = (id: string) => links.filter(link => link.race_id === id).map(link => link.player_id).sort()
        expect(driversFor(races[0].id)).toStrictEqual(['blue-2', 'blue-3', 'red-1', 'red-3'])
        expect(driversFor(races[1].id)).toStrictEqual(['blue-1', 'blue-3', 'red-1', 'red-2'])
        expectActiveConfig({ ...config, drivers_per_team: 2, total_races: 5 })
    })

    const settings = [
        { description: 'stored settings', config: { drivers_per_team: 2, total_races: 5 }, fielded: 2, count: 5 },
        { description: 'the two-driver race-count default', config: { drivers_per_team: 2 }, fielded: 2, count: 9 },
        { description: 'the classic defaults', config: {}, fielded: 1, count: 4 },
    ] satisfies { description: string; config: StartConfig; fielded: number; count: number }[]

    test.each(settings)('resolves $description when no options are provided', async ({ config, fielded, count }) => {
        const races = queueSuccessfulStart(config, classicTeams, count)

        await expect(startCompetition(competitionId)).resolves.toStrictEqual({ success: true, warning: null })

        expectRaceInsert(count)
        expectParticipantGrids(races, classicTeams, fielded)
        expectActiveConfig({ drivers_per_team: fielded, total_races: count })
    })

    test('returns an imperfect-schedule warning for the actual classic fallback', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        const teams = [roster('red'), roster('blue'), roster('green'), roster('yellow')]
        const races = queueSuccessfulStart({}, teams, 4)

        await expect(startCompetition(competitionId)).resolves.toStrictEqual({
            success: true,
            warning: 'Imperfect Schedule',
        })

        expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/using best effort/i))
        expectRaceInsert(4)
        const links = expectParticipantGrids(races, teams, 1)
        expectStartsPerPlayer(links, teams, 2)
        expectActiveConfig({ drivers_per_team: 1, total_races: 4 })
    })

    test.each([
        {
            description: 'fewer than two teams',
            teams: [roster('red')],
            fielded: 1,
            message: /al menos 2 escuderías/,
        },
        {
            description: 'empty rosters',
            teams: [roster('red', []), roster('blue', [])],
            fielded: 1,
            message: /deben tener pilotos/,
        },
        {
            description: 'unequal roster sizes',
            teams: [roster('red'), roster('blue', [1])],
            fielded: 1,
            message: /el mismo número de pilotos/,
        },
        {
            description: 'more starters than rostered drivers',
            teams: classicTeams,
            fielded: 3,
            message: /No se pueden alinear 3 pilotos/,
        },
    ])('rejects $description before inserting races', async ({ teams, fielded, message }) => {
        queueReads({}, teams)

        await expect(startCompetition(competitionId, { driversPerTeam: fielded })).rejects.toThrow(message)

        expect(db.calls).toHaveLength(2)
        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test('stops at a failed competition-config lookup', async () => {
        db.queue(fail('competitions', 'select', 'read unavailable'))

        await expect(startCompetition(competitionId)).rejects.toThrow('Error al obtener la competición: read unavailable')

        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test.each([
        { description: 'the team query errors', read: fail('teams', 'select', 'read unavailable') },
        { description: 'the team query returns no data', read: respond('teams', 'select') },
    ])('does not insert or revalidate when $description', async ({ read }) => {
        db.queue(respond('competitions', 'select', { config: {} }), read)

        await expect(startCompetition(competitionId)).rejects.toThrow('Error al obtener escuderías')

        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test.each([
        {
            description: 'the race insert errors',
            write: fail('races', 'insert', 'write unavailable'),
            message: 'Error al crear las carreras: write unavailable',
        },
        {
            description: 'the race insert returns no data',
            write: respond('races', 'insert'),
            message: 'Error al crear las carreras:',
        },
    ])('does not insert participants or activate when $description', async ({ write, message }) => {
        queueReads({}, classicTeams)
        db.queue(write)

        await expect(startCompetition(competitionId)).rejects.toThrow(message)

        expectRaceInsert(4)
        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test.each([
        {
            description: 'a generic participant insert error',
            dbMessage: 'write unavailable',
            message: 'Error al insertar participantes: write unavailable',
        },
        {
            description: 'the legacy one-driver-per-team constraint',
            dbMessage: 'duplicate key violates race_participants_race_id_team_id_key',
            message: 'La base de datos tiene activa la restricción de 1 piloto por escudería.',
        },
        {
            description: 'a one-driver-per-team constraint reported by its columns',
            dbMessage: 'duplicate value violates unique constraint on (race_id, team_id)',
            message: 'La base de datos tiene activa la restricción de 1 piloto por escudería.',
        },
    ])('does not activate or revalidate after $description', async ({ dbMessage, message }) => {
        queueReads({ drivers_per_team: 2, total_races: 5 }, multiDriverTeams)
        const races = queueCreatedRaces(5)
        db.queue(fail('race_participants', 'insert', dbMessage))

        await expect(startCompetition(competitionId)).rejects.toThrow(message)

        expectRaceInsert(5)
        expectParticipantGrids(races, multiDriverTeams, 2)
        expect(revalidatePath).not.toHaveBeenCalled()
    })
})

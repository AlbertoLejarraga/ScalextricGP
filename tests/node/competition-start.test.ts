import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { startCompetition } from '@/actions/competition'
import type { CompetitionConfig, Player, RaceParticipant, Team } from '@/types/database'
import { createSupabaseDouble, fail, respond } from '../support/supabase-double'

const { createClient, revalidatePath, rpc } = vi.hoisted(() => {
    const rpc = vi.fn<(name: string, args: StartScheduleArgs) => Promise<RpcResponse>>()
    return {
        createClient: vi.fn<() => Promise<ReturnType<typeof createSupabaseDouble>['client'] & { rpc: typeof rpc }>>(),
        revalidatePath: vi.fn<(path: string) => void>(),
        rpc,
    }
})

vi.mock('@/lib/supabase', () => ({ createClient }))
vi.mock('next/cache', () => ({ revalidatePath }))

type StartConfig = CompetitionConfig & { drivers_per_team?: number; total_races?: number }
type Roster = Pick<Team, 'id'> & { players: Pick<Player, 'id'>[] }
type Entrant = Pick<RaceParticipant, 'team_id' | 'player_id'>
type StartScheduleArgs = {
    p_competition_id: string
    p_schedule: Entrant[][]
    p_drivers_per_team: number
    p_total_races: number
}
type RpcResponse = { data: boolean | null; error: { code: string; message: string } | null }

const competitionId = 'competition-1'

function roster(id: string, playerOrder = [2, 1]): Roster {
    return { id, players: playerOrder.map(number => ({ id: `${id}-${number}` })) }
}

const classicTeams = [roster('red'), roster('blue')]
const multiDriverTeams = [roster('red', [3, 1, 2]), roster('blue', [2, 3, 1])]

let db: ReturnType<typeof createSupabaseDouble>

beforeEach(() => {
    db = createSupabaseDouble()
    createClient.mockResolvedValue({ ...db.client, rpc })
})

afterEach(() => {
    vi.resetAllMocks()
    vi.restoreAllMocks()
    db.assertExhausted()
})

function queueReads(config: StartConfig, teams: Roster[]) {
    db.queue(respond('competitions', 'select', { config }), respond('teams', 'select', teams))
}

function queueSuccessfulStart(config: StartConfig, teams: Roster[]) {
    queueReads(config, teams)
    rpc.mockResolvedValue({ data: true, error: null })
}

function expectStartRequest(teams: Roster[], fielded: number, requestedRaces: number, gridCount = requestedRaces) {
    const grids = rpc.mock.calls[0]?.[1].p_schedule ?? []
    expect(rpc).toHaveBeenCalledExactlyOnceWith('write_competition_schedule', {
        p_competition_id: competitionId,
        p_schedule: grids,
        p_drivers_per_team: fielded,
        p_total_races: requestedRaces,
    })
    expect(grids).toHaveLength(gridCount)

    for (const grid of grids) {
        expect(grid).toHaveLength(teams.length * fielded)
        grid.forEach(entrant => expect(Object.keys(entrant).sort()).toStrictEqual(['player_id', 'team_id']))
        for (const team of teams) {
            const starters = grid.filter(link => link.team_id === team.id).map(link => link.player_id)
            const rosterIds = team.players.map(player => player.id)
            expect(starters).toHaveLength(fielded)
            expect(new Set(starters).size).toBe(fielded)
            expect(rosterIds).toEqual(expect.arrayContaining(starters))
        }
    }

    return grids
}

function expectStartsPerPlayer(links: Entrant[], teams: Roster[], expected: number) {
    for (const team of teams) {
        for (const player of team.players) {
            expect(links.filter(link => link.team_id === team.id && link.player_id === player.id)).toHaveLength(expected)
        }
    }
}

describe('startCompetition', () => {
    test('classic mode submits four grids despite an explicit larger configured race count', async () => {
        const config = { drivers_per_team: 2, total_races: 9, points_structure: [5, 3] }
        queueSuccessfulStart(config, classicTeams)

        await expect(startCompetition(competitionId, { driversPerTeam: 1, totalRaces: 12 })).resolves.toStrictEqual({
            success: true,
            warning: null,
        })

        expect(db.calls).toStrictEqual([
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
        const grids = expectStartRequest(classicTeams, 1, 12, 4)
        expectStartsPerPlayer(grids.flat(), classicTeams, 2)
        expect(revalidatePath).toHaveBeenCalledExactlyOnceWith(`/competition/${competitionId}`)
        expect(rpc).toHaveBeenCalledBefore(revalidatePath)
    })

    test('multi-driver mode maps sorted team and player IDs into five four-driver grids', async () => {
        const config = { drivers_per_team: 1, total_races: 12, points_structure: [6, 4, 2, 1] }
        queueSuccessfulStart(config, multiDriverTeams)

        await expect(startCompetition(competitionId, { driversPerTeam: 2, totalRaces: 5 })).resolves.toStrictEqual({
            success: true,
            warning: null,
        })

        const grids = expectStartRequest(multiDriverTeams, 2, 5)
        expect(grids[0].map(link => link.player_id).sort()).toStrictEqual(['blue-2', 'blue-3', 'red-1', 'red-3'])
        expect(grids[1].map(link => link.player_id).sort()).toStrictEqual(['blue-1', 'blue-3', 'red-1', 'red-2'])
        expect(revalidatePath).toHaveBeenCalledExactlyOnceWith(`/competition/${competitionId}`)
    })

    const settings = [
        { description: 'stored settings', config: { drivers_per_team: 2, total_races: 5 }, fielded: 2, count: 5 },
        { description: 'the two-driver race-count default', config: { drivers_per_team: 2 }, fielded: 2, count: 9 },
        { description: 'the classic defaults', config: {}, fielded: 1, count: 4 },
    ] satisfies { description: string; config: StartConfig; fielded: number; count: number }[]

    test.each(settings)('resolves $description when no options are provided', async ({ config, fielded, count }) => {
        queueSuccessfulStart(config, classicTeams)

        await expect(startCompetition(competitionId)).resolves.toStrictEqual({ success: true, warning: null })

        expectStartRequest(classicTeams, fielded, count)
        expect(revalidatePath).toHaveBeenCalledExactlyOnceWith(`/competition/${competitionId}`)
    })

    test('returns an imperfect-schedule warning for the actual classic fallback', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        const teams = [roster('red'), roster('blue'), roster('green'), roster('yellow')]
        queueSuccessfulStart({}, teams)

        await expect(startCompetition(competitionId)).resolves.toStrictEqual({
            success: true,
            warning: 'Imperfect Schedule',
        })

        expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/using best effort/i))
        const grids = expectStartRequest(teams, 1, 4)
        expectStartsPerPlayer(grids.flat(), teams, 2)
        expect(revalidatePath).toHaveBeenCalledExactlyOnceWith(`/competition/${competitionId}`)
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
    ])('rejects $description before calling the RPC', async ({ teams, fielded, message }) => {
        queueReads({}, teams)

        await expect(startCompetition(competitionId, { driversPerTeam: fielded })).rejects.toThrow(message)

        expect(db.calls).toHaveLength(2)
        expect(rpc).not.toHaveBeenCalled()
        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test('stops at a failed competition-config lookup', async () => {
        db.queue(fail('competitions', 'select', 'read unavailable'))

        await expect(startCompetition(competitionId)).rejects.toThrow('Error al obtener la competición: read unavailable')

        expect(rpc).not.toHaveBeenCalled()
        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test('rejects an invalid configured race count before generating a schedule', async () => {
        queueReads({ drivers_per_team: 2, total_races: -1 }, multiDriverTeams)

        await expect(startCompetition(competitionId)).rejects.toThrow('Invalid total race count')

        expect(rpc).not.toHaveBeenCalled()
        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test('rejects an invalid drivers-per-team option before reading rosters', async () => {
        db.queue(respond('competitions', 'select', { config: {} }))

        await expect(startCompetition(competitionId, { driversPerTeam: -1 })).rejects.toThrow('Invalid drivers per team')

        expect(rpc).not.toHaveBeenCalled()
        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test.each([
        { description: 'the team query errors', read: fail('teams', 'select', 'read unavailable') },
        { description: 'the team query returns no data', read: respond('teams', 'select') },
    ])('does not insert or revalidate when $description', async ({ read }) => {
        db.queue(respond('competitions', 'select', { config: {} }), read)

        await expect(startCompetition(competitionId)).rejects.toThrow('Error al obtener escuderías')

        expect(rpc).not.toHaveBeenCalled()
        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test.each([
        { stage: 'race insert', code: '42501', dbMessage: 'Race insert denied' },
        { stage: 'participant insert', code: '23503', dbMessage: 'Participant foreign key violation' },
        { stage: 'status/config update', code: '42501', dbMessage: 'Competition update denied' },
        { stage: 'ineffective status/config update', code: 'PGS04', dbMessage: 'Competition status or config did not persist' },
        { stage: 'duplicate start', code: 'PGS03', dbMessage: 'Competition must be in setup with no races to start' },
        { stage: 'unrelated unique violation', code: '23505', dbMessage: 'duplicate key violates unique constraint race_participants_race_id_player_id_key' },
        { stage: 'unclassified legacy constraint text', code: '23505', dbMessage: 'duplicate key violates unique constraint race_participants_race_id_team_id_key' },
        { stage: 'classified legacy constraint', code: 'PGS06', dbMessage: 'Migration 02 is required to field multiple drivers per team' },
    ])('rejects without revalidating after $stage', async ({ code, dbMessage }) => {
        queueReads({ drivers_per_team: 2, total_races: 5 }, multiDriverTeams)
        rpc.mockResolvedValue({ data: null, error: { code, message: dbMessage } })
        const message = code === 'PGS06'
            ? /La base de datos tiene activa la restricción de 1 piloto por escudería.*migración 02/
            : `Error al iniciar el torneo: ${dbMessage}`

        await expect(startCompetition(competitionId)).rejects.toThrow(message)

        expectStartRequest(multiDriverTeams, 2, 5)
        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test('requires a positive acknowledgement before revalidating', async () => {
        queueReads({}, classicTeams)
        rpc.mockResolvedValue({ data: false, error: null })

        await expect(startCompetition(competitionId)).rejects.toThrow('Error al iniciar el torneo')

        expectStartRequest(classicTeams, 1, 4)
        expect(revalidatePath).not.toHaveBeenCalled()
    })
})

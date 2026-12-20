import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { addExtraRound, moveRaceOrder, reorganizePendingRaces } from '@/actions/competition'
import type { CompetitionConfig, Player, Race, RaceParticipant, Team } from '@/types/database'
import { createSupabaseDouble, fail, respond } from '../support/supabase-double'

const { createClient, revalidatePath } = vi.hoisted(() => ({
    createClient: vi.fn<() => Promise<ReturnType<typeof createSupabaseDouble>['client']>>(),
    revalidatePath: vi.fn<(path: string) => void>(),
}))

vi.mock('@/lib/supabase', () => ({ createClient }))
vi.mock('next/cache', () => ({ revalidatePath }))

type QueueConfig = CompetitionConfig & { drivers_per_team: number; total_races: number }
type Roster = Pick<Team, 'id'> & { players: Pick<Player, 'id'>[] }
type RaceOrder = Pick<Race, 'id' | 'order_index'>
type QueueRace = RaceOrder & Pick<Race, 'status'>
type ParticipantLink = Pick<RaceParticipant, 'race_id' | 'team_id' | 'player_id'>

const competitionId = 'competition-1'
const competitionPath = `/competition/${competitionId}`
const rosters = [
    { id: 'red', players: [{ id: 'red-3' }, { id: 'red-1' }, { id: 'red-2' }] },
    { id: 'blue', players: [{ id: 'blue-2' }, { id: 'blue-3' }, { id: 'blue-1' }] },
] satisfies Roster[]
const existingOrders = [6, 1, 4, 2].map(order_index => ({ order_index }))
const extraRaces = [
    { id: 'extra-c', order_index: 7 },
    { id: 'extra-a', order_index: 8 },
    { id: 'extra-b', order_index: 9 },
] satisfies RaceOrder[]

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

function configRead(driversPerTeam: number) {
    const config: QueueConfig = { drivers_per_team: driversPerTeam, total_races: 6, points_structure: [5, 3] }
    return respond('competitions', 'select', { config })
}

function queueExtraRoundReads(driversPerTeam: number) {
    db.queue(configRead(driversPerTeam), respond('teams', 'select', rosters), respond('races', 'select', existingOrders))
}

function expectExtraRoundInsert() {
    expect(db.calls[3]).toMatchObject({
        table: 'races',
        operation: 'insert',
        columns: 'id, order_index',
        orders: [['order_index']],
    })
    expect(db.calls[3].payload).toStrictEqual([7, 8, 9].map(order_index => ({
        competition_id: competitionId,
        order_index,
        status: 'pending',
    })))
}

function expectExtraRoundGrids(fielded: number) {
    const links = db.calls[4].payload as ParticipantLink[]
    expect(links).toHaveLength(3 * 2 * fielded)
    for (const race of extraRaces) {
        const grid = links.filter(link => link.race_id === race.id)
        expect(grid).toHaveLength(2 * fielded)
        for (const team of rosters) {
            const starters = grid.filter(link => link.team_id === team.id).map(link => link.player_id)
            expect(starters).toHaveLength(fielded)
            expect(new Set(starters).size).toBe(fielded)
            expect(team.players.map(player => player.id)).toEqual(expect.arrayContaining(starters))
        }
    }
    for (const team of rosters) {
        for (const player of team.players) {
            expect(links.filter(link => link.team_id === team.id && link.player_id === player.id)).toHaveLength(fielded)
        }
    }
    return (raceId: string) => links.filter(link => link.race_id === raceId).map(link => link.player_id).sort()
}

function expectActivationWithoutConfigChange() {
    expect(db.calls[5]).toMatchObject({ table: 'competitions', operation: 'update', filters: [['id', competitionId]] })
    expect(db.calls[5].payload).toStrictEqual({ status: 'active' })
    expect(revalidatePath).toHaveBeenCalledExactlyOnceWith(competitionPath)
}

describe('addExtraRound', () => {
    test('appends three classic races after the maximum order and fields each driver once', async () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.99).mockReturnValueOnce(0).mockReturnValueOnce(0)
        queueExtraRoundReads(1)
        db.queue(
            respond('races', 'insert', extraRaces),
            respond('race_participants', 'insert'),
            respond('competitions', 'update'),
        )

        await expect(addExtraRound(competitionId)).resolves.toStrictEqual({ success: true })

        expect(db.calls.slice(0, 3)).toStrictEqual([
            {
                table: 'competitions', operation: 'select', columns: 'config',
                filters: [['id', competitionId]], orders: [], single: true,
            },
            { table: 'teams', operation: 'select', columns: 'id, players(id)', filters: [['competition_id', competitionId]], orders: [] },
            { table: 'races', operation: 'select', columns: 'order_index', filters: [['competition_id', competitionId]], orders: [] },
        ])
        expectExtraRoundInsert()
        const driversFor = expectExtraRoundGrids(1)
        expect(extraRaces.map(race => driversFor(race.id))).toStrictEqual([
            ['blue-2', 'red-1'], ['blue-3', 'red-2'], ['blue-1', 'red-3'],
        ])
        expectActivationWithoutConfigChange()
    })

    test('continues the two-driver rotation from the previous maximum order rather than the number of rows', async () => {
        queueExtraRoundReads(2)
        db.queue(
            respond('races', 'insert', extraRaces),
            respond('race_participants', 'insert'),
            respond('competitions', 'update'),
        )

        await expect(addExtraRound(competitionId)).resolves.toStrictEqual({ success: true })

        expectExtraRoundInsert()
        const driversFor = expectExtraRoundGrids(2)
        expect(driversFor(extraRaces[0].id)).toStrictEqual(['blue-2', 'blue-3', 'red-1', 'red-3'])
        expect(driversFor(extraRaces[1].id)).toStrictEqual(['blue-1', 'blue-3', 'red-1', 'red-2'])
        expectActivationWithoutConfigChange()
    })

    test.each([
        { description: 'the team lookup fails', read: fail('teams', 'select', 'read unavailable'), message: 'Failed to fetch teams' },
        { description: 'the lookup returns null', read: respond('teams', 'select'), message: 'Failed to fetch teams' },
        { description: 'there are no teams', read: respond('teams', 'select', []), message: 'No teams found' },
    ])('stops without writes when $description', async ({ read, message }) => {
        db.queue(configRead(2), read)

        await expect(addExtraRound(competitionId)).rejects.toThrow(message)

        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test('stops before inserts after a failed existing-order lookup', async () => {
        db.queue(configRead(2), respond('teams', 'select', rosters), fail('races', 'select', 'read unavailable'))

        await expect(addExtraRound(competitionId)).rejects.toThrow('Failed to fetch races')

        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test.each([
        { description: 'the race insert fails', write: fail('races', 'insert', 'write unavailable'), message: 'Failed to create extra races: write unavailable' },
        { description: 'the race insert returns null', write: respond('races', 'insert'), message: 'Failed to create extra races:' },
    ])('does not insert participants when $description', async ({ write, message }) => {
        queueExtraRoundReads(2)
        db.queue(write)

        await expect(addExtraRound(competitionId)).rejects.toThrow(message)

        expectExtraRoundInsert()
        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test('does not activate or revalidate after a failed participant insert', async () => {
        queueExtraRoundReads(2)
        db.queue(respond('races', 'insert', extraRaces), fail('race_participants', 'insert', 'write unavailable'))

        await expect(addExtraRound(competitionId)).rejects.toThrow('Failed to insert participants: write unavailable')

        expectExtraRoundGrids(2)
        expect(revalidatePath).not.toHaveBeenCalled()
    })
})

describe('reorganizePendingRaces', () => {
    const races = [
        { id: 'race-b', order_index: 2, status: 'pending' },
        { id: 'race-e', order_index: 4, status: 'pending' },
        { id: 'race-a', order_index: 6, status: 'pending' },
        { id: 'race-d', order_index: 9, status: 'pending' },
    ] satisfies QueueRace[]
    const duplicateLineups = [
        { race: races[0], drivers: ['red-1', 'blue-1'] },
        { race: races[1], drivers: ['red-1', 'blue-1'] },
        { race: races[2], drivers: ['red-2', 'blue-2'] },
        { race: races[3], drivers: ['red-2', 'blue-2'] },
    ]
    const links: ParticipantLink[] = duplicateLineups.flatMap(({ race, drivers }) =>
        drivers.map((player_id, index) => ({ race_id: race.id, team_id: index === 0 ? 'red' : 'blue', player_id })),
    )
    const teams = rosters.map(team => ({ ...team, players: team.players.filter(player => !player.id.endsWith('-3')) }))

    test('returns early without reordering a multi-driver queue', async () => {
        db.queue(configRead(2))

        await expect(reorganizePendingRaces(competitionId)).resolves.toStrictEqual({ success: true })

        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test('does not attempt to reorder when the competition configuration cannot be read', async () => {
        db.queue(fail('competitions', 'select', 'read unavailable'))
        await expect(reorganizePendingRaces(competitionId)).rejects.toThrow('Failed to fetch competition config')
        expect(db.calls).toHaveLength(1)
        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test('rejects a classic queue containing any finished race', async () => {
        db.queue(configRead(1), respond('races', 'select', [...races.slice(0, -1), { ...races[3], status: 'finished' } satisfies QueueRace]))

        await expect(reorganizePendingRaces(competitionId)).rejects.toThrow('No se pueden reorganizar las carreras')

        expect(db.calls[1]).toMatchObject({ filters: [['competition_id', competitionId]], orders: [['order_index']] })
        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test.each([
        { stage: 'races', reads: [fail('races', 'select', 'read unavailable')] },
        { stage: 'participants', reads: [respond('races', 'select', races), fail('race_participants', 'select', 'read unavailable')] },
        {
            stage: 'teams',
            reads: [respond('races', 'select', races), respond('race_participants', 'select', links), fail('teams', 'select', 'read unavailable')],
        },
    ])('stops before writes if reading $stage fails', async ({ stage, reads }) => {
        db.queue(configRead(1), ...reads)

        await expect(reorganizePendingRaces(competitionId)).rejects.toThrow(`Failed to fetch ${stage}`)

        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test('assigns every race ID one new position without rewriting duplicate lineups', async () => {
        db.queue(
            configRead(1),
            respond('races', 'select', races),
            respond('race_participants', 'select', links),
            respond('teams', 'select', teams),
            ...races.map(() => respond('races', 'update')),
        )

        await expect(reorganizePendingRaces(competitionId)).resolves.toStrictEqual({ success: true })

        expect(db.calls[2]).toMatchObject({
            columns: 'race_id, team_id, player_id',
            filters: [],
            inFilters: [['race_id', races.map(race => race.id)]],
        })
        const writes = db.calls.slice(4)
        expect(writes).toHaveLength(races.length)
        expect(writes.map(write => write.filters[0]?.[1]).sort()).toStrictEqual(races.map(race => race.id).sort())
        expect(writes.map(write => write.payload)).toStrictEqual([1, 2, 3, 4].map(order_index => ({ order_index })))
        for (const write of writes) {
            expect(write.filters).toStrictEqual([['id', expect.any(String)]])
        }
        expect(revalidatePath).toHaveBeenCalledExactlyOnceWith(competitionPath)
    })

    test('reports a failed race-order write without revalidating as a success', async () => {
        db.queue(
            configRead(1), respond('races', 'select', races), respond('race_participants', 'select', links),
            respond('teams', 'select', teams),
            respond('races', 'update'), fail('races', 'update', 'write unavailable'),
            respond('races', 'update'), respond('races', 'update'),
        )
        await expect(reorganizePendingRaces(competitionId)).rejects.toThrow('Failed to reorganize race order')
        expect(revalidatePath).not.toHaveBeenCalled()
    })
})

describe('moveRaceOrder', () => {
    const pending = [
        { id: 'race-a', order_index: 1 },
        { id: 'race-b', order_index: 3 },
        { id: 'race-c', order_index: 6 },
    ] satisfies RaceOrder[]

    test.each([
        { direction: 'up' as const, neighbourId: 'race-a', neighbourOrder: 1 },
        { direction: 'down' as const, neighbourId: 'race-c', neighbourOrder: 6 },
    ])('swaps the adjacent pending order when moving $direction across a gap', async ({ direction, neighbourId, neighbourOrder }) => {
        db.queue(respond('races', 'select', pending), respond('races', 'update'), respond('races', 'update'))

        await expect(moveRaceOrder(competitionId, 'race-b', direction)).resolves.toStrictEqual({ success: true })

        expect(db.calls[0]).toMatchObject({
            columns: 'id, order_index',
            filters: [['competition_id', competitionId], ['status', 'pending']],
            orders: [['order_index']],
        })
        expect(db.calls.slice(1).map(({ payload, filters }) => ({ payload, filters }))).toStrictEqual([
            { payload: { order_index: neighbourOrder }, filters: [['id', 'race-b']] },
            { payload: { order_index: 3 }, filters: [['id', neighbourId]] },
        ])
        expect(revalidatePath).toHaveBeenCalledExactlyOnceWith(competitionPath)
    })

    test.each([
        { raceId: 'missing', direction: 'up' as const, error: 'Race not found or already finished' },
        { raceId: 'race-a', direction: 'up' as const, error: 'Cannot move further in that direction' },
        { raceId: 'race-c', direction: 'down' as const, error: 'Cannot move further in that direction' },
    ])('does not write or revalidate when moving $raceId $direction cannot swap', async ({ raceId, direction, error }) => {
        db.queue(respond('races', 'select', pending))

        await expect(moveRaceOrder(competitionId, raceId, direction)).resolves.toStrictEqual({ success: false, error })

        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test('rejects a failed pending-order lookup before any updates', async () => {
        db.queue(fail('races', 'select', 'read unavailable'))

        await expect(moveRaceOrder(competitionId, 'race-b', 'up')).rejects.toThrow('Failed to fetch races')

        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test.each([0, 1])('fails without revalidating if swap write %i returns an error', async failedWrite => {
        db.queue(respond('races', 'select', pending), ...[0, 1].map(index => index === failedWrite
            ? fail('races', 'update', 'write unavailable') : respond('races', 'update')))
        await expect(moveRaceOrder(competitionId, 'race-b', 'up')).rejects.toThrow('Failed to move race in the queue')
        expect(revalidatePath).not.toHaveBeenCalled()
    })
})

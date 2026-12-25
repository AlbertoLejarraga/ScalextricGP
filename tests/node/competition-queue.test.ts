import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { addExtraRound, moveRaceOrder, reorganizePendingRaces } from '@/actions/competition'
import type { CompetitionConfig, Player, Race, RaceParticipant, Team } from '@/types/database'
import { createSupabaseDouble, fail, respond } from '../support/supabase-double'

const { createClient, revalidatePath, rpc } = vi.hoisted(() => {
    const rpc = vi.fn<(name: string, args: AppendScheduleArgs) => Promise<RpcResponse>>()
    return {
        createClient: vi.fn<() => Promise<ReturnType<typeof createSupabaseDouble>['client'] & { rpc: typeof rpc }>>(),
        revalidatePath: vi.fn<(path: string) => void>(),
        rpc,
    }
})

vi.mock('@/lib/supabase', () => ({ createClient }))
vi.mock('next/cache', () => ({ revalidatePath }))

type QueueConfig = CompetitionConfig & { drivers_per_team: number; total_races: number }
type Roster = Pick<Team, 'id'> & { players: Pick<Player, 'id'>[] }
type RaceOrder = Pick<Race, 'id' | 'order_index'>
type QueueRace = RaceOrder & Pick<Race, 'status'>
type ParticipantLink = Pick<RaceParticipant, 'race_id' | 'team_id' | 'player_id'>
type Entrant = Omit<ParticipantLink, 'race_id'>
type AppendScheduleArgs = {
    p_competition_id: string
    p_schedule: Entrant[][]
    p_drivers_per_team: number
    p_expected_max_order: number
}
type RpcResponse = { data: boolean | null; error: { code: string; message: string } | null }

const competitionId = 'competition-1'
const competitionPath = `/competition/${competitionId}`
const rosters = [
    { id: 'red', players: [{ id: 'red-3' }, { id: 'red-1' }, { id: 'red-2' }] },
    { id: 'blue', players: [{ id: 'blue-2' }, { id: 'blue-3' }, { id: 'blue-1' }] },
] satisfies Roster[]
const maxOrder = 6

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

function configRead(driversPerTeam: number) {
    const config: QueueConfig = { drivers_per_team: driversPerTeam, total_races: 6, points_structure: [5, 3] }
    return respond('competitions', 'select', { config })
}

function queueExtraRoundReads(driversPerTeam: number) {
    db.queue(configRead(driversPerTeam), respond('teams', 'select', rosters), respond('races', 'select', [{ order_index: maxOrder }]))
}

function expectExtraRoundRequest(fielded: number) {
    const grids = rpc.mock.calls[0]?.[1].p_schedule ?? []
    expect(rpc).toHaveBeenCalledExactlyOnceWith('write_competition_schedule', {
        p_competition_id: competitionId,
        p_schedule: grids,
        p_drivers_per_team: fielded,
        p_expected_max_order: maxOrder,
    })

    expect(grids).toHaveLength(3)
    for (const grid of grids) {
        expect(grid).toHaveLength(2 * fielded)
        grid.forEach(entrant => expect(Object.keys(entrant).sort()).toStrictEqual(['player_id', 'team_id']))
        for (const team of rosters) {
            const starters = grid.filter(link => link.team_id === team.id).map(link => link.player_id)
            expect(starters).toHaveLength(fielded)
            expect(new Set(starters).size).toBe(fielded)
            expect(team.players.map(player => player.id)).toEqual(expect.arrayContaining(starters))
        }
    }
    const links = grids.flat()
    for (const team of rosters) {
        for (const player of team.players) {
            expect(links.filter(link => link.team_id === team.id && link.player_id === player.id)).toHaveLength(fielded)
        }
    }
    return grids.map(grid => grid.map(link => link.player_id).sort())
}

describe('addExtraRound', () => {
    test('submits three classic grids after the maximum order and fields each driver once', async () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.99).mockReturnValueOnce(0).mockReturnValueOnce(0)
        queueExtraRoundReads(1)
        rpc.mockResolvedValue({ data: true, error: null })

        await expect(addExtraRound(competitionId)).resolves.toStrictEqual({ success: true })

        expect(db.calls).toStrictEqual([
            {
                table: 'competitions', operation: 'select', columns: 'config',
                filters: [['id', competitionId]], orders: [], single: true,
            },
            { table: 'teams', operation: 'select', columns: 'id, players(id)', filters: [['competition_id', competitionId]], orders: [] },
            {
                table: 'races', operation: 'select', columns: 'order_index', filters: [['competition_id', competitionId]],
                orders: [['order_index', { ascending: false }]], limit: 1,
            },
        ])
        expect(expectExtraRoundRequest(1)).toStrictEqual([
            ['blue-2', 'red-1'], ['blue-3', 'red-2'], ['blue-1', 'red-3'],
        ])
        expect(revalidatePath).toHaveBeenCalledExactlyOnceWith(competitionPath)
        expect(rpc).toHaveBeenCalledBefore(revalidatePath)
    })

    test('continues the two-driver rotation from the previous maximum order rather than the number of rows', async () => {
        queueExtraRoundReads(2)
        rpc.mockResolvedValue({ data: true, error: null })

        await expect(addExtraRound(competitionId)).resolves.toStrictEqual({ success: true })

        const drivers = expectExtraRoundRequest(2)
        expect(drivers[0]).toStrictEqual(['blue-2', 'blue-3', 'red-1', 'red-3'])
        expect(drivers[1]).toStrictEqual(['blue-1', 'blue-3', 'red-1', 'red-2'])
        expect(revalidatePath).toHaveBeenCalledExactlyOnceWith(competitionPath)
    })

    test('stops without writes after a failed config lookup', async () => {
        db.queue(fail('competitions', 'select', 'read unavailable'))

        await expect(addExtraRound(competitionId)).rejects.toThrow('Failed to fetch competition config: read unavailable')

        expect(rpc).not.toHaveBeenCalled()
        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test('rejects a malformed drivers-per-team setting before generating a grid', async () => {
        db.queue(configRead(1.5))

        await expect(addExtraRound(competitionId)).rejects.toThrow('Invalid drivers per team')

        expect(rpc).not.toHaveBeenCalled()
        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test.each([
        { description: 'the team lookup fails', read: fail('teams', 'select', 'read unavailable'), message: 'Failed to fetch teams' },
        { description: 'the lookup returns null', read: respond('teams', 'select'), message: 'Failed to fetch teams' },
        { description: 'there are no teams', read: respond('teams', 'select', []), message: 'No teams found' },
        {
            description: 'the current rosters are uneven',
            read: respond('teams', 'select', [rosters[0], { ...rosters[1], players: rosters[1].players.slice(0, 2) }]),
            message: 'An extra round requires equally sized rosters with enough drivers per team',
        },
    ])('stops without writes when $description', async ({ read, message }) => {
        db.queue(configRead(2), read)

        await expect(addExtraRound(competitionId)).rejects.toThrow(message)

        expect(rpc).not.toHaveBeenCalled()
        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test('stops before calling the RPC after a failed existing-order lookup', async () => {
        db.queue(configRead(2), respond('teams', 'select', rosters), fail('races', 'select', 'read unavailable'))

        await expect(addExtraRound(competitionId)).rejects.toThrow('Failed to fetch races')

        expect(rpc).not.toHaveBeenCalled()
        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test('passes an empty queue snapshot to the RPC for its started-state check', async () => {
        db.queue(configRead(2), respond('teams', 'select', rosters), respond('races', 'select', []))
        rpc.mockResolvedValue({
            data: null,
            error: { code: 'PGS03', message: 'An extra round requires an already-started competition with races' },
        })

        await expect(addExtraRound(competitionId)).rejects.toThrow('An extra round requires an already-started competition with races')

        expect(rpc).toHaveBeenCalledExactlyOnceWith('write_competition_schedule', expect.objectContaining({ p_expected_max_order: 0 }))
        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test.each([
        { stage: 'race insert', code: '42501', dbMessage: 'Race insert denied' },
        { stage: 'participant insert', code: '23503', dbMessage: 'Participant foreign key violation' },
        { stage: 'status update', code: '42501', dbMessage: 'Competition update denied' },
        { stage: 'ineffective status update', code: 'PGS04', dbMessage: 'Competition status or config did not persist' },
        { stage: 'stale append', code: 'PGS05', dbMessage: 'The race queue changed. Please retry adding the extra round.' },
        { stage: 'unrelated unique violation', code: '23505', dbMessage: 'duplicate key violates unique constraint race_participants_race_id_player_id_key' },
        { stage: 'classified legacy constraint', code: 'PGS06', dbMessage: 'Migration 02 is required to field multiple drivers per team' },
    ])('rejects without revalidating or retrying after $stage', async ({ code, dbMessage }) => {
        queueExtraRoundReads(2)
        rpc.mockResolvedValue({ data: null, error: { code, message: dbMessage } })
        const message = code === 'PGS06'
            ? /La base de datos tiene activa la restricción de 1 piloto por escudería.*migración 02/
            : `Failed to add extra round: ${dbMessage}`

        await expect(addExtraRound(competitionId)).rejects.toThrow(message)

        expectExtraRoundRequest(2)
        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test('requires a positive acknowledgement before revalidating', async () => {
        queueExtraRoundReads(2)
        rpc.mockResolvedValue({ data: null, error: null })

        await expect(addExtraRound(competitionId)).rejects.toThrow('Failed to add extra round')

        expectExtraRoundRequest(2)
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

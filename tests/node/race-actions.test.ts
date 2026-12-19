import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { getNextRaces, submitRaceResult, undoLastRace } from '@/actions/race'
import type { Race } from '@/types/database'
import { createSupabaseDouble, fail, respond } from '../support/supabase-double'

const { createClient, revalidatePath } = vi.hoisted(() => ({
    createClient: vi.fn<() => Promise<ReturnType<typeof createSupabaseDouble>['client']>>(),
    revalidatePath: vi.fn<(path: string) => void>(),
}))

vi.mock('@/lib/supabase', () => ({ createClient }))
vi.mock('next/cache', () => ({ revalidatePath }))

const competitionId = 'competition-1'
const raceId = 'race-7'
const positions = [
    { playerId: 'player-1', rank: 1, extraPoint: true, fastestLap: true },
    { playerId: 'player-2', rank: 2, extraPoint: false },
    { playerId: 'player-3', rank: 3, extraPoint: false, fastestLap: false },
    { playerId: 'player-4', rank: 4, extraPoint: true },
] satisfies Parameters<typeof submitRaceResult>[1]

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

function queueParticipantUpdates() {
    db.queue(
        respond('races', 'select', { status: 'pending' } satisfies Pick<Race, 'status'>),
        ...positions.map(() => respond('race_participants', 'update')),
    )
}

function expectConditionalRaceClose() {
    expect(db.calls.at(-1)).toMatchObject({
        table: 'races',
        operation: 'update',
        payload: { status: 'finished' },
        filters: [['id', raceId], ['status', 'pending']],
        columns: '*',
    })
}

describe('submitRaceResult', () => {
    test('stores four results and closes the pending race, then revalidates', async () => {
        queueParticipantUpdates()
        db.queue(respond('races', 'update', [{ id: raceId } satisfies Pick<Race, 'id'>]))

        await expect(submitRaceResult(raceId, positions)).resolves.toStrictEqual({ success: true })

        expect(db.calls[0]).toMatchObject({
            table: 'races',
            operation: 'select',
            columns: 'status',
            filters: [['id', raceId]],
            single: true,
        })
        expect(db.calls.slice(1, -1)).toStrictEqual([
            {
                table: 'race_participants',
                operation: 'update',
                payload: { result_rank: 1, result_points: 7, extra_point: true },
                filters: [['race_id', raceId], ['player_id', 'player-1']],
                orders: [],
            },
            {
                table: 'race_participants',
                operation: 'update',
                payload: { result_rank: 2, result_points: 3, extra_point: false },
                filters: [['race_id', raceId], ['player_id', 'player-2']],
                orders: [],
            },
            {
                table: 'race_participants',
                operation: 'update',
                payload: { result_rank: 3, result_points: 2, extra_point: false },
                filters: [['race_id', raceId], ['player_id', 'player-3']],
                orders: [],
            },
            {
                table: 'race_participants',
                operation: 'update',
                payload: { result_rank: 4, result_points: 1, extra_point: true },
                filters: [['race_id', raceId], ['player_id', 'player-4']],
                orders: [],
            },
        ])
        expectConditionalRaceClose()
        expect(revalidatePath).toHaveBeenCalledExactlyOnceWith('/competition/[id]')
    })

    test.each([
        {
            description: 'the status read fails',
            read: fail('races', 'select', 'read unavailable'),
            message: 'Failed to verify race status',
        },
        {
            description: 'the race is already finished',
            read: respond('races', 'select', { status: 'finished' } satisfies Pick<Race, 'status'>),
            message: 'Esta carrera ya ha sido confirmada previamente.',
        },
    ])('does not write or revalidate when $description', async ({ read, message }) => {
        db.queue(read)

        await expect(submitRaceResult(raceId, positions)).rejects.toThrow(message)

        expect(db.calls).toHaveLength(1)
        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test('stops at a failed participant write without closing or revalidating', async () => {
        db.queue(
            respond('races', 'select', { status: 'pending' } satisfies Pick<Race, 'status'>),
            respond('race_participants', 'update'),
            fail('race_participants', 'update', 'write unavailable'),
        )

        await expect(submitRaceResult(raceId, positions)).rejects.toThrow('Failed to update result for player player-2')

        expect(db.calls.at(-1)?.filters).toStrictEqual([['race_id', raceId], ['player_id', 'player-2']])
        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test.each([
        {
            description: 'the close query errors',
            response: fail('races', 'update', 'write unavailable'),
            message: 'Failed to close race',
        },
        {
            description: 'the close query returns no updated rows',
            response: respond('races', 'update', []),
            message: 'La carrera ya fue finalizada por otro usuario.',
        },
        {
            description: 'the close query returns null data',
            response: respond('races', 'update'),
            message: 'La carrera ya fue finalizada por otro usuario.',
        },
    ])('rejects without revalidating when $description', async ({ response, message }) => {
        queueParticipantUpdates()
        db.queue(response)

        await expect(submitRaceResult(raceId, positions)).rejects.toThrow(message)

        expectConditionalRaceClose()
        expect(revalidatePath).not.toHaveBeenCalled()
    })
})

describe('undoLastRace', () => {
    test.each([
        { description: 'no finished race is returned', read: respond('races', 'select') },
        { description: 'the lookup errors', read: fail('races', 'select', 'read unavailable') },
    ])('does not write or revalidate when $description', async ({ read }) => {
        db.queue(read)

        await expect(undoLastRace(competitionId)).resolves.toStrictEqual({ success: false, message: 'No race to undo' })

        expect(db.calls).toHaveLength(1)
        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test('clears results for the latest finished race and returns it to pending', async () => {
        db.queue(
            respond('races', 'select', { id: raceId } satisfies Pick<Race, 'id'>),
            respond('race_participants', 'update'),
            respond('races', 'update'),
        )

        await expect(undoLastRace(competitionId)).resolves.toStrictEqual({ success: true })

        expect(db.calls).toStrictEqual([
            {
                table: 'races',
                operation: 'select',
                columns: 'id',
                filters: [['competition_id', competitionId], ['status', 'finished']],
                orders: [['order_index', { ascending: false }]],
                limit: 1,
                single: true,
            },
            {
                table: 'race_participants',
                operation: 'update',
                payload: { result_rank: null, result_points: null, extra_point: false },
                filters: [['race_id', raceId]],
                orders: [],
            },
            {
                table: 'races',
                operation: 'update',
                payload: { status: 'pending' },
                filters: [['id', raceId]],
                orders: [],
            },
        ])
        expect(revalidatePath).toHaveBeenCalledExactlyOnceWith('/competition/[id]')
    })

    test('stops before resetting the race status if resetting participants fails', async () => {
        db.queue(
            respond('races', 'select', { id: raceId } satisfies Pick<Race, 'id'>),
            fail('race_participants', 'update', 'write unavailable'),
        )

        await expect(undoLastRace(competitionId)).rejects.toThrow('Failed to reset participants')

        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test('reports a race status reset failure without revalidating', async () => {
        db.queue(
            respond('races', 'select', { id: raceId } satisfies Pick<Race, 'id'>),
            respond('race_participants', 'update'),
            fail('races', 'update', 'write unavailable'),
        )

        await expect(undoLastRace(competitionId)).rejects.toThrow('Failed to reset race status')

        expect(db.calls.at(-1)?.filters).toStrictEqual([['id', raceId]])
        expect(revalidatePath).not.toHaveBeenCalled()
    })
})

describe('getNextRaces', () => {
    test('queries pending races in ascending race order', async () => {
        const races = [
            { id: 'race-9', competition_id: competitionId, status: 'pending', order_index: 7 },
            { id: 'race-2', competition_id: competitionId, status: 'pending', order_index: 8 },
        ] satisfies Pick<Race, 'id' | 'competition_id' | 'status' | 'order_index'>[]
        db.queue(respond('races', 'select', races))

        await expect(getNextRaces(competitionId)).resolves.toStrictEqual(races)

        expect(db.calls[0]).toMatchObject({
            columns: expect.stringContaining('race_participants!inner'),
            filters: [['competition_id', competitionId], ['status', 'pending']],
            orders: [['order_index', { ascending: true }]],
        })
    })

    test('returns an empty list when the pending-race read fails', async () => {
        const log = vi.spyOn(console, 'error').mockImplementation(() => {})
        db.queue(fail('races', 'select', 'read unavailable'))

        await expect(getNextRaces(competitionId)).resolves.toStrictEqual([])

        expect(log).toHaveBeenCalledExactlyOnceWith('Error fetching next races', { message: 'read unavailable' })
    })
})

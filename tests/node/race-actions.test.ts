import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { getNextRaces, submitRaceResult, undoLastRace } from '@/actions/race'
import type { Race } from '@/types/database'
import { createSupabaseDouble, fail, respond } from '../support/supabase-double'

type Positions = Parameters<typeof submitRaceResult>[1]
type TableClient = ReturnType<typeof createSupabaseDouble>['client']
type RpcResponse = { data: boolean | null, error: { code: string } | null }

const { createClient, rpc, revalidatePath } = vi.hoisted(() => {
    const rpc = vi.fn<(name: string, args: Record<string, unknown>) => Promise<RpcResponse>>()
    return {
        createClient: vi.fn<() => Promise<TableClient & { rpc: typeof rpc }>>(),
        rpc,
        revalidatePath: vi.fn<(path: string, type: 'page') => void>(),
    }
})

vi.mock('@/lib/supabase', () => ({ createClient }))
vi.mock('next/cache', () => ({ revalidatePath }))

const competitionId = 'competition-1'
const raceId = 'race-7'
const positions: Positions = [
    { playerId: 'player-3', rank: 3, extraPoint: false, fastestLap: false },
    { playerId: 'player-1', rank: 1, extraPoint: true, fastestLap: true },
    { playerId: 'player-4', rank: 4, extraPoint: true },
    { playerId: 'player-2', rank: 2, extraPoint: false },
]
const invalidResultsMessage = 'Race results must match the roster and contain valid ranks and flags'

let db: ReturnType<typeof createSupabaseDouble>
let from: TableClient['from']

beforeEach(() => {
    db = createSupabaseDouble()
    from = vi.fn(db.client.from)
    createClient.mockResolvedValue({ from, rpc })
})

afterEach(() => {
    vi.resetAllMocks()
    vi.restoreAllMocks()
    db.assertExhausted()
})

function changeFirstPosition(changes: Record<string, unknown>) {
    return [{ ...positions[0], ...changes }, ...positions.slice(1)]
}

describe('submitRaceResult', () => {
    test.each([
        { description: 'one fastest lap', payload: positions },
        { description: 'no fastest lap', payload: positions.map(({ playerId, rank, extraPoint }) => ({ playerId, rank, extraPoint })) },
    ])('submits ranks and flags to the scoring transaction with $description and revalidates', async ({ payload }) => {
        rpc.mockResolvedValue({ data: true, error: null })

        await expect(submitRaceResult(raceId, payload)).resolves.toStrictEqual({ success: true })

        expect(rpc).toHaveBeenCalledExactlyOnceWith('submit_race_result', {
            p_race_id: raceId,
            p_positions: payload,
        })
        expect(from).not.toHaveBeenCalled()
        expect(revalidatePath).toHaveBeenCalledAfter(rpc)
        expect(revalidatePath).toHaveBeenCalledExactlyOnceWith('/competition/[id]/live', 'page')
    })

    test.each([
        { description: 'a non-array payload', payload: {} },
        { description: 'an empty result', payload: [] },
        { description: 'an empty entry', payload: [null, ...positions.slice(1)] },
        { description: 'a non-string driver ID', payload: changeFirstPosition({ playerId: 3 }) },
        { description: 'an empty driver ID', payload: changeFirstPosition({ playerId: '' }) },
        { description: 'a duplicate driver ID', payload: changeFirstPosition({ playerId: 'player-1' }) },
        { description: 'a duplicate rank', payload: changeFirstPosition({ rank: 2 }) },
        { description: 'a fractional rank', payload: changeFirstPosition({ rank: 2.5 }) },
        { description: 'a string rank', payload: changeFirstPosition({ rank: '3' }) },
        { description: 'a rank below one', payload: changeFirstPosition({ rank: 0 }) },
        { description: 'a rank above the entry count', payload: changeFirstPosition({ rank: 5 }) },
        { description: 'a missing extra-point flag', payload: changeFirstPosition({ extraPoint: undefined }) },
        { description: 'a non-boolean extra-point flag', payload: changeFirstPosition({ extraPoint: 'false' }) },
        { description: 'a non-boolean fastest-lap flag', payload: changeFirstPosition({ fastestLap: 1 }) },
        { description: 'a null fastest-lap flag', payload: changeFirstPosition({ fastestLap: null }) },
        { description: 'two fastest laps', payload: changeFirstPosition({ fastestLap: true }) },
    ])('rejects $description before calling the database', async ({ payload }) => {
        await expect(submitRaceResult(raceId, payload as Positions)).rejects.toThrow(invalidResultsMessage)

        expect(createClient).not.toHaveBeenCalled()
        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test.each([
        { description: 'an omitted driver', payload: positions.slice(1).map((position, index) => ({ ...position, rank: index + 1 })) },
        { description: 'an extra driver', payload: [...positions, { playerId: 'player-5', rank: 5, extraPoint: false }] },
        { description: 'a same-size roster with a nonparticipant', payload: changeFirstPosition({ playerId: 'player-5' }) },
    ])('surfaces the RPC roster mismatch for $description without writing or revalidating', async ({ payload }) => {
        rpc.mockResolvedValue({ data: null, error: { code: 'PGR01' } })

        await expect(submitRaceResult(raceId, payload as Positions)).rejects.toThrow(invalidResultsMessage)

        expect(rpc).toHaveBeenCalledExactlyOnceWith('submit_race_result', { p_race_id: raceId, p_positions: payload })
        expect(from).not.toHaveBeenCalled()
        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test.each([
        { code: 'PGR02', message: 'Race not found' },
        { code: 'PGR03', message: 'Esta carrera ya ha sido confirmada previamente.' },
        { code: 'PGR04', message: 'Failed to save race results' },
        { code: '42501', message: 'Failed to save race results' },
    ])('reports RPC code $code without retrying, writing directly, or revalidating', async ({ code, message }) => {
        rpc.mockResolvedValue({ data: null, error: { code } })

        await expect(submitRaceResult(raceId, positions)).rejects.toThrow(message)

        expect(rpc).toHaveBeenCalledTimes(1)
        expect(from).not.toHaveBeenCalled()
        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test('requires an explicit success response before revalidating', async () => {
        rpc.mockResolvedValue({ data: null, error: null })

        await expect(submitRaceResult(raceId, positions)).rejects.toThrow('Failed to save race results')
        expect(revalidatePath).not.toHaveBeenCalled()
    })
})

describe('undoLastRace', () => {
    test('returns the no-race result only when the RPC returns false', async () => {
        rpc.mockResolvedValue({ data: false, error: null })

        await expect(undoLastRace(competitionId)).resolves.toStrictEqual({ success: false, message: 'No race to undo' })

        expect(rpc).toHaveBeenCalledExactlyOnceWith('undo_last_race', { p_competition_id: competitionId })
        expect(from).not.toHaveBeenCalled()
        expect(revalidatePath).not.toHaveBeenCalled()
    })

    test('delegates clearing and reopening to a single competition-scoped RPC and revalidates', async () => {
        rpc.mockResolvedValue({ data: true, error: null })

        await expect(undoLastRace(competitionId)).resolves.toStrictEqual({ success: true })

        expect(rpc).toHaveBeenCalledExactlyOnceWith('undo_last_race', { p_competition_id: competitionId })
        expect(from).not.toHaveBeenCalled()
        expect(revalidatePath).toHaveBeenCalledAfter(rpc)
        expect(revalidatePath).toHaveBeenCalledExactlyOnceWith('/competition/[id]/live', 'page')
    })

    test.each([
        { data: null, error: { code: 'PGR04' } },
        { data: null, error: { code: '42501' } },
        { data: null, error: null },
    ])('rejects failures instead of returning the no-race result (%j)', async (response) => {
        rpc.mockResolvedValue(response)

        await expect(undoLastRace(competitionId)).rejects.toThrow('Failed to undo race result')

        expect(rpc).toHaveBeenCalledTimes(1)
        expect(from).not.toHaveBeenCalled()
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

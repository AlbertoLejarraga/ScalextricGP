import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { addPlayer } from '@/actions/competition'
import { updateGlobalPlayerAvatar } from '@/actions/players'
import type { Player } from '@/types/database'
import { createSupabaseDouble, fail, respond } from '../support/supabase-double'

const { createClient, revalidatePath } = vi.hoisted(() => ({
    createClient: vi.fn<() => Promise<ReturnType<typeof createSupabaseDouble>['client']>>(),
    revalidatePath: vi.fn<(path: string) => void>(),
}))

vi.mock('@/lib/supabase', () => ({ createClient }))
vi.mock('next/cache', () => ({ revalidatePath }))

type NewPlayer = Pick<Player, 'team_id' | 'name' | 'number' | 'avatar_url' | 'global_player_id'>

const globalId = 'global-ada'
const teamId = 'team-red'
const driverName = 'Ada Racer'
const driverNumber = '07'
const existingAvatar = 'https://example.test/avatars/old.png'
const newAvatar = 'https://example.test/avatars/new.png'
const existingProfile = { id: globalId, avatar_url: existingAvatar } satisfies Pick<Player, 'id' | 'avatar_url'>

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

function localPlayerPayload(avatar: string): NewPlayer {
    return {
        team_id: teamId,
        name: driverName,
        number: driverNumber,
        avatar_url: avatar,
        global_player_id: globalId,
    }
}

function queueLocalPlayer(avatar: string) {
    const row = { id: 'local-ada', ...localPlayerPayload(avatar) }
    db.queue(respond('players', 'insert', row))
    return row
}

function expectLocalPlayerInsert(avatar: string) {
    expect(db.calls.at(-1)).toMatchObject({ table: 'players', operation: 'insert', columns: '*', single: true, filters: [] })
    expect(db.calls.at(-1)?.payload).toStrictEqual(localPlayerPayload(avatar))
}

describe('updateGlobalPlayerAvatar', () => {
    test('updates the global row and all linked local rows, then revalidates the views', async () => {
        db.queue(respond('global_players', 'update'), respond('players', 'update'))

        await updateGlobalPlayerAvatar(globalId, newAvatar)

        expect(db.calls).toStrictEqual([
            {
                table: 'global_players', operation: 'update',
                payload: { avatar_url: newAvatar }, filters: [['id', globalId]], orders: [],
            },
            {
                table: 'players', operation: 'update',
                payload: { avatar_url: newAvatar }, filters: [['global_player_id', globalId]], orders: [],
            },
        ])
        expect(revalidatePath.mock.calls).toStrictEqual([['/stats'], [`/stats/${globalId}`], ['/']])
    })

    test('stops without updating local rows or revalidating if the global write fails', async () => {
        db.queue(fail('global_players', 'update', 'write unavailable'))

        await expect(updateGlobalPlayerAvatar(globalId, newAvatar)).rejects.toThrow('write unavailable')

        expect(db.calls).toHaveLength(1)
        expect(revalidatePath).not.toHaveBeenCalled()
    })
})

describe('addPlayer', () => {
    test('reuses an existing global identity and inherits its avatar when none is supplied', async () => {
        db.queue(respond('global_players', 'select', existingProfile))
        const row = queueLocalPlayer(existingAvatar)

        await expect(addPlayer(teamId, driverName, driverNumber)).resolves.toStrictEqual(row)

        expect(db.calls[0]).toMatchObject({
            columns: 'id, avatar_url',
            filters: [['name', driverName]],
            single: true,
        })
        expectLocalPlayerInsert(existingAvatar)
    })

    test('updates an existing global avatar and links the new local row with that URL', async () => {
        db.queue(respond('global_players', 'select', existingProfile), respond('global_players', 'update'))
        const row = queueLocalPlayer(newAvatar)

        await expect(addPlayer(teamId, driverName, driverNumber, newAvatar)).resolves.toStrictEqual(row)

        expect(db.calls[1]).toMatchObject({ payload: { avatar_url: newAvatar }, filters: [['id', globalId]] })
        expectLocalPlayerInsert(newAvatar)
    })

    test('creates a new global identity with the supplied avatar and links its returned ID', async () => {
        db.queue(respond('global_players', 'select'), respond('global_players', 'insert', { id: globalId }))
        const row = queueLocalPlayer(newAvatar)

        await expect(addPlayer(teamId, driverName, driverNumber, newAvatar)).resolves.toStrictEqual(row)

        expect(db.calls[1]).toMatchObject({
            payload: { name: driverName, avatar_url: newAvatar },
            columns: '*',
            single: true,
        })
        expectLocalPlayerInsert(newAvatar)
    })

    test('retries the global name lookup after a 23505 insert error and uses the returned ID', async () => {
        const uniqueViolation = { code: '23505', message: 'duplicate global name' }
        db.queue(
            respond('global_players', 'select'),
            { table: 'global_players', operation: 'insert', response: { data: null, error: uniqueViolation } },
            respond('global_players', 'select', { id: globalId }),
        )
        const row = queueLocalPlayer(newAvatar)

        await expect(addPlayer(teamId, driverName, driverNumber, newAvatar)).resolves.toStrictEqual(row)

        expect(db.calls[2]).toMatchObject({
            columns: expect.stringContaining('id'),
            filters: [['name', driverName]],
            single: true,
        })
        expectLocalPlayerInsert(newAvatar)
    })

    test('does not insert the local player when global creation fails for another reason', async () => {
        db.queue(respond('global_players', 'select'), fail('global_players', 'insert', 'write unavailable'))

        await expect(addPlayer(teamId, driverName, driverNumber, newAvatar)).rejects.toThrow('Error creating global player: write unavailable')

        expect(db.calls).toHaveLength(2)
    })

    test('propagates a local insert error after linking the selected global identity', async () => {
        db.queue(respond('global_players', 'select', existingProfile), fail('players', 'insert', 'local write unavailable'))

        await expect(addPlayer(teamId, driverName, driverNumber)).rejects.toThrow('local write unavailable')

        expectLocalPlayerInsert(existingAvatar)
    })
})

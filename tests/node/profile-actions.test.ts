import { afterEach, describe, expect, test, vi } from 'vitest'
import { uploadAndSetAvatar } from '@/actions/profile'

const { uploadAvatar, updateGlobalPlayerAvatar } = vi.hoisted(() => ({
    uploadAvatar: vi.fn<(data: FormData) => Promise<string>>(),
    updateGlobalPlayerAvatar: vi.fn<(id: string, url: string) => Promise<void>>(),
}))

vi.mock('@/actions/storage', () => ({ uploadAvatar }))
vi.mock('@/actions/players', () => ({ updateGlobalPlayerAvatar }))
vi.mock('@/lib/supabase', () => ({ createClient: vi.fn() }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

const playerId = 'global-ada'
const publicUrl = 'https://example.test/avatars/ada.png'

function avatarForm() {
    const data = new FormData()
    data.set('file', new File(['avatar'], 'ada.png', { type: 'image/png' }))
    return data
}

afterEach(() => {
    vi.resetAllMocks()
    vi.restoreAllMocks()
})

describe('uploadAndSetAvatar', () => {
    test('waits for the upload and forwards its public URL to the selected player', async () => {
        const data = avatarForm()
        const pendingUpload = Promise.withResolvers<string>()
        uploadAvatar.mockReturnValue(pendingUpload.promise)
        updateGlobalPlayerAvatar.mockResolvedValue(undefined)

        const result = uploadAndSetAvatar(playerId, data)
        expect(uploadAvatar).toHaveBeenCalledExactlyOnceWith(data)
        expect(updateGlobalPlayerAvatar).not.toHaveBeenCalled()

        pendingUpload.resolve(publicUrl)
        await expect(result).resolves.toBe(publicUrl)
        expect(updateGlobalPlayerAvatar).toHaveBeenCalledExactlyOnceWith(playerId, publicUrl)
    })

    test('propagates an upload rejection without updating the player', async () => {
        const data = avatarForm()
        const error = new Error('upload unavailable')
        uploadAvatar.mockRejectedValue(error)

        await expect(uploadAndSetAvatar(playerId, data)).rejects.toBe(error)

        expect(uploadAvatar).toHaveBeenCalledExactlyOnceWith(data)
        expect(updateGlobalPlayerAvatar).not.toHaveBeenCalled()
    })

    test('propagates a player update rejection instead of returning the uploaded URL', async () => {
        const data = avatarForm()
        const error = new Error('profile write unavailable')
        uploadAvatar.mockResolvedValue(publicUrl)
        updateGlobalPlayerAvatar.mockRejectedValue(error)

        await expect(uploadAndSetAvatar(playerId, data)).rejects.toBe(error)

        expect(uploadAvatar).toHaveBeenCalledExactlyOnceWith(data)
        expect(updateGlobalPlayerAvatar).toHaveBeenCalledExactlyOnceWith(playerId, publicUrl)
        expect(uploadAvatar).toHaveBeenCalledBefore(updateGlobalPlayerAvatar)
    })
})

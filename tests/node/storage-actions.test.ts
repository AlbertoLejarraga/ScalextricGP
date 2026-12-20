import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { uploadAvatar } from '@/actions/storage'

const { createClient, from, upload, getPublicUrl } = vi.hoisted(() => {
    const upload = vi.fn<(path: string, file: File) => Promise<{ error: { message: string } | null }>>()
    const getPublicUrl = vi.fn<(path: string) => { data: { publicUrl: string } }>()
    const from = vi.fn<(bucket: string) => { upload: typeof upload; getPublicUrl: typeof getPublicUrl }>()
    const createClient = vi.fn<() => Promise<{ storage: { from: typeof from } }>>()
    return { createClient, from, upload, getPublicUrl }
})

vi.mock('@/lib/supabase', () => ({ createClient }))

const uploadTime = 1767225600000
const generatedName = `${uploadTime}.png`
const url = `https://example.test/avatars/${generatedName}`

function avatarForm() {
    const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'driver.avatar.png', { type: 'image/png' })
    const data = new FormData()
    data.set('file', file)
    return { data, file }
}

beforeEach(() => {
    createClient.mockResolvedValue({ storage: { from } })
    from.mockReturnValue({ upload, getPublicUrl })
    vi.spyOn(Date, 'now').mockReturnValue(uploadTime)
})

afterEach(() => {
    vi.resetAllMocks()
    vi.restoreAllMocks()
})

describe('uploadAvatar', () => {
    test('uploads the file bytes to avatars using a timestamp and returns the resolved public URL', async () => {
        const { data, file } = avatarForm()
        upload.mockResolvedValue({ error: null })
        getPublicUrl.mockReturnValue({ data: { publicUrl: url } })

        await expect(uploadAvatar(data)).resolves.toBe(url)

        expect(from.mock.calls).toStrictEqual([['avatars'], ['avatars']])
        expect(upload).toHaveBeenCalledTimes(1)
        const [path, uploadedFile] = upload.mock.calls[0]
        expect(path).toBe(generatedName)
        expect(uploadedFile).toBeInstanceOf(File)
        expect(uploadedFile.name).toBe(file.name)
        expect(uploadedFile.type).toBe('image/png')
        expect(await uploadedFile.bytes()).toStrictEqual(await file.bytes())
        expect(getPublicUrl).toHaveBeenCalledExactlyOnceWith(generatedName)
        expect(upload).toHaveBeenCalledBefore(getPublicUrl)
    })

    test('rejects a missing file before accessing the storage bucket', async () => {
        await expect(uploadAvatar(new FormData())).rejects.toThrow('No file')

        expect(from).not.toHaveBeenCalled()
        expect(upload).not.toHaveBeenCalled()
        expect(getPublicUrl).not.toHaveBeenCalled()
    })

    test('does not resolve a public URL when the upload fails', async () => {
        const { data } = avatarForm()
        upload.mockResolvedValue({ error: { message: 'upload unavailable' } })

        await expect(uploadAvatar(data)).rejects.toThrow('Upload failed: upload unavailable')

        expect(from).toHaveBeenCalledExactlyOnceWith('avatars')
        expect(upload).toHaveBeenCalledTimes(1)
        expect(getPublicUrl).not.toHaveBeenCalled()
    })
})

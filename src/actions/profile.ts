'use server'

import { uploadAvatar } from "./storage"
import { updateGlobalPlayerAvatar } from "./players"

export async function uploadAndSetAvatar(playerId: string, formData: FormData) {
    // 1. Upload File
    const publicUrl = await uploadAvatar(formData)

    // 2. Update Player
    const result = await updateGlobalPlayerAvatar(playerId, publicUrl)
    if (!result.success) return result
    return { success: true, avatarUrl: publicUrl } as const
}

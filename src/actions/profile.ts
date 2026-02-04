'use server'

import { createClient } from "@/lib/supabase"
import { uploadAvatar } from "./storage"
import { updateGlobalPlayerAvatar } from "./players"
import { revalidatePath } from "next/cache"

export async function uploadAndSetAvatar(playerId: string, formData: FormData) {
    // 1. Upload File
    const publicUrl = await uploadAvatar(formData)

    // 2. Update Player
    await updateGlobalPlayerAvatar(playerId, publicUrl)

    return publicUrl
}

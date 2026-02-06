'use server'

import { createClient } from "@/lib/supabase"
import { revalidatePath } from "next/cache"

export async function updateGlobalPlayerAvatar(playerId: string, avatarUrl: string) {
    const supabase = await createClient()

    const { error } = await supabase
        .from('global_players')
        .update({ avatar_url: avatarUrl })
        .eq('id', playerId)

    if (error) {
        throw new Error(error.message)
    }

    // 2. Update existing competition players to sync avatar
    await supabase
        .from('players')
        .update({ avatar_url: avatarUrl })
        .eq('global_player_id', playerId)

    revalidatePath('/stats')
    revalidatePath(`/stats/${playerId}`)
    revalidatePath('/') // Revalidate home for any live views
}

'use server'

import { createClient } from '@/lib/supabase'
import { revalidatePath } from 'next/cache'
import { calculatePoints } from '@/lib/logic/scoring'

// Returns up to 2 pending races: [Current, UpNext]
export async function getNextRaces(competitionId: string) {
    const supabase = await createClient()

    // Find next pending races
    const { data, error } = await supabase
        .from('races')
        .select(`
            *,
            race_participants!inner (
                *,
                team:teams(*),
                player:players(*)
            )
        `)
        .eq('competition_id', competitionId)
        .eq('status', 'pending')
        .order('order_index', { ascending: true })
        .limit(100)

    if (error) {
        console.error('Error fetching next races', error)
        return []
    }

    return data || []
}


export async function submitRaceResult(raceId: string, positions: { playerId: string, rank: number }[]) {
    // positions: [{playerId: '...', rank: 1}, ...]
    const supabase = await createClient()

    const totalPlayers = positions.length

    // 1. Update each participant
    for (const pos of positions) {
        const points = calculatePoints(pos.rank, totalPlayers)

        const { error } = await supabase
            .from('race_participants')
            .update({ result_rank: pos.rank, result_points: points })
            .eq('race_id', raceId)
            .eq('player_id', pos.playerId)

        if (error) throw new Error('Failed to update result for player ' + pos.playerId)
    }

    // 2. Mark race as finished
    const { error: rErr } = await supabase
        .from('races')
        .update({ status: 'finished' })
        .eq('id', raceId)

    if (rErr) throw new Error('Failed to close race')

    revalidatePath('/competition/[id]') // Ideally dynamic
    return { success: true }
}

export async function undoLastRace(competitionId: string) {
    const supabase = await createClient()

    // Get last finished race
    const { data: lastRace, error } = await supabase
        .from('races')
        .select('id')
        .eq('competition_id', competitionId)
        .eq('status', 'finished')
        .order('order_index', { ascending: false })
        .limit(1)
        .single()

    if (error || !lastRace) return { success: false, message: 'No race to undo' }

    // Reset participants
    const { error: pErr } = await supabase
        .from('race_participants')
        .update({ result_rank: null, result_points: null })
        .eq('race_id', lastRace.id)

    if (pErr) throw new Error('Failed to reset participants')

    // Reset race status
    const { error: rErr } = await supabase
        .from('races')
        .update({ status: 'pending' })
        .eq('id', lastRace.id)

    if (rErr) throw new Error('Failed to reset race status')

    revalidatePath('/competition/[id]')
    return { success: true }
}

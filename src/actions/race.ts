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


export async function submitRaceResult(raceId: string, positions: { playerId: string, rank: number, extraPoint: boolean, fastestLap?: boolean }[]) {
    // positions: [{playerId: '...', rank: 1, extraPoint: false, fastestLap: true}, ...]
    const supabase = await createClient()

    // 1. Check if race is already finished (Idempotency)
    const { data: race, error: checkError } = await supabase
        .from('races')
        .select('status')
        .eq('id', raceId)
        .single()

    if (checkError) throw new Error('Failed to verify race status')
    if (race?.status === 'finished') {
        throw new Error('Esta carrera ya ha sido confirmada previamente.')
    }

    const totalPlayers = positions.length

    // 2. Update each participant
    for (const pos of positions) {
        let points = calculatePoints(pos.rank, totalPlayers)
        if (pos.fastestLap) {
            points += 3
        }

        const { error } = await supabase
            .from('race_participants')
            .update({
                result_rank: pos.rank,
                result_points: points,
                extra_point: pos.extraPoint
            })
            .eq('race_id', raceId)
            .eq('player_id', pos.playerId)

        if (error) throw new Error('Failed to update result for player ' + pos.playerId)
    }

    // 3. Mark race as finished (Atomic-ish)
    // We use a conditional update to ensure it's still pending when we finish it
    const { data: updateData, error: rErr } = await supabase
        .from('races')
        .update({ status: 'finished' })
        .eq('id', raceId)
        .eq('status', 'pending')
        .select()

    if (rErr) throw new Error('Failed to close race')
    if (!updateData || updateData.length === 0) {
        throw new Error('La carrera ya fue finalizada por otro usuario.')
    }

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
        .update({ result_rank: null, result_points: null, extra_point: false })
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

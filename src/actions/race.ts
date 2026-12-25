'use server'

import { createClient } from '@/lib/supabase'
import { revalidatePath } from 'next/cache'

type RacePosition = { playerId: string, rank: number, extraPoint: boolean, fastestLap?: boolean }

const invalidResultsMessage = 'Race results must match the roster and contain valid ranks and flags'

function validatePositions(positions: RacePosition[]) {
    if (!Array.isArray(positions) || positions.length === 0) {
        throw new Error(invalidResultsMessage)
    }

    const players = new Set<string>()
    const ranks = new Set<number>()
    let fastestLaps = 0

    for (const position of positions) {
        if (!position || typeof position.playerId !== 'string' || position.playerId.length === 0
            || players.has(position.playerId)
            || !Number.isInteger(position.rank) || position.rank < 1 || position.rank > positions.length
            || ranks.has(position.rank) || typeof position.extraPoint !== 'boolean'
            || (position.fastestLap !== undefined && typeof position.fastestLap !== 'boolean')) {
            throw new Error(invalidResultsMessage)
        }

        players.add(position.playerId)
        ranks.add(position.rank)
        if (position.fastestLap && ++fastestLaps > 1) {
            throw new Error(invalidResultsMessage)
        }
    }
}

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


export async function submitRaceResult(raceId: string, positions: RacePosition[]) {
    validatePositions(positions)
    const supabase = await createClient()
    const { data, error } = await supabase.rpc('submit_race_result', {
        p_race_id: raceId,
        p_positions: positions,
    })

    if (error?.code === 'PGR01') throw new Error(invalidResultsMessage)
    if (error?.code === 'PGR02') throw new Error('Race not found')
    if (error?.code === 'PGR03') {
        throw new Error('Esta carrera ya ha sido confirmada previamente.')
    }
    if (error || data !== true) throw new Error('Failed to save race results')

    revalidatePath('/competition/[id]/live', 'page')
    return { success: true }
}

export async function undoLastRace(competitionId: string) {
    const supabase = await createClient()
    const { data, error } = await supabase.rpc('undo_last_race', {
        p_competition_id: competitionId,
    })

    if (!error && data === false) return { success: false, message: 'No race to undo' }
    if (error || data !== true) throw new Error('Failed to undo race result')

    revalidatePath('/competition/[id]/live', 'page')
    return { success: true }
}

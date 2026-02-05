'use server'

import { createClient } from '@/lib/supabase'
import { generateSchedule } from '@/lib/logic/pairing'
import { revalidatePath } from 'next/cache'

// Returns unique team names from previous competitions to allow reuse
export async function getExistingTeams() {
    const supabase = await createClient()

    // We want distinct names. Supabase doesn't support .distinct() easily on select with JS client 
    // without using a stored procedure or .rpc, or just processing locally (if small).
    // For scalability, better use .rpc, but for now we fetch all and distinct in JS.
    const { data } = await supabase
        .from('teams')
        .select('name, color')
        .order('created_at', { ascending: false })

    if (!data) return []

    // De-dupe by name
    const unique = new Map()
    data.forEach(t => {
        if (!unique.has(t.name)) unique.set(t.name, t)
    })

    return Array.from(unique.values())
}

export async function getExistingPlayers() {
    const supabase = await createClient()
    const { data } = await supabase
        .from('global_players')
        .select('name, avatar_url') // Global players don't have 'number' (that's per competition), but we can omit or fetch from latest. 
        // Actually UI expects {name, number, avatar}. 
        // Let's fetch the most recent 'number' for this player from 'players' table?
        // For simplicity/speed, we just return name/avatar and let user pick number.
        // OR we can do a join.
        .order('created_at', { ascending: false })

    if (!data) return []

    // Map to expected format. Number is null as it varies.
    return data.map(p => ({
        name: p.name,
        number: '',
        avatar_url: p.avatar_url
    }))
}

export async function createCompetition(name: string) {
    const supabase = await createClient()
    const { data, error } = await supabase
        .from('competitions')
        .insert({ name, status: 'setup' })
        .select()
        .single()

    if (error) throw new Error(error.message)
    return data
}

export async function addTeam(competitionId: string, name: string, color: string) {
    const supabase = await createClient()
    const { data, error } = await supabase
        .from('teams')
        .insert({ competition_id: competitionId, name, color })
        .select()
        .single()

    if (error) throw new Error(error.message)
    revalidatePath(`/competition/${competitionId}`)
    return data
}

export async function updateTeamColor(teamId: string, color: string) {
    const supabase = await createClient()
    const { data, error } = await supabase
        .from('teams')
        .update({ color })
        .eq('id', teamId)
        .select()
        .single()

    if (error) throw new Error(error.message)
    return data
}

export async function addPlayer(teamId: string, name: string, number: string, avatarUrl?: string) {
    const supabase = await createClient()

    // 1. Ensure Global Player exists (Find or Create)
    // We try to find first
    let globalId = null;

    // Check if exists
    const { data: existingGlobal } = await supabase
        .from('global_players')
        .select('id, avatar_url')
        .eq('name', name)
        .single()

    if (existingGlobal) {
        globalId = existingGlobal.id
        // If we provided a new avatar, update the global one? Or keep existing?
        // User request: "Using the id... to view stats... avatar must appear"
        // Let's update avatar if provided and global is empty, or overwrite?
        // Let's overwrite to keep it fresh if user explicitly uploaded one.
        if (avatarUrl) {
            await supabase.from('global_players').update({ avatar_url: avatarUrl }).eq('id', globalId)
        } else if (existingGlobal.avatar_url && !avatarUrl) {
            // Inherit avatar if we didn't provide one
            avatarUrl = existingGlobal.avatar_url
        }
    } else {
        // Create new
        const { data: newGlobal, error: createError } = await supabase
            .from('global_players')
            .insert({ name, avatar_url: avatarUrl })
            .select()
            .single()

        if (createError) {
            // Handle race condition if created concurrently
            if (createError.code === '23505') { // Unique violation
                const { data: retry } = await supabase.from('global_players').select('id').eq('name', name).single()
                globalId = retry?.id
            } else {
                throw new Error('Error creating global player: ' + createError.message)
            }
        } else {
            globalId = newGlobal.id
        }
    }

    // 2. Create Competition Player linked to Global
    const { data, error } = await supabase
        .from('players')
        .insert({
            team_id: teamId,
            name,
            number,
            avatar_url: avatarUrl,
            global_player_id: globalId
        })
        .select()
        .single()

    if (error) throw new Error(error.message)
    // We don't easily know competition ID here for revalidation without extra query, 
    // but usually this is called in a context where we verify.
    return data
}

export async function startCompetition(competitionId: string) {
    const supabase = await createClient()

    // 1. Fetch Teams & Players
    const { data: teams, error: tErr } = await supabase
        .from('teams')
        .select('id, players(id)')
        .eq('competition_id', competitionId)

    if (tErr || !teams) throw new Error('Failed to fetch teams')

    const numTeams = teams.length
    if (numTeams < 2) throw new Error('Need at least 2 teams')

    // Validate players per team
    const playersCounts = teams.map(t => t.players.length)
    const p0 = playersCounts[0]
    if (p0 === 0) throw new Error('Teams must have players')
    const allSame = playersCounts.every(c => c === p0)
    if (!allSame) throw new Error('All teams must have the same number of players')

    const playersPerTeam = p0

    // 2. Generate Schedule
    const { schedule, type } = generateSchedule(numTeams, playersPerTeam)

    // 3. Insert Races
    // We process sequentially or batch.
    // Races: { competition_id, order_index, status: 'pending' }
    // RaceParticipants: linked to race_id

    // Create race records first
    const racesToInsert = schedule.map((_, idx) => ({
        competition_id: competitionId,
        order_index: idx + 1,
        status: 'pending'
    }))

    const { data: createdRaces, error: rErr } = await supabase
        .from('races')
        .insert(racesToInsert)
        .select('id, order_index')
        .order('order_index')

    if (rErr || !createdRaces) throw new Error('Failed to create races: ' + rErr?.message)

    // 4. Insert Participants
    // Map schedule back to IDs
    // Teams are in order of 'teams' array fetched? 
    // WARNING: 'select' order is not guaranteed unless specified. 
    // We MUST ensure logical consistency.
    // Let's sort teams by creation or ID to ensure consistent index mapping 0..N-1
    teams.sort((a, b) => a.id.localeCompare(b.id))

    // Within each team, sort players
    teams.forEach(t => {
        // @ts-ignore
        t.players.sort((a, b) => a.id.localeCompare(b.id))
    })

    const participantsToInsert: any[] = []

    createdRaces.forEach((race) => {
        const raceLayout = schedule[race.order_index - 1] // schedule is 0-indexed, order is 1-indexed
        // raceLayout is [p_idx_for_team0, p_idx_for_team1, ...]

        raceLayout.forEach((playerIndex, teamIndex) => {
            const team = teams[teamIndex]
            // @ts-ignore
            const player = team.players[playerIndex]

            participantsToInsert.push({
                race_id: race.id,
                team_id: team.id,
                player_id: player.id
            })
        })
    })

    const { error: pErr } = await supabase
        .from('race_participants')
        .insert(participantsToInsert)

    if (pErr) throw new Error('Failed to insert participants: ' + pErr.message)

    // 5. Update Competition Status
    await supabase
        .from('competitions')
        .update({ status: 'active' })
        .eq('id', competitionId)

    revalidatePath(`/competition/${competitionId}`)
    return { success: true, warning: type === 'best-effort' ? 'Imperfect Schedule' : null }
}

'use server'

import { createClient } from '@/lib/supabase'
import { 
    generateSchedule, 
    optimizeScheduleOrder, 
    Schedule, 
    generateMultiDriverSchedule, 
    toUniversalSchedule, 
    UniversalSchedule 
} from '@/lib/logic/pairing'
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

export async function getCompetitionTeams(competitionId: string) {
    const supabase = await createClient()
    const { data: teams, error } = await supabase
        .from('teams')
        .select(`
            id,
            name,
            color,
            players (
                id,
                name,
                number,
                avatar_url
            )
        `)
        .eq('competition_id', competitionId)
        .order('created_at', { ascending: true })

    if (error) {
        console.error('Error fetching competition teams:', error)
        return []
    }

    return (teams || []).map(t => ({
        ...t,
        players: t.players || []
    }))
}

export async function deleteTeam(teamId: string) {
    const supabase = await createClient()
    const { error } = await supabase
        .from('teams')
        .delete()
        .eq('id', teamId)

    if (error) throw new Error(error.message)
    return { success: true }
}

export async function removePlayer(playerId: string) {
    const supabase = await createClient()
    const { error } = await supabase
        .from('players')
        .delete()
        .eq('id', playerId)

    if (error) throw new Error(error.message)
    return { success: true }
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

export async function startCompetition(
    competitionId: string,
    options?: { driversPerTeam?: number; totalRaces?: number }
) {
    const supabase = await createClient()

    // 0. Fetch Competition Config
    const { data: comp, error: cErr } = await supabase
        .from('competitions')
        .select('config')
        .eq('id', competitionId)
        .single()

    if (cErr) throw new Error('Error al obtener la competición: ' + cErr.message)

    const driversPerTeam = options?.driversPerTeam || comp?.config?.drivers_per_team || 1

    // 1. Fetch Teams & Players
    const { data: teams, error: tErr } = await supabase
        .from('teams')
        .select('id, players(id)')
        .eq('competition_id', competitionId)

    if (tErr || !teams) throw new Error('Error al obtener escuderías')

    const numTeams = teams.length
    if (numTeams < 2) throw new Error('Se necesitan al menos 2 escuderías para iniciar el torneo')

    // Validate players per team
    const playersCounts = teams.map(t => t.players.length)
    const p0 = playersCounts[0]
    if (p0 === 0) throw new Error('Todas las escuderías deben tener pilotos')
    const allSame = playersCounts.every(c => c === p0)
    if (!allSame) {
        throw new Error(`Todas las escuderías deben tener el mismo número de pilotos. Actualmente hay escuderías con: ${playersCounts.join(', ')} pilotos.`)
    }

    const playersPerTeam = p0

    if (driversPerTeam > playersPerTeam) {
        throw new Error(`No se pueden alinear ${driversPerTeam} pilotos por escudería si las escuderías solo tienen ${playersPerTeam} pilotos.`)
    }

    const requestedRaces = options?.totalRaces || comp?.config?.total_races || (driversPerTeam === 2 ? 9 : playersPerTeam * playersPerTeam)

    // 2. Generate Schedule
    let universalSchedule: UniversalSchedule
    let scheduleType: 'strict' | 'best-effort' = 'strict'

    if (driversPerTeam > 1) {
        universalSchedule = generateMultiDriverSchedule(
            numTeams,
            playersPerTeam,
            driversPerTeam,
            requestedRaces,
            0
        )
    } else {
        const { schedule, type } = generateSchedule(numTeams, playersPerTeam)
        universalSchedule = toUniversalSchedule(schedule)
        scheduleType = type
    }

    // 3. Insert Races
    const racesToInsert = universalSchedule.map((_, idx) => ({
        competition_id: competitionId,
        order_index: idx + 1,
        status: 'pending'
    }))

    const { data: createdRaces, error: rErr } = await supabase
        .from('races')
        .insert(racesToInsert)
        .select('id, order_index')
        .order('order_index')

    if (rErr || !createdRaces) throw new Error('Error al crear las carreras: ' + rErr?.message)

    // 4. Insert Participants
    teams.sort((a, b) => a.id.localeCompare(b.id))
    teams.forEach(t => {
        // @ts-ignore
        t.players.sort((a, b) => a.id.localeCompare(b.id))
    })

    const participantsToInsert: any[] = []

    createdRaces.forEach((race) => {
        const raceLayout = universalSchedule[race.order_index - 1]
        raceLayout.forEach(({ teamIndex, playerIndex }) => {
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

    if (pErr) {
        if (pErr.message.includes('race_participants_race_id_team_id_key') || pErr.message.includes('unique')) {
            throw new Error('La base de datos tiene activa la restricción de 1 piloto por escudería. Por favor ejecuta la migración 02 en el panel de Supabase.')
        }
        throw new Error('Error al insertar participantes: ' + pErr.message)
    }

    // 5. Update Competition Status and Config
    await supabase
        .from('competitions')
        .update({
            status: 'active',
            config: {
                ...(comp?.config || {}),
                drivers_per_team: driversPerTeam,
                total_races: requestedRaces
            }
        })
        .eq('id', competitionId)

    revalidatePath(`/competition/${competitionId}`)
    return { success: true, warning: scheduleType === 'best-effort' ? 'Imperfect Schedule' : null }
}

export async function reorganizePendingRaces(competitionId: string) {
    const supabase = await createClient()

    // 0. Check Competition Config
    const { data: comp, error: configError } = await supabase
        .from('competitions')
        .select('config')
        .eq('id', competitionId)
        .single()

    if (configError) throw new Error('Failed to fetch competition config')
    const driversPerTeam = comp?.config?.drivers_per_team || 1
    if (driversPerTeam > 1) {
        // Multi-driver races are already generated with optimal periodic stagger (max consecutive <= 2).
        return { success: true }
    }

    // 1. Get all races
    const { data: races, error: rErr } = await supabase
        .from('races')
        .select('*')
        .eq('competition_id', competitionId)
        .order('order_index')

    if (rErr || !races) throw new Error('Failed to fetch races')

    // Check if any race is finished
    if (races.some(r => r.status === 'finished')) {
        throw new Error('No se pueden reorganizar las carreras si ya ha comenzado el torneo.')
    }

    // 2. Get all participants
    const { data: participants, error: pErr } = await supabase
        .from('race_participants')
        .select('race_id, team_id, player_id')
        .in('race_id', races.map(r => r.id))

    if (pErr || !participants) throw new Error('Failed to fetch participants')

    // 3. Get teams to map indices
    const { data: teams, error: tErr } = await supabase
        .from('teams')
        .select('id, players(id)')
        .eq('competition_id', competitionId)
    
    if (tErr || !teams) throw new Error('Failed to fetch teams')
    
    // Sort teams and players exactly as in startCompetition
    teams.sort((a, b) => a.id.localeCompare(b.id))
    teams.forEach(t => {
        // @ts-ignore
        t.players.sort((a, b) => a.id.localeCompare(b.id))
    })

    const numTeams = teams.length
    // @ts-ignore
    const playersPerTeam = teams[0].players.length

    // Map player_id -> index
    const playerIndices = new Map<string, number>()
    const teamIndices = new Map<string, number>()
    teams.forEach((t, tIdx) => {
        teamIndices.set(t.id, tIdx)
        // @ts-ignore
        t.players.forEach((p, pIdx) => {
            playerIndices.set(p.id, pIdx)
        })
    })

    // 4. Construct Schedule
    const schedule: Schedule = races.map(r => {
        const raceParts = participants.filter(p => p.race_id === r.id)
        const currentRace: number[] = new Array(numTeams).fill(-1)
        raceParts.forEach(p => {
            const tIdx = teamIndices.get(p.team_id)!
            const pIdx = playerIndices.get(p.player_id)!
            currentRace[tIdx] = pIdx
        })
        return currentRace
    })

    // 5. Run Optimizer
    const newSchedule = optimizeScheduleOrder(schedule, numTeams, playersPerTeam)

    // 6. Map back to race IDs
    const raceKey = (r: number[]) => r.join(',')
    const raceIdMap = new Map<string, string[]>()
    
    races.forEach((r, idx) => {
        const key = raceKey(schedule[idx])
        if (!raceIdMap.has(key)) raceIdMap.set(key, [])
        raceIdMap.get(key)!.push(r.id)
    })

    const newOrderIds: string[] = []
    newSchedule.forEach(newRace => {
        const key = raceKey(newRace)
        const ids = raceIdMap.get(key)!
        newOrderIds.push(ids.shift()!) 
    })

    // 7. Update order_index in DB
    const promises = newOrderIds.map((id, index) => 
        supabase.from('races').update({ order_index: index + 1 }).eq('id', id)
    )

    const writes = await Promise.all(promises)
    if (writes.some(({ error }) => error)) throw new Error('Failed to reorganize race order')

    revalidatePath(`/competition/${competitionId}`)
    return { success: true }
}

export async function addExtraRound(competitionId: string) {
    const supabase = await createClient()

    // 0. Fetch Competition Config
    const { data: comp } = await supabase
        .from('competitions')
        .select('config')
        .eq('id', competitionId)
        .single()

    const driversPerTeam = comp?.config?.drivers_per_team || 1

    // 1. Fetch Teams & Players
    const { data: teams, error: tErr } = await supabase
        .from('teams')
        .select('id, players(id)')
        .eq('competition_id', competitionId)

    if (tErr || !teams) throw new Error('Failed to fetch teams')

    // Sort to ensure consistency
    teams.sort((a, b) => a.id.localeCompare(b.id))
    teams.forEach(t => {
        // @ts-ignore
        t.players.sort((a, b) => a.id.localeCompare(b.id))
    })

    const numTeams = teams.length
    if (numTeams === 0) throw new Error('No teams found')
    // @ts-ignore
    const playersPerTeam = teams[0].players.length

    // 2. Fetch current max order_index
    const { data: races, error: rErr } = await supabase
        .from('races')
        .select('order_index')
        .eq('competition_id', competitionId)

    if (rErr) throw new Error('Failed to fetch races')
    
    const maxOrderIndex = races.reduce((max, r) => Math.max(max, r.order_index), 0)

    let extraSchedule: UniversalSchedule

    if (driversPerTeam > 1) {
        // In multi-driver mode, 1 extra round is playersPerTeam races (e.g. 3 races)
        // Continuing from maxOrderIndex keeps the staggered rest schedule continuous
        extraSchedule = generateMultiDriverSchedule(
            numTeams,
            playersPerTeam,
            driversPerTeam,
            playersPerTeam,
            maxOrderIndex
        )
    } else {
        // 3. Generate Extra Round (P races)
        const shuffle = (array: number[]) => {
            const arr = [...array];
            for (let i = arr.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [arr[i], arr[j]] = [arr[j], arr[i]];
            }
            return arr;
        }

        const teamPlayerPermutations: number[][] = []
        for (let t = 0; t < numTeams; t++) {
            const arr = Array.from({ length: playersPerTeam }, (_, i) => i)
            teamPlayerPermutations.push(shuffle(arr))
        }

        extraSchedule = Array.from({ length: playersPerTeam }, (_, raceIdx) => {
            return Array.from({ length: numTeams }, (_, t) => ({
                teamIndex: t,
                playerIndex: teamPlayerPermutations[t][raceIdx]
            }))
        })
    }

    // 4. Create Race Records
    const racesToInsert = extraSchedule.map((_, i) => ({
        competition_id: competitionId,
        order_index: maxOrderIndex + 1 + i,
        status: 'pending'
    }))

    const { data: createdRaces, error: crErr } = await supabase
        .from('races')
        .insert(racesToInsert)
        .select('id, order_index')
        .order('order_index')

    if (crErr || !createdRaces) throw new Error('Failed to create extra races: ' + crErr?.message)

    // 5. Create Participants
    const participantsToInsert: any[] = []
    
    createdRaces.forEach((race, raceIdx) => {
        const layout = extraSchedule[raceIdx]
        layout.forEach(({ teamIndex, playerIndex }) => {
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

    // Ensure competition is marked as active in case it was finished
    await supabase.from('competitions').update({ status: 'active' }).eq('id', competitionId)

    revalidatePath(`/competition/${competitionId}`)
    return { success: true }
}

export async function moveRaceOrder(competitionId: string, raceId: string, direction: 'up' | 'down') {
    const supabase = await createClient()

    // 1. Fetch all pending races ordered by order_index
    const { data: races, error } = await supabase
        .from('races')
        .select('id, order_index')
        .eq('competition_id', competitionId)
        .eq('status', 'pending')
        .order('order_index')

    if (error || !races) throw new Error('Failed to fetch races')

    const index = races.findIndex(r => r.id === raceId)
    if (index === -1) return { success: false, error: 'Race not found or already finished' }

    // 2. Determine swap target
    const targetIndex = direction === 'up' ? index - 1 : index + 1
    if (targetIndex < 0 || targetIndex >= races.length) {
        return { success: false, error: 'Cannot move further in that direction' }
    }

    // 3. Swap order_index
    const currentRace = races[index]
    const targetRace = races[targetIndex]

    const currentOrder = currentRace.order_index
    const targetOrder = targetRace.order_index

    const writes = await Promise.all([
        supabase.from('races').update({ order_index: targetOrder }).eq('id', currentRace.id),
        supabase.from('races').update({ order_index: currentOrder }).eq('id', targetRace.id)
    ])
    if (writes.some(({ error }) => error)) throw new Error('Failed to move race in the queue')

    revalidatePath(`/competition/${competitionId}`)
    return { success: true }
}

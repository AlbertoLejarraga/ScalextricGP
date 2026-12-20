export type Json =
    | string
    | number
    | boolean
    | null
    | { [key: string]: Json | undefined }
    | Json[]

export interface Competition {
    id: string
    created_at: string
    name: string
    status: 'setup' | 'active' | 'finished'
    config: CompetitionConfig
}

export interface CompetitionConfig {
    points_structure?: number[] // e.g. [1, 2, 3, 4] for 4 players
    // Add other config here
}

export interface Team {
    id: string
    competition_id: string
    name: string
    color: string
    slug: string
    created_at: string
}

export interface Player {
    id: string
    team_id: string
    name: string
    number: string
    avatar_url?: string
    global_player_id?: string // Linked global profile
    created_at: string
}

export interface Race {
    id: string
    competition_id: string
    order_index: number
    status: 'pending' | 'finished'
    created_at: string
}

export interface RaceParticipant {
    id: string
    race_id: string
    player_id: string
    team_id: string
    lane?: number
    result_rank?: number | null // 1st, 2nd, etc.
    result_points?: number | null
    extra_point?: boolean
}

// Composite types for UI
export interface RaceWithParticipants extends Race {
    participants: (RaceParticipant & { player: Player; team: Team })[]
}

export interface TeamStats {
    team_id: string
    team_name: string
    team_color: string
    total_points: number
    average_points: number
    wins: number         // 1st places
    seconds: number      // 2nd places
    thirds: number       // 3rd places
    fourths: number      // 4th places
    rank: number         // 1, 2, 3...
}

export interface PlayerStats {
    player_id: string
    player_name: string
    player_number: string
    team_id: string
    races_played: number
    total_points: number
    average_points: number
    best_rank: number | null
    wins?: number
    avatar_url?: string
    current_streak?: number
}

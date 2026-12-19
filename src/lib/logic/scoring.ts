import type { RaceParticipant, Team, TeamStats, PlayerStats, Race } from "@/types/database";

/**
 * Calculates points for a given rank in a race of N players.
 * Rule: 
 * Last place = 1 point
 * ...
 * 1st place = N points
 */
export function calculatePoints(rank: number, totalPlayers: number): number {
    if (rank < 1 || rank > totalPlayers) {
        // Should not happen in standard flow
        return 0;
    }
    // rank 1 -> N
    // rank 2 -> N-1
    // rank N -> 1
    // Formula: (N + 1) - rank
    return (totalPlayers + 1) - rank;
}

/**
 * Recalculates the full team standings from raw race results.
 * This ensures "Rankings should always be recalculated... never stored".
 */
export function calculateTeamStandings(
    teams: Team[],
    allParticipants: RaceParticipant[]
): TeamStats[] {
    const statsMap = new Map<string, TeamStats>();

    // Initialize
    teams.forEach(team => {
        statsMap.set(team.id, {
            team_id: team.id,
            team_name: team.name,
            team_color: team.color,
            total_points: 0,
            wins: 0,
            seconds: 0,
            thirds: 0,
            fourths: 0,
            rank: 0
        });
    });

    // Aggregate
    for (const part of allParticipants) {
        if (!part.result_rank || !part.result_points) continue;

        const stat = statsMap.get(part.team_id);
        if (stat) {
            stat.total_points += part.result_points;
            if (part.extra_point) stat.total_points += 1;
            if (part.result_rank === 1) stat.wins++;
            if (part.result_rank === 2) stat.seconds++;
            if (part.result_rank === 3) stat.thirds++;
            if (part.result_rank === 4) stat.fourths++;
        }
    }

    // Sort
    const sortedStats = Array.from(statsMap.values()).sort((a, b) => {
        // 1. Total Points
        if (b.total_points !== a.total_points) return b.total_points - a.total_points;
        // 2. Wins
        if (b.wins !== a.wins) return b.wins - a.wins;
        // 3. Seconds
        if (b.seconds !== a.seconds) return b.seconds - a.seconds;
        // 4. Thirds
        if (b.thirds !== a.thirds) return b.thirds - a.thirds;
        // 5. Fourths
        return b.fourths - a.fourths;
    });

    // Assign Rank
    sortedStats.forEach((stat, index) => {
        stat.rank = index + 1;
    });

    return sortedStats;
}

export function calculatePlayerStandings(
    allParticipants: (RaceParticipant & { player: { id: string, name: string, number: string, avatar_url?: string } })[],
    races?: Race[]
): PlayerStats[] {
    const statsMap = new Map<string, PlayerStats>();

    for (const part of allParticipants) {
        if (!part.player) continue;

        let stat = statsMap.get(part.player_id);
        if (!stat) {
            stat = {
                player_id: part.player.id,
                player_name: part.player.name,
                player_number: part.player.number,
                team_id: part.team_id,
                races_played: 0,
                total_points: 0,
                average_points: 0,
                best_rank: null,
                wins: 0, // Add wins for sorting if needed
                avatar_url: part.player.avatar_url
            } as any; // Using explicit type casting if PlayerStats definition is missing some fields
            statsMap.set(part.player_id, stat!);
        }

        if (part.result_rank && part.result_points !== null && part.result_points !== undefined) {
            stat!.races_played++;
            stat!.total_points += part.result_points;
            if (part.extra_point) stat!.total_points += 1;

            // Best Rank (lower is better, ignoring null/0)
            if (part.result_rank > 0) {
                if (stat!.best_rank === null || part.result_rank < stat!.best_rank) {
                    stat!.best_rank = part.result_rank;
                }
                if (part.result_rank === 1) (stat as any).wins++;
            }
        }
    }

    // Streak logic if races are provided
    if (races) {
        const finishedRaces = races
            .filter(r => r.status === 'finished')
            .sort((a, b) => a.order_index - b.order_index);

        for (const stat of statsMap.values()) {
            let currentStreak = 0;
            let maxStreak = 0;

            for (const race of finishedRaces) {
                const p = allParticipants.find(ap => ap.race_id === race.id && ap.player_id === stat.player_id);
                if (p && p.result_rank === 1) {
                    currentStreak++;
                } else if (p) {
                    currentStreak = 0;
                }
                // if not in race, we don't break streak? usually streaks are for consecutive races played
                // but here it's about wins in the competition, so if they don't play a race it doesn't break it
                // but let's stick to "consecutive finishes in 1st place among races they participated in"
                // OR "consecutive wins in the overall race sequence"
                // User said "3 victorias seguidas", usually means consecutive races where they won.
                if (currentStreak > maxStreak) maxStreak = currentStreak;
            }
            (stat as any).current_streak = currentStreak;
        }
    }

    // Calc Averages
    for (const stat of statsMap.values()) {
        stat.average_points = stat.races_played > 0 ? stat.total_points / stat.races_played : 0;
    }

    // Sort
    return Array.from(statsMap.values()).sort((a: any, b: any) => {
        if (b.total_points !== a.total_points) return b.total_points - a.total_points;
        return b.wins - a.wins;
    });
}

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

function hasScoredResult(
    part: RaceParticipant
): part is RaceParticipant & { result_rank: number; result_points: number } {
    return part.result_rank != null && Number.isInteger(part.result_rank) && part.result_rank > 0
        && part.result_points != null;
}

type TeamStandingScore = Pick<TeamStats, 'total_points' | 'wins' | 'seconds' | 'thirds' | 'fourths'>;
type PlayerStandingScore = Pick<PlayerStats, 'total_points' | 'wins'>;

export function compareTeamStandings(a: TeamStandingScore, b: TeamStandingScore): number {
    if (b.total_points !== a.total_points) return b.total_points - a.total_points;
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (b.seconds !== a.seconds) return b.seconds - a.seconds;
    if (b.thirds !== a.thirds) return b.thirds - a.thirds;
    return b.fourths - a.fourths;
}

export function comparePlayerStandings(a: PlayerStandingScore, b: PlayerStandingScore): number {
    if (b.total_points !== a.total_points) return b.total_points - a.total_points;
    return (b.wins ?? 0) - (a.wins ?? 0);
}

/**
 * Recalculates the full team standings from raw race results.
 * This ensures "Rankings should always be recalculated... never stored".
 */
export function calculateTeamStandings(
    teams: Team[],
    allParticipants: RaceParticipant[]
): TeamStats[] {
    const statsMap = new Map<string, { stat: TeamStats; scoredRaceIds: Set<string> }>();

    // Initialize
    teams.forEach(team => {
        statsMap.set(team.id, {
            stat: {
                team_id: team.id,
                team_name: team.name,
                team_color: team.color,
                total_points: 0,
                average_points: 0,
                wins: 0,
                seconds: 0,
                thirds: 0,
                fourths: 0,
                rank: 0
            },
            scoredRaceIds: new Set<string>()
        });
    });

    // Aggregate
    for (const part of allParticipants) {
        if (!hasScoredResult(part)) continue;

        const teamStats = statsMap.get(part.team_id);
        if (!teamStats) continue;

        const { stat, scoredRaceIds } = teamStats;
        scoredRaceIds.add(part.race_id);
        stat.total_points += part.result_points;
        if (part.extra_point) stat.total_points += 1;
        if (part.result_rank === 1) stat.wins++;
        if (part.result_rank === 2) stat.seconds++;
        if (part.result_rank === 3) stat.thirds++;
        if (part.result_rank === 4) stat.fourths++;
    }

    // Sort
    const sortedStats = Array.from(statsMap.values(), ({ stat, scoredRaceIds }) => {
        stat.average_points = scoredRaceIds.size > 0 ? stat.total_points / scoredRaceIds.size : 0;
        return stat;
    }).sort(compareTeamStandings);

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
    const statsMap = new Map<string, PlayerStats & { wins: number }>();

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
                wins: 0,
                avatar_url: part.player.avatar_url
            };
            statsMap.set(part.player_id, stat);
        }

        if (!hasScoredResult(part)) continue;

        stat.races_played++;
        stat.total_points += part.result_points;
        if (part.extra_point) stat.total_points += 1;

        if (stat.best_rank === null || part.result_rank < stat.best_rank) {
            stat.best_rank = part.result_rank;
        }
        if (part.result_rank === 1) stat.wins++;
    }

    // Streak logic if races are provided
    if (races) {
        const finishedRaces = races
            .filter(r => r.status === 'finished')
            .sort((a, b) => a.order_index - b.order_index);

        for (const stat of statsMap.values()) {
            let currentStreak = 0;

            for (const race of finishedRaces) {
                const p = allParticipants.find(ap => ap.race_id === race.id && ap.player_id === stat.player_id);
                if (!p || !hasScoredResult(p)) continue;
                currentStreak = p.result_rank === 1 ? currentStreak + 1 : 0;
            }
            stat.current_streak = currentStreak;
        }
    }

    // Calc Averages
    for (const stat of statsMap.values()) {
        stat.average_points = stat.races_played > 0 ? stat.total_points / stat.races_played : 0;
    }

    // Sort
    return Array.from(statsMap.values()).sort(comparePlayerStandings);
}

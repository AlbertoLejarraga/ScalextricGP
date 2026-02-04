
/**
 * Core Pairing Logic
 * 
 * Generates a schedule of races for N teams of P players.
 * Constraints:
 * 1. Each race has exactly 1 player from each team.
 * 2. Total races = P^2.
 * 3. Each player plays exactly P races.
 * 4. (Goal) Every player from Team A meets every player from Team B exactly once.
 * 
 * If (4) is impossible (e.g., 4 teams of 6 players), we fall back to a "Best Effort" schedule:
 * - Maintains (1), (2), (3).
 * - Minimizes repeated match-ups.
 */

export type RaceNum = number;
export type TeamIndex = number;
export type PlayerIndex = number;

// A race is a list of player indices, one per team.
// e.g. [0, 2, 1, 0] means Team 0 sends P0, Team 1 sends P2, Team 2 sends P1, Team 3 sends P0.
export type Race = PlayerIndex[];

export type Schedule = Race[];

// Calculate collision count for a set of players
function calculateCollisions(
    currentRace: PlayerIndex[],
    met: Int8Array,
    numTeams: number,
    playersPerTeam: number
): number {
    let collisions = 0;
    for (let t1 = 0; t1 < numTeams; t1++) {
        for (let t2 = t1 + 1; t2 < numTeams; t2++) {
            const p1 = currentRace[t1];
            const p2 = currentRace[t2];
            // idx in flat array
            const idx = (t1 * numTeams + t2) * (playersPerTeam * playersPerTeam) + (p1 * playersPerTeam + p2);
            collisions += met[idx];
        }
    }
    return collisions;
}

// Update the 'met' matrix
function updateMet(
    currentRace: PlayerIndex[],
    met: Int8Array,
    numTeams: number,
    playersPerTeam: number,
    valueToAdd: number
) {
    for (let t1 = 0; t1 < numTeams; t1++) {
        for (let t2 = t1 + 1; t2 < numTeams; t2++) {
            const p1 = currentRace[t1];
            const p2 = currentRace[t2];
            const idx = (t1 * numTeams + t2) * (playersPerTeam * playersPerTeam) + (p1 * playersPerTeam + p2);
            met[idx] += valueToAdd;
            // Symmetry not strictly needed if we always query t1 < t2, but good for safety
            const idxSym = (t2 * numTeams + t1) * (playersPerTeam * playersPerTeam) + (p2 * playersPerTeam + p1);
            met[idxSym] += valueToAdd;
        }
    }
}

/**
 * STRICT SOLVER (Backtracking)
 * Returns null if no perfect schedule exists.
 */
function solveStrict(numTeams: number, playersPerTeam: number): Schedule | null {
    const totalRaces = playersPerTeam * playersPerTeam;
    const schedule: Schedule = [];
    const met = new Int8Array(numTeams * numTeams * playersPerTeam * playersPerTeam);
    const playedCount = new Int8Array(numTeams * playersPerTeam);

    // Optimization: Fix Team 0's schedule to 0..0, 1..1, etc? 
    // No, standard T0 rotation: Race r -> T0 sends floor(r/P).
    // This simplifies the search space massively.
    // For r=0..P-1, T0 sends 0.
    // For r=P..2P-1, T0 sends 1.

    function backtrack(raceIdx: number): boolean {
        if (raceIdx === totalRaces) return true;

        const currentRace = new Array(numTeams).fill(-1);

        // Fix Team 0
        const t0Player = Math.floor(raceIdx / playersPerTeam);
        currentRace[0] = t0Player;
        playedCount[0 * playersPerTeam + t0Player]++;

        if (solveTeam(raceIdx, 1, currentRace)) return true;

        // Backtrack
        playedCount[0 * playersPerTeam + t0Player]--;
        return false;
    }

    function solveTeam(raceIdx: number, teamIdx: number, currentRace: number[]): boolean {
        if (teamIdx === numTeams) {
            // Check implicit safety? calculateCollisions should be 0 by construction
            // Commit
            updateMet(currentRace, met, numTeams, playersPerTeam, 1);
            schedule.push([...currentRace]);

            if (backtrack(raceIdx + 1)) return true;

            // Rollback
            schedule.pop();
            updateMet(currentRace, met, numTeams, playersPerTeam, -1);
            return false;
        }

        // Try players for this team
        // Deterministic order 0..P-1
        // Optimization: Try to use players who have played LEAST?
        // In strict mode, we know exact pattern of playedCount isn't helpful, only < P matters.
        // Actually, just iterating 0..P-1 is fine.
        for (let p = 0; p < playersPerTeam; p++) {
            if (playedCount[teamIdx * playersPerTeam + p] >= playersPerTeam) continue;

            // Check constraint with ALREADY PICKED teams
            let compatible = true;
            for (let tPrev = 0; tPrev < teamIdx; tPrev++) {
                const pPrev = currentRace[tPrev];
                // Check if (tPrev, teamIdx) pair (pPrev, p) has met
                // const idx = (tPrev * numTeams + teamIdx) ... 
                // We access the flat array directly for speed
                const idx = (tPrev * numTeams + teamIdx) * (playersPerTeam * playersPerTeam) + (pPrev * playersPerTeam + p);
                if (met[idx] > 0) {
                    compatible = false;
                    break;
                }
            }

            if (compatible) {
                currentRace[teamIdx] = p;
                playedCount[teamIdx * playersPerTeam + p]++;

                if (solveTeam(raceIdx, teamIdx + 1, currentRace)) return true;

                playedCount[teamIdx * playersPerTeam + p]--;
                currentRace[teamIdx] = -1;
            }
        }

        return false;
    }

    if (backtrack(0)) return schedule;
    return null;
}

/**
 * BEST EFFORT SOLVER (Greedy / Randomized Hill Climb)
 * Used when strict is impossible.
 * 
 * Strategy:
 * 1. Maintain 'playedCount' hard constraint (<= P).
 * 2. For each race, greedy pick players that minimize global 'met' cost.
 * 3. If stuck (cannot fill race due to playedCount), swap or backtrack?
 * 
 * Simple Greedy approach:
 * Iterate races 0..Total-1
 * For each race, try to construct a race that adds Minimal cost to 'met'.
 * We can reuse the backtracking structure but instead of 'return false' on collision, 
 * we accept it if it's the best option.
 * 
 * Note: Pure greedy might paint us into a corner where someone CANNOT play cause they reached P limits.
 * But since we just need "valid composition", and we dictate "P races per player",
 * simple filling usually works if we balance playedCounts.
 */
function solveBestEffort(numTeams: number, playersPerTeam: number): Schedule {
    // Retry wrapper
    let bestSchedule: Schedule = [];
    let minCollisions = Infinity;

    // Try a few seeds/attempts if random
    // But requirement is "Deterministic".
    // So we use a purely deterministic greedy with lookahead or simple heuristic.

    // We will use a randomized-like approach but seeded? OR just simple greedy.
    // Let's try simple greedy with specific sorting.

    const totalRaces = playersPerTeam * playersPerTeam;
    const schedule: Schedule = [];
    const met = new Int8Array(numTeams * numTeams * playersPerTeam * playersPerTeam);
    const playedCount = new Int8Array(numTeams * playersPerTeam);

    // Preset T0 as usual -> Simple regular structure helps balance.
    // T0: 0..P-1 repeated P times? 
    // Or 0 repeated P times, then 1...
    // Let's stick to T0 = floor(r/P) it ensures T0 players play exactly P times.

    for (let r = 0; r < totalRaces; r++) {
        const currentRace: number[] = new Array(numTeams).fill(-1);

        // Fix T0
        const t0p = Math.floor(r / playersPerTeam);
        currentRace[0] = t0p;
        playedCount[0 * playersPerTeam + t0p]++;

        // For other teams
        for (let t = 1; t < numTeams; t++) {
            // Find player p in Team t that:
            // 1. Has playedCount < P
            // 2. Minimizes strict collisions with currently picked players (0..t-1)

            let bestP = -1;
            let bestCost = Infinity;

            // Candidates
            const candidates: number[] = [];
            for (let p = 0; p < playersPerTeam; p++) {
                if (playedCount[t * playersPerTeam + p] < playersPerTeam) {
                    candidates.push(p);
                }
            }

            // Should verify candidates is not empty. It shouldn't be for valid math (P*P races).

            for (const p of candidates) {
                // Calculate cost of adding this player to current partial race
                let cost = 0;
                for (let tPrev = 0; tPrev < t; tPrev++) {
                    const pPrev = currentRace[tPrev];
                    const idx = (tPrev * numTeams + t) * (playersPerTeam * playersPerTeam) + (pPrev * playersPerTeam + p);
                    cost += met[idx];
                }

                if (cost < bestCost) {
                    bestCost = cost;
                    bestP = p;
                }
            }

            // Fallback if something weird
            if (bestP === -1 && candidates.length > 0) bestP = candidates[0];

            currentRace[t] = bestP;
            playedCount[t * playersPerTeam + bestP]++;
        }

        // Commit race
        updateMet(currentRace, met, numTeams, playersPerTeam, 1);
        schedule.push(currentRace);
    }

    return schedule;
}

/**
 * OPTIMIZER: Max Rest Heuristic
 * Reorders the schedule to maximize rest time between races for all players.
 */
function optimizeScheduleOrder(schedule: Schedule, numTeams: number, playersPerTeam: number): Schedule {
    if (schedule.length === 0) return [];

    const orderedSchedule: Schedule = [];
    const remaining = [...schedule]; // Copy to mutate
    const lastRacedAt = new Int32Array(numTeams * playersPerTeam).fill(-1); // -1 means never played

    // Helper: Calculate "Cost" of running a race next.
    // Cost = Recency of players. We want to MINIMIZE recency (Maximize time since last played).
    // Or simpler: Score = Sum(CurrentIndex - LastRacedAt). Maximize Score.
    // If LastRacedAt is -1, treat as huge number (very rested).

    // Actually, critical constraint is "Consecutive".
    // Cost function:
    // If any player just played (currentIndex - last = 1), Cost = Infinity (penalty).
    // Otherwise, prefer players who haven't played in a while.

    let raceIndex = 0;

    // Pick first race: Arbitrary or one with "simplest" players? 
    // Usually just pick one available.
    while (remaining.length > 0) {
        let bestRaceIdx = -1;
        let bestScore = -Infinity;

        for (let i = 0; i < remaining.length; i++) {
            const race = remaining[i];
            let minRest = Infinity;
            let totalRest = 0;

            for (let t = 0; t < numTeams; t++) {
                const p = race[t];
                const globalPIdx = t * playersPerTeam + p;
                const last = lastRacedAt[globalPIdx];

                let dist = (last === -1) ? 1000 : (raceIndex - last);
                if (dist < minRest) minRest = dist;
                totalRest += dist;
            }

            // Heuristic matches user request: "Gradual".
            // Avoid rest=1 (consecutive).
            // Preference: Maximize MinRest first, then TotalRest.

            // Score formula:
            // 1. Penalty for consecutive: if minRest == 1, score -= 100000.
            // 2. Bonus for long rest: score += minRest * 100 + totalRest.

            let score = (minRest * 1000) + totalRest;
            if (minRest === 1) score -= 1000000;

            if (score > bestScore) {
                bestScore = score;
                bestRaceIdx = i;
            }
        }

        // Apply best race
        if (bestRaceIdx === -1) {
            // Should not happen if list not empty, but fallback
            bestRaceIdx = 0;
        }

        const chosenRace = remaining[bestRaceIdx];

        // Update state
        for (let t = 0; t < numTeams; t++) {
            const p = chosenRace[t];
            const globalPIdx = t * playersPerTeam + p;
            lastRacedAt[globalPIdx] = raceIndex;
        }

        orderedSchedule.push(chosenRace);
        remaining.splice(bestRaceIdx, 1);
        raceIndex++;
    }

    return orderedSchedule;
}

export function generateSchedule(numTeams: number, playersPerTeam: number): { schedule: Schedule, type: 'strict' | 'best-effort' } {
    let rawResult: { schedule: Schedule, type: 'strict' | 'best-effort' };

    // 1. Try Strict
    const strictSchedule = solveStrict(numTeams, playersPerTeam);
    if (strictSchedule) {
        rawResult = { schedule: strictSchedule, type: 'strict' };
    } else {
        // 2. Fallback
        console.warn(`Perfect schedule impossible for N=${numTeams}, P=${playersPerTeam}. Using Best Effort.`);
        rawResult = { schedule: solveBestEffort(numTeams, playersPerTeam), type: 'best-effort' };
    }

    // 3. Optimize Order (Max Rest)
    const optimizedSchedule = optimizeScheduleOrder(rawResult.schedule, numTeams, playersPerTeam);

    return { schedule: optimizedSchedule, type: rawResult.type };
}

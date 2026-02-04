
/**
 * Scalextric Pairing Algorithm - Verification Script
 * 
 * Problem:
 * N teams, P players per team.
 * Construct P rounds of races? No, just P*P races total?
 * Actually total races matching constraints:
 * Each player plays P races.
 * Total players = N * P.
 * Total spots = (N * P) * P.
 * Spots per race = N.
 * Total races = (N * P * P) / N = P^2.
 * 
 * Constraint:
 * For every pair of teams (T_a, T_b), every player in T_a must play every player in T_b exactly once.
 * 
 * We use a backtracking solver to find a valid schedule.
 * Since reliability is key and size is small, pre-solving or fast backtracking is preferred over complex constructivist math that might fail for P=6.
 */

type Player = { team: number; index: number; id: string };
type Race = number[]; // Indices of players from Team 0, Team 1, ... Team N-1

export function solveSchedule(numTeams: number, playersPerTeam: number): Race[] | null {
  const totalRaces = playersPerTeam * playersPerTeam;
  // We need to assign for each race, for each team, which player plays.
  // race[r][t] = playerIndex
  
  // Constraint tracking:
  // For each pair of teams (t1, t2), have players (p1, p2) met?
  // met[t1][t2][p1][p2] = boolean
  
  // Also, each player must play exactly P times.
  // playedCount[t][p] = count
  
  const schedule: number[][] = [];
  const met = new Int8Array(numTeams * numTeams * playersPerTeam * playersPerTeam);
  const playedCount = new Int8Array(numTeams * playersPerTeam);

  function getMet(t1: number, t2: number, p1: number, p2: number) {
    return met[(t1 * numTeams + t2) * (playersPerTeam * playersPerTeam) + (p1 * playersPerTeam + p2)];
  }

  function setMet(t1: number, t2: number, p1: number, p2: number, val: number) {
    const idx = (t1 * numTeams + t2) * (playersPerTeam * playersPerTeam) + (p1 * playersPerTeam + p2);
    met[idx] = val;
    // Symmetry
    const idxSym = (t2 * numTeams + t1) * (playersPerTeam * playersPerTeam) + (p2 * playersPerTeam + p1);
    met[idxSym] = val;
  }

  function solve(raceIdx: number): boolean {
    if (raceIdx === totalRaces) {
      return true;
    }

    // Heuristic: Fill strictly race by race?
    // Optimization: We can enforce that Team 0 always plays in order:
    // 0,0,0... (P times), 1,1,1... (P times)? 
    // No, Team 0 Player 0 plays P times.
    // Let's just fix Team 0's schedule to be 0,1,2..P-1, 0,1,2..P-1, ... (P times total repetition)
    // Or 0..0, 1..1.
    // Let's try to fix Team 0 selection for current race:
    // Race r. Team 0 player = Math.floor(r / playersPerTeam).
    // This effectively sets Team 0 schedule fixed.
    
    // CURRENT RACE CONSTRUCTION
    const currentRace = new Array(numTeams).fill(-1);
    
    // Fix Team 0
    const t0Player = Math.floor(raceIdx / playersPerTeam);
    currentRace[0] = t0Player;
    playedCount[0 * playersPerTeam + t0Player]++;

    if (backtrackTeam(raceIdx, 1, currentRace)) return true;

    // Backtrack cleanup (though strictly we don't need to clean playedCount for T0 if we fail, cause T0 is fixed by formula)
    playedCount[0 * playersPerTeam + t0Player]--;
    return false;
  }

  function backtrackTeam(raceIdx: number, teamIdx: number, currentRace: number[]): boolean {
    if (teamIdx === numTeams) {
      // Race complete. Commit constraints.
      // Update 'met' for all pairs in this race
      for (let i = 0; i < numTeams; i++) {
        for (let j = i + 1; j < numTeams; j++) {
           setMet(i, j, currentRace[i], currentRace[j], 1);
        }
      }
      schedule.push([...currentRace]);
      
      if (solve(raceIdx + 1)) return true;

      // Backtrack
      schedule.pop();
       for (let i = 0; i < numTeams; i++) {
        for (let j = i + 1; j < numTeams; j++) {
           setMet(i, j, currentRace[i], currentRace[j], 0);
        }
      }
      return false;
    }

    // Try to pick a player for 'teamIdx'
    // Candidates are those with playedCount < P
    // AND who haven't met any of the already picked players in 'currentRace' (teams 0 to teamIdx-1)
    
    // Randomize or iterate order to avoid stuck loops?
    // Deterministic: iterate 0..P-1
    for (let p = 0; p < playersPerTeam; p++) {
      if (playedCount[teamIdx * playersPerTeam + p] >= playersPerTeam) continue;

      // Check collision with already picked teams in this race
      let compatible = true;
      for (let prevT = 0; prevT < teamIdx; prevT++) {
        const prevP = currentRace[prevT];
        if (getMet(prevT, teamIdx, prevP, p) === 1) {
          compatible = false;
          break;
        }
      }

      if (compatible) {
        currentRace[teamIdx] = p;
        playedCount[teamIdx * playersPerTeam + p]++;
        
        if (backtrackTeam(raceIdx, teamIdx + 1, currentRace)) return true;
        
        playedCount[teamIdx * playersPerTeam + p]--;
        currentRace[teamIdx] = -1;
      }
    }

    return false;
  }
  
  // Start solver
  const start = performance.now();
  if (solve(0)) {
      console.log(`Solved for N=${numTeams}, P=${playersPerTeam} in ${(performance.now() - start).toFixed(2)}ms`);
      return schedule;
  } else {
      console.error(`Failed to solve for N=${numTeams}, P=${playersPerTeam}`);
      return null;
  }
}

// Test runner if executed directly
// We'll test N=4, P=4 and N=4, P=6
if (require.main === module) {
    console.log("Testing Solver...");
    console.log("Schedule 4x4:", solveSchedule(4, 4));
    console.log("Schedule 4x6:", solveSchedule(4, 6)); // The tricky one
}

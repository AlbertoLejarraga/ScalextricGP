import { generateSchedule } from './src/lib/logic/pairing';

const numTeams = 5;
const playersPerTeam = 4;
let { schedule } = generateSchedule(numTeams, playersPerTeam);
schedule.sort((a, b) => {
    for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) return a[i] - b[i];
    }
    return 0;
});

function optimize(schedule: any[]) {
    const orderedSchedule: any[] = [];
    const remaining = [...schedule];
    const lastRacedAt = new Int32Array(numTeams * playersPerTeam).fill(-1);
    const racesPlayed = new Int32Array(numTeams * playersPerTeam).fill(0);
    const consecutiveCount = new Int32Array(numTeams * playersPerTeam).fill(0);

    let raceIndex = 0;

    while (remaining.length > 0) {
        let bestRaceIdx = -1;
        let bestCost = Infinity;
        const idealRaces = (raceIndex + 1) / playersPerTeam;

        for (let i = 0; i < remaining.length; i++) {
            const race = remaining[i];
            let cost = 0;
            let minRest = Infinity;

            for (let t = 0; t < numTeams; t++) {
                const p = race[t];
                const globalPIdx = t * playersPerTeam + p;
                const last = lastRacedAt[globalPIdx];
                const played = racesPlayed[globalPIdx];
                const cons = consecutiveCount[globalPIdx];

                let dist = (last === -1) ? (playersPerTeam * 2) : (raceIndex - last);
                if (dist < minRest) minRest = dist;

                // Rest penalty: heavily penalize short rests
                cost += 1000 / dist;

                // Penalize deviation from ideal progress.
                cost += Math.pow((played + 1) - idealRaces, 2) * 10000;

                // HUGE PENALTY if this player is about to run their 3rd consecutive race!
                if (dist === 1) {
                    if (cons >= 2) {
                        cost += 50000000; // Unacceptable to run 3 in a row
                    } else if (cons >= 1) {
                        cost += 1000000; // Very bad to run 2 in a row
                    }
                }
            }

            if (cost < bestCost) {
                bestCost = cost;
                bestRaceIdx = i;
            }
        }

        const chosenRace = remaining[bestRaceIdx];

        for (let t = 0; t < numTeams; t++) {
            const p = chosenRace[t];
            const globalPIdx = t * playersPerTeam + p;
            const last = lastRacedAt[globalPIdx];
            
            if (raceIndex - last === 1) {
                consecutiveCount[globalPIdx]++;
            } else {
                consecutiveCount[globalPIdx] = 1;
            }

            lastRacedAt[globalPIdx] = raceIndex;
            racesPlayed[globalPIdx]++;
        }

        orderedSchedule.push(chosenRace);
        remaining.splice(bestRaceIdx, 1);
        raceIndex++;
    }
    return orderedSchedule;
}

const opt = optimize(schedule);
const maxConsecutive = new Int32Array(numTeams * playersPerTeam).fill(0);
let currentConsecutive = new Int32Array(numTeams * playersPerTeam).fill(0);

for (let i = 0; i < opt.length; i++) {
    const race = opt[i];
    for (let t = 0; t < numTeams; t++) {
        const p = race[t];
        const globalPIdx = t * playersPerTeam + p;
        
        if (i > 0 && opt[i-1][t] === p) {
            currentConsecutive[globalPIdx]++;
            if (currentConsecutive[globalPIdx] > maxConsecutive[globalPIdx]) {
                maxConsecutive[globalPIdx] = currentConsecutive[globalPIdx];
            }
        } else {
            currentConsecutive[globalPIdx] = 0;
        }
    }
}

for (let i = 0; i < maxConsecutive.length; i++) {
    if (maxConsecutive[i] > 0) {
        console.log(`Player ${i} max consecutive: ${maxConsecutive[i] + 1}`);
    }
}

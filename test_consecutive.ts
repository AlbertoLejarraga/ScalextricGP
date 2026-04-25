import { generateSchedule } from './src/lib/logic/pairing';

const numTeams = 5;
const playersPerTeam = 4;
let { schedule } = generateSchedule(numTeams, playersPerTeam);

const maxConsecutive = new Int32Array(numTeams * playersPerTeam).fill(0);
let currentConsecutive = new Int32Array(numTeams * playersPerTeam).fill(0);

for (let i = 0; i < schedule.length; i++) {
    const race = schedule[i];
    for (let t = 0; t < numTeams; t++) {
        const p = race[t];
        const globalPIdx = t * playersPerTeam + p;
        
        if (i > 0 && schedule[i-1][t] === p) {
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

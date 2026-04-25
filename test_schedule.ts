import { generateSchedule } from './src/lib/logic/pairing';

const numTeams = 5;
const playersPerTeam = 4;
let { schedule } = generateSchedule(numTeams, playersPerTeam);

for (let i = 0; i < schedule.length; i++) {
    console.log(`Race ${i < 10 ? ' '+i : i}: ${schedule[i]}`);
}

import { expect, test } from 'vitest'
import {
    generateMultiDriverSchedule,
    generateSchedule,
    toUniversalSchedule,
} from '@/lib/logic/pairing'

test('classic: two two-driver teams race every rival pair once', () => {
    const { schedule, type } = generateSchedule(2, 2)

    expect(type).toBe('strict')
    expect(schedule).toHaveLength(4)
    for (const race of schedule) {
        expect(race).toHaveLength(2)
    }
    expect(schedule.map(race => race.join(',')).sort()).toStrictEqual(['0,0', '0,1', '1,0', '1,1'])

    for (const teamIndex of [0, 1]) {
        const starts = [0, 1].map(playerIndex =>
            schedule.filter(race => race[teamIndex] === playerIndex).length,
        )
        expect(starts).toStrictEqual([2, 2])
    }
})

test('multi-driver: four rosters of three field two distinct drivers per team for nine races', () => {
    const schedule = generateMultiDriverSchedule(4, 3, 2, 9)

    expect(schedule).toHaveLength(9)
    for (const race of schedule) {
        expect(race).toHaveLength(8)
        const teams = [0, 1, 2, 3]
        for (const teamIndex of teams) {
            const starters = race.filter(driver => driver.teamIndex === teamIndex)
            expect(starters).toHaveLength(2)
            expect(new Set(starters.map(driver => driver.playerIndex)).size).toBe(2)
        }
    }

    const starters = schedule.flat()
    for (const teamIndex of [0, 1, 2, 3]) {
        const starts = [0, 1, 2].map(playerIndex =>
            starters.filter(driver => driver.teamIndex === teamIndex && driver.playerIndex === playerIndex).length,
        )
        expect(starts).toStrictEqual([6, 6, 6])
    }
})

test('multi-driver: everyone starts each race when the grid takes the whole roster', () => {
    const schedule = generateMultiDriverSchedule(2, 2, 2, 3)

    expect(schedule).toHaveLength(3)
    for (const race of schedule) {
        expect(race.map(driver => `${driver.teamIndex},${driver.playerIndex}`).sort()).toStrictEqual([
            '0,0', '0,1', '1,0', '1,1',
        ])
    }
})

test('universal schedule maps each classic lineup index to its team and driver', () => {
    expect(toUniversalSchedule([[2, 0, 1], [1, 2, 0]])).toStrictEqual([
        [
            { teamIndex: 0, playerIndex: 2 },
            { teamIndex: 1, playerIndex: 0 },
            { teamIndex: 2, playerIndex: 1 },
        ],
        [
            { teamIndex: 0, playerIndex: 1 },
            { teamIndex: 1, playerIndex: 2 },
            { teamIndex: 2, playerIndex: 0 },
        ],
    ])
})

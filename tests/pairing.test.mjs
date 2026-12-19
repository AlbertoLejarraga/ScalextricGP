import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
    generateMultiDriverSchedule,
    generateSchedule,
    toUniversalSchedule,
} from '../src/lib/logic/pairing.ts'

test('classic: two two-driver teams race every rival pair once', () => {
    const { schedule, type } = generateSchedule(2, 2)

    assert.equal(type, 'strict')
    assert.equal(schedule.length, 4)
    for (const race of schedule) {
        assert.equal(race.length, 2)
    }
    assert.deepEqual(schedule.map(race => race.join(',')).sort(), ['0,0', '0,1', '1,0', '1,1'])

    for (const teamIndex of [0, 1]) {
        const starts = [0, 1].map(playerIndex =>
            schedule.filter(race => race[teamIndex] === playerIndex).length,
        )
        assert.deepEqual(starts, [2, 2])
    }
})

test('multi-driver: four rosters of three field two distinct drivers per team for nine races', () => {
    const schedule = generateMultiDriverSchedule(4, 3, 2, 9)

    assert.equal(schedule.length, 9)
    for (const race of schedule) {
        assert.equal(race.length, 8)
        const teams = [0, 1, 2, 3]
        for (const teamIndex of teams) {
            const starters = race.filter(driver => driver.teamIndex === teamIndex)
            assert.equal(starters.length, 2)
            assert.equal(new Set(starters.map(driver => driver.playerIndex)).size, 2)
        }
    }

    const starters = schedule.flat()
    for (const teamIndex of [0, 1, 2, 3]) {
        const starts = [0, 1, 2].map(playerIndex =>
            starters.filter(driver => driver.teamIndex === teamIndex && driver.playerIndex === playerIndex).length,
        )
        assert.deepEqual(starts, [6, 6, 6])
    }
})

test('multi-driver: everyone starts each race when the grid takes the whole roster', () => {
    const schedule = generateMultiDriverSchedule(2, 2, 2, 3)

    assert.equal(schedule.length, 3)
    for (const race of schedule) {
        assert.deepEqual(race.map(driver => `${driver.teamIndex},${driver.playerIndex}`).sort(), [
            '0,0', '0,1', '1,0', '1,1',
        ])
    }
})

test('universal schedule maps each classic lineup index to its team and driver', () => {
    assert.deepEqual(toUniversalSchedule([[2, 0, 1], [1, 2, 0]]), [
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

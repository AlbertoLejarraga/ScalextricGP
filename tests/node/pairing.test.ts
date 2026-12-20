import * as fc from 'fast-check'
import { expect, test, vi } from 'vitest'
import {
    generateMultiDriverSchedule,
    generateSchedule,
    optimizeScheduleOrder,
    toUniversalSchedule,
    type Schedule,
    type UniversalSchedule,
} from '@/lib/logic/pairing'

function expectClassicComposition(schedule: Schedule, teams: number, roster: number) {
    expect(schedule).toHaveLength(roster ** 2)
    for (const race of schedule) {
        expect(race).toHaveLength(teams)
        for (const driver of race) {
            expect(Number.isInteger(driver) && driver >= 0 && driver < roster).toBe(true)
        }
    }

    for (let team = 0; team < teams; team++) {
        for (let player = 0; player < roster; player++) {
            expect(schedule.filter(race => race[team] === player)).toHaveLength(roster)
        }
    }
}

function expectUniqueRivalMeetings(schedule: Schedule, teams: number) {
    for (let first = 0; first < teams; first++) {
        for (let second = first + 1; second < teams; second++) {
            expect(new Set(schedule.map(race => `${race[first]},${race[second]}`)).size).toBe(schedule.length)
        }
    }
}

function expectMultiDriverGrids(schedule: UniversalSchedule, teams: number, roster: number, fielded: number) {
    for (const race of schedule) {
        expect(race).toHaveLength(teams * fielded)
        for (let team = 0; team < teams; team++) {
            const drivers = race.filter(driver => driver.teamIndex === team).map(driver => driver.playerIndex)
            expect(drivers).toHaveLength(fielded)
            expect(new Set(drivers).size).toBe(fielded)
            for (const driver of drivers) {
                expect(Number.isInteger(driver) && driver >= 0 && driver < roster).toBe(true)
            }
        }
    }
}

function expectMultiDriverStarts(schedule: UniversalSchedule, teams: number, roster: number, starts: number) {
    const drivers = schedule.flat()
    for (let team = 0; team < teams; team++) {
        for (let player = 0; player < roster; player++) {
            expect(drivers.filter(driver => driver.teamIndex === team && driver.playerIndex === player)).toHaveLength(starts)
        }
    }
}

const multiDriverFormat = fc.integer({ min: 2, max: 5 }).chain(roster =>
    fc.record({
        teams: fc.integer({ min: 2, max: 4 }),
        fielded: fc.integer({ min: 2, max: roster }),
        start: fc.integer({ min: 0, max: 12 }),
    }).map(format => ({ ...format, roster })),
)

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

test.each([
    { teams: 2, roster: 1 },
    { teams: 2, roster: 3 },
    { teams: 3, roster: 2 },
])('classic: $teams teams of $roster drivers get a strict schedule', ({ teams, roster }) => {
    const { schedule, type } = generateSchedule(teams, roster)

    expect(type).toBe('strict')
    expectClassicComposition(schedule, teams, roster)
    expectUniqueRivalMeetings(schedule, teams)
})

test('classic: best-effort warns but preserves valid lineups and equal starts', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
        const { schedule, type } = generateSchedule(4, 2)

        expect(type).toBe('best-effort')
        expect(warn).toHaveBeenCalledWith(expect.stringMatching(/using best effort/i))
        expectClassicComposition(schedule, 4, 2)
    } finally {
        warn.mockRestore()
    }
})

test('classic: small generated schedules field every driver and avoid rival repeats', async () => {
    await fc.assert(fc.property(
        fc.integer({ min: 2, max: 3 }),
        fc.integer({ min: 1, max: 3 }),
        (teams, roster) => {
            const { schedule, type } = generateSchedule(teams, roster)

            expect(type).toBe('strict')
            expectClassicComposition(schedule, teams, roster)
            expectUniqueRivalMeetings(schedule, teams)
        },
    ), { seed: 2301, numRuns: 24 })
})

test('multi-driver: four races balance starts across rosters of four', () => {
    const schedule = generateMultiDriverSchedule(3, 4, 2, 4)

    expect(schedule).toHaveLength(4)
    expectMultiDriverGrids(schedule, 3, 4, 2)
    expectMultiDriverStarts(schedule, 3, 4, 2)
})

test('multi-driver: a one-race partial cycle still fields a valid grid', () => {
    const schedule = generateMultiDriverSchedule(3, 4, 2, 1)

    expect(schedule).toHaveLength(1)
    expectMultiDriverGrids(schedule, 3, 4, 2)
})

test('multi-driver: an offset continues a partial cycle and the rotation repeats after one roster length', () => {
    const schedule = generateMultiDriverSchedule(3, 4, 2, 8)
    const first = generateMultiDriverSchedule(3, 4, 2, 3)
    const rest = generateMultiDriverSchedule(3, 4, 2, 5, 3)

    expect([...first, ...rest]).toStrictEqual(schedule)
    expect(schedule.slice(4)).toStrictEqual(schedule.slice(0, 4))
})

test('multi-driver: bounded formats field distinct valid starters for the requested races', async () => {
    await fc.assert(fc.property(
        multiDriverFormat,
        fc.integer({ min: 1, max: 16 }),
        ({ teams, roster, fielded, start }, races) => {
            const schedule = generateMultiDriverSchedule(teams, roster, fielded, races, start)

            expect(schedule).toHaveLength(races)
            expectMultiDriverGrids(schedule, teams, roster, fielded)
        },
    ), { seed: 2302, numRuns: 40 })
})

test('multi-driver: complete cycles balance starts at any bounded offset', async () => {
    await fc.assert(fc.property(
        multiDriverFormat,
        fc.integer({ min: 1, max: 3 }),
        ({ teams, roster, fielded, start }, cycles) => {
            const schedule = generateMultiDriverSchedule(teams, roster, fielded, roster * cycles, start)

            expect(schedule).toHaveLength(roster * cycles)
            expectMultiDriverStarts(schedule, teams, roster, fielded * cycles)
        },
    ), { seed: 2303, numRuns: 40 })
})

test('optimizer: returns an empty schedule for no lineups', () => {
    expect(optimizeScheduleOrder([], 2, 3)).toStrictEqual([])
})

test('optimizer: preserves lineup multiplicity and starts without mutating its input', () => {
    const schedule: Schedule = [
        [0, 0], [0, 0], [0, 1],
        [1, 0], [1, 1], [1, 2],
        [2, 1], [2, 2], [2, 2],
    ]
    const original = structuredClone(schedule)
    const first = optimizeScheduleOrder(schedule, 2, 3)
    const second = optimizeScheduleOrder(structuredClone(original), 2, 3)

    expect(schedule).toStrictEqual(original)
    expect(first).toHaveLength(original.length)
    expect(first.map(race => race.join(',')).sort()).toStrictEqual(original.map(race => race.join(',')).sort())
    expectClassicComposition(first, 2, 3)
    expect(second).toStrictEqual(first)
})

test('universal schedule: an empty classic schedule maps to no races', () => {
    expect(toUniversalSchedule([])).toStrictEqual([])
})

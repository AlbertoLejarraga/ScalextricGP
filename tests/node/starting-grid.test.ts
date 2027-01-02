import { expect, test } from 'vitest'
import { buildStartingGrid } from '@/lib/logic/starting-grid'
import type { Player, Race, RaceParticipant, Team } from '@/types/database'

const createdAt = '2026-01-01T00:00:00.000Z'
const current = { id: 'current', order_index: 7 }

function race(id: string, order_index: number, status: Race['status'] = 'finished') {
    return { id, order_index, status }
}

function driver(teamId: string, number: number, lane?: number) {
    const id = `${teamId}-${number}`
    const team: Team = {
        id: teamId, name: teamId, slug: teamId, color: '#000000', competition_id: 'competition', created_at: createdAt,
    }
    const player: Player = { id, name: id, number: `${number}`, team_id: teamId, created_at: createdAt }
    const entry: RaceParticipant = {
        id: `${current.id}-${id}`, race_id: current.id, team_id: teamId, player_id: id, lane,
    }
    return { ...entry, player, team }
}

function scored(entry: ReturnType<typeof driver>, raceId: string, rank: number, points: number, extraPoint = false) {
    return {
        ...entry, id: `${raceId}-${entry.player_id}`, race_id: raceId,
        result_rank: rank, result_points: points, extra_point: extraPoint,
    }
}

test('with no earlier finish, shuffles teams by race ID and repeats their order across uneven tiers', () => {
    const drivers = [
        driver('red', 1, 5), driver('red', 2, 1), driver('red', 3, 6),
        driver('blue', 1, 4), driver('blue', 2, 3), driver('gold', 1, 2),
    ]
    const races = [race('pending', 3, 'pending'), race('future', 8)]
    const results = [scored(drivers[0], 'pending', 1, 9), scored(drivers[3], 'future', 1, 9)]
    const gridFor = (id: string, roster = drivers) => buildStartingGrid({ ...current, id }, roster, races, results)
    const grid = gridFor(current.id)
    const firstTier = grid.slice(0, 3)
    const nextInTeam: Record<string, string[]> = { 'red-2': ['red-1'], 'blue-2': ['blue-1'], 'gold-1': [] }

    expect([...firstTier].sort()).toEqual(['blue-2', 'gold-1', 'red-2'])
    expect(grid.slice(3)).toEqual([...firstTier.flatMap(id => nextInTeam[id]), 'red-3'])
    expect(gridFor(current.id, [...drivers].reverse())).toEqual(grid)
    expect(new Set(Array.from({ length: 16 }, (_, index) => gridFor(`race-${index}`).join(','))).size).toBeGreaterThan(1)
})

test('keeps the first grid stable when the same roster without lanes is returned in a different order', () => {
    const roster = [driver('red', 2), driver('red', 1), driver('blue', 2), driver('blue', 1)]
    const grid = buildStartingGrid(current, roster, [], [])

    expect(grid.slice(0, 2).toSorted()).toEqual(['blue-1', 'red-1'])
    expect(grid.slice(2)).toEqual(grid.slice(0, 2).map(id => id.replace(/1$/, '2')))
    expect(buildStartingGrid(current, roster.toReversed(), [], [])).toEqual(grid)
})

test.each([1, 2, 3, 4])('a better placement count at rank %i sends an equal-points team later', winningPlace => {
    const red = driver('red', 1, 1)
    const blue = driver('blue', 1, 2)
    const gold = driver('gold', 1, 3)
    const results = [
        scored(red, 'earlier', winningPlace, 6 - winningPlace),
        scored(blue, 'earlier', winningPlace + 1, 5 - winningPlace, true),
        scored(gold, 'earlier', winningPlace + 2, 7 - winningPlace),
    ]

    expect(buildStartingGrid(current, [red, blue, gold], [race('earlier', 6)], results))
        .toEqual(['blue-1', 'red-1', 'gold-1'])
})

test('ranks and interleaves by two drivers per team, counting bench results for teams and no starts as zero', () => {
    const redWinner = driver('red', 1, 1)
    const redNoWins = driver('red', 2, 3)
    const blueScored = driver('blue', 1, 2)
    const blueNew = driver('blue', 2, 4)
    const blueBench = driver('blue', 3)
    const results = [
        scored(redWinner, 'earlier-a', 1, 4),
        scored(blueScored, 'earlier-a', 3, 2),
        scored(redNoWins, 'earlier-b', 2, 3, true),
        scored(blueBench, 'earlier-b', 1, 7),
    ]
    const roster = [redWinner, blueScored, redNoWins, blueNew]
    const races = [race('earlier-b', 4), race('earlier-a', 2)]

    expect(buildStartingGrid(current, roster, races, results)).toEqual(['red-2', 'blue-2', 'red-1', 'blue-1'])
    expect(roster.map(entry => entry.player_id)).toEqual(['red-1', 'blue-1', 'red-2', 'blue-2'])
})

test('leaves a driver without prior starts ahead of a scoring teammate when already in baseline order', () => {
    const blueNew = driver('blue', 1)
    const blueScored = driver('blue', 2)
    const red = driver('red', 1)
    const results = [scored(red, 'earlier', 1, 3), scored(blueScored, 'earlier', 2, 1)]

    expect(buildStartingGrid(current, [blueNew, blueScored, red], [race('earlier', 1)], results))
        .toEqual(['blue-1', 'red-1', 'blue-2'])
})

test.each([
    race('pending', 2, 'pending'),
    race('same-index', current.order_index),
    race('future', 8),
])('excludes scored rows from $id at queue position $order_index', excluded => {
    const red = driver('red', 1)
    const blue = driver('blue', 1)
    const results = [
        scored(red, 'earlier', 1, 2),
        scored(blue, 'earlier', 2, 1),
        scored(blue, excluded.id, 1, 5),
    ]

    expect(buildStartingGrid(current, [red, blue], [excluded, race('earlier', 3)], results))
        .toEqual(['blue-1', 'red-1'])
})

test.each([
    { lane: 2, firstTier: ['red-1', 'blue-1'], secondTier: ['red-2', 'blue-2'] },
    { lane: undefined, firstTier: ['blue-2', 'red-2'], secondTier: ['blue-1', 'red-1'] },
    { lane: Infinity, firstTier: ['blue-2', 'red-2'], secondTier: ['blue-1', 'red-1'] },
])('keeps complete ties in baseline order when a lane is $lane', ({ lane, firstTier, secondTier }) => {
    const redFirst = driver('red', 1, 1)
    const redSecond = driver('red', 2, 3)
    const blueFirst = driver('blue', 1, lane)
    const blueSecond = driver('blue', 2, 4)
    const results = [
        scored(redFirst, 'earlier-a', 2, 3),
        scored(blueFirst, 'earlier-a', 3, 2, true),
        scored(blueSecond, 'earlier-b', 2, 3),
        scored(redSecond, 'earlier-b', 3, 2, true),
    ]
    const roster = [blueSecond, redSecond, blueFirst, redFirst]
    const races = [race('earlier-a', 1), race('earlier-b', 2)]

    expect(buildStartingGrid(current, roster, races, results)).toEqual([...firstTier, ...secondTier])
})

test('uses baseline order when an earlier finish exists but has no scored results', () => {
    const red = driver('red', 1)
    const blue = driver('blue', 1)
    const races = [race('earlier', 1)]
    const results = [{ ...scored(blue, 'earlier', 1, 2, true), result_points: null }]

    expect(buildStartingGrid(current, [red, blue], races, results)).toEqual(['red-1', 'blue-1'])
    expect(buildStartingGrid(current, [], races, results)).toEqual([])
})

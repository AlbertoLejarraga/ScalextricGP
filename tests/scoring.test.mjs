import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
    calculatePlayerStandings,
    calculatePoints,
    calculateTeamStandings,
} from '../src/lib/logic/scoring.ts'

function team(id) {
    return { id, name: id, color: '#000000' }
}

function result(teamId, rank, points, extraPoint = false) {
    return { team_id: teamId, result_rank: rank, result_points: points, extra_point: extraPoint }
}

function driverResult(playerId, raceId, rank, points, extraPoint = false) {
    return {
        ...result('blue', rank, points, extraPoint),
        race_id: raceId,
        player_id: playerId,
        player: { id: playerId, name: playerId, number: '1' },
    }
}

test('base points descend from grid size to one, with zero for out-of-range ranks', () => {
    assert.deepEqual([1, 2, 3, 4].map(rank => calculatePoints(rank, 4)), [4, 3, 2, 1])
    assert.deepEqual([0, 5].map(rank => calculatePoints(rank, 4)), [0, 0])
})

test('team standings add extras, count finishes, and leave unscored teams at zero', () => {
    const standings = calculateTeamStandings([team('red'), team('blue'), team('green')], [
        result('blue', 1, 4),
        result('red', 2, 3, true),
        result('red', 3, 2),
        result('red', 4, 1),
        result('green', null, null),
    ])

    assert.deepEqual(standings.map(({ team_id, total_points, wins, seconds, thirds, fourths, rank }) => ({
        team_id, total_points, wins, seconds, thirds, fourths, rank,
    })), [
        { team_id: 'red', total_points: 7, wins: 0, seconds: 1, thirds: 1, fourths: 1, rank: 1 },
        { team_id: 'blue', total_points: 4, wins: 1, seconds: 0, thirds: 0, fourths: 0, rank: 2 },
        { team_id: 'green', total_points: 0, wins: 0, seconds: 0, thirds: 0, fourths: 0, rank: 3 },
    ])
})

for (const [rank, finish] of [[1, 'wins'], [2, 'seconds'], [3, 'thirds'], [4, 'fourths']]) {
    test(`team standings break equal points by ${finish}`, () => {
        const [first, second] = calculateTeamStandings([team('red'), team('blue')], [
            result('red', rank + 1, 5 - rank, true),
            result('blue', rank, 6 - rank),
        ])

        assert.equal(first.total_points, second.total_points)
        assert.deepEqual([first.team_id, second.team_id], ['blue', 'red'])
        assert.deepEqual([first.rank, second.rank], [1, 2])
    })
}

test('driver standings count extras and scored appearances, breaking point ties by wins only', () => {
    const standings = calculatePlayerStandings([
        driverResult('bea', 'race-1', 3, 2),
        driverResult('bea', 'race-2', 3, 2, true),
        driverResult('cora', 'race-3', 2, 3),
        driverResult('cora', 'race-4', 3, 2),
        driverResult('ada', 'race-5', 1, 4, true),
        driverResult('ada', 'race-6', null, null),
    ])

    assert.deepEqual(standings.map(({ player_id, total_points, wins, races_played, average_points, best_rank }) => ({
        player_id, total_points, wins, races_played, average_points, best_rank,
    })), [
        { player_id: 'ada', total_points: 5, wins: 1, races_played: 1, average_points: 5, best_rank: 1 },
        { player_id: 'bea', total_points: 5, wins: 0, races_played: 2, average_points: 2.5, best_rank: 3 },
        { player_id: 'cora', total_points: 5, wins: 0, races_played: 2, average_points: 2.5, best_rank: 2 },
    ])
})

test('current driver win streak follows race order, skips rests, and differs from the longest streak', () => {
    const [driver] = calculatePlayerStandings([
        driverResult('ada', 'first-win', 1, 4),
        driverResult('ada', 'early-second-win', 1, 4),
        driverResult('ada', 'early-third-win', 1, 4),
        driverResult('ada', 'loss', 2, 3),
        driverResult('ada', 'new-streak-first-win', 1, 4),
        driverResult('ada', 'new-streak-last-win', 1, 4),
        driverResult('ada', 'next-race', null, null),
    ], [
        { id: 'new-streak-last-win', order_index: 7, status: 'finished' },
        { id: 'rest', order_index: 6, status: 'finished' },
        { id: 'early-second-win', order_index: 2, status: 'finished' },
        { id: 'first-win', order_index: 1, status: 'finished' },
        { id: 'next-race', order_index: 8, status: 'pending' },
        { id: 'loss', order_index: 4, status: 'finished' },
        { id: 'early-third-win', order_index: 3, status: 'finished' },
        { id: 'new-streak-first-win', order_index: 5, status: 'finished' },
    ])

    assert.equal(driver.wins, 5)
    assert.equal(driver.current_streak, 2)
})

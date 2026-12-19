import { expect, test } from 'vitest'
import {
    calculatePlayerStandings,
    calculatePoints,
    calculateTeamStandings,
} from '@/lib/logic/scoring'
import type { Player, Race, RaceParticipant, Team } from '@/types/database'

const competitionId = 'competition-1'
const createdAt = '2026-01-01T00:00:00.000Z'

function team(id: string): Team {
    return { id, competition_id: competitionId, name: id, color: '#000000', slug: id, created_at: createdAt }
}

function race(id: string, orderIndex: number, status: Race['status']): Race {
    return { id, competition_id: competitionId, order_index: orderIndex, status, created_at: createdAt }
}

function result(teamId: string, rank: number | null, points: number | null, extraPoint = false): RaceParticipant {
    return {
        id: `${teamId}-participant-${rank}`,
        team_id: teamId,
        race_id: `race-${rank}`,
        player_id: `${teamId}-driver`,
        result_rank: rank,
        result_points: points,
        extra_point: extraPoint,
    }
}

function driverResult(
    playerId: string,
    raceId: string,
    rank: number | null,
    points: number | null,
    extraPoint = false,
): RaceParticipant & { player: Player } {
    const teamId = 'blue'
    return {
        ...result(teamId, rank, points, extraPoint),
        id: `${raceId}-${playerId}`,
        race_id: raceId,
        player_id: playerId,
        player: { id: playerId, team_id: teamId, name: playerId, number: '1', created_at: createdAt },
    }
}

test('base points descend from grid size to one, with zero for out-of-range ranks', () => {
    expect([1, 2, 3, 4].map(rank => calculatePoints(rank, 4))).toStrictEqual([4, 3, 2, 1])
    expect([0, 5].map(rank => calculatePoints(rank, 4))).toStrictEqual([0, 0])
})

test('team standings add extras, count finishes, and leave unscored teams at zero', () => {
    const standings = calculateTeamStandings([team('red'), team('blue'), team('green')], [
        result('blue', 1, 4),
        result('red', 2, 3, true),
        result('red', 3, 2),
        result('red', 4, 1),
        result('green', null, null),
    ])

    expect(standings.map(({ team_id, total_points, wins, seconds, thirds, fourths, rank }) => ({
        team_id, total_points, wins, seconds, thirds, fourths, rank,
    }))).toStrictEqual([
        { team_id: 'red', total_points: 7, wins: 0, seconds: 1, thirds: 1, fourths: 1, rank: 1 },
        { team_id: 'blue', total_points: 4, wins: 1, seconds: 0, thirds: 0, fourths: 0, rank: 2 },
        { team_id: 'green', total_points: 0, wins: 0, seconds: 0, thirds: 0, fourths: 0, rank: 3 },
    ])
})

test.each([
    { rank: 1, finish: 'wins' },
    { rank: 2, finish: 'seconds' },
    { rank: 3, finish: 'thirds' },
    { rank: 4, finish: 'fourths' },
])('team standings break equal points by $finish', ({ rank }) => {
    const [first, second] = calculateTeamStandings([team('red'), team('blue')], [
        result('red', rank + 1, 5 - rank, true),
        result('blue', rank, 6 - rank),
    ])

    expect(first.total_points).toBe(second.total_points)
    expect([first.team_id, second.team_id]).toStrictEqual(['blue', 'red'])
    expect([first.rank, second.rank]).toStrictEqual([1, 2])
})

test('driver standings count extras and scored appearances, breaking point ties by wins only', () => {
    const standings = calculatePlayerStandings([
        driverResult('bea', 'race-1', 3, 2),
        driverResult('bea', 'race-2', 3, 2, true),
        driverResult('cora', 'race-3', 2, 3),
        driverResult('cora', 'race-4', 3, 2),
        driverResult('ada', 'race-5', 1, 4, true),
        driverResult('ada', 'race-6', null, null),
    ])

    expect(standings.map(({ player_id, total_points, wins, races_played, average_points, best_rank }) => ({
        player_id, total_points, wins, races_played, average_points, best_rank,
    }))).toStrictEqual([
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
        race('new-streak-last-win', 7, 'finished'),
        race('rest', 6, 'finished'),
        race('early-second-win', 2, 'finished'),
        race('first-win', 1, 'finished'),
        race('next-race', 8, 'pending'),
        race('loss', 4, 'finished'),
        race('early-third-win', 3, 'finished'),
        race('new-streak-first-win', 5, 'finished'),
    ])

    expect(driver.wins).toBe(5)
    expect(driver.current_streak).toBe(2)
})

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

function result(
    teamId: string,
    rank: number | null,
    points: RaceParticipant['result_points'],
    extraPoint = false,
): RaceParticipant {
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
    points: RaceParticipant['result_points'],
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

test.each([1, 2, 8])('base points respect the integer rank boundaries for a grid of %i', gridSize => {
    expect(calculatePoints(1, gridSize)).toBe(gridSize)
    expect(calculatePoints(gridSize, gridSize)).toBe(1)
    expect(calculatePoints(-1, gridSize)).toBe(0)
    expect(calculatePoints(gridSize + 1, gridSize)).toBe(0)
})

test('standings are empty when there are no teams or drivers', () => {
    expect(calculateTeamStandings([], [])).toStrictEqual([])
    expect(calculatePlayerStandings([], [])).toStrictEqual([])
})

test('complete team ties preserve input order and still receive sequential ranks', () => {
    const standings = calculateTeamStandings(
        [team('zulu'), team('alpha'), team('blue')],
        [result('alpha', 1, 4), result('blue', 1, 4), result('zulu', 1, 4)],
    )

    expect(standings.map(({ team_id, total_points, rank }) => [team_id, total_points, rank])).toStrictEqual([
        ['zulu', 4, 1],
        ['alpha', 4, 2],
        ['blue', 4, 3],
    ])
})

test.each([
    { winningPlace: 2, criterion: 'seconds', points: 9 },
    { winningPlace: 3, criterion: 'thirds', points: 12 },
    { winningPlace: 4, criterion: 'fourths', points: 14 },
])('team standings reach $criterion only after matching earlier nonzero finish counts', ({ winningPlace, points }) => {
    const sharedPlaces = [1, 2, 3].slice(0, winningPlace - 1)
    const standings = calculateTeamStandings([team('red'), team('blue')], [
        ...['red', 'blue'].flatMap(teamId => sharedPlaces.map(place => result(teamId, place, 6 - place))),
        result('red', winningPlace + 1, 5 - winningPlace, true),
        result('blue', winningPlace, 6 - winningPlace),
    ])

    const finishCounts = standings.map(({ wins, seconds, thirds, fourths }) => [wins, seconds, thirds, fourths])
    expect(finishCounts.map(counts => counts.slice(0, winningPlace - 1))).toStrictEqual([
        sharedPlaces.map(() => 1),
        sharedPlaces.map(() => 1),
    ])
    expect(finishCounts.map(counts => counts[winningPlace - 1])).toStrictEqual([1, 0])
    expect(standings.map(({ team_id, total_points, rank }) => [team_id, total_points, rank])).toStrictEqual([
        ['blue', points, 1],
        ['red', points, 2],
    ])
})

test('team standings ignore scored participants from an unknown team', () => {
    const standings = calculateTeamStandings([team('red'), team('blue')], [
        result('unknown', 1, 7, true),
        result('blue', 2, 3),
    ])

    expect(standings.map(({ team_id, total_points, wins }) => [team_id, total_points, wins])).toStrictEqual([
        ['blue', 3, 0],
        ['red', 0, 0],
    ])
})

test('competition standings add the extra point to seven stored points for a fastest-lap winner', () => {
    const winner = driverResult('ada', 'race-1', 1, 7, true)
    const [teamStanding] = calculateTeamStandings([team('blue')], [winner])
    const [driverStanding] = calculatePlayerStandings([winner])

    expect(teamStanding).toMatchObject({ total_points: 8, wins: 1, rank: 1 })
    expect(driverStanding).toMatchObject({
        total_points: 8,
        wins: 1,
        races_played: 1,
        best_rank: 1,
        average_points: 8,
    })
})

test('zero stored points count for team and driver placements, extras, averages and streaks', () => {
    const participants = [
        driverResult('ada', 'first', 2, 0),
        driverResult('ada', 'second', 1, 0, true),
    ]
    const [teamStanding] = calculateTeamStandings([team('blue')], participants)
    const [driverStanding] = calculatePlayerStandings(participants, [
        race('first', 1, 'finished'),
        race('second', 2, 'finished'),
    ])

    expect(teamStanding).toMatchObject({ total_points: 1, wins: 1, seconds: 1, average_points: 0.5 })
    expect(driverStanding).toMatchObject({
        total_points: 1, wins: 1, best_rank: 1, races_played: 2, average_points: 0.5, current_streak: 1,
    })
})

test.each([
    { missingPoints: null },
    { missingPoints: undefined },
])('wins and non-wins with $missingPoints points leave an existing streak unchanged', ({ missingPoints }) => {
    const participants = [
        driverResult('ada', 'win', 1, 4),
        driverResult('ada', 'unscored-win', 1, missingPoints, true),
        driverResult('ada', 'unscored-loss', 2, missingPoints, true),
    ]
    const races = [
        race('win', 1, 'finished'),
        race('unscored-win', 2, 'finished'),
        race('unscored-loss', 3, 'finished'),
    ]
    const [teamStanding] = calculateTeamStandings([team('blue')], participants)
    const [afterUnscoredWin] = calculatePlayerStandings(participants.slice(0, 2), races.slice(0, 2))
    const [afterUnscoredLoss] = calculatePlayerStandings(participants, races)
    const [afterScoredLoss] = calculatePlayerStandings([
        ...participants, driverResult('ada', 'scored-loss', 2, 0),
    ], [...races, race('scored-loss', 4, 'finished')])

    expect(teamStanding).toMatchObject({ total_points: 4, wins: 1, seconds: 0, average_points: 4 })
    const scoredWin = { total_points: 4, wins: 1, races_played: 1, current_streak: 1 }
    expect(afterUnscoredWin).toMatchObject(scoredWin)
    expect(afterUnscoredLoss).toMatchObject(scoredWin)
    expect(afterScoredLoss).toMatchObject({ total_points: 4, wins: 1, races_played: 2, current_streak: 0 })
})

test.each([null, 0, -1, 1.5])('rank %s does not count as a scored result', rank => {
    const participant = driverResult('ada', 'first', rank, 4, true)
    const [teamStanding] = calculateTeamStandings([team('blue')], [participant])
    const [driverStanding] = calculatePlayerStandings([participant], [race('first', 1, 'finished')])

    expect(teamStanding).toMatchObject({ total_points: 0, wins: 0, average_points: 0 })
    expect(driverStanding).toMatchObject({ total_points: 0, wins: 0, races_played: 0, best_rank: null, current_streak: 0 })
})

test('driver standings initialize drivers whose results have null or undefined points', () => {
    const standings = calculatePlayerStandings([
        driverResult('zulu', 'race-1', 1, null),
        driverResult('alpha', 'race-2', 1, undefined),
    ])

    expect(standings.map(({ player_id, total_points, wins, races_played, average_points, best_rank }) => ({
        player_id, total_points, wins, races_played, average_points, best_rank,
    }))).toStrictEqual([
        { player_id: 'zulu', total_points: 0, wins: 0, races_played: 0, average_points: 0, best_rank: null },
        { player_id: 'alpha', total_points: 0, wins: 0, races_played: 0, average_points: 0, best_rank: null },
    ])
})

test('driver standings skip a participant without a joined player', () => {
    const missingPlayer = result('blue', 1, 4) as Parameters<typeof calculatePlayerStandings>[0][number]
    const standings = calculatePlayerStandings([missingPlayer, driverResult('ada', 'race-1', 2, 3)])

    expect(standings.map(({ player_id, total_points }) => [player_id, total_points])).toStrictEqual([['ada', 3]])
})

test.each([
    { description: 'no races', races: [] },
    { description: 'only pending races', races: [race('pending', 1, 'pending')] },
])('current win streak is zero with $description', ({ races }) => {
    const [driver] = calculatePlayerStandings([driverResult('ada', 'pending', 1, 4)], races)

    expect(driver.wins).toBe(1)
    expect(driver.current_streak).toBe(0)
})

test('current streaks are independent and ignore pending races and rests in either input order', () => {
    const participants = [
        driverResult('ada', 'early', 1, 4),
        driverResult('bea', 'early', 2, 3),
        driverResult('ada', 'middle', 2, 3),
        driverResult('bea', 'middle', 1, 4),
        driverResult('bea', 'latest', 1, 4),
        driverResult('ada', 'rest-for-bea', 2, 3),
        driverResult('bea', 'pending', null, null),
    ]
    const races = [
        race('pending', 5, 'pending'),
        race('rest-for-bea', 4, 'finished'),
        race('middle', 2, 'finished'),
        race('early', 1, 'finished'),
        race('latest', 3, 'finished'),
    ]
    const streaks = (orderedRaces: Race[]) =>
        Object.fromEntries(calculatePlayerStandings(participants, orderedRaces).map(
            ({ player_id, current_streak }) => [player_id, current_streak],
        ))

    expect(streaks(races)).toStrictEqual({ ada: 0, bea: 2 })
    expect(streaks([...races].reverse())).toStrictEqual({ ada: 0, bea: 2 })
})

test('calculating standings does not mutate teams, participants, or race order', () => {
    const teams = [team('red'), team('blue')]
    const participants = [
        driverResult('ada', 'late', 1, 4, true),
        driverResult('bea', 'early', 1, 4),
        driverResult('ada', 'early', 2, 3),
    ]
    const races = [race('late', 2, 'finished'), race('early', 1, 'finished')]
    const original = structuredClone({ teams, participants, races })

    calculateTeamStandings(teams, participants)
    calculatePlayerStandings(participants, races)

    expect({ teams, participants, races }).toStrictEqual(original)
})

import {
    calculatePlayerStandings, calculateTeamStandings, comparePlayerStandings, compareTeamStandings,
} from './scoring'
import type { Player, Race, RaceParticipant, Team } from '@/types/database'

type GridParticipant = Pick<RaceParticipant, 'player_id' | 'team_id' | 'lane'> & { team: Team }

const unscored = { total_points: 0, wins: 0 }

export function participantsInLaneOrder<T extends Pick<RaceParticipant, 'lane'>>(participants: readonly T[]): readonly T[] {
    return participants.every(({ lane }) => Number.isFinite(lane))
        ? [...participants].sort((a, b) => a.lane! - b.lane!)
        : participants
}

function teamShuffleKey(raceId: string, teamId: string): number {
    let hash = 2166136261
    for (const character of `${raceId}:${teamId}`) {
        hash = Math.imul(hash ^ character.charCodeAt(0), 16777619)
    }
    return hash >>> 0
}

function interleaveDrivers(teams: string[][]): string[] {
    const grid: string[] = []
    const tiers = Math.max(0, ...teams.map(drivers => drivers.length))
    for (let tier = 0; tier < tiers; tier++) {
        for (const drivers of teams) {
            if (tier < drivers.length) grid.push(drivers[tier])
        }
    }
    return grid
}

export function buildStartingGrid(
    currentRace: Pick<Race, 'id' | 'order_index'>,
    participants: readonly GridParticipant[],
    races: readonly Pick<Race, 'id' | 'status' | 'order_index'>[],
    allParticipants: readonly (RaceParticipant & { player: Player })[],
): string[] {
    const earlierFinished = new Set(races
        .filter(race => race.status === 'finished' && race.order_index < currentRace.order_index)
        .map(race => race.id))

    const roster = earlierFinished.size
        ? participants
        : participants.toSorted((a, b) => a.player_id.localeCompare(b.player_id))
    const groups = new Map<string, { team: Team; drivers: string[] }>()
    for (const { player_id, team_id, team } of participantsInLaneOrder(roster)) {
        const group = groups.get(team_id)
        if (group) group.drivers.push(player_id)
        else groups.set(team_id, { team, drivers: [player_id] })
    }

    if (!earlierFinished.size) {
        const shuffledTeams = Array.from(groups, ([id, { drivers }]) => ({
            id, drivers, key: teamShuffleKey(currentRace.id, id),
        })).sort((a, b) => a.key - b.key || a.id.localeCompare(b.id))
        return interleaveDrivers(shuffledTeams.map(({ drivers }) => drivers))
    }

    const history = allParticipants.filter(({ race_id }) => earlierFinished.has(race_id))
    const playerScores = new Map(calculatePlayerStandings(history).map(stats => [stats.player_id, stats]))
    const teamStandings = calculateTeamStandings(Array.from(groups.values(), ({ team }) => team), history)
        .sort((a, b) => compareTeamStandings(b, a))

    return interleaveDrivers(teamStandings.map(({ team_id }) => groups.get(team_id)!.drivers.sort(
        (a, b) => comparePlayerStandings(playerScores.get(b) ?? unscored, playerScores.get(a) ?? unscored),
    )))
}

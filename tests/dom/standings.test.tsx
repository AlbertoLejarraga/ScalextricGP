import { render, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { beforeEach, expect, test, vi } from 'vitest'
import { Leaderboard } from '@/components/Leaderboard'
import type { LeaderboardStoryDialog } from '@/components/LeaderboardStory'
import type { PilotCardDialog } from '@/components/PilotCard'
import { PlayerLeaderboard } from '@/components/PlayerLeaderboard'
import { calculateTeamStandings } from '@/lib/logic/scoring'
import type { PlayerStats, RaceParticipant } from '@/types/database'

const { exportStory, exportPilot } = vi.hoisted(() => ({
    exportStory: vi.fn<(_: ComponentProps<typeof LeaderboardStoryDialog>) => null>(),
    exportPilot: vi.fn<(_: ComponentProps<typeof PilotCardDialog>) => null>(),
}))

vi.mock('@/components/LeaderboardStory', () => ({
    LeaderboardStoryDialog: (props: ComponentProps<typeof LeaderboardStoryDialog>) => exportStory(props),
}))
vi.mock('@/components/PilotCard', () => ({
    PilotCardDialog: (props: ComponentProps<typeof PilotCardDialog>) => exportPilot(props),
}))

const competition = { competitionName: 'Club GP', competitionDate: '19/12/2026' }
const pilots: PlayerStats[] = [
    {
        player_id: 'ada', player_name: 'Ada', player_number: '7', team_id: 'red', races_played: 4,
        total_points: 19, average_points: 4.75, best_rank: 1, wins: 3, current_streak: 3, avatar_url: '/avatars/ada.png',
    },
    {
        player_id: 'bea', player_name: 'Bea', player_number: '12', team_id: 'blue', races_played: 3,
        total_points: 10, average_points: 10 / 3, best_rank: 1, wins: 2, current_streak: 2,
    },
]

beforeEach(() => {
    exportStory.mockReset().mockReturnValue(null)
    exportPilot.mockReset().mockReturnValue(null)
})

test('renders only the team table header when there are no standings', () => {
    render(<Leaderboard stats={[]} />)
    const table = within(screen.getByRole('table'))
    expect(table.getByRole('columnheader', { name: 'Escudería' })).toBeInTheDocument()
    expect(table.getAllByRole('row')).toHaveLength(1)
    expect(table.queryByRole('cell')).not.toBeInTheDocument()
})

test('renders team averages per distinct scored race in standings order and passes team story metadata', () => {
    const teams = [
        { id: 'blue', name: 'Blue Comets', color: '#0000ff' },
        { id: 'red', name: 'Red Rockets', color: '#ff0000' },
        { id: 'green', name: 'Green Meteors', color: '#00ff00' },
    ].map(team => ({ ...team, slug: team.id, competition_id: 'club-gp', created_at: '2026-12-19' }))
    const result = (
        teamId: string, playerId: string, raceId: string, rank: number, points: number | null, extraPoint = false,
    ): RaceParticipant => ({
        id: `${raceId}-${playerId}`, team_id: teamId, player_id: playerId, race_id: raceId,
        result_rank: rank, result_points: points, extra_point: extraPoint,
    })
    const standings = calculateTeamStandings(teams, [
        result('red', 'ada', 'first', 1, 4, true),
        result('red', 'bea', 'first', 2, 3),
        result('blue', 'cora', 'first', 3, 2),
        result('blue', 'dana', 'first', 4, 1),
        result('red', 'ada', 'second', 3, 2),
        result('red', 'bea', 'second', 4, 1),
        result('blue', 'cora', 'second', 1, 4),
        result('blue', 'dana', 'second', 2, 3),
        result('red', 'ada', 'third', 1, null, true),
        result('green', 'ella', 'third', 2, null),
    ])

    render(<Leaderboard stats={standings} {...competition} />)

    const table = within(screen.getByRole('table'))
    expect(table.getByRole('columnheader', { name: 'Avg' })).toBeInTheDocument()
    const rows = table.getAllByRole('row').slice(1)
    expect(rows.map(row => within(row).getAllByRole('cell').map(cell => cell.textContent))).toEqual([
        ['1', 'Red Rockets', '11', '1', '5.5'],
        ['2', 'Blue Comets', '10', '1', '5.0'],
        ['3', 'Green Meteors', '0', '0', '0.0'],
    ])
    expect(exportStory).toHaveBeenCalledWith({ stats: standings, type: 'teams', ...competition })
})

test('renders only the pilot table header when there are no standings', () => {
    render(<PlayerLeaderboard stats={[]} teams={[]} />)
    const table = within(screen.getByRole('table'))
    expect(table.getByRole('columnheader', { name: 'PILOTO' })).toBeInTheDocument()
    expect(table.getAllByRole('row')).toHaveLength(1)
    expect(table.queryByRole('cell')).not.toBeInTheDocument()
    expect(exportPilot).not.toHaveBeenCalled()
})

test('ranks pilots, formats averages, shows the streak at three wins and passes export metadata', () => {
    render(<PlayerLeaderboard stats={pilots} teams={[
        { id: 'blue', name: 'Blue Comets', color: '#0000ff' },
        { id: 'red', name: 'Red Rockets', color: '#ff0000' },
    ]} {...competition} />)

    const [ada, bea] = within(screen.getByRole('table')).getAllByRole('row').slice(1)
    const scoringCells = (row: HTMLElement) => {
        const [position, , points, , wins, average] = within(row).getAllByRole('cell')
        return [position, points, wins, average].map(cell => cell.textContent)
    }
    expect(within(ada).getByText('Ada')).toBeInTheDocument()
    expect(within(bea).getByText('Bea')).toBeInTheDocument()
    expect(scoringCells(ada)).toEqual(['1', '19', '3', '4.8'])
    expect(scoringCells(bea)).toEqual(['2', '10', '2', '3.3'])
    expect(within(ada).getByTitle('3 victorias seguidas')).toBeInTheDocument()
    expect(within(bea).queryByTitle(/victorias seguidas/)).not.toBeInTheDocument()
    expect(exportStory).toHaveBeenCalledWith({ stats: pilots, type: 'pilots', ...competition })
    expect(exportPilot).toHaveBeenCalledTimes(2)
    expect(exportPilot).toHaveBeenCalledWith(expect.objectContaining({
        player: { name: 'Ada', avatar_url: '/avatars/ada.png', number: '7' },
        team: { name: 'Red Rockets', color: '#ff0000' },
        stats: pilots[0],
    }))
    expect(exportPilot).toHaveBeenCalledWith(expect.objectContaining({
        player: { name: 'Bea', avatar_url: undefined, number: '12' },
        team: { name: 'Blue Comets', color: '#0000ff' },
        stats: pilots[1],
    }))
})

test('uses neutral card branding when the driver team cannot be found', () => {
    render(<PlayerLeaderboard stats={[pilots[0]]} teams={[]} />)
    expect(exportPilot).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
        team: { name: 'SCALEXTRIC', color: '#ffffff' },
    }))
})

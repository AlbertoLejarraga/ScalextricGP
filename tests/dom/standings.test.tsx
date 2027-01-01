import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toPng } from 'html-to-image'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { Leaderboard } from '@/components/Leaderboard'
import type { LeaderboardStoryDialog } from '@/components/LeaderboardStory'
import { PilotCardDialog } from '@/components/PilotCard'
import { PlayerLeaderboard } from '@/components/PlayerLeaderboard'
import { calculateTeamStandings } from '@/lib/logic/scoring'
import type { PlayerStats, RaceParticipant } from '@/types/database'

const exportStory = vi.hoisted(() => vi.fn<(_: ComponentProps<typeof LeaderboardStoryDialog>) => null>())

vi.mock('@/components/LeaderboardStory', () => ({
    LeaderboardStoryDialog: (props: ComponentProps<typeof LeaderboardStoryDialog>) => exportStory(props),
}))
vi.mock('html-to-image', () => ({
    toPng: vi.fn(),
}))

const competition = { competitionName: 'Club GP', competitionDate: '19/12/2026' }
const pilotTeams = [
    { id: 'blue', name: 'Blue Comets', color: '#0000ff' },
    { id: 'red', name: 'Red Rockets', color: '#ff0000' },
]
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
    vi.mocked(toPng).mockReset()
})

afterEach(() => vi.restoreAllMocks())

test('renders only the team table header when there are no standings', () => {
    render(<Leaderboard stats={[]} />)
    const table = within(screen.getByRole('table'))
    expect(table.getAllByRole('columnheader').map(header => header.textContent)).toEqual([
        '#', 'ESCUDERÍA', 'PTS', 'WINS', 'AVG',
    ])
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
    expect(table.getByRole('columnheader', { name: 'AVG' })).toBeInTheDocument()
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
    expect(table.getAllByRole('columnheader').map(header => header.textContent)).toEqual([
        '#', 'PILOTO', 'PTS', 'WINS', 'AVG',
    ])
    expect(table.queryByRole('columnheader', { name: 'FICHA' })).not.toBeInTheDocument()
    expect(table.getAllByRole('row')).toHaveLength(1)
    expect(table.queryByRole('cell')).not.toBeInTheDocument()
    expect(table.queryByRole('button')).not.toBeInTheDocument()
})

test.each([
    { embedded: false, compact: false },
    { embedded: true, compact: false },
    { embedded: true, compact: true },
])('keeps only the generic table overflow wrapper (embedded=$embedded, compact=$compact)', ({ embedded, compact }) => {
    const roster = Array.from({ length: 24 }, (_, index) => ({
        ...pilots[0], player_id: `pilot-${index + 1}`, player_name: `Pilot ${index + 1}`,
    }))
    const { container } = render(<PlayerLeaderboard stats={roster} teams={pilotTeams} embedded={embedded} compact={compact} />)

    const table = screen.getByRole('table')
    expect(within(table).getAllByRole('row')).toHaveLength(roster.length + 1)
    expect(within(table).getByRole('button', { name: 'Pilot 24' })).toBeVisible()
    expect(table.parentElement).toHaveClass('overflow-auto')
    expect(container.querySelector('[class*="max-h-"], .overflow-y-auto')).not.toBeInTheDocument()
})

test('ranks pilots, formats averages, shows the streak at three wins and passes story metadata', () => {
    render(<PlayerLeaderboard stats={pilots} teams={pilotTeams} {...competition} />)

    const [ada, bea] = within(screen.getByRole('table')).getAllByRole('row').slice(1)
    const scoringCells = (row: HTMLElement) => {
        const cells = within(row).getAllByRole('cell')
        expect(cells).toHaveLength(5)
        const [position, , points, wins, average] = cells
        return [position, points, wins, average].map(cell => cell.textContent)
    }
    expect(within(ada).getByRole('button', { name: 'Ada' })).toBeInTheDocument()
    expect(within(bea).getByRole('button', { name: 'Bea' })).toBeInTheDocument()
    expect(scoringCells(ada)).toEqual(['1', '19', '3', '4.8'])
    expect(scoringCells(bea)).toEqual(['2', '10', '2', '3.3'])
    expect(within(ada).getByTitle('3 victorias seguidas')).toBeInTheDocument()
    expect(within(bea).queryByTitle(/victorias seguidas/)).not.toBeInTheDocument()
    expect(exportStory).toHaveBeenCalledWith({ stats: pilots, type: 'pilots', ...competition })
})

test('opens the correct pilot card from the row and different cells without exporting', async () => {
    const user = userEvent.setup()
    render(<PlayerLeaderboard stats={pilots} teams={pilotTeams} />)
    const [, ada, bea] = screen.getAllByRole('row')

    await user.click(ada)
    const adaCard = within(screen.getByRole('dialog', { name: 'Ficha de Piloto Pro' }))
    const adaName = adaCard.getByRole('heading', { name: 'ADA' })
    expect(adaCard.getByText('Red Rockets')).toBeVisible()
    expect(adaCard.getByText('Dorsal 7')).toBeInTheDocument()
    const bib = adaCard.getByText('7', { exact: true })
    expect(bib.closest('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(adaCard.getByRole('img', { name: 'Ada' })).toHaveAttribute('src', '/avatars/ada.png')
    expect(bib.compareDocumentPosition(adaCard.getByRole('img', { name: 'Ada' }))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    await user.click(adaName)
    expect(adaName).toBeVisible()
    await user.click(adaCard.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(within(bea).getByRole('cell', { name: '10' }))
    const beaCard = within(screen.getByRole('dialog', { name: 'Ficha de Piloto Pro' }))
    expect(beaCard.getByRole('heading', { name: 'BEA' })).toBeVisible()
    expect(beaCard.getByText('Blue Comets')).toBeVisible()
    expect(beaCard.getByText('Dorsal 12')).toBeInTheDocument()
    await user.click(beaCard.getByRole('button', { name: 'Close' }))

    await user.click(within(ada).getByRole('cell', { name: '3' }))
    expect(screen.getByRole('heading', { name: 'ADA' })).toBeVisible()
    expect(toPng).not.toHaveBeenCalled()
})

test('uses the pilot name as a native keyboard trigger and restores focus on close', async () => {
    const user = userEvent.setup()
    render(<PlayerLeaderboard stats={pilots} teams={pilotTeams} />)
    const trigger = screen.getByRole('button', { name: 'Ada' })

    await user.tab()
    expect(trigger).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('heading', { name: 'ADA' })).toBeVisible()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await waitFor(() => expect(trigger).toHaveFocus())

    await user.click(trigger)
    expect(screen.getByRole('heading', { name: 'ADA' })).toBeVisible()
})

test('exports the leaderboard portrait and stats, without race controls, only when PNG is clicked', async () => {
    const user = userEvent.setup()
    const png = 'data:image/png;base64,AA=='
    vi.mocked(toPng).mockResolvedValue(png)
    const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    render(<PlayerLeaderboard stats={pilots} teams={pilotTeams} />)

    await user.click(screen.getByRole('button', { name: 'Bea' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getAllByRole('button').map(button => button.textContent?.trim())).toEqual(['Descargar PNG', 'Close'])
    expect(within(dialog).queryByRole('combobox')).not.toBeInTheDocument()
    expect(toPng).not.toHaveBeenCalled()
    expect(download).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'Descargar PNG' }))

    expect(toPng).toHaveBeenCalledExactlyOnceWith(expect.any(HTMLDivElement), { cacheBust: true, pixelRatio: 2 })
    const [[card]] = vi.mocked(toPng).mock.calls
    const portrait = within(card)
    expect(portrait.getByRole('heading', { name: 'BEA' })).toBeVisible()
    expect(portrait.getByText('Blue Comets')).toBeVisible()
    expect(card.querySelector('svg.lucide-car-front')).toHaveAttribute('aria-hidden', 'true')
    expect(card.querySelector('svg.lucide-user-round')).toHaveAttribute('aria-hidden', 'true')
    for (const [label, value] of [['Wins', '2'], ['Points', '10'], ['Avg', '3.3'], ['Races', '3']]) {
        expect(portrait.getByText(label).previousElementSibling).toHaveTextContent(value)
    }
    expect(portrait.queryByRole('button')).not.toBeInTheDocument()
    expect(download).toHaveBeenCalledTimes(1)
    const [link] = download.mock.contexts
    expect(link).toHaveAttribute('download', 'ficha-piloto-bea.png')
    expect(link).toHaveAttribute('href', png)
    expect(dialog).toBeVisible()
})

test('uses neutral card branding when the driver team cannot be found', async () => {
    const user = userEvent.setup()
    render(<PlayerLeaderboard stats={[pilots[0]]} teams={[]} />)
    await user.click(screen.getByRole('button', { name: 'Ada' }))
    const card = within(screen.getByRole('dialog'))
    expect(card.getByText('SCALEXTRIC', { exact: true })).toBeVisible()
    expect(card.getByText('Dorsal 7')).toBeInTheDocument()
})

test('keeps the default PRO trigger and original card for callers without a variant', async () => {
    const user = userEvent.setup()
    render(<PilotCardDialog player={{ name: 'Ada', number: '7', avatar_url: '/avatars/ada.png' }}
        team={pilotTeams[1]} stats={pilots[0]} />)

    await user.click(screen.getByRole('button', { name: 'PRO' }))
    const card = within(screen.getByRole('dialog'))
    expect(card.getByRole('heading', { name: 'ADA' })).toBeVisible()
    expect(card.getByText('Pro Pilot')).toBeVisible()
    expect(card.getByText('#7')).toHaveStyle({ color: 'rgb(255, 0, 0)' })
    expect(card.queryByText('Dorsal 7')).not.toBeInTheDocument()
})

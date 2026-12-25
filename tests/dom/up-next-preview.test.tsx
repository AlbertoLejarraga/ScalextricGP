import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { moveRaceOrder } from '@/actions/competition'
import { UpNextPreview } from '@/components/UpNextPreview'
import { useUIStore } from '@/store/ui-store'
import type { RaceWithParticipants, Team } from '@/types/database'

const { moveRace } = vi.hoisted(() => ({ moveRace: vi.fn<typeof moveRaceOrder>() }))
vi.mock('@/actions/competition', () => ({ moveRaceOrder: moveRace }))

const competitionId = 'club-gp'
const createdAt = '2026-12-19T10:00:00.000Z'
const teams: Team[] = [
    { id: 'red', name: 'Red Rockets', slug: 'red', color: '#ff0000', competition_id: competitionId, created_at: createdAt },
    { id: 'blue', name: 'Blue Comets', slug: 'blue', color: '#0000ff', competition_id: competitionId, created_at: createdAt },
]

function upcomingRace(order: number, names: string[]) {
    const id = `race-${order}`
    const participants: RaceWithParticipants['participants'] = names.map((name, index) => {
        const team = teams[index]
        const playerId = name.toLowerCase()
        return {
            id: `${id}-${playerId}`,
            race_id: id,
            player_id: playerId,
            team_id: team.id,
            team,
            player: { id: playerId, name, number: `${index + 1}`, team_id: team.id, created_at: createdAt },
        }
    })
    return { id, order_index: order, race_participants: participants }
}

const races = [upcomingRace(2, ['Ada', 'Bea']), upcomingRace(3, ['Cora', 'Dani']), upcomingRace(4, ['Ada', 'Dani'])]

function queuedRace(order: number) {
    const row = screen.getByText(`#${order}`).closest('div:has(button)')
    if (!(row instanceof HTMLElement)) throw new Error(`Missing queued row for race ${order}`)
    return within(row)
}

beforeEach(() => {
    moveRace.mockReset().mockResolvedValue({ success: true })
})

afterEach(() => {
    act(() => useUIStore.setState(useUIStore.getInitialState(), true))
    vi.useRealTimers()
})

test('renders nothing when there are no upcoming races', () => {
    const { container } = render(<UpNextPreview competitionId={competitionId} races={[]} />)
    expect(container).toBeEmptyDOMElement()
})

test('shows next and queued lineups and recalculates estimates from the shared duration', () => {
    const now = new Date('2026-12-19T10:00:00.000Z')
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(now)
    const timeAfter = (minutes: number) => new Date(now.getTime() + minutes * 60_000)
        .toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

    render(<UpNextPreview competitionId={competitionId} races={races} />)

    expect(screen.getByText('A Continuación • Carrera #2')).toBeInTheDocument()
    expect(screen.getByText('Ada')).toBeInTheDocument()
    expect(screen.getByText('Bea')).toBeInTheDocument()
    expect(screen.getByText('Red Rockets')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Partidas En Cola (2)' })).toBeInTheDocument()
    expect(queuedRace(3).getByText('CORA')).toBeInTheDocument()
    expect(queuedRace(3).getByText('DANI')).toBeInTheDocument()
    expect(queuedRace(4).getByText('ADA')).toBeInTheDocument()
    expect(screen.getByText(`EST. ${timeAfter(5)}`)).toBeInTheDocument()
    expect(queuedRace(3).getByText(timeAfter(10))).toBeInTheDocument()
    expect(queuedRace(4).getByText(timeAfter(15))).toBeInTheDocument()

    act(() => useUIStore.getState().setRaceDuration(8))
    expect(screen.getByText(`EST. ${timeAfter(8)}`)).toBeInTheDocument()
    expect(queuedRace(3).getByText(timeAfter(16))).toBeInTheDocument()
    expect(queuedRace(4).getByText(timeAfter(24))).toBeInTheDocument()
})

test('moves the selected queued race, locks controls while pending and blocks moving the final race down', async () => {
    const user = userEvent.setup()
    const pending = Promise.withResolvers<Awaited<ReturnType<typeof moveRaceOrder>>>()
    moveRace.mockReturnValueOnce(pending.promise)
    render(<UpNextPreview competitionId={competitionId} races={races} />)

    const thirdUp = screen.getByRole('button', { name: 'Subir carrera 3' })
    const thirdDown = screen.getByRole('button', { name: 'Bajar carrera 3' })
    const lastUp = screen.getByRole('button', { name: 'Subir carrera 4' })
    const lastDown = screen.getByRole('button', { name: 'Bajar carrera 4' })
    expect(lastDown).toBeDisabled()
    await user.tab()
    expect(thirdUp).toHaveFocus()
    await user.tab()
    expect(thirdDown).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(moveRace).toHaveBeenCalledExactlyOnceWith(competitionId, 'race-3', 'down')
    for (const button of [thirdUp, thirdDown, lastUp, lastDown]) expect(button).toBeDisabled()
    await user.click(lastUp)
    expect(moveRace).toHaveBeenCalledTimes(1)

    await act(async () => pending.resolve({ success: true }))
    expect(lastUp).toBeEnabled()
    expect(lastDown).toBeDisabled()
    await user.click(lastDown)
    expect(moveRace).toHaveBeenCalledTimes(1)
    await user.click(lastUp)
    expect(moveRace).toHaveBeenCalledTimes(2)
    expect(moveRace).toHaveBeenNthCalledWith(2, competitionId, 'race-4', 'up')
})

test.each(['returned failure', 'rejection'])('announces a queue move %s and allows retrying', async failure => {
    const user = userEvent.setup()
    if (failure === 'returned failure') {
        moveRace.mockResolvedValueOnce({ success: false, error: 'Race not found or already finished' })
    } else {
        moveRace.mockRejectedValueOnce(new Error('Write failed'))
    }
    render(<UpNextPreview competitionId={competitionId} races={races} />)

    const move = screen.getByRole('button', { name: 'Subir carrera 3' })
    await user.click(move)
    expect(await screen.findByRole('alert')).toHaveTextContent(failure === 'returned failure'
        ? 'Race not found or already finished' : 'No se pudo mover la carrera. Vuelve a intentarlo.')
    expect(move).toBeEnabled()
    await user.click(move)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(moveRace).toHaveBeenCalledTimes(2)
})

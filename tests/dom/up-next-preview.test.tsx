import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { moveRaceOrder } from '@/actions/competition'
import { UpNextPreview } from '@/components/UpNextPreview'
import type { RaceWithParticipants, Team } from '@/types/database'

const { moveRace } = vi.hoisted(() => ({ moveRace: vi.fn<typeof moveRaceOrder>() }))
vi.mock('@/actions/competition', () => ({ moveRaceOrder: moveRace }))

const competitionId = 'club-gp'
const createdAt = '2026-12-19T10:00:00.000Z'
const teams: Team[] = [
    { id: 'red', name: 'Red Rockets', slug: 'red', color: '#ff0000', competition_id: competitionId, created_at: createdAt },
    { id: 'blue', name: 'Blue Comets', slug: 'blue', color: '#0000ff', competition_id: competitionId, created_at: createdAt },
]

function upcomingRace(order: number, names: string[], avatars: Record<string, string> = {}) {
    const id = `race-${order}`
    const participants: RaceWithParticipants['participants'] = names.map((name, index) => {
        const team = teams[index % teams.length]
        const playerId = name.toLowerCase()
        return {
            id: `${id}-${playerId}`,
            race_id: id,
            player_id: playerId,
            team_id: team.id,
            team,
            player: { id: playerId, name, number: `${index + 1}`, team_id: team.id, created_at: createdAt, avatar_url: avatars[name] },
        }
    })
    return { id, order_index: order, race_participants: participants }
}

const races = [upcomingRace(2, ['Ada', 'Bea']), upcomingRace(3, ['Cora', 'Dani']), upcomingRace(4, ['Ada', 'Dani'])]
const driverNames = ['Ada', 'Bea', 'Cora', 'Dani', 'Elsa', 'Flora', 'Gina', 'Helena', 'Inés', 'Julia']

function queuedRace(order: number) {
    const row = screen.getByRole('button', { name: `Subir carrera ${order}` }).closest('li')
    if (!(row instanceof HTMLElement)) throw new Error(`Missing queued row for race ${order}`)
    return within(row)
}

function featuredRace() {
    const section = screen.getByRole('heading', { name: /^A CONTINUACIÓN$/ }).closest('section')
    if (!section) throw new Error('Missing featured race')
    return within(section)
}

beforeEach(() => {
    moveRace.mockReset().mockResolvedValue({ success: true })
})

afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
})

test.each([false, true])('keeps the empty state and round action in the queue panel in compact mode %s', compact => {
    render(
        <UpNextPreview competitionId={competitionId} races={[]} compact={compact}
            roundAction={<button type="button">Añadir ronda extra</button>} />,
    )
    const panel = within(screen.getByRole('region', { name: 'Próximas carreras' }))
    expect(panel.getByRole('heading', { name: 'Próximas carreras' })).toBeVisible()
    expect(panel.getByText('No hay más carreras en cola')).toBeVisible()
    expect(panel.getByRole('button', { name: 'Añadir ronda extra' })).toBeEnabled()
})

test.each([false, true])('shows featured and queued lineups without visible race numbers, team names or estimates (compact: %s)', compact => {
    const avatar = '/ada.png'
    const nextRace = upcomingRace(2, ['Ada', 'Bea'], { Ada: avatar })
    render(
        <UpNextPreview competitionId={competitionId} races={[nextRace, ...races.slice(1)]} compact={compact}
            roundAction={<button type="button">Añadir ronda extra</button>} />,
    )

    const panel = within(screen.getByRole('region', { name: 'Próximas carreras' }))
    const featured = featuredRace()
    expect(featured.getByRole('img', { name: 'Ada' })).toHaveAttribute('src', avatar)
    expect(featured.getByText('Ada')).toBeInTheDocument()
    expect(featured.getByText('Bea')).toBeInTheDocument()
    expect(featured.queryByText(/^\d+$/)).not.toBeInTheDocument()
    expect(panel.getByRole('heading', { name: 'Partidas En Cola (2)' })).toBeInTheDocument()
    const queue = panel.getByRole('list', { name: 'Partidas En Cola' })
    expect(queue).toHaveClass('overflow-y-auto')
    expect(queue).toContainElement(queuedRace(3).getByRole('button', { name: 'Subir carrera 3' }))
    expect(queue).toContainElement(queuedRace(4).getByRole('button', { name: 'Bajar carrera 4' }))
    expect(panel.getByRole('button', { name: 'Añadir ronda extra' })).toBeInTheDocument()
    expect(queuedRace(3).getByText('Cora')).toBeInTheDocument()
    expect(queuedRace(3).getByText('Dani')).toBeInTheDocument()
    expect(queuedRace(4).getByText('Ada')).toBeInTheDocument()
    expect(panel.queryByText(/Red Rockets|Blue Comets|#\d+|EST\.|\d{1,2}:\d{2}/i)).not.toBeInTheDocument()
})

test.each([0, 1, 2, 3, 4, 5, 6, 7, 8, 10])('keeps %i drivers in one ordered list in both featured and queued races', count => {
    const names = driverNames.slice(0, count)
    render(<UpNextPreview competitionId={competitionId} races={[upcomingRace(2, names), upcomingRace(3, names)]} compact />)

    for (const race of [featuredRace(), queuedRace(3)]) {
        const band = race.getByRole('list')
        expect(within(band).queryAllByRole('listitem').map(tile => tile.textContent)).toEqual(names)
        if (count > 4) {
            const viewport = race.getByRole('region', { name: 'Pilotos de la carrera' })
            expect(viewport).toHaveAttribute('tabindex', '0')
            expect(viewport).toContainElement(band)
            expect(band.style.getPropertyValue('--driver-count')).toBe(String(count))
        } else {
            expect(race.queryByRole('region', { name: 'Pilotos de la carrera' })).not.toBeInTheDocument()
            expect(band.parentElement).not.toHaveAttribute('tabindex')
            expect(band.style.getPropertyValue('--driver-count')).toBe('')
        }
    }
})

function setupLineupMotion({ reduced = false, queued = false } = {}) {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'] })
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(400)
    vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(500)
    const motionPreference = Object.assign(new EventTarget(), { matches: reduced })
    vi.stubGlobal('matchMedia', (query: string) => query === '(prefers-reduced-motion: reduce)' ? motionPreference : { matches: false })

    const intersections = new Map<Element, IntersectionObserverCallback>()
    const disconnect = vi.fn()
    vi.stubGlobal('IntersectionObserver', class {
        constructor(private readonly callback: IntersectionObserverCallback) {}
        observe(element: Element) {
            intersections.set(element, this.callback)
            let scrollLeft = 0
            Object.defineProperty(element, 'scrollLeft', {
                get: () => scrollLeft,
                set: (position: number) => { scrollLeft = Math.min(100, Math.max(0, Math.round(position))) },
            })
        }
        disconnect = disconnect
    })

    const overflow = upcomingRace(2, driverNames.slice(0, 5))
    const queueRaces = queued ? [races[0], { ...overflow, order_index: 3, id: 'later' }] : [overflow]
    const props = { competitionId, races: queueRaces }
    const view = render(<UpNextPreview {...props} />)
    const race = queued ? queuedRace(3) : featuredRace()
    const viewport = race.getByRole('region', { name: 'Pilotos de la carrera' })
    return {
        viewport, disconnect, view, props, race,
        show(visible: boolean) {
            const observer = intersections.get(viewport)
            if (!observer) throw new Error('Missing lineup observer')
            observer([{ isIntersecting: visible, intersectionRatio: Number(visible) } as IntersectionObserverEntry], {} as IntersectionObserver)
        },
        preferReducedMotion(matches: boolean) {
            motionPreference.matches = matches
            motionPreference.dispatchEvent(new Event('change'))
        },
        advance(ms: number) {
            act(() => vi.advanceTimersByTime(ms))
        },
    }
}

test('dwells at both ends, turns around without wrapping, and does not restart on rerender', () => {
    const { viewport, view, props, show, advance } = setupLineupMotion()
    show(true)
    expect(viewport.scrollLeft).toBe(0)
    advance(1300)
    expect(viewport.scrollLeft).toBe(0)
    advance(1100)
    const outbound = viewport.scrollLeft
    expect(outbound).toBeGreaterThan(30)
    expect(outbound).toBeLessThan(45)
    view.rerender(<UpNextPreview {...props} compact />)
    advance(600)
    expect(viewport.scrollLeft).toBeGreaterThan(outbound)
    advance(1100)
    expect(viewport.scrollLeft).toBe(100)
    advance(1200)
    expect(viewport.scrollLeft).toBe(100)
    advance(900)
    expect(viewport.scrollLeft).toBeLessThan(100)
    expect(viewport.scrollLeft).toBeGreaterThan(0)
    advance(1900)
    expect(viewport.scrollLeft).toBe(0)
    advance(1100)
    expect(viewport.scrollLeft).toBe(0)
    advance(600)
    expect(viewport.scrollLeft).toBeGreaterThan(0)
})

test('pauses while hidden, hovered or keyboard-focused and resumes from a manual scroll in a queued race', () => {
    const { viewport, view, race, disconnect, show, advance } = setupLineupMotion({ queued: true })
    advance(4000)
    expect(viewport.scrollLeft).toBe(0)
    show(true)
    advance(2200)
    const outbound = viewport.scrollLeft
    expect(outbound).toBeGreaterThan(0)

    fireEvent.pointerEnter(viewport.parentElement!, { pointerType: 'mouse' })
    advance(3000)
    expect(viewport.scrollLeft).toBe(outbound)
    fireEvent.pointerLeave(viewport.parentElement!, { pointerType: 'mouse' })
    const reorder = race.getByRole('button', { name: 'Subir carrera 3' })
    act(() => reorder.focus())
    advance(3000)
    expect(viewport.scrollLeft).toBe(outbound)
    act(() => viewport.focus())
    viewport.scrollLeft = 48
    fireEvent.scroll(viewport)
    advance(3000)
    expect(viewport.scrollLeft).toBe(48)
    act(() => viewport.blur())
    advance(200)
    expect(viewport.scrollLeft).toBeGreaterThan(48)
    expect(viewport.scrollLeft).toBeLessThan(60)

    show(false)
    const hiddenAt = viewport.scrollLeft
    advance(4000)
    expect(viewport.scrollLeft).toBe(hiddenAt)
    view.unmount()
    expect(disconnect).toHaveBeenCalledOnce()
})

test('pauses for touch and its trailing native scroll without jumping when it resumes', () => {
    const { viewport, show, advance } = setupLineupMotion()
    show(true)
    advance(2400)
    fireEvent.pointerDown(viewport, { pointerType: 'touch', isPrimary: true, pointerId: 7 })
    viewport.scrollLeft = 65
    fireEvent.scroll(viewport)
    advance(2000)
    expect(viewport.scrollLeft).toBe(65)
    fireEvent.pointerCancel(viewport, { pointerType: 'touch', isPrimary: true, pointerId: 7 })
    advance(1000)
    viewport.scrollLeft = 75
    fireEvent.scroll(viewport)
    advance(1300)
    expect(viewport.scrollLeft).toBe(75)
    advance(300)
    expect(viewport.scrollLeft).toBeGreaterThan(75)
    expect(viewport.scrollLeft).toBeLessThan(90)
})

test('honors reduced motion at mount and when the system preference changes', () => {
    const { viewport, show, advance, preferReducedMotion } = setupLineupMotion({ reduced: true })
    show(true)
    advance(4500)
    expect(viewport.scrollLeft).toBe(0)
    viewport.scrollLeft = 25
    fireEvent.scroll(viewport)
    advance(4500)
    expect(viewport.scrollLeft).toBe(25)
    preferReducedMotion(false)
    advance(2000)
    const stoppedAt = viewport.scrollLeft
    expect(stoppedAt).toBeGreaterThan(25)
    preferReducedMotion(true)
    advance(4500)
    expect(viewport.scrollLeft).toBe(stoppedAt)
})

test.each([false, true])('keeps the decorative avatar name outside the clipped surface and player names as the accessible fallback (compact: %s)', compact => {
    const featured = upcomingRace(2, ['Cora', 'Dani'], { Cora: '/cora.png' })
    const queued = upcomingRace(3, ['Cora', 'Dani'], { Cora: '/cora.png' })
    render(<UpNextPreview competitionId={competitionId} races={[featured, queued]} compact={compact} />)

    for (const lineup of [featuredRace(), queuedRace(3)]) {
        const [avatarTile, fallbackTile] = lineup.getAllByRole('listitem')
        const avatar = within(avatarTile).getByRole('img', { name: 'Cora' })
        const overlay = avatar.parentElement?.nextElementSibling
        expect(avatar).toHaveAttribute('src', '/cora.png')
        expect(overlay).toContainElement(within(avatarTile).getByText('Cora'))
        expect(overlay).toHaveAttribute('aria-hidden', 'true')

        const fallback = within(fallbackTile).getByText('Dani')
        expect(fallback.closest('[aria-hidden="true"]')).toBeNull()
        expect(fallbackTile.firstElementChild).not.toContainElement(fallback)
        expect(within(fallbackTile).queryByRole('img')).not.toBeInTheDocument()
    }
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

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { Leaderboard } from '@/components/Leaderboard'
import { LiveStandings } from '@/components/LiveStandings'
import { PlayerLeaderboard } from '@/components/PlayerLeaderboard'

const observe = vi.fn()
const disconnect = vi.fn()
const motion = new EventTarget()
let reducedMotion = false
let resizeContent: () => void

beforeEach(() => {
    vi.useFakeTimers()
    observe.mockClear()
    disconnect.mockClear()
    reducedMotion = false
    vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
        get matches() { return query === '(prefers-reduced-motion: reduce)' && reducedMotion },
        addEventListener: motion.addEventListener.bind(motion),
        removeEventListener: motion.removeEventListener.bind(motion),
    })))
    vi.stubGlobal('ResizeObserver', class {
        constructor(callback: () => void) {
            resizeContent = callback
        }
        observe = observe
        disconnect = disconnect
    })
})

afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
})

async function advance(ms: number) {
    await act(async () => vi.advanceTimersByTime(ms))
}

function renderSlots() {
    return render(
        <>
            <LiveStandings
                pilots={<div><h2>Pilots</h2><button>Pilot card</button></div>}
                teams={<div><h2>Teams</h2><button>Team story</button></div>}
            />
            <button>Outside standings</button>
        </>,
    )
}

test('fades out, measures the incoming standings and tracks its size before revealing it', async () => {
    renderSlots()
    const region = screen.getByRole('region', { name: 'Clasificaciones de la carrera' })
    const content = screen.getByRole('heading', { name: 'Pilots' }).parentElement!.parentElement!
    const viewport = content.parentElement!
    let teamHeight = 120
    const contentHeight = () => content.textContent?.startsWith('Teams') ? teamHeight : 260
    vi.spyOn(content, 'getBoundingClientRect').mockImplementation(() => new DOMRect(0, 0, 300, contentHeight()))
    const measureViewport = vi.spyOn(viewport, 'getBoundingClientRect').mockImplementation(
        () => new DOMRect(0, 0, 300, parseFloat(viewport.style.height) || contentHeight()),
    )

    await advance(4999)
    expect(content).toHaveClass('opacity-100')
    await advance(1)
    expect(content).toHaveClass('opacity-0')
    await advance(199)
    expect(screen.getByRole('heading', { name: 'Pilots' })).toBeVisible()
    await advance(1)
    expect(measureViewport.mock.results[0].value.height).toBe(260)
    expect(content).toHaveTextContent('Teams')
    expect(screen.queryByRole('button', { name: 'Team story' })).not.toBeInTheDocument()
    expect(content).toHaveAttribute('inert')
    expect(viewport).toHaveStyle({ height: '120px' })
    expect(observe).toHaveBeenCalledWith(content)

    teamHeight = 155
    act(() => resizeContent())
    expect(viewport).toHaveStyle({ height: '155px' })
    fireEvent.transitionEnd(viewport, { propertyName: 'height' })
    expect(viewport.style.height).toBe('')
    expect(content).toHaveClass('opacity-100')
    expect(content).toHaveAttribute('inert')
    await advance(200)
    expect(content).not.toHaveAttribute('inert')
    expect(screen.getByRole('button', { name: 'Team story' })).toBeVisible()
    expect(screen.getByRole('region')).toBe(region)
    expect(disconnect).toHaveBeenCalledTimes(1)

    await advance(5000)
    await advance(200)
    expect(content).toHaveTextContent('Pilots')
    await advance(325)
    await advance(200)
    expect(screen.getByRole('heading', { name: 'Pilots' })).toBeVisible()
})

test('pauses manually and supports switching without moving keyboard focus', async () => {
    renderSlots()
    const pause = screen.getByRole('button', { name: 'Pausar rotación de clasificaciones' })
    fireEvent.click(pause)
    await advance(20_000)
    expect(screen.getByRole('heading', { name: 'Pilots' })).toBeVisible()

    const switchView = screen.getByRole('button', { name: 'Ver clasificación de escuderías' })
    act(() => switchView.focus())
    fireEvent.click(switchView)
    expect(screen.getByRole('heading', { name: 'Teams' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Ver clasificación de pilotos' })).toHaveFocus()

    fireEvent.click(screen.getByRole('button', { name: 'Reanudar rotación de clasificaciones' }))
    await advance(6000)
    expect(screen.getByRole('heading', { name: 'Teams' })).toBeVisible()
    act(() => screen.getByRole('button', { name: 'Outside standings' }).focus())
    await advance(5000)
    await advance(200)
    await advance(0)
    await advance(200)
    expect(screen.getByRole('heading', { name: 'Pilots' })).toBeVisible()
})

test('cancels a fade-out when the pointer enters and waits while focus is inside', async () => {
    renderSlots()
    const panel = screen.getByRole('region')
    const pilot = screen.getByRole('button', { name: 'Pilot card' })
    const content = pilot.parentElement!.parentElement!

    await advance(5000)
    expect(content).toHaveClass('opacity-0')
    fireEvent.pointerOver(panel, { pointerType: 'mouse' })
    expect(content).toHaveClass('opacity-100')
    await advance(6000)
    expect(pilot).toBeVisible()
    act(() => pilot.focus())
    fireEvent.pointerOut(panel, { pointerType: 'mouse' })
    await advance(6000)
    expect(pilot).toHaveFocus()
    act(() => pilot.blur())
    await advance(4999)
    expect(content).toHaveClass('opacity-100')
    await advance(1)
    expect(content).toHaveClass('opacity-0')
})

test.each(['pilot card', 'team story'] as const)('does not rotate while an open portalled %s has no focus', async dialog => {
    reducedMotion = true
    render(<LiveStandings
        pilots={<PlayerLeaderboard embedded teams={[]} stats={[{
            player_id: 'ada', player_name: 'Ada', player_number: '7', races_played: 4, team_id: 'red',
            total_points: 19, average_points: 4.75, best_rank: 1,
        }]} />}
        teams={<Leaderboard embedded stats={[]} />}
    />)
    const panel = screen.getByRole('region')
    if (dialog === 'team story') fireEvent.click(screen.getByRole('button', { name: 'Ver clasificación de escuderías' }))
    fireEvent.click(screen.getByRole('button', { name: dialog === 'pilot card' ? 'Ada' : 'Generar story de escuderías' }))
    const modal = screen.getByRole('dialog')
    expect(panel).not.toContainElement(modal)
    act(() => (document.activeElement as HTMLElement).blur())
    expect(modal).not.toContainElement(document.activeElement as HTMLElement)
    await advance(6000)
    expect(modal).toBeVisible()

    fireEvent.click(within(modal).getByRole('button', { name: 'Close' }))
    await advance(50)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    act(() => (document.activeElement as HTMLElement).blur())
    await advance(5000)
    expect(screen.getByRole('heading', { name: dialog === 'pilot card' ? 'Escuderías' : 'Pilotos' })).toBeVisible()
})

test('swaps instantly under reduced motion and clears the pending timer on unmount', async () => {
    reducedMotion = true
    const { unmount } = renderSlots()
    await advance(5000)
    expect(screen.getByRole('heading', { name: 'Teams' })).toBeVisible()
    expect(observe).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(1)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
})

test('releases the measured height and observer when reduced motion is enabled during a resize', async () => {
    const { unmount } = renderSlots()
    const content = screen.getByRole('heading', { name: 'Pilots' }).parentElement!.parentElement!
    const viewport = content.parentElement!
    vi.spyOn(content, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 300, 120))
    vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 300, 260))

    await advance(5000)
    await advance(200)
    expect(viewport).toHaveStyle({ height: '120px' })
    expect(content).toHaveAttribute('inert')

    reducedMotion = true
    act(() => motion.dispatchEvent(Object.assign(new Event('change'), { matches: true })))
    expect(viewport.style.height).toBe('')
    expect(disconnect).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('heading', { name: 'Teams' })).toBeVisible()
    expect(vi.getTimerCount()).toBe(1)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
})

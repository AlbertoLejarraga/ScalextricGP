import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { QRDisplay, QRToggle } from '@/components/QRComponents'
import { UpNextPreview } from '@/components/UpNextPreview'
import { useUIStore } from '@/store/ui-store'

vi.mock('react-qr-code', () => ({
    default: ({ value }: { value: string }) => <output>{value}</output>,
}))
vi.mock('@/actions/competition', () => ({ moveRaceOrder: vi.fn() }))

const initialUrl = window.location.href

afterEach(() => {
    act(() => useUIStore.setState(useUIStore.getInitialState(), true))
    window.history.replaceState(null, '', initialUrl)
    vi.useRealTimers()
})

test('shows and hides the QR payload through the shared store using the current live URL', async () => {
    const user = userEvent.setup()
    const url = new URL('/competition/club-gp/live?view=grid#queue', initialUrl)
    window.history.replaceState(null, '', url.href)
    render(<><QRToggle /><QRDisplay /></>)

    expect(await screen.findByText(url.href)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ocultar QR' }))
    expect(useUIStore.getState().isQRVisible).toBe(false)
    expect(screen.queryByText(url.href)).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Mostrar QR' }))
    expect(useUIStore.getState().isQRVisible).toBe(true)
    expect(await screen.findByText(url.href)).toBeInTheDocument()
})

test('stores a valid race duration entered through the live controls', async () => {
    const user = userEvent.setup()
    render(<QRToggle />)

    const duration = screen.getByRole('spinbutton', { name: 'Minutos por carrera' })
    expect(duration).toHaveValue(5)
    await user.clear(duration)
    await user.type(duration, '8')

    expect(duration).toHaveValue(8)
    expect(useUIStore.getState().raceDuration).toBe(8)
})

const nextRace = { id: 'next', order_index: 2, race_participants: [] }

test.each(['', '0', '-2'])('keeps a valid queue estimate during a duration edit of %j', invalid => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const now = new Date('2026-12-19T10:00:00.000Z')
    vi.setSystemTime(now)
    const expectedTime = new Date(now.getTime() + 5 * 60000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    render(<><QRToggle /><UpNextPreview competitionId="club-gp" races={[nextRace]} /></>)

    const field = screen.getByRole('spinbutton', { name: 'Minutos por carrera' })
    fireEvent.change(field, { target: { value: invalid } })
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(useUIStore.getState().raceDuration).toBe(5)
    expect(screen.getByText(`EST. ${expectedTime}`)).toBeInTheDocument()

    fireEvent.blur(field)
    expect(field).toHaveValue(5)
    expect(field).toHaveAttribute('aria-invalid', 'false')
})

test('shows no time when the estimated date cannot be represented', () => {
    useUIStore.getState().setRaceDuration(1e20)
    render(<UpNextPreview competitionId="club-gp" races={[nextRace]} />)
    expect(screen.getByText('EST. —')).toBeInTheDocument()
})

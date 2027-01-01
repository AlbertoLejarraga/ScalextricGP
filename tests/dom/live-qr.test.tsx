import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { QRDisplay, QRToggle } from '@/components/QRComponents'
import { useUIStore } from '@/store/ui-store'

vi.mock('react-qr-code', () => ({
    default: ({ value }: { value: string }) => <output>{value}</output>,
}))

const initialUrl = window.location.href

afterEach(() => {
    act(() => useUIStore.setState(useUIStore.getInitialState(), true))
    window.history.replaceState(null, '', initialUrl)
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

test('renders only the QR toggle, without a race duration control', () => {
    render(<QRToggle />)

    expect(screen.getByRole('button', { name: 'Ocultar QR' })).toBeEnabled()
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument()
    expect(screen.queryByText('MIN/CARRERA')).not.toBeInTheDocument()
})

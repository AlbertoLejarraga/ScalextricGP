import { act, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { WinnerModal } from '@/components/WinnerModal'

const { celebrate } = vi.hoisted(() => ({ celebrate: vi.fn() }))
vi.mock('canvas-confetti', () => ({ default: celebrate }))

const winner = { winnerName: 'Red Rockets', teamColor: '#ff0000' }

beforeEach(() => {
    celebrate.mockClear()
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
})

afterEach(() => {
    vi.useRealTimers()
})

test('opens for the winning team and stops confetti when the open prop is cleared', () => {
    const { rerender } = render(<WinnerModal {...winner} isOpen={false} />)

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    act(() => vi.advanceTimersByTime(500))
    expect(celebrate).not.toHaveBeenCalled()

    rerender(<WinnerModal {...winner} isOpen />)
    const dialog = screen.getByRole('dialog', { name: '¡Competición Finalizada!' })
    expect(within(dialog).getByText(winner.winnerName)).toBeInTheDocument()
    act(() => vi.advanceTimersByTime(500))
    expect(celebrate).toHaveBeenCalled()

    rerender(<WinnerModal {...winner} isOpen={false} />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    celebrate.mockClear()
    act(() => vi.advanceTimersByTime(500))
    expect(celebrate).not.toHaveBeenCalled()
})

test('cleans up an active confetti interval when the winner modal unmounts', () => {
    const { unmount } = render(<WinnerModal {...winner} isOpen />)
    act(() => vi.advanceTimersByTime(500))
    expect(celebrate).toHaveBeenCalled()

    unmount()
    celebrate.mockClear()
    act(() => vi.advanceTimersByTime(500))
    expect(celebrate).not.toHaveBeenCalled()
})

import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { WinnerModal } from '@/components/WinnerModal'

const { celebrate, resetConfetti } = vi.hoisted(() => {
    const resetConfetti = vi.fn()
    return { celebrate: Object.assign(vi.fn(), { reset: resetConfetti }), resetConfetti }
})
vi.mock('canvas-confetti', () => ({ default: celebrate }))

const winner = { winnerName: 'Red Rockets', teamColor: '#ff0000' }

beforeEach(() => {
    celebrate.mockClear()
    resetConfetti.mockClear()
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

test('stops emitting and clears confetti when the winner dismisses the dialog without changing the open prop', () => {
    const { rerender } = render(<WinnerModal {...winner} isOpen />)
    const dialog = screen.getByRole('dialog')
    act(() => vi.advanceTimersByTime(250))
    expect(celebrate).toHaveBeenCalledTimes(2)
    resetConfetti.mockClear()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(resetConfetti).toHaveBeenCalledOnce()
    act(() => vi.advanceTimersByTime(500))
    expect(celebrate).toHaveBeenCalledTimes(2)

    rerender(<WinnerModal {...winner} isOpen={false} />)
    rerender(<WinnerModal {...winner} isOpen />)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    act(() => vi.advanceTimersByTime(250))
    expect(celebrate).toHaveBeenCalledTimes(4)
})

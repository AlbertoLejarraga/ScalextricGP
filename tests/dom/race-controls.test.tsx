import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { addExtraRound, reorganizePendingRaces } from '@/actions/competition'
import type { undoLastRace } from '@/actions/race'
import { AddRoundButton } from '@/components/AddRoundButton'
import { ReorganizeButton } from '@/components/ReorganizeButton'
import { UndoButton } from '@/components/UndoButton'

const { addRound, reorganize, undo, refresh } = vi.hoisted(() => ({
    addRound: vi.fn<typeof addExtraRound>(),
    reorganize: vi.fn<typeof reorganizePendingRaces>(),
    undo: vi.fn<typeof undoLastRace>(),
    refresh: vi.fn<() => void>(),
}))

vi.mock('@/actions/competition', () => ({ addExtraRound: addRound, reorganizePendingRaces: reorganize }))
vi.mock('@/actions/race', () => ({ undoLastRace: undo }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

const competitionId = 'club-gp'
const confirmAction = vi.fn<(message?: string) => boolean>()
const controls = [
    { name: 'AÑADIR RONDA EXTRA', loading: 'AÑADIENDO...', action: addRound, view: <AddRoundButton competitionId={competitionId} /> },
    { name: 'Reorganizar', loading: 'Pensando...', action: reorganize, view: <ReorganizeButton competitionId={competitionId} disabled={false} /> },
]

beforeEach(() => {
    vi.resetAllMocks()
    confirmAction.mockReturnValue(true)
    vi.stubGlobal('confirm', confirmAction)
    vi.stubGlobal('alert', vi.fn())
})

afterEach(() => {
    vi.unstubAllGlobals()
})

test.each(controls)('$name does not run or refresh after confirmation is canceled', async ({ name, action, view }) => {
    const user = userEvent.setup()
    confirmAction.mockReturnValueOnce(false)
    render(view)

    const button = screen.getByRole('button', { name })
    await user.click(button)

    expect(confirmAction).toHaveBeenCalledTimes(1)
    expect(action).not.toHaveBeenCalled()
    expect(refresh).not.toHaveBeenCalled()
    expect(button).toBeEnabled()
})

test.each(controls)('$name disables while pending and refreshes after success', async ({ name, loading, action, view }) => {
    const user = userEvent.setup()
    const pending = Promise.withResolvers<Awaited<ReturnType<typeof action>>>()
    action.mockReturnValueOnce(pending.promise)
    render(view)

    await user.click(screen.getByRole('button', { name }))

    expect(confirmAction).toHaveBeenCalledBefore(action)
    expect(action).toHaveBeenCalledExactlyOnceWith(competitionId)
    expect(screen.getByRole('button', { name: loading })).toBeDisabled()
    expect(refresh).not.toHaveBeenCalled()

    await act(async () => pending.resolve({ success: true }))
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name })).toBeEnabled()
    expect(alert).not.toHaveBeenCalled()
})

test.each(controls)('$name alerts on rejection and restores the button without refreshing', async ({ name, loading, action, view }) => {
    const user = userEvent.setup()
    const pending = Promise.withResolvers<Awaited<ReturnType<typeof action>>>()
    action.mockReturnValueOnce(pending.promise)
    render(view)

    await user.click(screen.getByRole('button', { name }))
    expect(screen.getByRole('button', { name: loading })).toBeDisabled()

    await act(async () => pending.reject(new Error('Could not update the queue')))
    expect(alert).toHaveBeenCalledExactlyOnceWith('Could not update the queue')
    expect(screen.getByRole('button', { name })).toBeEnabled()
    expect(refresh).not.toHaveBeenCalled()
})

test('hides reorganization when it is disabled', () => {
    render(<ReorganizeButton competitionId={competitionId} disabled />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
})

test('does not undo while disabled or after a canceled confirmation', async () => {
    const user = userEvent.setup()
    confirmAction.mockReturnValueOnce(false)
    const { rerender } = render(<UndoButton competitionId={competitionId} disabled />)

    const button = screen.getByRole('button', { name: 'Undo' })
    expect(button).toBeDisabled()
    await user.click(button)
    expect(confirmAction).not.toHaveBeenCalled()

    rerender(<UndoButton competitionId={competitionId} disabled={false} />)
    expect(button).toBeEnabled()
    await user.click(button)
    expect(confirmAction).toHaveBeenCalledTimes(1)
    expect(undo).not.toHaveBeenCalled()
})

test('submits the confirmed undo and prevents another click while pending', async () => {
    const user = userEvent.setup()
    const pending = Promise.withResolvers<Awaited<ReturnType<typeof undoLastRace>>>()
    undo.mockReturnValueOnce(pending.promise)
    render(<UndoButton competitionId={competitionId} disabled={false} />)

    const button = screen.getByRole('button', { name: 'Undo' })
    await user.click(button)
    expect(undo).toHaveBeenCalledExactlyOnceWith(competitionId)
    expect(button).toBeDisabled()

    await user.click(button)
    expect(confirmAction).toHaveBeenCalledTimes(1)
    expect(undo).toHaveBeenCalledTimes(1)

    await act(async () => pending.resolve({ success: true }))
    expect(button).toBeEnabled()
    expect(alert).not.toHaveBeenCalled()
})

test.each([
    {
        description: 'undo rejects',
        fail: (pending: PromiseWithResolvers<Awaited<ReturnType<typeof undoLastRace>>>) => pending.reject(new Error('Undo database failure')),
        message: 'Undo database failure',
    },
    {
        description: 'no finished race can be undone',
        fail: (pending: PromiseWithResolvers<Awaited<ReturnType<typeof undoLastRace>>>) => pending.resolve({ success: false, message: 'No race to undo' }),
        message: 'No race to undo',
    },
    {
        description: 'undo rejects without an error message',
        fail: (pending: PromiseWithResolvers<Awaited<ReturnType<typeof undoLastRace>>>) => pending.reject(undefined),
        message: 'Failed to undo race result',
    },
])('displays the failure and allows a successful retry when $description', async ({ fail, message }) => {
    const user = userEvent.setup()
    const pending = Promise.withResolvers<Awaited<ReturnType<typeof undoLastRace>>>()
    undo.mockReturnValueOnce(pending.promise).mockResolvedValueOnce({ success: true })
    render(<UndoButton competitionId={competitionId} disabled={false} />)

    const button = screen.getByRole('button', { name: 'Undo' })
    await user.click(button)
    expect(button).toBeDisabled()

    await act(async () => fail(pending))
    expect(alert).toHaveBeenCalledExactlyOnceWith(message)
    expect(button).toBeEnabled()

    await user.click(button)
    expect(undo.mock.calls).toStrictEqual([[competitionId], [competitionId]])
    expect(alert).toHaveBeenCalledTimes(1)
    expect(button).toBeEnabled()
})

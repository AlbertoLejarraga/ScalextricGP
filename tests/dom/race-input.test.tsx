import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { submitRaceResult } from '@/actions/race'
import { RaceInput } from '@/components/RaceInput'
import { buildStartingGrid } from '@/lib/logic/starting-grid'
import type { RaceWithParticipants, Team } from '@/types/database'

const { submitResult } = vi.hoisted(() => ({
    submitResult: vi.fn<typeof submitRaceResult>(),
}))

vi.mock('@/actions/race', () => ({ submitRaceResult: submitResult }))
vi.mock('@/components/race-cars/car-preview-renderer', () => ({ mountCarPreview: () => ({ dispose: vi.fn() }) }))

const createdAt = '2026-01-01T00:00:00.000Z'
const raceId = 'race-1'
const team: Team = {
    id: 'team-red',
    competition_id: 'competition-1',
    name: 'Red',
    color: '#ff0000',
    slug: 'red',
    created_at: createdAt,
}

function participantsFor(id: string, names: string[]): RaceWithParticipants['participants'] {
    return names.map((name, index) => {
        const playerId = `driver-${index + 1}`
        const driverTeam = index % 2 === 0
            ? team
            : { ...team, id: 'team-blue', name: 'Blue', slug: 'blue', color: '#0000ff' }
        return {
            id: `${id}-${playerId}`,
            race_id: id,
            player_id: playerId,
            team_id: driverTeam.id,
            player: {
                id: playerId,
                team_id: driverTeam.id,
                name,
                number: String(index + 1),
                created_at: createdAt,
            },
            team: driverTeam,
        }
    })
}

const driverNames = ['Ada', 'Bea']

function raceList() {
    return within(screen.getByRole('list', { name: 'Orden de llegada' }))
}

function expectOrder(names: string[]) {
    const rows = raceList().getAllByRole('listitem')
    expect(rows).toHaveLength(names.length)
    names.forEach((name, index) => {
        expect(within(rows[index]).getByRole('button', { name: `Mover a ${name}, posición ${index + 1}` }))
            .toHaveTextContent(`${index + 1}º`)
    })
}

function handle(name: string) {
    return screen.getByRole('button', { name: new RegExp(`^Mover a ${name},`) })
}

function extraPointButton(name: string) {
    return screen.getByRole('button', { name: `Punto extra (+1) para ${name}` })
}

function fastestLapButton(name: string) {
    return screen.getByRole('button', { name: `Vuelta rápida para ${name}` })
}

function confirmResults() {
    return screen.getByRole('button', { name: 'CONFIRMAR RESULTADOS' })
}

function mockRowBoxes() {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
        const row = this.closest('li')
        if (!row?.parentElement) return new DOMRect()
        const index = [...row.parentElement.children].indexOf(row)
        return new DOMRect(10, 100 + index * 49, 420, 44)
    })
}

async function keyboardPickUp(user: ReturnType<typeof userEvent.setup>, name: string) {
    handle(name).focus()
    await user.keyboard('[Space]')
    expect(confirmResults()).toBeDisabled()
}

beforeEach(() => {
    submitResult.mockReset().mockResolvedValue({ success: true })
    vi.stubGlobal('matchMedia', (media: string) => ({
        media, matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }))
})

afterEach(() => {
    if (vi.isFakeTimers()) {
        act(() => { vi.runOnlyPendingTimers() })
    }
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
})

test('shows position, car, avatar, driver name, streak and bonuses without team labels, profile links, or grips', () => {
    const [ada, bea] = participantsFor(raceId, driverNames)
    render(
        <RaceInput
            raceId={raceId}
            raceIndex={1}
            participants={[
                { ...ada, player: { ...ada.player, avatar_url: '/ada.png', global_player_id: 'global-ada' } },
                bea,
            ]}
            playerStats={[{
                player_id: ada.player_id, player_name: ada.player.name, player_number: ada.player.number,
                team_id: ada.team_id, races_played: 10, total_points: 32, average_points: 3.2, best_rank: 1,
                wins: 7, current_streak: 3,
            }]}
        />,
    )

    expect(screen.getByRole('heading', { name: 'CARRERA 1' })).toBeVisible()
    expect(screen.getByText('EN VIVO')).toBeVisible()
    const list = screen.getByRole('list', { name: 'Orden de llegada' })
    expect(list).toHaveAccessibleDescription(/Escape para cancelar/)
    expect(document.getElementById(list.getAttribute('aria-describedby')!)).toHaveClass('sr-only')
    expect(screen.queryByText('Orden de llegada')).not.toBeInTheDocument()
    expectOrder(driverNames)
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()

    const [adaRow, beaRow] = raceList().getAllByRole('listitem')
    const car = adaRow.querySelector('svg.lucide-car-front')
    const photo = adaRow.querySelector('img')
    const name = within(adaRow).getByText('Ada')
    expect(adaRow.style.getPropertyValue('--team-color')).toBe('#ff0000')
    expect(car?.parentElement).toHaveAttribute('aria-hidden', 'true')
    expect(photo).toHaveAttribute('src', '/ada.png')
    expect(car?.compareDocumentPosition(name)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(name.compareDocumentPosition(extraPointButton('Ada'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(name).toBeVisible()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(list.querySelector('.lucide-grip-vertical')).not.toBeInTheDocument()
    expect(screen.queryByText('Red')).not.toBeInTheDocument()
    expect(screen.queryByText('Blue')).not.toBeInTheDocument()
    expect(within(adaRow).getByRole('img', { name: '3 victorias seguidas' })).toBeVisible()
    expect(beaRow.querySelector('svg.lucide-user-round')).toHaveAttribute('aria-hidden', 'true')
    expect(extraPointButton('Ada').tagName).toBe('BUTTON')
    expect(fastestLapButton('Ada').tagName).toBe('BUTTON')
})

test.each([
    ['#00FF00', '#00FF00', '#000'],
    ['#0000ff', '#0000ff', '#fff'],
    ['#767', '#767', '#fff'],
    [' #787878 ', '#787878', '#000'],
    ['#00112280', '#e2e8f0', '#000'],
    ['', '#e2e8f0', '#000'],
])('uses the supplied team fill and a contrasting color for the icons (%j)', (color, fill, iconColor) => {
    const [ada] = participantsFor(raceId, ['Ada'])
    render(<RaceInput raceId={raceId} raceIndex={1} participants={[{ ...ada, team: { ...ada.team, color } }]} />)

    const row = raceList().getByRole('listitem')
    expect(row.style.getPropertyValue('--team-color')).toBe(fill)
    expect(row.style.getPropertyValue('--team-icon-color')).toBe(iconColor)
})

test.each([6, 7, 8])('shows all %s drivers, with lane order when lanes are populated', (count) => {
    const names = Array.from({ length: count }, (_, index) => `Driver${index + 1}WithALongUnbrokenName`)
    const participants = participantsFor(raceId, names).map((participant, index) => ({
        ...participant,
        lane: count - index,
        team: { ...participant.team, name: 'TeamWithALongUnbrokenName' },
    }))
    render(<RaceInput raceId={raceId} raceIndex={1} participants={participants} />)

    expectOrder([...names].reverse())
    expect(screen.getAllByRole('button', { name: /^Punto extra/ })).toHaveLength(count)
    expect(screen.getAllByRole('button', { name: /^Vuelta rápida/ })).toHaveLength(count)
    expect(screen.queryByTitle('TeamWithALongUnbrokenName')).not.toBeInTheDocument()
    expect(screen.getByTitle(names[0])).toHaveTextContent(names[0])
    expect(confirmResults()).toBeEnabled()
})

test('submits the supplied roster order without edits when lanes are incomplete', async () => {
    const user = userEvent.setup()
    const [ada, bea] = participantsFor(raceId, driverNames)
    render(<RaceInput raceId={raceId} raceIndex={1} participants={[bea, { ...ada, lane: 1 }]} />)

    expectOrder(['Bea', 'Ada'])
    await user.click(confirmResults())
    expect(submitResult).toHaveBeenCalledExactlyOnceWith(raceId, [
        { playerId: 'driver-2', rank: 1, extraPoint: false, fastestLap: false },
        { playerId: 'driver-1', rank: 2, extraPoint: false, fastestLap: false },
    ])
})

test('rotates official finish-order cars onto the standings grid before a drag, not onto legacy lanes', async () => {
    const user = userEvent.setup()
    mockRowBoxes()
    const competitionId = 'starting-grid-rotation'
    const names = ['Ada', 'Bea', 'Cora', 'Dani']
    const previous = participantsFor(raceId, names)
    const { rerender } = render(<RaceInput competitionId={competitionId} raceId={raceId} raceIndex={1} participants={previous} />)
    const car = (name: string) => screen.getByRole('button', { name: new RegExp(`^Coche de ${name}:`) })
        .getAttribute('aria-label')?.split(': ')[1]
    const [adaCar, beaCar, coraCar, daniCar] = names.map(car)
    expect(new Set([adaCar, beaCar, coraCar, daniCar]).size).toBe(4)

    const current = { id: 'race-2', order_index: 2 }
    const participants = participantsFor(current.id, names).map((driver, index) => ({ ...driver, lane: index + 1 }))
    const results = [previous[0], previous[3], previous[2], previous[1]].map((driver, index) => ({
        ...driver, result_rank: index + 1, result_points: previous.length - index,
    }))
    const startingGridIds = buildStartingGrid(current, participants, [{ id: raceId, order_index: 1, status: 'finished' }], results)
    const previousRace = { raceId, finishOrder: results.map(({ player_id }) => player_id) }
    rerender(<RaceInput
        competitionId={competitionId} raceId={current.id} raceIndex={2}
        participants={participants} startingGridIds={startingGridIds} previousRace={previousRace}
    />)

    expectOrder(['Bea', 'Cora', 'Dani', 'Ada'])
    expect(names.map(car)).toEqual([coraCar, beaCar, adaCar, daniCar])

    await keyboardPickUp(user, 'Bea')
    await user.keyboard('[ArrowDown][Space]')

    expectOrder(['Cora', 'Bea', 'Dani', 'Ada'])
    expect(names.map(car)).toEqual([coraCar, beaCar, adaCar, daniCar])
})

test('reorders with the keyboard and submits contiguous ranks with bonuses attached to drivers', async () => {
    const user = userEvent.setup()
    mockRowBoxes()
    const participants = participantsFor(raceId, [...driverNames, 'Cora', 'Dani'])
    const { rerender } = render(<RaceInput raceId={raceId} raceIndex={1} participants={participants} />)

    await user.click(extraPointButton('Ada'))
    await user.click(extraPointButton('Bea'))
    await user.click(extraPointButton('Bea'))
    await user.click(fastestLapButton('Ada'))
    await user.click(fastestLapButton('Bea'))
    expect(extraPointButton('Ada')).toHaveAttribute('aria-pressed', 'true')
    expect(extraPointButton('Bea')).toHaveAttribute('aria-pressed', 'false')
    expect(fastestLapButton('Ada')).toHaveAttribute('aria-pressed', 'false')
    expect(fastestLapButton('Bea')).toHaveAttribute('aria-pressed', 'true')

    await keyboardPickUp(user, 'Ada')
    await user.keyboard('[ArrowDown][ArrowDown][Space]')
    expectOrder(['Bea', 'Cora', 'Ada', 'Dani'])
    await waitFor(() => expect(handle('Ada')).toHaveFocus())
    rerender(<RaceInput raceId={raceId} raceIndex={1} participants={[...participants].reverse()} />)
    expectOrder(['Bea', 'Cora', 'Ada', 'Dani'])

    await user.click(confirmResults())
    expect(submitResult).toHaveBeenCalledExactlyOnceWith(raceId, [
        { playerId: 'driver-2', rank: 1, extraPoint: false, fastestLap: true },
        { playerId: 'driver-3', rank: 2, extraPoint: false, fastestLap: false },
        { playerId: 'driver-1', rank: 3, extraPoint: true, fastestLap: false },
        { playerId: 'driver-4', rank: 4, extraPoint: false, fastestLap: false },
    ])
})

test.each(['row', 'position', 'car', 'avatar', 'name'] as const)('drags from the %s with a mouse and settles between rows', (part) => {
    vi.useFakeTimers()
    mockRowBoxes()
    const [ada, bea] = participantsFor(raceId, driverNames)
    render(<RaceInput raceId={raceId} raceIndex={1} participants={[
        { ...ada, player: { ...ada.player, avatar_url: '/ada.png' } }, bea,
    ]} />)

    const [adaRow, beaRow] = raceList().getAllByRole('listitem')
    const target = {
        row: adaRow,
        position: handle('Ada'),
        car: adaRow.querySelector('svg.lucide-car-front')!,
        avatar: adaRow.querySelector('img')!,
        name: within(adaRow).getByText('Ada'),
    }[part]
    fireEvent.mouseDown(target, { button: 0, buttons: 1, clientX: 25, clientY: 117 })
    fireEvent.mouseMove(document, { buttons: 1, clientX: 25, clientY: 132 })
    fireEvent.mouseMove(document, { buttons: 1, clientX: 25, clientY: 148 })
    expect(confirmResults()).toBeDisabled()
    expect(beaRow.style.transform).toContain('translate3d')
    expect(within(beaRow).getByRole('button', { name: 'Mover a Bea, posición 1' })).toBeVisible()
    fireEvent.mouseUp(document, { button: 0, clientX: 25, clientY: 148 })
    expectOrder(['Bea', 'Ada'])
})

test('does not drop outside the list', () => {
    vi.useFakeTimers()
    mockRowBoxes()
    render(<RaceInput raceId={raceId} raceIndex={1} participants={participantsFor(raceId, driverNames)} />)

    const target = handle('Ada')
    fireEvent.mouseDown(target, { button: 0, buttons: 1, clientX: 25, clientY: 117 })
    fireEvent.mouseMove(document, { buttons: 1, clientX: 25, clientY: 132 })
    fireEvent.mouseMove(document, { buttons: 1, clientX: 25, clientY: 280 })
    fireEvent.mouseUp(document, { button: 0, clientX: 25, clientY: 280 })
    expectOrder(driverNames)
})

test('cancels a keyboard drag without changing the order', async () => {
    const user = userEvent.setup()
    mockRowBoxes()
    render(<RaceInput raceId={raceId} raceIndex={1} participants={participantsFor(raceId, driverNames)} />)

    await keyboardPickUp(user, 'Bea')
    await user.keyboard('[ArrowUp][Escape]')
    expectOrder(driverNames)
    expect(confirmResults()).toBeEnabled()
})

const touchAt = (clientY: number) => ({ touches: [{ clientX: 25, clientY }] })

test('reorders after holding the driver name with a touch when reduced motion is enabled', () => {
    vi.stubGlobal('matchMedia', (media: string) => ({
        media, matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }))
    vi.useFakeTimers()
    mockRowBoxes()
    render(<RaceInput raceId={raceId} raceIndex={1} participants={participantsFor(raceId, driverNames)} />)

    const target = screen.getByText('Ada')
    fireEvent.touchStart(target, touchAt(117))
    expect(confirmResults()).toBeEnabled()
    act(() => vi.advanceTimersByTime(200))
    expect(confirmResults()).toBeDisabled()
    expect(fireEvent.touchMove(target, touchAt(165))).toBe(false)
    fireEvent.touchEnd(target)
    expectOrder(['Bea', 'Ada'])
})

test('allows an immediate touch swipe to scroll instead of reordering', () => {
    vi.useFakeTimers()
    mockRowBoxes()
    render(<RaceInput raceId={raceId} raceIndex={1} participants={participantsFor(raceId, driverNames)} />)

    const target = screen.getByText('Ada')
    fireEvent.touchStart(target, touchAt(117))
    expect(fireEvent.touchMove(target, touchAt(165))).toBe(true)
    act(() => vi.advanceTimersByTime(200))
    expect(confirmResults()).toBeEnabled()
    fireEvent.touchEnd(target)
    expectOrder(driverNames)
})

test('both bonuses ignore mouse drags and touch holds while remaining clickable', async () => {
    const user = userEvent.setup()
    mockRowBoxes()
    render(<RaceInput raceId={raceId} raceIndex={1} participants={participantsFor(raceId, driverNames)} />)

    const fastest = fastestLapButton('Ada')
    const extra = extraPointButton('Ada')
    const fastestLabel = within(fastest).getByText('Vuelta')
    for (const target of [extra, fastestLabel]) {
        await user.pointer([
            { keys: '[MouseLeft>]', target, coords: { clientX: 25, clientY: 117 } },
            { target, coords: { clientX: 25, clientY: 132 } },
            { target: document.body, coords: { clientX: 25, clientY: 165 } },
        ])
        expect(confirmResults()).toBeEnabled()
        await user.pointer({ keys: '[/MouseLeft]', target: document.body, coords: { clientX: 25, clientY: 165 } })
    }

    vi.useFakeTimers()
    for (const target of [extra, fastestLabel]) {
        fireEvent.touchStart(target, touchAt(117))
        act(() => vi.advanceTimersByTime(200))
        expect(confirmResults()).toBeEnabled()
        expect(fireEvent.touchMove(target, touchAt(165))).toBe(true)
        fireEvent.touchEnd(target)
    }
    vi.useRealTimers()

    await user.click(extra)
    await user.click(fastestLabel)
    expect(extra).toHaveAttribute('aria-pressed', 'true')
    expect(fastest).toHaveAttribute('aria-pressed', 'true')
    expectOrder(driverNames)
})

test('does not confirm an empty roster', async () => {
    const user = userEvent.setup()
    render(<RaceInput raceId={raceId} raceIndex={1} participants={[]} />)

    expect(raceList().queryByRole('listitem')).not.toBeInTheDocument()
    expect(confirmResults()).toBeDisabled()
    await user.click(confirmResults())
    expect(submitResult).not.toHaveBeenCalled()
})

test('locks while saving and preserves a reordered draft for retry after failure', async () => {
    const user = userEvent.setup()
    mockRowBoxes()
    const firstSave = Promise.withResolvers<Awaited<ReturnType<typeof submitRaceResult>>>()
    submitResult.mockReturnValueOnce(firstSave.promise)
    render(<RaceInput raceId={raceId} raceIndex={1} participants={participantsFor(raceId, driverNames)} />)

    await keyboardPickUp(user, 'Ada')
    await user.keyboard('[ArrowDown][Space]')
    await user.click(extraPointButton('Ada'))
    await user.click(fastestLapButton('Ada'))
    await user.dblClick(confirmResults())

    const saving = screen.getByRole('button', { name: 'GUARDANDO...' })
    expect(saving).toBeDisabled()
    expect(handle('Ada')).toBeDisabled()
    expect(extraPointButton('Ada')).toBeDisabled()
    expect(fastestLapButton('Ada')).toBeDisabled()
    expect(submitResult).toHaveBeenCalledTimes(1)

    await act(async () => firstSave.reject(new Error('Could not save result')))
    expect(screen.getByRole('alert')).toHaveTextContent('Could not save result')
    expectOrder(['Bea', 'Ada'])
    expect(extraPointButton('Ada')).toHaveAttribute('aria-pressed', 'true')
    expect(fastestLapButton('Ada')).toHaveAttribute('aria-pressed', 'true')
    await user.click(confirmResults())

    expect(submitResult).toHaveBeenCalledTimes(2)
    expect(submitResult).toHaveBeenNthCalledWith(2, raceId, [
        { playerId: 'driver-2', rank: 1, extraPoint: false, fastestLap: false },
        { playerId: 'driver-1', rank: 2, extraPoint: true, fastestLap: true },
    ])
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('resets order, bonuses and saving when the same drivers move to a new race', async () => {
    const user = userEvent.setup()
    mockRowBoxes()
    const firstSave = Promise.withResolvers<Awaited<ReturnType<typeof submitRaceResult>>>()
    submitResult.mockReturnValueOnce(firstSave.promise)
    const { rerender } = render(<RaceInput raceId={raceId} raceIndex={1} participants={participantsFor(raceId, driverNames)} />)

    await keyboardPickUp(user, 'Ada')
    await user.keyboard('[ArrowDown][Space]')
    await user.click(extraPointButton('Ada'))
    await user.click(fastestLapButton('Bea'))
    await user.click(confirmResults())
    expect(screen.getByRole('button', { name: 'GUARDANDO...' })).toBeDisabled()

    rerender(<RaceInput raceId="race-2" raceIndex={2} participants={participantsFor('race-2', driverNames)} />)
    await act(async () => firstSave.reject(new Error('Old race error')))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expectOrder(driverNames)
    for (const name of driverNames) {
        expect(extraPointButton(name)).toHaveAttribute('aria-pressed', 'false')
        expect(fastestLapButton(name)).toHaveAttribute('aria-pressed', 'false')
    }

    await user.click(confirmResults())
    expect(submitResult).toHaveBeenCalledTimes(2)
    expect(submitResult).toHaveBeenNthCalledWith(2, 'race-2', [
        { playerId: 'driver-1', rank: 1, extraPoint: false, fastestLap: false },
        { playerId: 'driver-2', rank: 2, extraPoint: false, fastestLap: false },
    ])
})

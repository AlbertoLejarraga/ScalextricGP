import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { RaceInput } from '@/components/RaceInput'
import { CAR_CATALOG } from '@/lib/race-cars/catalog'
import type { RaceWithParticipants } from '@/types/database'

vi.mock('@/actions/race', () => ({ submitRaceResult: vi.fn() }))
vi.mock('@/components/race-cars/CarPreview', () => ({
    CarPreview: ({ car, mode }: { car: { nickname: string }; mode?: string }) => (
        <span aria-hidden="true" data-preview={car.nickname} data-mode={mode ?? 'row'} />
    ),
}))

const created = '2026-01-01T00:00:00Z'

function drivers(raceId: string, names: string[]): RaceWithParticipants['participants'] {
    const team = { id: 'team', name: 'Team', competition_id: 'competition', color: '#237ebd', slug: 'team', created_at: created }
    return names.map((name, index) => {
        const id = `${raceId}-${index}`
        return {
            id, player_id: id, race_id: raceId, team_id: team.id, team, lane: index + 1,
            player: { id, name, number: `${index + 1}`, avatar_url: `/${name}.png`, team_id: team.id, created_at: created },
        }
    })
}

function carButton(name: string) {
    return screen.getByRole('button', { name: new RegExp(`^Coche de ${name}:`) })
}

function chosenCar(name: string) {
    return carButton(name).getAttribute('aria-label')?.split(': ')[1]
}

beforeEach(() => {
    Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        value: vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    })
})

test('opens the wheel from a car without starting a drag, swaps cars, and restores focus', async () => {
    const user = userEvent.setup()
    render(<RaceInput competitionId="swap" raceId="first" raceIndex={1} participants={drivers('first', ['Ada', 'Bea'])} />)

    const adaCar = chosenCar('Ada')
    const beaCar = chosenCar('Bea')
    expect(adaCar).not.toBe(beaCar)
    const trigger = carButton('Ada')
    fireEvent.mouseDown(trigger, { button: 0, buttons: 1, clientX: 25, clientY: 117 })
    fireEvent.mouseMove(document, { buttons: 1, clientX: 25, clientY: 170 })
    expect(screen.getByRole('button', { name: 'CONFIRMAR RESULTADOS' })).toBeEnabled()
    fireEvent.mouseUp(document)

    await user.click(trigger)
    const dialog = within(screen.getByRole('dialog', { name: 'Elegir coche para Ada' }))
    expect(dialog.queryByRole('button', { name: /cerrar/i })).not.toBeInTheDocument()
    expect(trigger.querySelector('[data-mode="row"]')).toHaveAttribute('data-preview', adaCar)
    const choices = dialog.getAllByRole('button', { pressed: false }).concat(dialog.getByRole('button', { pressed: true }))
    expect(choices).toHaveLength(CAR_CATALOG.length)
    expect(dialog.getByRole('button', { pressed: true })).toHaveFocus()
    for (const { nickname, model } of CAR_CATALOG) {
        const choice = dialog.getByRole('button', { name: new RegExp(`^${nickname}, ${model}`) })
        expect(choice).toBeVisible()
        expect(choice).toBeEmptyDOMElement()
        expect(choice.nextElementSibling).toHaveAttribute('aria-hidden', 'true')
        expect(choice.nextElementSibling?.querySelector('[data-mode="wheel"]')).toHaveAttribute('data-preview', nickname)
    }

    await user.click(dialog.getByRole('button', { name: new RegExp(`^${beaCar}, .*Intercambiar con Bea`) }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(chosenCar('Ada')).toBe(beaCar)
    expect(chosenCar('Bea')).toBe(adaCar)
    expect(trigger.querySelector('[data-mode="row"]')).toHaveAttribute('data-preview', beaCar)
    await waitFor(() => expect(trigger).toHaveFocus())
})

test('opens by keyboard, moves around the wheel, and cancels without changing the car', async () => {
    const user = userEvent.setup()
    render(<RaceInput competitionId="keyboard-wheel" raceId="first" raceIndex={1} participants={drivers('first', ['Ada', 'Bea'])} />)

    const trigger = carButton('Ada')
    const assigned = chosenCar('Ada')
    trigger.focus()
    await user.keyboard('{Enter}')
    const dialog = within(screen.getByRole('dialog', { name: 'Elegir coche para Ada' }))
    expect(dialog.getByRole('button', { pressed: true })).toHaveFocus()
    const currentIndex = CAR_CATALOG.findIndex(({ nickname }) => nickname === assigned)
    const next = CAR_CATALOG[(currentIndex + 1) % CAR_CATALOG.length]
    await user.keyboard('{ArrowRight}')
    expect(dialog.getByRole('button', { name: new RegExp(`^${next.nickname},`) })).toHaveFocus()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(trigger).toHaveFocus())
    expect(chosenCar('Ada')).toBe(assigned)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(trigger)
    const content = screen.getByRole('dialog')
    expect(content.previousElementSibling).not.toBeNull()
    await user.click(content.previousElementSibling!)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(trigger).toHaveFocus())
    expect(chosenCar('Ada')).toBe(assigned)
})

test('shows the same row preview in the keyboard drag overlay', async () => {
    const user = userEvent.setup()
    const { container } = render(<RaceInput competitionId="drag-car" raceId="first" raceIndex={1} participants={drivers('first', ['Ada', 'Bea'])} />)

    const assigned = chosenCar('Ada')
    screen.getByRole('button', { name: /^Mover a Ada,/ }).focus()
    await user.keyboard('[Space]')
    const previews = () => [...container.querySelectorAll('[data-mode="row"]')]
        .filter(element => element.getAttribute('data-preview') === assigned)
    expect(previews()).toHaveLength(2)
    expect(previews().some(element => element.closest('div[aria-hidden="true"]'))).toBe(true)
    await user.keyboard('{Escape}')
    await waitFor(() => expect(previews()).toHaveLength(1))
})

test('rotates the cars in the official finish order onto the next grid, then keeps them on roster reordering', async () => {
    const previous = drivers('first', ['Ada', 'Bea', 'Cora'])
    const next = drivers('second', ['Dani', 'Eve', 'Faye'])
    const { rerender } = render(<RaceInput competitionId="rotate" raceId="first" raceIndex={1} participants={previous} />)
    const adaCar = chosenCar('Ada')
    const beaCar = chosenCar('Bea')
    const coraCar = chosenCar('Cora')
    const previousRace = { raceId: 'first', finishOrder: [previous[2].player_id, previous[0].player_id, previous[1].player_id] }
    const secondProps = { competitionId: 'rotate', raceId: 'second', raceIndex: 2, previousRace }

    rerender(<RaceInput {...secondProps} participants={[next[1], next[2], next[0]]} />)
    expect([chosenCar('Dani'), chosenCar('Eve'), chosenCar('Faye')]).toEqual([beaCar, coraCar, adaCar])

    rerender(<RaceInput {...secondProps} participants={next.map(driver => ({ ...driver, lane: 4 - driver.lane! }))} />)
    expect([chosenCar('Dani'), chosenCar('Eve'), chosenCar('Faye')]).toEqual([beaCar, coraCar, adaCar])
})

test('the ninth driver retains the car icon and may take an occupied car without duplicating it', async () => {
    const user = userEvent.setup()
    const names = Array.from({ length: 9 }, (_, i) => `Conductor ${i + 1}`)
    render(<RaceInput competitionId="overflow" raceId="first" raceIndex={1} participants={drivers('first', names)} />)

    const ninth = carButton(names[8])
    expect(ninth.querySelector('svg.lucide-car-front')).toBeInTheDocument()
    expect(chosenCar(names[8])).toBe('sin asignar')
    const nextCar = chosenCar(names[0])
    await user.click(ninth)
    await user.click(screen.getByRole('button', { name: new RegExp(`^${nextCar}, .*Intercambiar con ${names[0]}`) }))
    expect(chosenCar(names[8])).toBe(nextCar)
    expect(chosenCar(names[0])).toBe('sin asignar')
})

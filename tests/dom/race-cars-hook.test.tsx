import { act, render, renderHook } from '@testing-library/react'
import { StrictMode } from 'react'
import { renderToString } from 'react-dom/server'
import { afterEach, expect, test, vi } from 'vitest'
import { CAR_CATALOG } from '@/lib/race-cars/catalog'
import { useRaceCars } from '@/lib/race-cars/use-race-cars'

const [a, b, c, d] = CAR_CATALOG.map(({ id }) => id)

afterEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
})

test('starts once under StrictMode, retains assignments on reorder, and restores them on undo/remount', () => {
    const props = { competitionId: 'strict', raceId: 'first', driverIds: ['p1', 'p2', 'p3'] }
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.999)
    const writes = vi.spyOn(Storage.prototype, 'setItem')
    const first = renderHook(useRaceCars, { initialProps: props, wrapper: StrictMode })
    const original = first.result.current
    expect(original.assignments).toEqual({ p1: a, p2: b, p3: c })
    expect(random).toHaveBeenCalledTimes(7)
    expect(writes).toHaveBeenCalledTimes(1)

    first.rerender({ ...props, driverIds: ['p3', 'p2', 'p1'] })
    expect(first.result.current.assignments).toBe(original.assignments)
    expect(first.result.current.selectCar).toBe(original.selectCar)
    act(() => first.result.current.selectCar('p1', d))
    expect(first.result.current.assignments).toEqual({ p1: d, p2: b, p3: c })
    first.unmount()

    const next = renderHook(useRaceCars, {
        initialProps: {
            ...props,
            raceId: 'second',
            previousRace: { raceId: 'first', finishOrder: ['p3', 'p2', 'p1'] },
        },
        wrapper: StrictMode,
    })
    expect(next.result.current.assignments).toEqual({ p1: d, p2: c, p3: b })
    next.unmount()

    const reopened = renderHook(useRaceCars, { initialProps: props, wrapper: StrictMode })
    expect(reopened.result.current.assignments).toEqual({ p1: d, p2: b, p3: c })
    expect(random).toHaveBeenCalledTimes(7)
    expect(writes).toHaveBeenCalledTimes(3)
})

test('prerenders without storage or RNG and hydrates a persisted snapshot without mismatch', () => {
    const getItem = vi.spyOn(Storage.prototype, 'getItem')
    const random = vi.spyOn(Math, 'random')
    const onRecoverableError = vi.fn()
    function Car() {
        const { assignments } = useRaceCars({ competitionId: 'hydrate', raceId: 'first', driverIds: ['p1'] })
        return <span>{assignments.p1 ?? 'No car yet'}</span>
    }

    localStorage.setItem('scalextricgp:race-cars:hydrate', JSON.stringify({
        version: 1,
        races: { first: { p1: b } },
    }))
    const container = document.createElement('div')
    container.innerHTML = renderToString(<Car />)
    expect(container.textContent).toBe('No car yet')
    expect(getItem).not.toHaveBeenCalled()
    expect(random).not.toHaveBeenCalled()

    render(<Car />, { container, hydrate: true, onRecoverableError })
    expect(container.textContent).toBe(b)
    expect(getItem).toHaveBeenCalledOnce()
    expect(onRecoverableError).not.toHaveBeenCalled()
    expect(random).not.toHaveBeenCalled()
})

test('retains the active snapshot across remounts when localStorage is inaccessible', () => {
    const props = { competitionId: 'unavailable', raceId: 'first', driverIds: ['p1'] }
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => { throw new Error('Blocked') })
    const first = renderHook(useRaceCars, { initialProps: props })
    act(() => first.result.current.selectCar('p1', b))
    first.unmount()

    const second = renderHook(useRaceCars, { initialProps: props })
    expect(second.result.current.assignments.p1).toBe(b)
})

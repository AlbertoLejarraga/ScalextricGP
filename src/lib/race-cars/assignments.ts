import { CAR_CATALOG, getRaceCar } from './catalog'

export type RaceCarAssignments = Readonly<Partial<Record<string, string | null>>>

export type RaceCarInput = {
    competitionId: string
    raceId: string
    driverIds: readonly string[]
    previousRace?: { raceId: string; finishOrder: readonly string[] }
}

export function toAssignments(entries: Iterable<readonly [string, string | null]>): RaceCarAssignments {
    return Object.freeze(Object.setPrototypeOf(Object.fromEntries(entries), null))
}

export const EMPTY_ASSIGNMENTS = toAssignments([])

const carIds = CAR_CATALOG.map(({ id }) => id)

function unusedCars(slots: readonly (string | null)[]) {
    const taken = new Set(slots)
    return carIds.filter(id => !taken.has(id))
}

function shuffledCars(random: () => number) {
    const cars = [...carIds]
    for (let i = cars.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1))
        const car = cars[i]
        cars[i] = cars[j]
        cars[j] = car
    }
    return cars
}

export function initialAssignments(
    drivers: readonly string[],
    finishOrder: readonly string[],
    previous: RaceCarAssignments | undefined,
    random: () => number,
): RaceCarAssignments {
    const previousSlots = finishOrder.map(driver => previous?.[driver] ?? null)
    if (!previousSlots.some(car => car !== null)) {
        const cars = shuffledCars(random)
        return toAssignments(drivers.map((driver, i) => [driver, cars[i] ?? null]))
    }

    const shifted = [previousSlots[previousSlots.length - 1], ...previousSlots.slice(0, -1)]
    if (drivers.length === shifted.length) {
        return toAssignments(drivers.map((driver, i) => [driver, shifted[i]]))
    }

    const cars = unusedCars(shifted.slice(0, drivers.length))
    return toAssignments(drivers.map((driver, i) => [driver, shifted[i] ?? cars.shift() ?? null]))
}

export function reconcileAssignments(drivers: readonly string[], current: RaceCarAssignments): RaceCarAssignments {
    if (drivers.length === Object.keys(current).length && drivers.every(driver => Object.hasOwn(current, driver))) {
        return current
    }

    const cars = unusedCars(drivers.map(driver => current[driver] ?? null))
    return toAssignments(drivers.map(driver => [
        driver,
        Object.hasOwn(current, driver) ? current[driver] ?? null : cars.shift() ?? null,
    ]))
}

export function chooseCar(current: RaceCarAssignments, playerId: string, carId: string): RaceCarAssignments {
    if (!Object.hasOwn(current, playerId) || !getRaceCar(carId) || current[playerId] === carId) return current

    return toAssignments(Object.entries(current).map(([driver, car]) => [
        driver,
        driver === playerId ? carId : car === carId ? current[playerId] ?? null : car ?? null,
    ]))
}

import {
    EMPTY_ASSIGNMENTS, chooseCar, initialAssignments, reconcileAssignments, toAssignments,
    type RaceCarAssignments, type RaceCarInput,
} from './assignments'
import { getRaceCar } from './catalog'

const STORAGE_VERSION = 1
type StorageAccess = Pick<Storage, 'getItem' | 'setItem'>
type RaceSnapshots = Map<string, RaceCarAssignments>

function storageKey(competitionId: string) {
    return `scalextricgp:race-cars:${competitionId}`
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function parseAssignments(value: unknown): RaceCarAssignments | undefined {
    if (!isRecord(value)) return

    const seen = new Set<string>()
    const entries: [string, string | null][] = []
    for (const [driver, car] of Object.entries(value)) {
        if (car !== null) {
            if (typeof car !== 'string' || !getRaceCar(car) || seen.has(car)) return
            seen.add(car)
        }
        entries.push([driver, car])
    }
    return toAssignments(entries)
}

function readSnapshots(getStorage: () => StorageAccess | undefined, competitionId: string): RaceSnapshots {
    const races: RaceSnapshots = new Map()
    try {
        const raw = getStorage()?.getItem(storageKey(competitionId))
        if (!raw) return races

        const payload: unknown = JSON.parse(raw)
        if (!isRecord(payload) || payload.version !== STORAGE_VERSION || !isRecord(payload.races)) return races

        for (const [raceId, value] of Object.entries(payload.races)) {
            const assignments = parseAssignments(value)
            if (assignments) races.set(raceId, assignments)
        }
    } catch {
        return races
    }
    return races
}

export function createRaceCarStore(getStorage: () => StorageAccess | undefined, random = () => Math.random()) {
    const competitions = new Map<string, RaceSnapshots>()
    const listeners = new Set<() => void>()

    function publish() {
        listeners.forEach(listener => listener())
    }

    function save(competitionId: string, races: RaceSnapshots) {
        try {
            getStorage()?.setItem(storageKey(competitionId), JSON.stringify({
                version: STORAGE_VERSION,
                races: Object.fromEntries(races),
            }))
        } catch {
            // The in-memory snapshot remains available if browser storage is blocked or full.
        }
        publish()
    }

    return {
        subscribe(listener: () => void) {
            listeners.add(listener)
            return () => { listeners.delete(listener) }
        },
        getAssignments(competitionId: string, raceId: string) {
            return competitions.get(competitionId)?.get(raceId) ?? EMPTY_ASSIGNMENTS
        },
        ensureRace({ competitionId, raceId, driverIds, previousRace }: RaceCarInput) {
            const cached = competitions.get(competitionId)
            const races = cached ?? readSnapshots(getStorage, competitionId)
            if (!cached) competitions.set(competitionId, races)

            const drivers = [...new Set(driverIds)]
            const current = races.get(raceId)
            if (!current && drivers.length === 0) {
                if (!cached) publish()
                return
            }

            const previous = previousRace && previousRace.raceId !== raceId ? races.get(previousRace.raceId) : undefined
            const next = current
                ? reconcileAssignments(drivers, current)
                : initialAssignments(drivers, previousRace?.finishOrder ?? [], previous, random)

            if (next !== current) {
                races.set(raceId, next)
                save(competitionId, races)
            } else if (!cached) {
                publish()
            }
        },
        selectCar(competitionId: string, raceId: string, playerId: string, carId: string) {
            const races = competitions.get(competitionId)
            const current = races?.get(raceId)
            if (!races || !current) return

            const next = chooseCar(current, playerId, carId)
            if (next === current) return

            races.set(raceId, next)
            save(competitionId, races)
        },
    }
}

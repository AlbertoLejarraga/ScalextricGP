import { expect, test, vi } from 'vitest'
import { createRaceCarStore } from '@/lib/race-cars/assignment-store'
import { CAR_CATALOG, getRaceCar } from '@/lib/race-cars/catalog'

const [a, b, c, d, e, f, g, h] = CAR_CATALOG.map(({ id }) => id)
const competitionId = 'competition'
const key = 'scalextricgp:race-cars:competition'
const roster = { competitionId, raceId: 'race-1', driverIds: ['p1', 'p2', 'p3'] }
const oversizedRoster = { ...roster, driverIds: Array.from({ length: 10 }, (_, i) => `p${i + 1}`) }
const lastIndex = () => 0.999

function fakeStorage() {
    const data = new Map<string, string>()
    return {
        getItem: vi.fn((name: string) => data.get(name) ?? null),
        setItem: vi.fn((name: string, value: string) => { data.set(name, value) }),
    }
}

test('exposes eight unique cars with the exact asset paths and labels', () => {
    expect(CAR_CATALOG.map(({ nickname, model, modelUrl }) => [nickname, model, modelUrl])).toEqual([
        ['Rayo Canario', 'Chevrolet Corvette', '/cars/01-rayo-canario-corvette.glb'],
        ['Pantera Rosa', 'Audi R8', '/cars/02-pantera-rosa-r8.glb'],
        ['Tricolor 999', 'Audi', '/cars/03-tricolor-999-audi.glb'],
        ['Naranja Mecánica', 'Mercedes-AMG', '/cars/04-naranja-mecanica-amg.glb'],
        ['Avispa de Acero', 'Audi R8', '/cars/05-avispa-de-acero-r8.glb'],
        ['Camaleón Neón', 'Mercedes-AMG', '/cars/06-camaleon-neon-amg.glb'],
        ['Diablo Carmesí', 'Mercedes-AMG', '/cars/07-diablo-carmesi-amg.glb'],
        ['Trueno Azul', 'Mercedes-AMG', '/cars/08-trueno-azul-amg.glb'],
    ])
    expect(new Set(CAR_CATALOG.map(({ id }) => id)).size).toBe(8)
    for (const car of CAR_CATALOG) {
        expect(Object.isFrozen(car)).toBe(true)
        expect(getRaceCar(car.id)).toBe(car)
    }
    expect(Object.isFrozen(CAR_CATALOG)).toBe(true)
    expect(getRaceCar('unknown')).toBeUndefined()
})

test('shuffles the catalog without replacement, leaving over-capacity drivers unassigned', () => {
    const random = vi.fn(() => 0)
    const store = createRaceCarStore(() => undefined, random)
    store.ensureRace({ ...oversizedRoster, driverIds: [...oversizedRoster.driverIds, 'p1'] })
    expect(Object.values(store.getAssignments(competitionId, 'race-1'))).toEqual([b, c, d, e, f, g, h, a, null, null])
    expect(random).toHaveBeenCalledTimes(7)
})

test('rotates in official finish order onto current start slots, not by player identity', () => {
    const store = createRaceCarStore(() => undefined, lastIndex)
    store.ensureRace(roster)
    store.ensureRace({
        ...roster,
        raceId: 'race-2',
        driverIds: ['p1', 'p4', 'p3'],
        previousRace: { raceId: 'race-1', finishOrder: ['p3', 'p1', 'p2'] },
    })
    expect(store.getAssignments(competitionId, 'race-2')).toEqual({ p1: b, p4: c, p3: a })
})

test('keeps intentional empty slots after shifting an equally oversized race', () => {
    const store = createRaceCarStore(() => undefined, lastIndex)
    store.ensureRace(oversizedRoster)
    store.ensureRace({
        ...oversizedRoster,
        raceId: 'race-2',
        previousRace: { raceId: 'race-1', finishOrder: oversizedRoster.driverIds },
    })
    expect(Object.values(store.getAssignments(competitionId, 'race-2'))).toEqual([null, a, b, c, d, e, f, g, h, null])
})

test('keeps overlapping shifted slots and fills holes or added slots on lineup size changes', () => {
    const store = createRaceCarStore(() => undefined, lastIndex)
    store.ensureRace(oversizedRoster)
    store.ensureRace({
        ...roster,
        raceId: 'smaller',
        previousRace: { raceId: 'race-1', finishOrder: oversizedRoster.driverIds },
    })
    expect(store.getAssignments(competitionId, 'smaller')).toEqual({ p1: c, p2: a, p3: b })
    store.ensureRace({
        ...roster,
        raceId: 'larger',
        driverIds: ['p4', 'p5', 'p6', 'p7', 'p8'],
        previousRace: { raceId: 'smaller', finishOrder: ['p2', 'p1', 'p3'] },
    })
    expect(store.getAssignments(competitionId, 'larger')).toEqual({ p4: b, p5: a, p6: c, p7: d, p8: e })
})

test('assigns only newcomers for a changed lineup and preserves existing unassigned drivers', () => {
    const store = createRaceCarStore(() => undefined, lastIndex)
    store.ensureRace(oversizedRoster)
    store.ensureRace({ ...roster, driverIds: ['p9', 'p2', 'p7', 'new'] })
    expect(store.getAssignments(competitionId, 'race-1')).toEqual({ p9: null, p2: b, p7: g, new: a })

    store.ensureRace({ ...roster, driverIds: ['p2', 'p7', 'new', 'x', 'y', 'z', 'u', 'v', 'w'] })
    const assignments = store.getAssignments(competitionId, 'race-1')
    expect(assignments.p9).toBeUndefined()
    expect(assignments.w).toBeNull()
    expect(new Set(Object.values(assignments).filter(Boolean)).size).toBe(8)
})

test('swaps held cars, replaces with a free one, and ignores invalid or unchanged selections', () => {
    const storage = fakeStorage()
    const store = createRaceCarStore(() => storage, lastIndex)
    store.ensureRace(roster)
    const listener = vi.fn()
    const unsubscribe = store.subscribe(listener)
    store.selectCar(competitionId, 'race-1', 'p2', a)
    expect(store.getAssignments(competitionId, 'race-1')).toEqual({ p1: b, p2: a, p3: c })
    store.selectCar(competitionId, 'race-1', 'p2', d)
    const selected = store.getAssignments(competitionId, 'race-1')
    expect(selected).toEqual({ p1: b, p2: d, p3: c })

    store.selectCar(competitionId, 'race-1', 'p2', d)
    store.selectCar(competitionId, 'race-1', 'p2', 'unknown')
    store.selectCar(competitionId, 'race-1', 'unknown', a)
    store.selectCar(competitionId, 'absent', 'p1', a)
    expect(store.getAssignments(competitionId, 'race-1')).toBe(selected)
    expect(listener).toHaveBeenCalledTimes(2)
    expect(storage.setItem).toHaveBeenCalledTimes(3)

    unsubscribe()
    store.selectCar(competitionId, 'race-1', 'p2', a)
    expect(listener).toHaveBeenCalledTimes(2)
})

test('moves the null slot to the prior owner when the chooser has no car', () => {
    const store = createRaceCarStore(() => undefined, lastIndex)
    store.ensureRace(oversizedRoster)
    store.selectCar(competitionId, 'race-1', 'p9', c)
    const assignments = store.getAssignments(competitionId, 'race-1')
    expect(assignments.p3).toBeNull()
    expect(assignments.p9).toBe(c)
    expect(assignments.p10).toBeNull()
})

test('reloads versioned race history across undo and isolates overlapping race IDs by competition', () => {
    const storage = fakeStorage()
    const store = createRaceCarStore(() => storage, lastIndex)
    const reloadRandom = vi.fn(() => 0)
    const second = {
        ...roster,
        raceId: 'race-2',
        previousRace: { raceId: 'race-1', finishOrder: ['p1', 'p2', 'p3'] },
    }
    store.ensureRace(roster)
    store.ensureRace(second)
    store.selectCar(competitionId, 'race-2', 'p1', h)

    const reloaded = createRaceCarStore(() => storage, reloadRandom)
    reloaded.ensureRace({ ...second, previousRace: { raceId: 'race-1', finishOrder: ['p3', 'p2', 'p1'] } })
    expect(reloaded.getAssignments(competitionId, 'race-2')).toEqual({ p1: h, p2: a, p3: b })
    reloaded.ensureRace({ ...roster, driverIds: ['p3', 'p1', 'p2'] })
    expect(reloaded.getAssignments(competitionId, 'race-1')).toEqual({ p1: a, p2: b, p3: c })
    expect(reloadRandom).not.toHaveBeenCalled()
    expect(storage.setItem).toHaveBeenCalledTimes(3)
    expect(storage.setItem).toHaveBeenLastCalledWith(key, expect.stringContaining('"version":1'))

    reloaded.ensureRace({ ...second, competitionId: 'other' })
    expect(reloaded.getAssignments('other', 'race-2')).toEqual({ p1: b, p2: c, p3: d })
    expect(storage.setItem).toHaveBeenLastCalledWith('scalextricgp:race-cars:other', expect.any(String))
})

test.each([
    ['malformed JSON', '{'],
    ['an unsupported version', '{"version":99,"races":{}}'],
    ['an invalid race collection', '{"version":1,"races":[]}'],
    ['no snapshot for the official previous race', '{"version":1,"races":{}}'],
    ['only null cars in history', '{"version":1,"races":{"prior":{"p1":null}}}'],
    ['an unknown stored car', '{"version":1,"races":{"prior":{"p1":"invalid"}}}'],
    ['a duplicate stored car', JSON.stringify({ version: 1, races: { prior: { p1: a, p2: a } } })],
    ['an invalid assignment shape', '{"version":1,"races":{"prior":null}}'],
])('starts from a shuffle with %s', (_, raw) => {
    const storage = fakeStorage()
    storage.setItem(key, raw)
    const store = createRaceCarStore(() => storage, () => 0)
    store.ensureRace({ ...roster, previousRace: { raceId: 'prior', finishOrder: ['p1', 'p2'] } })
    expect(store.getAssignments(competitionId, 'race-1')).toEqual({ p1: b, p2: c, p3: d })
})

test('keeps valid snapshots alongside invalid ones and treats IDs as opaque keys', () => {
    const storage = fakeStorage()
    storage.setItem(key, `{"version":1,"races":{"__proto__":{"constructor":"${a}"},"broken":{"p1":false}}}`)
    const store = createRaceCarStore(() => storage, lastIndex)
    store.ensureRace({ ...roster, raceId: '__proto__', driverIds: ['constructor'] })
    expect(store.getAssignments(competitionId, '__proto__').constructor).toBe(a)
    expect(store.getAssignments(competitionId, '__proto__').toString).toBeUndefined()
    expect(store.getAssignments(competitionId, 'broken')).toEqual({})
})

test('uses memory when browser storage access or writes fail', () => {
    const storage = fakeStorage()
    storage.getItem.mockImplementation(() => { throw new Error('Blocked') })
    storage.setItem.mockImplementation(() => { throw new Error('Full') })
    const store = createRaceCarStore(() => storage, lastIndex)

    store.ensureRace({ ...roster, driverIds: [] })
    expect(store.getAssignments(competitionId, 'race-1')).toEqual({})
    store.ensureRace(roster)
    store.selectCar(competitionId, 'race-1', 'p1', h)
    store.ensureRace({ ...roster, driverIds: ['p3', 'p2', 'p1'] })
    expect(store.getAssignments(competitionId, 'race-1')).toEqual({ p1: h, p2: b, p3: c })
})

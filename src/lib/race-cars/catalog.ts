import catalog from './catalog.json'

export type RaceCar = Readonly<{
    id: string
    nickname: string
    model: string
    modelUrl: string
}>

export const CAR_CATALOG: readonly RaceCar[] = Object.freeze(catalog.map(car => Object.freeze(car)))

const carsById = new Map(CAR_CATALOG.map(car => [car.id, car]))

export function getRaceCar(id: string): RaceCar | undefined {
    return carsById.get(id)
}

'use client'

import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { createRaceCarStore } from './assignment-store'
import { EMPTY_ASSIGNMENTS, type RaceCarInput } from './assignments'

const store = createRaceCarStore(() => typeof window === 'undefined' ? undefined : window.localStorage)
const getServerSnapshot = () => EMPTY_ASSIGNMENTS

type RaceCarHookInput = Omit<RaceCarInput, 'competitionId'> & { competitionId?: string }

export function useRaceCars({ competitionId, raceId, driverIds, previousRace }: RaceCarHookInput) {
    const getSnapshot = useCallback(() => competitionId
        ? store.getAssignments(competitionId, raceId)
        : EMPTY_ASSIGNMENTS, [competitionId, raceId])
    const assignments = useSyncExternalStore(store.subscribe, getSnapshot, getServerSnapshot)

    useEffect(() => {
        if (competitionId) store.ensureRace({ competitionId, raceId, driverIds, previousRace })
    }, [competitionId, raceId, driverIds, previousRace])

    const selectCar = useCallback((playerId: string, carId: string) => {
        if (competitionId) store.selectCar(competitionId, raceId, playerId, carId)
    }, [competitionId, raceId])

    return { assignments, selectCar }
}

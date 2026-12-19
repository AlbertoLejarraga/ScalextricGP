import { afterEach, expect, test } from 'vitest'
import { useUIStore } from '@/store/ui-store'

afterEach(() => {
    useUIStore.setState(useUIStore.getInitialState(), true)
})

test('defaults to a visible QR code and five-minute races', () => {
    expect(useUIStore.getState()).toMatchObject({ isQRVisible: true, raceDuration: 5 })
})

test('toggles QR visibility both ways and stores the configured duration', () => {
    const { toggleQR, setRaceDuration } = useUIStore.getState()
    toggleQR()
    expect(useUIStore.getState().isQRVisible).toBe(false)
    setRaceDuration(3.5)
    toggleQR()
    expect(useUIStore.getState()).toMatchObject({ isQRVisible: true, raceDuration: 3.5 })
})

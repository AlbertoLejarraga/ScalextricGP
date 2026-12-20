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

test.each([NaN, Infinity, -Infinity, -2, 0, 0.05])('keeps the previous duration when given %s', invalid => {
    const { setRaceDuration } = useUIStore.getState()
    setRaceDuration(0.1)
    setRaceDuration(invalid)
    expect(useUIStore.getState().raceDuration).toBe(0.1)
})

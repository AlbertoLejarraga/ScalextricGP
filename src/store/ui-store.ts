import { create } from 'zustand'

export const minRaceDuration = 0.1

export function isValidRaceDuration(duration: number) {
    return Number.isFinite(duration) && duration >= minRaceDuration
}

interface UIState {
    isQRVisible: boolean
    toggleQR: () => void
    raceDuration: number // in minutes
    setRaceDuration: (duration: number) => void
}

export const useUIStore = create<UIState>((set) => ({
    isQRVisible: true, // Default to visible
    toggleQR: () => set((state) => ({ isQRVisible: !state.isQRVisible })),
    raceDuration: 5, // Default to 5 minutes
    setRaceDuration: (duration: number) => {
        if (isValidRaceDuration(duration)) set({ raceDuration: duration })
    },
}))

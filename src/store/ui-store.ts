import { create } from 'zustand'

interface UIState {
    isQRVisible: boolean
    toggleQR: () => void
}

export const useUIStore = create<UIState>((set) => ({
    isQRVisible: true, // Default to visible
    toggleQR: () => set((state) => ({ isQRVisible: !state.isQRVisible })),
}))

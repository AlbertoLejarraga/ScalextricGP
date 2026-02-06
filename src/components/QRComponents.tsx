'use client'

import { useUIStore } from "@/store/ui-store"
import { QrCode, Eye, EyeOff } from "lucide-react"
import { PersistentQR } from "./PersistentQR"
import { Button } from "./ui/button"

export function QRToggle() {
    const { isQRVisible, toggleQR, raceDuration, setRaceDuration } = useUIStore()

    return (
        <div className="flex items-center gap-1 sm:gap-4 bg-white/5 p-1 rounded-lg border border-white/10">
            <div className="flex items-center gap-2 pl-2 pr-1 border-r border-white/10">
                <span className="text-neutral-400 sm:inline text-[10px] font-black uppercase tracking-wider hidden xs:inline">MIN/CARRERA</span>
                <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    value={raceDuration}
                    onChange={(e) => setRaceDuration(parseFloat(e.target.value) || 0)}
                    className="w-12 h-7 bg-black/40 border border-neutral-700 rounded text-center text-xs font-bold text-white focus:outline-none focus:border-blue-500 transition-colors"
                />
            </div>
            <Button
                variant="ghost"
                size="sm"
                onClick={toggleQR}
                className="text-neutral-400 hover:text-white hover:bg-white/5 gap-2 h-8"
            >
                <QrCode className="w-4 h-4" />
                <span className="hidden sm:inline text-[10px] font-black uppercase tracking-wider">
                    {isQRVisible ? 'Ocultar QR' : 'Mostrar QR'}
                </span>
            </Button>
        </div>
    )
}

export function QRDisplay() {
    const { isQRVisible } = useUIStore()

    if (!isQRVisible) return null

    return (
        <div className="fixed bottom-4 right-4 z-50 hidden md:block opacity-80 hover:opacity-100 transition-opacity animate-in slide-in-from-bottom-2 fade-in duration-300">
            <div className="bg-white p-2 rounded-lg shadow-xl">
                <PersistentQR />
            </div>
        </div>
    )
}

'use client'

import { isValidRaceDuration, minRaceDuration, useUIStore } from "@/store/ui-store"
import { QrCode } from "lucide-react"
import { useState } from "react"
import { PersistentQR } from "./PersistentQR"
import { Button } from "./ui/button"

export function QRToggle() {
    const { isQRVisible, toggleQR, raceDuration, setRaceDuration } = useUIStore()
    const [draftDuration, setDraftDuration] = useState<string | null>(null)

    return (
        <div className="flex items-center gap-1 sm:gap-4 bg-white/5 p-1 rounded-lg border border-white/10">
            <div className="flex items-center gap-2 pl-2 pr-1 border-r border-white/10">
                <span className="text-neutral-400 sm:inline text-[10px] font-black uppercase tracking-wider hidden xs:inline">MIN/CARRERA</span>
                <input
                    type="number"
                    aria-label="Minutos por carrera"
                    aria-invalid={draftDuration !== null && !isValidRaceDuration(Number(draftDuration))}
                    step="0.1"
                    min={minRaceDuration}
                    value={draftDuration ?? raceDuration}
                    onChange={({ currentTarget }) => {
                        setDraftDuration(currentTarget.value)
                        setRaceDuration(currentTarget.valueAsNumber)
                    }}
                    onBlur={() => setDraftDuration(null)}
                    className="w-12 h-7 bg-black/40 border border-neutral-700 rounded text-center text-xs font-bold text-neutral-100 focus:outline-none focus:border-blue-500 transition-colors"
                />
            </div>
            <Button
                variant="ghost"
                size="sm"
                onClick={toggleQR}
                className="text-neutral-400 hover:text-neutral-100 hover:bg-white/5 gap-2 h-8"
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

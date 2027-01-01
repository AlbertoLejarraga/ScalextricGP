'use client'

import { useUIStore } from "@/store/ui-store"
import { QrCode } from "lucide-react"
import { PersistentQR } from "./PersistentQR"
import { Button } from "./ui/button"

export function QRToggle() {
    const isQRVisible = useUIStore(state => state.isQRVisible)
    const toggleQR = useUIStore(state => state.toggleQR)
    const label = isQRVisible ? 'Ocultar QR' : 'Mostrar QR'

    return (
        <div className="flex items-center bg-white/5 p-1 rounded-lg border border-white/10">
            <Button
                variant="ghost"
                size="sm"
                onClick={toggleQR}
                aria-label={label}
                className="text-neutral-400 hover:text-neutral-100 hover:bg-white/5 gap-2 h-8"
            >
                <QrCode aria-hidden="true" className="w-4 h-4" />
                <span className="hidden sm:inline text-[10px] font-black uppercase tracking-wider">
                    {label}
                </span>
            </Button>
        </div>
    )
}

export function QRDisplay() {
    const isQRVisible = useUIStore(state => state.isQRVisible)

    if (!isQRVisible) return null

    return (
        <div className="fixed bottom-4 right-4 z-50 hidden md:block opacity-80 hover:opacity-100 transition-opacity animate-in slide-in-from-bottom-2 fade-in duration-300">
            <div className="bg-white p-2 rounded-lg shadow-xl">
                <PersistentQR />
            </div>
        </div>
    )
}

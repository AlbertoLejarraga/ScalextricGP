'use client'

import { useUIStore } from "@/store/ui-store"
import { QrCode, Eye, EyeOff } from "lucide-react"
import { PersistentQR } from "./PersistentQR"
import { Button } from "./ui/button"

export function QRToggle() {
    const { isQRVisible, toggleQR } = useUIStore()

    return (
        <Button
            variant="ghost"
            size="sm"
            onClick={toggleQR}
            className="text-neutral-400 hover:text-white hover:bg-white/10 gap-2"
        >
            <QrCode className="w-4 h-4" />
            <span className="hidden sm:inline text-xs font-bold uppercase tracking-wider">
                {isQRVisible ? 'Ocultar QR' : 'Mostrar QR'}
            </span>
        </Button>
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

'use client'

import { useEffect, useState } from 'react'
import QRCode from 'react-qr-code'

export function PersistentQR() {
    const [url, setUrl] = useState('')

    useEffect(() => {
        setUrl(window.location.href)
    }, [])

    if (!url) return null

    return (
        <div className="hidden xl:flex flex-col items-center bg-white/5 backdrop-blur border border-white/10 p-4 rounded-xl">
            <div className="bg-white p-2 rounded">
                <QRCode value={url} size={120} />
            </div>
            <p className="text-[10px] text-neutral-400 mt-2 font-mono tracking-wider uppercase">Escanear para Unirse</p>
        </div>
    )
}

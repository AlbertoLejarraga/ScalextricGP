'use client'

import { useState, useEffect } from 'react'
import QRCode from 'react-qr-code'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { QrCode as QrIcon } from 'lucide-react'

export function ShareButton() {
    const [url, setUrl] = useState('')

    useEffect(() => {
        setUrl(window.location.href)
    }, [])

    if (!url) return null

    return (
        <Dialog>
            <DialogTrigger asChild>
                <Button variant="outline" size="icon" className="border-neutral-700 bg-neutral-800 hover:bg-neutral-700 text-white">
                    <QrIcon className="w-4 h-4" />
                </Button>
            </DialogTrigger>
            <DialogContent className="bg-white text-black sm:max-w-xs flex flex-col items-center">
                <DialogHeader>
                    <DialogTitle className="text-center pb-4 text-black">Escanear para Unirse</DialogTitle>
                </DialogHeader>
                <div className="p-4 bg-white rounded border border-neutral-200">
                    <QRCode value={url} size={200} />
                </div>
                <p className="text-xs text-neutral-500 mt-4 break-all text-center px-4">
                    {url}
                </p>
            </DialogContent>
        </Dialog>
    )
}

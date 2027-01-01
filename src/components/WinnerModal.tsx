'use client'

import { useEffect, useState } from 'react'
import confetti from 'canvas-confetti'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { Trophy } from 'lucide-react'

type WinnerDetails = { winnerName: string; teamColor: string };

export function WinnerModal({ isOpen, ...winner }: WinnerDetails & { isOpen: boolean }) {
    return isOpen ? <WinnerDialog {...winner} /> : null;
}

function WinnerDialog({ winnerName, teamColor }: WinnerDetails) {
    const [open, setOpen] = useState(true);

    useEffect(() => {
        if (!open) return;

        const duration = 5 * 1000;
        const animationEnd = Date.now() + duration;
        const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 0 };

        const randomInRange = (min: number, max: number) => Math.random() * (max - min) + min;

        const interval = setInterval(() => {
            const timeLeft = animationEnd - Date.now();

            if (timeLeft <= 0) {
                clearInterval(interval);
                return;
            }

            const particleCount = 50 * (timeLeft / duration);

            confetti({ ...defaults, particleCount, origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 } });
            confetti({ ...defaults, particleCount, origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 } });
        }, 250);

        return () => {
            clearInterval(interval);
            confetti.reset();
        };
    }, [open]);

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent className="bg-neutral-900 border-yellow-500/50 text-neutral-100 sm:max-w-md text-center flex flex-col items-center">
                <DialogHeader>
                    <div className="mx-auto bg-yellow-500/20 p-4 rounded-full mb-4 w-fit">
                        <Trophy className="w-12 h-12 text-yellow-500" />
                    </div>
                    <DialogTitle className="text-3xl sm:text-4xl bg-gradient-to-r from-yellow-200 via-yellow-500 to-yellow-200 bg-clip-text text-transparent drop-shadow-[0_1px_2px_#0008] text-center">
                        ¡Competición Finalizada!
                    </DialogTitle>
                </DialogHeader>
                <div className="space-y-4 py-4 w-full">
                    <DialogDescription className="text-neutral-400">Y el ganador es...</DialogDescription>
                    <div className="text-4xl sm:text-6xl font-bold wrap-anywhere" style={{ color: teamColor, textShadow: `0 1px 2px #0008, 0 0 12px ${teamColor}40` }}>
                        {winnerName}
                    </div>
                    <p className="text-sm text-neutral-200">Una carrera legendaria.</p>
                </div>
            </DialogContent>
        </Dialog>
    )
}

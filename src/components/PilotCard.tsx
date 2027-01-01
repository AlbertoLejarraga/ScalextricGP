'use client'

import { useRef, type ReactElement } from 'react'
import { toPng } from 'html-to-image'
import type { Player, Team, PlayerStats } from "@/types/database"
import { Share2, Download, Trophy, Target, Zap, Users } from 'lucide-react'
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"

interface PilotCardProps {
    player: Pick<Player, 'name' | 'number' | 'avatar_url'>;
    team: Pick<Team, 'name' | 'color'>;
    stats: PlayerStats;
}

export function PilotCard({ player, team, stats }: PilotCardProps) {
    const cardRef = useRef<HTMLDivElement>(null)

    const handleDownload = async () => {
        if (cardRef.current === null) return

        try {
            const dataUrl = await toPng(cardRef.current, { cacheBust: true, pixelRatio: 2 })
            const link = document.createElement('a')
            link.download = `ficha-piloto-${player.name.toLowerCase()}.png`
            link.href = dataUrl
            link.click()
        } catch (err) {
            console.error('Error generating image', err)
        }
    }

    const avg = (stats.total_points / (stats.races_played || 1)).toFixed(1)

    return (
        <div className="flex flex-col items-center gap-4">
            {/* THE CARD DESIGN */}
            <div
                ref={cardRef}
                className="w-[320px] h-[480px] bg-neutral-950 rounded-[2.5rem] p-6 relative overflow-hidden border-2 border-white/10 flex flex-col items-center shadow-2xl"
                style={{
                    background: `linear-gradient(135deg, #050505 0%, #111111 100%)`,
                }}
            >
                {/* Decorative Elements */}
                <div
                    className="absolute -top-20 -right-20 w-64 h-64 rounded-full opacity-20 blur-3xl"
                    style={{ backgroundColor: team.color }}
                />
                <div
                    className="absolute top-0 left-0 w-full h-full opacity-10"
                    style={{
                        backgroundImage: `radial-gradient(circle at 2px 2px, ${team.color} 1px, transparent 0)`,
                        backgroundSize: '24px 24px'
                    }}
                />

                {/* Team Logo / Badge */}
                <div className="absolute top-8 left-8 flex flex-col items-start gap-1 z-10">
                    <div className="w-12 h-1 px-1 rounded-full mb-1" style={{ backgroundColor: team.color }}></div>
                    <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">{team.name}</span>
                </div>

                <div className="absolute top-8 right-8 z-10">
                    <span className="text-4xl font-black italic opacity-20" style={{ color: team.color }}>#{player.number}</span>
                </div>

                {/* Pilot Photo */}
                <div className="mt-12 relative group">
                    <div
                        className="absolute inset-0 rounded-3xl blur-2xl opacity-40 animate-pulse"
                        style={{ backgroundColor: team.color }}
                    />
                    <div
                        className="w-48 h-48 rounded-3xl border-4 border-white/10 relative z-10 overflow-hidden bg-neutral-900 shadow-2xl"
                    >
                        {player.avatar_url ? (
                            <img src={player.avatar_url} className="w-full h-full object-cover" alt={player.name} />
                        ) : (
                            <div className="w-full h-full flex items-center justify-center text-6xl font-black text-white/10">
                                {player.number}
                            </div>
                        )}
                        {/* Streak Badge in card */}
                        {(stats as any).current_streak >= 3 && (
                            <div className="absolute top-2 right-2 bg-black/60 backdrop-blur-md px-2 py-1 rounded-lg border border-yellow-500/50 flex items-center gap-1">
                                <span className="text-xs">🔥</span>
                                <span className="text-[10px] font-black text-yellow-500">STREAK</span>
                            </div>
                        )}
                    </div>
                </div>

                {/* Name */}
                <div className="mt-6 text-center z-10">
                    <h3 className="text-[2rem] font-bold text-white italic leading-none wrap-anywhere text-shadow-[0_1px_2px_#0008] mb-1">
                        {player.name.toUpperCase()}
                    </h3>
                    <div className="flex items-center justify-center gap-2">
                        <div className="h-0.5 w-8 rounded-full" style={{ backgroundColor: team.color }}></div>
                        <span className="text-[10px] font-bold text-neutral-500 tracking-[0.3em] uppercase">Pro Pilot</span>
                        <div className="h-0.5 w-8 rounded-full" style={{ backgroundColor: team.color }}></div>
                    </div>
                </div>

                {/* Stats Grid */}
                <div className="mt-8 grid grid-cols-4 gap-2 w-full px-1 z-10">
                    <div className="flex flex-col items-center">
                        <Trophy className="w-4 h-4 text-yellow-500 mb-1" />
                        <span className="text-base font-black text-white">{(stats as any).wins || 0}</span>
                        <span className="text-[7px] font-bold text-neutral-500 uppercase tracking-widest">Wins</span>
                    </div>
                    <div className="flex flex-col items-center border-x border-white/5">
                        <Target className="w-4 h-4 text-blue-500 mb-1" />
                        <span className="text-base font-black text-white">{stats.total_points}</span>
                        <span className="text-[7px] font-bold text-neutral-500 uppercase tracking-widest">Points</span>
                    </div>
                    <div className="flex flex-col items-center border-r border-white/5">
                        <Zap className="w-4 h-4 text-purple-500 mb-1" />
                        <span className="text-base font-black text-white">{avg}</span>
                        <span className="text-[7px] font-bold text-neutral-500 uppercase tracking-widest">Avg</span>
                    </div>
                    <div className="flex flex-col items-center">
                        <Users className="w-4 h-4 text-emerald-500 mb-1" />
                        <span className="text-base font-black text-white">{stats.races_played}</span>
                        <span className="text-[7px] font-bold text-neutral-500 uppercase tracking-widest">Races</span>
                    </div>
                </div>

                {/* Footer Logo */}
                <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-1 opacity-20">
                    <span className="text-[8px] font-semibold tracking-[0.4em] text-white">SCALEXTRIC GP</span>
                </div>
            </div>

            {/* Actions */}
            <div className="flex gap-2">
                <Button
                    onClick={handleDownload}
                    className="bg-white text-black hover:bg-neutral-200 font-bold gap-2 rounded-full px-6"
                >
                    <Download className="w-4 h-4" /> Descargar PNG
                </Button>
            </div>
        </div>
    )
}

export function PilotCardDialog({ player, team, stats, trigger }: PilotCardProps & { trigger?: ReactElement }) {
    return (
        <Dialog>
            <DialogTrigger asChild>
                {trigger ?? (
                    <Button
                        variant="outline"
                        size="sm"
                        className="bg-white/5 border-white/10 hover:bg-white/10 text-[10px] h-7 px-2 font-bold"
                    >
                        PRO
                    </Button>
                )}
            </DialogTrigger>
            <DialogContent aria-describedby={undefined} className="bg-neutral-900 border-neutral-800 text-neutral-100 sm:max-w-md flex flex-col items-center pt-10">
                <DialogHeader>
                    <DialogTitle className="hidden">Ficha de Piloto Pro</DialogTitle>
                </DialogHeader>
                <PilotCard player={player} team={team} stats={stats} />
            </DialogContent>
        </Dialog>
    )
}

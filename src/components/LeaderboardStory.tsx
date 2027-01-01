'use client'

import { useRef } from 'react'
import { toPng } from 'html-to-image'
import { PlayerStats } from "@/types/database"
import { Share2, Download, Trophy, Users } from 'lucide-react'
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"

interface LeaderboardStoryProps {
    stats: any[];
    type: 'pilots' | 'teams';
    competitionName?: string;
    competitionDate?: string;
}

export function LeaderboardStory({ stats, type, competitionName, competitionDate }: LeaderboardStoryProps) {
    const cardRef = useRef<HTMLDivElement>(null)

    const handleDownload = async () => {
        if (cardRef.current === null) return

        try {
            const dataUrl = await toPng(cardRef.current, { cacheBust: true, pixelRatio: 3 })
            const link = document.createElement('a')
            link.download = `leaderboard-story-${type}.png`
            link.href = dataUrl
            link.click()
        } catch (err) {
            console.error('Error generating image', err)
        }
    }

    const top3 = stats.slice(0, 3)

    return (
        <div className="flex flex-col items-center gap-4">
            {/* THE STORY DESIGN (9:16) */}
            <div
                ref={cardRef}
                className="w-[360px] h-[640px] bg-neutral-950 p-8 relative overflow-hidden flex flex-col items-center shadow-2xl"
                style={{
                    background: `linear-gradient(180deg, #050505 0%, #0f172a 100%)`,
                }}
            >
                {/* Decorative Elements */}
                <div className="absolute top-0 left-0 w-full h-full opacity-10 pointer-events-none">
                    <div className="absolute top-[10%] left-[-10%] w-64 h-64 bg-blue-500 rounded-full blur-[100px]" />
                    <div className="absolute bottom-[10%] right-[-10%] w-64 h-64 bg-purple-500 rounded-full blur-[100px]" />
                </div>

                {/* Header */}
                <div className="z-10 text-center mt-12 mb-10 w-full">
                    <div className="flex items-center justify-center gap-2 mb-2">
                        <Trophy className="w-6 h-6 text-yellow-500" />
                        <span className="text-xs font-semibold tracking-[0.3em] text-blue-400 uppercase">Scalextric GP</span>
                    </div>
                    <h2 className="text-[2.375rem] font-bold text-white italic leading-none text-shadow-[0_1px_2px_#0008] px-4">
                        TOP 3 {type === 'teams' ? 'ESCUDERÍAS' : 'PILOTOS'}
                    </h2>
                    <div className="mt-4 h-1 w-24 bg-gradient-to-r from-blue-600 to-purple-600 mx-auto rounded-full"></div>
                </div>

                {/* List */}
                <div className="w-full space-y-4 z-10 flex-1 px-2">
                    {top3.map((s, i) => (
                        <div
                            key={s.player_id || s.team_id || i}
                            className={`flex items-center gap-3 bg-white/5 border border-white/10 rounded-2xl p-4 backdrop-blur-sm ${i === 0 ? 'ring-2 ring-yellow-500/30 bg-yellow-500/5' : ''}`}
                        >
                            <div className={`w-8 h-8 shrink-0 rounded-xl flex items-center justify-center font-black text-base ${i === 0 ? 'bg-yellow-500 text-black' : 'bg-neutral-800 text-white opacity-40'}`}>
                                {i + 1}
                            </div>

                            {type === 'pilots' && (
                                <div className="relative shrink-0">
                                    {(s as any).avatar_url ? (
                                        <img src={(s as any).avatar_url} className="w-12 h-12 rounded-xl object-cover border border-white/20" />
                                    ) : (
                                        <div className="w-12 h-12 rounded-xl bg-neutral-800 border border-white/20 flex items-center justify-center font-black text-white">
                                            {(s as any).player_number || s.player_name?.charAt(0) || '?'}
                                        </div>
                                    )}
                                    {(s as any).current_streak >= 3 && (
                                        <div className="absolute -top-1 -right-1 bg-black rounded-lg px-1 flex items-center shadow-lg border border-yellow-500/50">
                                            <span className="text-[8px]">🔥</span>
                                        </div>
                                    )}
                                </div>
                            )}

                            <div className="flex-1 min-w-0 flex flex-col justify-center overflow-hidden">
                                <p className={`font-black text-white italic leading-none uppercase tracking-tighter truncate ${type === 'teams' ? 'text-xl' : 'text-sm'}`}>
                                    {s.player_name || s.team_name}
                                </p>
                                {type === 'pilots' && s.team_name && (
                                    <p className="text-[9px] font-bold text-neutral-500 tracking-widest uppercase truncate mt-0.5">
                                        {s.team_name}
                                    </p>
                                )}
                            </div>

                            <div className="text-right shrink-0">
                                <p className="text-3xl font-black text-white leading-none">
                                    {s.total_points}
                                </p>
                                <p className="text-[8px] font-bold text-neutral-500 uppercase tracking-widest">
                                    PTS
                                </p>
                            </div>
                        </div>
                    ))}
                </div>

                {/* Footer */}
                <div className="mt-8 z-10 w-full text-center pb-4 opacity-20 flex flex-col items-center">
                    <p className="text-[14px] font-black tracking-[0.3em] text-white uppercase">{competitionName || 'Scalextric GP'}</p>
                    <p className="text-[10px] font-bold tracking-[0.2em] text-white/60 uppercase mt-0.5">{competitionDate}</p>
                </div>
            </div>

            {/* Actions */}
            <div className="flex gap-2">
                <Button
                    onClick={handleDownload}
                    className="bg-blue-600 hover:bg-blue-500 text-white font-bold gap-2 rounded-full px-8 h-12 shadow-xl shadow-blue-500/20"
                >
                    <Download className="w-5 h-5" /> DESCARGAR STORY
                </Button>
            </div>
        </div>
    )
}

export function LeaderboardStoryDialog({ stats, type, competitionName, competitionDate }: LeaderboardStoryProps) {
    return (
        <Dialog>
            <DialogTrigger asChild>
                <button
                    type="button"
                    aria-label={type === 'teams' ? 'Generar story de escuderías' : 'Generar story de pilotos'}
                    className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-sm text-neutral-300 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
                >
                    <Share2 className="size-5" aria-hidden="true" />
                </button>
            </DialogTrigger>
            <DialogContent className="bg-neutral-900 border-neutral-800 text-neutral-100 sm:max-w-md flex flex-col items-center pt-10">
                <DialogHeader>
                    <DialogTitle className="hidden">Story del Leaderboard</DialogTitle>
                </DialogHeader>
                <LeaderboardStory
                    stats={stats}
                    type={type}
                    competitionName={competitionName}
                    competitionDate={competitionDate}
                />
            </DialogContent>
        </Dialog>
    )
}

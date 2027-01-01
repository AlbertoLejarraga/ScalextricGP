'use client'

import { useRef, type CSSProperties, type ReactElement, type Ref } from 'react'
import { toPng } from 'html-to-image'
import type { Player, Team, PlayerStats } from "@/types/database"
import { CarFront, Download, Trophy, Target, UserRound, Zap, Users } from 'lucide-react'
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import styles from './PilotCard.module.css'

interface PilotCardProps {
    player: Pick<Player, 'name' | 'number' | 'avatar_url'>;
    team: Pick<Team, 'name' | 'color'>;
    stats: PlayerStats;
    variant?: 'leaderboard';
}

function PilotStatsGrid({ stats, portrait = false }: { stats: PlayerStats; portrait?: boolean }) {
    const avg = (stats.total_points / (stats.races_played || 1)).toFixed(1)
    const labelStyle = portrait
        ? 'text-[0.625rem] font-bold text-slate-300 uppercase tracking-wider'
        : 'text-[7px] font-bold text-neutral-500 uppercase tracking-widest'

    return (
        <div className={portrait ? styles.stats : 'mt-8 grid grid-cols-4 gap-2 w-full px-1 z-10'}>
            <div className="flex flex-col items-center">
                <Trophy aria-hidden="true" className="w-4 h-4 text-yellow-500 mb-1" />
                <span className="text-base font-black text-white">{stats.wins ?? 0}</span>
                <span className={labelStyle}>Wins</span>
            </div>
            <div className="flex flex-col items-center border-x border-white/5">
                <Target aria-hidden="true" className="w-4 h-4 text-blue-500 mb-1" />
                <span className="text-base font-black text-white">{stats.total_points}</span>
                <span className={labelStyle}>Points</span>
            </div>
            <div className="flex flex-col items-center border-r border-white/5">
                <Zap aria-hidden="true" className="w-4 h-4 text-purple-500 mb-1" />
                <span className="text-base font-black text-white">{avg}</span>
                <span className={labelStyle}>Avg</span>
            </div>
            <div className="flex flex-col items-center">
                <Users aria-hidden="true" className="w-4 h-4 text-emerald-500 mb-1" />
                <span className="text-base font-black text-white">{stats.races_played}</span>
                <span className={labelStyle}>Races</span>
            </div>
        </div>
    )
}

type CardFaceProps = Omit<PilotCardProps, 'variant'> & { cardRef: Ref<HTMLDivElement> }

function LeaderboardPilotCard({ player, team, stats, cardRef }: CardFaceProps) {
    const displayBib = player.number.length > 4 ? `${player.number.slice(0, 3)}…` : player.number

    return (
        <div className={styles.card} ref={cardRef} style={{ '--team-color': team.color || 'white' } as CSSProperties}>
            <div className={styles.portraitPanel}>
                <div className={styles.teamBadge} title={team.name}>{team.name}</div>
                {(stats.current_streak ?? 0) >= 3 && (
                    <span role="img" aria-label={`${stats.current_streak} victorias seguidas`} className={styles.streak}>🔥</span>
                )}
                <div className={styles.portrait}>
                    <span className="sr-only">Dorsal {player.number}</span>
                    <svg className={styles.bib} aria-hidden="true" viewBox="0 0 120 100" preserveAspectRatio="none">
                        <text x="5" y="88" textLength={Math.min(107, 40 * displayBib.length)} lengthAdjust="spacingAndGlyphs">
                            {displayBib}
                        </text>
                    </svg>
                    {player.avatar_url
                        ? <img src={player.avatar_url} className={styles.avatar} alt={player.name} />
                        : <UserRound aria-hidden="true" className={styles.avatarFallback} />}
                </div>
                <h3 className={styles.name} title={player.name}>{player.name.toUpperCase()}</h3>
                <CarFront aria-hidden="true" className={styles.car} />
            </div>
            <PilotStatsGrid stats={stats} portrait />
        </div>
    )
}

function DefaultPilotCard({ player, team, stats, cardRef }: CardFaceProps) {
    return (
        <div
            ref={cardRef}
            className="w-[320px] h-[480px] bg-neutral-950 rounded-[2.5rem] p-6 relative overflow-hidden border-2 border-white/10 flex flex-col items-center shadow-2xl"
            style={{
                background: `linear-gradient(135deg, #050505 0%, #111111 100%)`,
            }}
        >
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

            <div className="absolute top-8 left-8 flex flex-col items-start gap-1 z-10">
                <div className="w-12 h-1 px-1 rounded-full mb-1" style={{ backgroundColor: team.color }}></div>
                <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">{team.name}</span>
            </div>

            <div className="absolute top-8 right-8 z-10">
                <span className="text-4xl font-black italic opacity-20" style={{ color: team.color }}>#{player.number}</span>
            </div>

            <div className="mt-12 relative group">
                <div
                    className="absolute inset-0 rounded-3xl blur-2xl opacity-40 animate-pulse"
                    style={{ backgroundColor: team.color }}
                />
                <div className="w-48 h-48 rounded-3xl border-4 border-white/10 relative z-10 overflow-hidden bg-neutral-900 shadow-2xl">
                    {player.avatar_url ? (
                        <img src={player.avatar_url} className="w-full h-full object-cover" alt={player.name} />
                    ) : (
                        <div className="w-full h-full flex items-center justify-center text-6xl font-black text-white/10">
                            {player.number}
                        </div>
                    )}
                    {(stats.current_streak ?? 0) >= 3 && (
                        <div className="absolute top-2 right-2 bg-black/60 backdrop-blur-md px-2 py-1 rounded-lg border border-yellow-500/50 flex items-center gap-1">
                            <span className="text-xs">🔥</span>
                            <span className="text-[10px] font-black text-yellow-500">STREAK</span>
                        </div>
                    )}
                </div>
            </div>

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

            <PilotStatsGrid stats={stats} />

            <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-1 opacity-20">
                <span className="text-[8px] font-semibold tracking-[0.4em] text-white">SCALEXTRIC GP</span>
            </div>
        </div>
    )
}

export function PilotCard({ player, team, stats, variant }: PilotCardProps) {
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

    const isLeaderboard = variant === 'leaderboard'
    const CardFace = isLeaderboard ? LeaderboardPilotCard : DefaultPilotCard

    return (
        <div className={`flex flex-col items-center gap-4 ${isLeaderboard ? 'w-full' : ''}`}>
            <CardFace player={player} team={team} stats={stats} cardRef={cardRef} />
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

export function PilotCardDialog({ player, team, stats, variant, trigger }: PilotCardProps & { trigger?: ReactElement }) {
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
            <DialogContent aria-describedby={undefined} className={`bg-neutral-900 border-neutral-800 text-neutral-100 sm:max-w-md flex flex-col items-center pt-10 ${variant === 'leaderboard' ? styles.dialog : ''}`}>
                <DialogHeader>
                    <DialogTitle className="hidden">Ficha de Piloto Pro</DialogTitle>
                </DialogHeader>
                <PilotCard player={player} team={team} stats={stats} variant={variant} />
            </DialogContent>
        </Dialog>
    )
}

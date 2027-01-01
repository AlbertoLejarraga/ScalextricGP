'use client'

import { RaceParticipant, Team, Player } from "@/types/database"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Clock, ChevronUp, ChevronDown } from 'lucide-react'
import { useUIStore } from "@/store/ui-store"
import { moveRaceOrder } from "@/actions/competition"
import { useState, useTransition } from "react"

// Define enhanced type manually since generated types might be slightly off
type RaceDetails = {
    id: string
    order_index: number
    race_participants: (RaceParticipant & { player: Player, team: Team })[]
}

export function UpNextPreview({ 
    competitionId, 
    races,
    compact = false 
}: { 
    competitionId: string, 
    races: RaceDetails[],
    compact?: boolean 
}) {
    const { raceDuration } = useUIStore()
    const [isPending, startTransition] = useTransition()
    const [moveError, setMoveError] = useState<string | null>(null)

    const handleMove = (raceId: string, direction: 'up' | 'down') => {
        setMoveError(null)
        const fallback = 'No se pudo mover la carrera. Vuelve a intentarlo.'
        startTransition(async () => {
            try {
                const result = await moveRaceOrder(competitionId, raceId, direction)
                if (!result.success) setMoveError(result.error || fallback)
            } catch {
                setMoveError(fallback)
            }
        })
    }

    if (!races || races.length === 0) return null

    const nextOne = races[0]
    const later = races.slice(1) // Queued races

    const getEstimatedTime = (index: number) => {
        const now = new Date()
        const totalMinutes = (index + 1) * raceDuration
        const est = new Date(now.getTime() + totalMinutes * 60000)
        return Number.isNaN(est.getTime()) ? '—' : est.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }

    return (
        <div className={compact ? "space-y-2" : "space-y-4"}>

            {/* Next One - Featured */}
            <h3 className={`${compact ? "text-base leading-5" : "text-2xl"} font-semibold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-purple-400 drop-shadow-[0_1px_2px_#0008] uppercase tracking-wide`}>
                Próximas Carreras
            </h3>

            {
                nextOne && (
                    <Card className="border-l-4 border-l-blue-500 shadow-xl bg-neutral-900 border-neutral-800 overflow-hidden">
                        <CardHeader className={`${compact ? "py-1.5 px-3" : "py-2.5 pb-2"} bg-blue-500/5`}>
                            <CardTitle className="text-xs leading-none tracking-wide flex justify-between items-center text-blue-400 uppercase">
                                <div className="flex items-center gap-2">
                                    <Clock className="w-3 h-3" />
                                    A Continuación • Carrera #{nextOne.order_index}
                                </div>
                                <div className="text-neutral-400 font-mono text-[11px] font-black tracking-[0.2em] bg-white/5 px-2 py-0.5 rounded">
                                    EST. {getEstimatedTime(0)}
                                </div>
                            </CardTitle>
                        </CardHeader>
                        <CardContent className={compact ? "py-2 px-3" : "py-4"}>
                            <div className="flex justify-between items-center gap-1.5 overflow-x-auto custom-scrollbar pb-1">
                                {nextOne.race_participants.map(p => (
                                    <div key={p.id} className="flex flex-col items-center flex-1 min-w-[50px]">
                                        <div className="relative mb-1">
                                            {p.player.avatar_url ? (
                                                <div className="relative">
                                                    <img
                                                        src={p.player.avatar_url}
                                                        className={`relative ${compact ? "w-10 h-10" : "w-16 h-16"} rounded-lg object-cover border border-neutral-700 shadow-md`}
                                                        alt={p.player.name}
                                                    />
                                                </div>
                                            ) : (
                                                <div className={`${compact ? "w-10 h-10 text-sm" : "w-16 h-16 text-xl"} rounded-lg bg-neutral-800 border border-neutral-700 flex items-center justify-center font-black text-neutral-100`}>
                                                    {p.player.number}
                                                </div>
                                            )}
                                            <div
                                                className={`absolute -bottom-1 -right-1 ${compact ? "w-3 h-3" : "w-4 h-4"} rounded-full border border-neutral-900 shadow-md`}
                                                style={{ backgroundColor: p.team.color }}
                                            ></div>
                                        </div>
                                        <div className="text-center w-full min-w-0">
                                            <div className={`${compact ? "text-[10px]" : "text-[12px]"} font-black text-neutral-100 truncate uppercase tracking-tight`}>
                                                {p.player.name}
                                            </div>
                                            <div className="text-[9px] text-neutral-400 font-bold truncate uppercase tracking-wider">
                                                {p.team.name}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </CardContent>
                    </Card>
                )
            }

            {/* Rest - Compact List */}
            {
                later.length > 0 && (
                    <div className="space-y-1.5">
                        <h4 className="text-xs font-semibold text-neutral-100 uppercase tracking-wide flex items-center gap-1.5">
                            Partidas En Cola ({later.length})
                        </h4>
                        {moveError && <p role="alert" className="text-xs text-red-400">{moveError}</p>}
                        <div className={`${compact ? "max-h-[140px]" : "max-h-[400px]"} overflow-y-auto pr-1 space-y-1.5 custom-scrollbar`}>
                            {later.map((race, idx) => (
                                <div key={race.id} className="bg-neutral-900/60 p-2 rounded border border-white/5 flex items-center gap-3 text-xs group transition-opacity relative hover:bg-neutral-800/40">
                                    <span className="text-neutral-400 font-mono text-[11px] font-bold w-5">#{race.order_index}</span>
                                    <div className="flex flex-wrap gap-1.5 items-center flex-1 min-w-0">
                                        {race.race_participants.map((p, i) => (
                                            <div key={p.id} className="flex items-center gap-1">
                                                <div className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: p.team.color }}></div>
                                                <span className="text-neutral-100 truncate max-w-[70px] text-[11px]">{p.player.name.toUpperCase()}</span>
                                                {i < race.race_participants.length - 1 && <span className="text-neutral-600 text-[10px]">•</span>}
                                            </div>
                                        ))}
                                    </div>
                                    <div className="text-[11px] font-mono font-bold text-neutral-400 group-hover:text-blue-400 transition-colors mr-1 shrink-0">
                                        {getEstimatedTime(idx + 1)}
                                    </div>
                                    <div className="flex flex-col opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity disabled:pointer-events-none shrink-0">
                                        <button 
                                            aria-label={`Subir carrera ${race.order_index}`}
                                            onClick={() => handleMove(race.id, 'up')}
                                            disabled={isPending}
                                            className="p-0.5 text-neutral-500 hover:text-white hover:bg-neutral-800 rounded transition-colors disabled:opacity-50"
                                        >
                                            <ChevronUp className="w-3.5 h-3.5" />
                                        </button>
                                        <button 
                                            aria-label={`Bajar carrera ${race.order_index}`}
                                            onClick={() => handleMove(race.id, 'down')}
                                            disabled={isPending || idx === later.length - 1}
                                            className="p-0.5 text-neutral-500 hover:text-white hover:bg-neutral-800 rounded transition-colors disabled:opacity-50"
                                        >
                                            <ChevronDown className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )
            }
        </div>
    )
}

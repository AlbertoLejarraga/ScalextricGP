'use client'

import { RaceParticipant, Team, Player } from "@/types/database"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { ArrowRight, Clock, ChevronUp, ChevronDown } from 'lucide-react'
import { Button } from "@/components/ui/button"
import { useUIStore } from "@/store/ui-store"
import { moveRaceOrder } from "@/actions/competition"
import { useTransition } from "react"

// Define enhanced type manually since generated types might be slightly off
type RaceDetails = {
    id: string
    order_index: number
    race_participants: (RaceParticipant & { player: Player, team: Team })[]
}

export function UpNextPreview({ competitionId, races }: { competitionId: string, races: RaceDetails[] }) {
    const { raceDuration } = useUIStore()
    const [isPending, startTransition] = useTransition()

    if (!races || races.length === 0) return null

    const nextOne = races[0]
    const later = races.slice(1) // Up to 2 more?

    const getEstimatedTime = (index: number) => {
        const now = new Date()
        const totalMinutes = (index + 1) * raceDuration
        const est = new Date(now.getTime() + totalMinutes * 60000)
        return est.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }

    return (
        <div className="space-y-4">

            {/* Next One - Featured */}
            <h3 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-purple-400">
                Próximas Carreras
            </h3>

            {
                nextOne && (
                    <Card className="border-l-4 border-l-blue-500 shadow-xl bg-neutral-900 border-neutral-800 overflow-hidden">
                        <CardHeader className="py-2.5 pb-2 bg-blue-500/5">
                            <CardTitle className="text-[10px] tracking-[0.2em] font-black flex justify-between items-center text-blue-400 uppercase">
                                <div className="flex items-center gap-2">
                                    <Clock className="w-3 h-3" />
                                    A Continuación • Carrera #{nextOne.order_index}
                                </div>
                                <div className="text-neutral-500 font-mono text-[12px] bg-white/5 px-2 py-0.5 rounded">
                                    EST. {getEstimatedTime(0)}
                                </div>
                            </CardTitle>
                        </CardHeader>
                        {/* ... rest of the featured card ... */}
                        <CardContent className="py-4">
                            <div className="flex justify-between items-center gap-2">
                                {nextOne.race_participants.map(p => (
                                    <div key={p.id} className="flex flex-col items-center flex-1 min-w-0">
                                        <div className="relative mb-2">
                                            {p.player.avatar_url ? (
                                                <div className="relative">
                                                    <div className="absolute inset-0 bg-blue-500/10 rounded-full blur-md"></div>
                                                    <img
                                                        src={p.player.avatar_url}
                                                        className="relative w-16 h-16 rounded-xl object-cover border border-neutral-700 shadow-lg"
                                                        alt={p.player.name}
                                                    />
                                                </div>
                                            ) : (
                                                <div className="w-16 h-16 rounded-xl bg-neutral-800 border border-neutral-700 flex items-center justify-center text-xl font-black text-neutral-500">
                                                    {p.player.number}
                                                </div>
                                            )}
                                            <div
                                                className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-neutral-900 shadow-md"
                                                style={{ backgroundColor: p.team.color }}
                                            ></div>
                                        </div>
                                        <div className="text-center w-full">
                                            <div className="font-black text-[12px] text-white truncate uppercase tracking-tight">{p.player.name}</div>
                                            <div className="text-[11px] text-neutral-500 font-bold truncate uppercase tracking-widest">{p.team.name}</div>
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
                    <div className="space-y-2">
                        <h4 className="text-xs font-bold text-neutral-500 uppercase tracking-wider mt-4">En Cola</h4>
                        <div className="max-h-[400px] overflow-y-auto pr-2 space-y-2 custom-scrollbar">
                            {later.map((race, idx) => (
                                <div key={race.id} className="bg-neutral-900/40 p-3 rounded border border-white/5 flex items-center gap-4 text-sm group transition-opacity relative">
                                    <span className="text-neutral-500 font-mono text-xs font-bold w-6">#{race.order_index}</span>
                                    <div className="flex flex-wrap gap-2 items-center flex-1">
                                        {race.race_participants.map((p, i) => (
                                            <div key={p.id} className="flex items-center gap-1.5">
                                                <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: p.team.color }}></div>
                                                <span className="text-neutral-300">{p.player.name.toUpperCase()}</span>
                                                {i < race.race_participants.length - 1 && <span className="text-neutral-600">vs</span>}
                                            </div>
                                        ))}
                                    </div>
                                    <div className="text-[12px] font-mono font-bold text-neutral-600 group-hover:text-blue-500/50 transition-colors mr-2">
                                        {getEstimatedTime(idx + 1)}
                                    </div>
                                    <div className="flex flex-col opacity-0 group-hover:opacity-100 transition-opacity disabled:pointer-events-none">
                                        <button 
                                            onClick={() => startTransition(async () => { await moveRaceOrder(competitionId, race.id, 'up') })}
                                            disabled={isPending}
                                            className="p-1 text-neutral-500 hover:text-white hover:bg-neutral-800 rounded transition-colors disabled:opacity-50"
                                        >
                                            <ChevronUp className="w-4 h-4" />
                                        </button>
                                        <button 
                                            onClick={() => startTransition(async () => { await moveRaceOrder(competitionId, race.id, 'down') })}
                                            disabled={isPending || idx === later.length - 1}
                                            className="p-1 text-neutral-500 hover:text-white hover:bg-neutral-800 rounded transition-colors disabled:opacity-50"
                                        >
                                            <ChevronDown className="w-4 h-4" />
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

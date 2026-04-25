'use client'

import { useState, useEffect } from 'react'
import { RaceParticipant, Player, Team, PlayerStats } from "@/types/database"
import { submitRaceResult } from "@/actions/race"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import Link from 'next/link'

type ParticipantWithDetails = RaceParticipant & { player: Player; team: Team }

function getContrastYIQ(hexcolor: string) {
    if (!hexcolor) return 'text-white';
    hexcolor = hexcolor.replace("#", "");
    if (hexcolor.length === 3) {
        hexcolor = hexcolor.split('').map(c => c + c).join('');
    }
    const r = parseInt(hexcolor.substr(0, 2), 16);
    const g = parseInt(hexcolor.substr(2, 2), 16);
    const b = parseInt(hexcolor.substr(4, 2), 16);
    const yiq = ((r * 299) + (g * 587) + (b * 114)) / 1000;
    return (yiq >= 128) ? 'text-black' : 'text-white';
}

export function RaceInput({
    raceId,
    participants,
    raceIndex,
    playerStats = []
}: {
    raceId: string,
    participants: ParticipantWithDetails[],
    raceIndex: number,
    playerStats?: PlayerStats[]
}) {
    // State: map of playerId -> Rank (number)
    const [ranks, setRanks] = useState<Record<string, string>>({})
    const [extraPoints, setExtraPoints] = useState<Record<string, boolean>>({})
    const [fastestLapPlayer, setFastestLapPlayer] = useState<string | null>(null)
    const [submitting, setSubmitting] = useState(false)

    // BUG FIX: Reset state when race changes
    useEffect(() => {
        setSubmitting(false)
        setRanks({})
        setExtraPoints({})
        setFastestLapPlayer(null)
    }, [raceId])

    // Derived: available ranks
    const totalPlayers = participants.length
    const availableRanks = Array.from({ length: totalPlayers }, (_, i) => (i + 1).toString())

    const handleSubmit = async () => {
        setSubmitting(true)
        try {
            // Convert to format
            const payload = Object.entries(ranks).map(([pid, r]) => ({
                playerId: pid,
                rank: parseInt(r),
                extraPoint: !!extraPoints[pid],
                fastestLap: fastestLapPlayer === pid
            }))

            if (payload.length !== totalPlayers) {
                alert('Por favor asigna una posición a todos los pilotos')
                setSubmitting(false)
                return
            }

            // Check duplicates
            const uniqueRanks = new Set(payload.map(p => p.rank))
            if (uniqueRanks.size !== totalPlayers) {
                alert('Posiciones duplicadas')
                setSubmitting(false)
                return
            }

            await submitRaceResult(raceId, payload)
        } catch (e: any) {
            alert(e.message)
            setSubmitting(false)
        }
    }

    const gridColsClass = {
        1: 'md:grid-cols-1',
        2: 'md:grid-cols-2',
        3: 'md:grid-cols-3',
        4: 'md:grid-cols-4',
        5: 'md:grid-cols-5',
        6: 'md:grid-cols-6',
        7: 'md:grid-cols-7',
        8: 'md:grid-cols-8'
    }[totalPlayers] || 'md:grid-cols-4'

    return (
        <Card className="bg-neutral-900 border-neutral-800 mb-8 border-2 border-blue-900/50">
            <CardHeader className="border-b border-neutral-800 pb-4">
                <div className="flex justify-between items-center">
                    <div>
                        <CardTitle className="text-2xl text-white font-black tracking-tighter">Carrera #{raceIndex}</CardTitle>
                        <CardDescription className="text-neutral-400">Introduce el orden de llegada</CardDescription>
                    </div>
                    <div className="relative group">
                        <div className="absolute -inset-1 bg-gradient-to-r from-blue-600 to-cyan-500 rounded blur opacity-25 group-hover:opacity-100 transition duration-1000 group-hover:duration-200 animate-pulse"></div>
                        <div className="relative px-4 py-1.5 bg-black ring-1 ring-blue-500/50 text-blue-400 rounded text-xs font-black tracking-[0.2em] flex items-center gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-ping"></span>
                            EN VIVO
                        </div>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="pt-6">
                <div className={`grid grid-cols-1 ${gridColsClass} gap-6`}>
                    {participants.map((p) => {
                        const hasStreak = playerStats.find(ps => ps.player_id === p.player_id && (ps as any).current_streak >= 3);
                        return (
                            <div key={p.id} className="relative group flex flex-col items-center bg-neutral-800/20 p-6 rounded-xl border border-neutral-800 transition-all hover:border-blue-500/50 hover:bg-neutral-800/40">
                                {/* Avatar / Number Badge */}
                                <div className="relative mb-4">
                                    {p.player.avatar_url ? (
                                        <div className="relative w-32 h-32">
                                            <div className="absolute inset-0 bg-blue-500/20 rounded-full blur-xl group-hover:bg-blue-500/40 transition-all"></div>
                                            <img
                                                src={p.player.avatar_url}
                                                className="relative w-32 h-32 rounded-2xl object-cover border-2 border-neutral-700 shadow-2xl group-hover:border-blue-500/50 transition-all"
                                                alt={p.player.name}
                                            />
                                        </div>
                                    ) : (
                                        <div className="w-24 h-24 rounded-2xl bg-neutral-800 flex items-center justify-center text-4xl font-black text-white border-2 border-neutral-700 shadow-xl">
                                            {p.player.number}
                                        </div>
                                    )}
                                    <div
                                        className={`absolute -bottom-2 right-0 w-8 h-8 rounded-lg border-2 border-neutral-900 shadow-lg flex items-center justify-center text-xs font-bold ${getContrastYIQ(p.team.color)}`}
                                        style={{ backgroundColor: p.team.color }}
                                    >
                                        {p.player.number}
                                    </div>
                                    {hasStreak && (
                                        <div className="absolute -top-3 -right-3 flex items-center animate-bounce z-20 pointer-events-none" title="¡REY DE LA PISTA! 3+ victorias seguidas">
                                            <span className="text-2xl drop-shadow-[0_0_8px_rgba(249,115,22,0.8)]">🔥</span>
                                            <span className="text-2xl drop-shadow-[0_0_8px_rgba(234,179,8,0.8)]">👑</span>
                                        </div>
                                    )}
                                </div>

                                {/* Driver Info */}
                                <div className="text-center mb-1 w-full px-2">
                                    <div className="text-neutral-500 text-[10px] font-bold uppercase tracking-widest mb-1">{p.team.name}</div>
                                    <div className="flex items-center justify-center gap-2">
                                        {p.player.global_player_id ? (
                                            <Link
                                                href={`/stats/${p.player.global_player_id}`}
                                                className="text-lg font-bold text-white hover:text-blue-400 transition-colors tracking-tight break-words leading-tight"
                                                target="_blank"
                                            >
                                                {p.player.name.toUpperCase()}
                                            </Link>
                                        ) : (
                                            <span className="text-xl font-bold text-white tracking-tight break-words leading-tight">{p.player.name.toUpperCase()}</span>
                                        )}
                                    </div>
                                </div>

                                {/* Rank Selection & Extra Point / Fastest Lap */}
                                <div className="flex flex-col gap-2 w-full mt-auto">
                                    <div className="w-full">
                                        <Select
                                            value={ranks[p.player.id] || ''}
                                            onValueChange={(val) => setRanks(prev => ({ ...prev, [p.player.id]: val }))}
                                        >
                                            <SelectTrigger className="w-full px-2 bg-black/40 border-neutral-700 text-white h-10 font-bold text-xs">
                                                <SelectValue placeholder="POSICIÓN" />
                                            </SelectTrigger>
                                            <SelectContent className="bg-neutral-900 border-neutral-800 text-white">
                                                {availableRanks.map(r => (
                                                    <SelectItem key={r} value={r} className="focus:bg-blue-600 focus:text-white py-2 font-bold text-xs">
                                                        {r}º LUGAR
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>

                                    <div className="flex items-center gap-2 w-full">
                                        <div
                                            className={`flex-1 flex flex-col items-center justify-center p-1 rounded-lg border transition-all cursor-pointer select-none h-10 ${extraPoints[p.player.id]
                                                ? 'bg-yellow-500/20 border-yellow-500/50 text-yellow-500'
                                                : 'bg-neutral-800/40 border-neutral-700 text-neutral-500 hover:border-neutral-500'
                                                }`}
                                            onClick={() => setExtraPoints(prev => ({ ...prev, [p.player.id]: !prev[p.player.id] }))}
                                        >
                                            <span className="text-[8px] font-black uppercase leading-none mb-0.5">Punto</span>
                                            <span className="text-[10px] font-black uppercase leading-none">Extra</span>
                                        </div>

                                        <div
                                            className={`flex-1 flex flex-col items-center justify-center p-1 rounded-lg border transition-all cursor-pointer select-none h-10 ${fastestLapPlayer === p.player.id
                                                ? 'bg-purple-500/20 border-purple-500/50 text-purple-400'
                                                : 'bg-neutral-800/40 border-neutral-700 text-neutral-500 hover:border-neutral-500'
                                                }`}
                                            onClick={() => setFastestLapPlayer(prev => prev === p.player.id ? null : p.player.id)}
                                        >
                                            <span className="text-[8px] font-black uppercase leading-none mb-0.5">Vuelta</span>
                                            <span className="text-[10px] font-black uppercase leading-none">Rápida</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>

                <Button
                    className="w-full h-14 text-xl font-black bg-blue-600 hover:bg-blue-500 mt-8 rounded-xl shadow-lg shadow-blue-900/20 active:scale-[0.98] transition-all"
                    onClick={handleSubmit}
                    disabled={submitting}
                >
                    {submitting ? 'GUARDANDO...' : 'CONFIRMAR RESULTADOS'}
                </Button>
            </CardContent>
        </Card>
    )
}

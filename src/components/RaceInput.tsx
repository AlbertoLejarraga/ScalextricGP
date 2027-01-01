'use client'

import { useState, useEffect } from 'react'
import { RaceParticipant, Player, Team, PlayerStats } from "@/types/database"
import { submitRaceResult } from "@/actions/race"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import Link from 'next/link'
import { Trophy } from 'lucide-react'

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
    playerStats = [],
    isWideMode = false
}: {
    raceId: string,
    participants: ParticipantWithDetails[],
    raceIndex: number,
    playerStats?: PlayerStats[],
    isWideMode?: boolean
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
    const isWide = isWideMode || totalPlayers >= 6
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

    const gridColsClass = isWide
        ? 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5'
        : ({
            1: 'grid-cols-1',
            2: 'grid-cols-2',
            3: 'grid-cols-3',
            4: 'grid-cols-4',
            5: 'grid-cols-5'
        }[totalPlayers] || 'grid-cols-4') + ' gap-4'

    return (
        <Card className={`bg-neutral-900 border-neutral-800 ${isWide ? 'mb-3 border-blue-900/40' : 'mb-8 border-2 border-blue-900/50'}`}>
            <CardHeader className={`border-b border-neutral-800/80 ${isWide ? 'py-2.5 px-4' : 'pb-4'}`}>
                <div className="flex justify-between items-center">
                    <div>
                        <CardTitle className={`text-2xl text-neutral-100 font-bold leading-none text-shadow-[0_1px_2px_#0008] ${isWide ? '' : 'sm:text-3xl'}`}>
                            Carrera #{raceIndex}
                        </CardTitle>
                        <CardDescription className="text-neutral-400 text-xs">
                            {isWide ? 'Asigna posición de llegada a cada piloto' : 'Introduce el orden de llegada'}
                        </CardDescription>
                    </div>
                    <div className="relative group">
                        <div className="absolute -inset-1 bg-gradient-to-r from-blue-600 to-cyan-500 rounded blur opacity-25 group-hover:opacity-100 transition duration-1000 group-hover:duration-200 animate-pulse"></div>
                        <div className="relative px-3 py-1 bg-black ring-1 ring-blue-500/50 text-blue-400 rounded text-[11px] font-black tracking-[0.15em] flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-ping"></span>
                            EN VIVO
                        </div>
                    </div>
                </div>
            </CardHeader>
            <CardContent className={isWide ? 'p-3' : 'pt-6'}>
                <div className={`grid ${gridColsClass}`}>
                    {participants.map((p) => {
                        const stats = playerStats.find(ps => ps.player_id === p.player_id) || { total_points: 0, wins: 0 };
                        const hasStreak = (stats as any).current_streak >= 3;
                        return (
                            <div 
                                key={p.id} 
                                className={`relative group flex flex-col items-center bg-neutral-800/20 rounded-xl border border-neutral-800 transition-all hover:border-blue-500/50 hover:bg-neutral-800/40 ${
                                    isWide ? 'p-2.5' : 'p-6'
                                }`}
                            >
                                {/* Avatar / Number Badge */}
                                <div className={`relative ${isWide ? 'mb-2' : 'mb-4'}`}>
                                    {p.player.avatar_url ? (
                                        <div className={`relative ${isWide ? 'w-16 h-16' : 'w-32 h-32'}`}>
                                            <div className="absolute inset-0 bg-blue-500/20 rounded-full blur-md group-hover:bg-blue-500/40 transition-all"></div>
                                            <img
                                                src={p.player.avatar_url}
                                                className={`relative ${isWide ? 'w-16 h-16' : 'w-32 h-32'} rounded-xl object-cover border-2 border-neutral-700 shadow-xl group-hover:border-blue-500/50 transition-all`}
                                                alt={p.player.name}
                                            />
                                        </div>
                                    ) : (
                                        <div className={`${isWide ? 'w-16 h-16 text-2xl' : 'w-24 h-24 text-4xl'} rounded-xl bg-neutral-800 flex items-center justify-center font-black text-neutral-100 border-2 border-neutral-700 shadow-xl`}>
                                            {p.player.number}
                                        </div>
                                    )}
                                    <div
                                        className={`absolute -bottom-1 -right-1 rounded border border-neutral-900 shadow-md flex items-center justify-center font-bold ${
                                            isWide ? 'w-5 h-5 text-[9px]' : 'w-8 h-8 text-xs'
                                        } ${getContrastYIQ(p.team.color)}`}
                                        style={{ backgroundColor: p.team.color }}
                                    >
                                        {p.player.number}
                                    </div>
                                    {hasStreak && (
                                        <div className="absolute -top-2 -right-2 flex items-center animate-bounce z-20 pointer-events-none" title="¡3+ victorias seguidas!">
                                            <span className="text-base drop-shadow-[0_0_6px_rgba(249,115,22,0.8)]">🔥</span>
                                        </div>
                                    )}
                                </div>

                                {/* Driver Info */}
                                <div className="text-center mb-1 w-full px-1 min-w-0">
                                    <div className="text-neutral-400 text-[9px] font-bold uppercase tracking-wider truncate mb-0.5">
                                        {p.team.name}
                                    </div>
                                    <div className="flex items-center justify-center gap-1 min-w-0">
                                        {p.player.global_player_id ? (
                                            <Link
                                                href={`/stats/${p.player.global_player_id}`}
                                                className={`${isWide ? 'text-xs' : 'text-lg'} font-black text-neutral-100 hover:text-blue-400 transition-colors tracking-tight truncate leading-tight`}
                                                target="_blank"
                                            >
                                                {p.player.name.toUpperCase()}
                                            </Link>
                                        ) : (
                                            <span className={`${isWide ? 'text-xs' : 'text-xl'} font-black text-neutral-100 tracking-tight truncate leading-tight`}>
                                                {p.player.name.toUpperCase()}
                                            </span>
                                        )}
                                    </div>

                                    {/* Integrated Stats Badge */}
                                    <div className="flex items-center justify-center gap-1.5 text-[10px] font-mono text-neutral-300 bg-black/40 px-2 py-0.5 rounded border border-white/5 my-1">
                                        <span className="flex items-center gap-0.5 text-yellow-400 font-bold">
                                            <Trophy className="w-2.5 h-2.5" /> {stats.wins || 0}
                                        </span>
                                        <span className="text-neutral-600">•</span>
                                        <span className="text-neutral-100 font-bold">{stats.total_points || 0} pts</span>
                                    </div>
                                </div>

                                {/* Rank Selection & Extra Point / Fastest Lap */}
                                <div className="flex flex-col gap-1.5 w-full mt-auto">
                                    <div className="w-full">
                                        <Select
                                            value={ranks[p.player.id] || ''}
                                            onValueChange={(val) => setRanks(prev => ({ ...prev, [p.player.id]: val }))}
                                        >
                                            <SelectTrigger className={`w-full px-1.5 bg-black/50 border-neutral-700 text-neutral-100 font-bold text-xs ${isWide ? 'h-8' : 'h-10'}`}>
                                                <SelectValue placeholder="POSICIÓN" />
                                            </SelectTrigger>
                                            <SelectContent className="bg-neutral-900 border-neutral-800 text-neutral-100">
                                                {availableRanks.map(r => (
                                                    <SelectItem key={r} value={r} className="focus:bg-blue-600 focus:text-white py-1.5 font-bold text-xs">
                                                        {r}º LUGAR
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>

                                    <div className="flex items-center gap-1 w-full">
                                        <div
                                            className={`flex-1 flex flex-col items-center justify-center rounded border transition-all cursor-pointer select-none ${
                                                isWide ? 'h-7' : 'h-10 p-1'
                                            } ${extraPoints[p.player.id]
                                                ? 'bg-yellow-500/20 border-yellow-500/50 text-yellow-500'
                                                : 'bg-neutral-800/40 border-neutral-700 text-neutral-400 hover:border-neutral-500'
                                            }`}
                                            onClick={() => setExtraPoints(prev => ({ ...prev, [p.player.id]: !prev[p.player.id] }))}
                                        >
                                            <span className="text-[7px] font-black uppercase leading-none">Punto</span>
                                            <span className="text-[8px] font-black uppercase leading-none">Extra</span>
                                        </div>

                                        <div
                                            className={`flex-1 flex flex-col items-center justify-center rounded border transition-all cursor-pointer select-none ${
                                                isWide ? 'h-7' : 'h-10 p-1'
                                            } ${fastestLapPlayer === p.player.id
                                                ? 'bg-purple-500/20 border-purple-500/50 text-purple-400'
                                                : 'bg-neutral-800/40 border-neutral-700 text-neutral-400 hover:border-neutral-500'
                                            }`}
                                            onClick={() => setFastestLapPlayer(prev => prev === p.player.id ? null : p.player.id)}
                                        >
                                            <span className="text-[7px] font-black uppercase leading-none">Vuelta</span>
                                            <span className="text-[8px] font-black uppercase leading-none">Rápida</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>

                <Button
                    className={`w-full px-2 text-[1.375rem] sm:text-2xl font-bold leading-none text-white bg-blue-600 hover:bg-blue-500 rounded-xl shadow-lg shadow-blue-900/20 active:scale-[0.98] transition-all ${
                        isWide ? 'h-11 mt-3' : 'h-14 mt-8'
                    }`}
                    onClick={handleSubmit}
                    disabled={submitting}
                >
                    {submitting ? 'GUARDANDO...' : 'CONFIRMAR RESULTADOS'}
                </Button>
            </CardContent>
        </Card>
    )
}

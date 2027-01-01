'use client'

import { useState, useEffect } from 'react'
import type { CSSProperties } from 'react'
import { RaceParticipant, Player, Team, PlayerStats } from "@/types/database"
import { submitRaceResult } from "@/actions/race"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import Link from 'next/link'
import { CarFront, UserRound } from 'lucide-react'
import styles from './RaceInput.module.css'

type ParticipantWithDetails = RaceParticipant & { player: Player; team: Team }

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
        ? (totalPlayers === 6
            ? 'grid-cols-2 @[26rem]:grid-cols-3 @[54rem]:grid-cols-6'
            : 'grid-cols-2 @[34rem]:grid-cols-4 @[70rem]:grid-cols-8') + ' gap-2.5'
        : ({
            1: 'grid-cols-1',
            2: 'grid-cols-2',
            3: 'grid-cols-2 @[26rem]:grid-cols-3',
            4: 'grid-cols-2 @[34rem]:grid-cols-4',
            5: 'grid-cols-2 @[26rem]:grid-cols-3 @[46rem]:grid-cols-5'
        }[totalPlayers] || 'grid-cols-4') + ' gap-4'

    return (
        <Card className={`bg-neutral-900 border-neutral-800 ${isWide ? 'mb-3 border-blue-900/40' : 'mb-8 border-2 border-blue-900/50'}`}>
            <CardHeader className={`gap-3 space-y-0 border-b border-neutral-800/80 ${isWide ? 'px-4 py-3' : 'pb-4'}`}>
                <div className="relative self-start">
                    <span aria-hidden="true" className="absolute -inset-1 rounded bg-gradient-to-r from-blue-600 to-cyan-500 opacity-25 blur motion-safe:animate-pulse" />
                    <div className="relative flex items-center gap-3 rounded-md bg-black px-4 py-2 text-sm font-bold tracking-widest text-blue-400 ring-1 ring-blue-500/50 sm:text-base">
                        <span aria-hidden="true" className="relative flex size-3 shrink-0">
                            <span className="absolute inset-0 rounded-full bg-blue-400/70 motion-safe:animate-ping" />
                            <span className="relative size-full rounded-full bg-blue-400" />
                        </span>
                        EN VIVO
                    </div>
                </div>
                <h2 className={`text-center text-2xl font-bold leading-none tracking-wide text-neutral-100 text-shadow-[0_1px_2px_#0008] ${isWide ? '' : 'sm:text-3xl'}`}>
                    CARRERA {raceIndex}
                </h2>
            </CardHeader>
            <CardContent className={isWide ? '@container p-3' : '@container pt-6'}>
                <div className={`grid ${gridColsClass}`}>
                    {participants.map((p) => {
                        const hasStreak = (playerStats.find(ps => ps.player_id === p.player_id)?.current_streak ?? 0) >= 3;
                        return (
                            <div
                                key={p.id}
                                className="flex min-w-0 flex-col rounded-xl border border-neutral-800 bg-neutral-800/20 transition-all hover:border-blue-500/50 hover:bg-neutral-800/40"
                            >
                                <div className={`relative isolate grid flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(2.5rem,1fr)_auto] items-start gap-1 rounded-t-[inherit] ${
                                    isWide ? 'min-h-32' : 'min-h-[clamp(9rem,33cqi,15rem)]'
                                }`}>
                                    {p.player.avatar_url ? (
                                        <img
                                            src={p.player.avatar_url}
                                            className={`${styles.avatar} pointer-events-none absolute inset-0 -z-10 size-full rounded-t-[inherit] object-cover object-top`}
                                            alt={p.player.name}
                                        />
                                    ) : (
                                        <>
                                            <div className="absolute inset-0 -z-10 rounded-t-[inherit] bg-linear-to-br from-slate-700 via-slate-800 to-transparent" />
                                            <UserRound aria-hidden="true" className="row-start-2 size-9 self-center justify-self-center rounded-full bg-slate-900/70 p-1.5 text-slate-300 ring-1 ring-slate-400/30" />
                                        </>
                                    )}
                                    <div
                                        className={`row-start-1 mt-2 ml-2 flex min-w-0 items-center gap-1.5 justify-self-start rounded-md border border-slate-600/70 bg-slate-950 px-1.5 py-1 text-[0.6875rem] font-semibold leading-tight shadow-sm ${
                                            hasStreak ? 'mr-7' : 'mr-2'
                                        }`}
                                        style={{ '--team-color': p.team.color || 'white' } as CSSProperties}
                                    >
                                        <span className={`${styles.teamName} min-w-0 uppercase wrap-anywhere`}>{p.team.name}</span>
                                        <span className="max-w-[40%] shrink-0 border-l border-slate-600 pl-1.5 font-mono font-bold wrap-anywhere text-amber-300">{p.player.number}</span>
                                    </div>
                                    {hasStreak && (
                                        <div className="pointer-events-none absolute top-2 right-1.5 z-20 flex animate-bounce items-center" title="¡3+ victorias seguidas!">
                                            <span className="text-base drop-shadow-[0_0_6px_rgba(249,115,22,0.8)]">🔥</span>
                                        </div>
                                    )}
                                    <div className={`row-start-3 mx-2 min-w-0 text-center font-bold leading-tight text-neutral-100 text-shadow-[0_1px_4px_#000] ${
                                        isWide ? 'text-lg' : 'text-2xl @[34rem]:text-3xl'
                                    }`}>
                                        {p.player.global_player_id ? (
                                            <Link
                                                href={`/stats/${p.player.global_player_id}`}
                                                className="min-w-0 wrap-anywhere transition-colors hover:text-blue-300"
                                                target="_blank"
                                            >
                                                {p.player.name.toUpperCase()}
                                            </Link>
                                        ) : (
                                            <span className="min-w-0 wrap-anywhere">{p.player.name.toUpperCase()}</span>
                                        )}
                                    </div>
                                </div>

                                <CarFront aria-hidden="true" className={`mx-auto mt-0.5 shrink-0 text-slate-200 ${isWide ? 'size-7' : 'size-9'}`} />

                                {/* Rank Selection & Extra Point / Fastest Lap */}
                                <div className={`mt-auto flex w-full flex-col gap-1.5 px-2 pt-1.5 ${isWide ? 'pb-2' : 'pb-3'}`}>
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
                                        <button
                                            type="button"
                                            aria-label="Punto extra (+1)"
                                            aria-pressed={!!extraPoints[p.player.id]}
                                            title="Punto extra"
                                            className={`flex-1 flex items-center justify-center rounded border font-bold leading-none transition-all cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-400 ${
                                                isWide ? 'h-7 text-xl' : 'h-10 text-2xl'
                                            } ${extraPoints[p.player.id]
                                                ? 'bg-yellow-500/20 border-yellow-500/50 text-yellow-500'
                                                : 'bg-neutral-800/40 border-neutral-700 text-neutral-400 hover:border-neutral-500'
                                            }`}
                                            onClick={() => setExtraPoints(prev => ({ ...prev, [p.player.id]: !prev[p.player.id] }))}
                                        >
                                            +1
                                        </button>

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

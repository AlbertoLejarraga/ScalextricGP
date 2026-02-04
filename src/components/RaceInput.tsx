'use client'

import { useState, useEffect } from 'react'
import { RaceParticipant, Player, Team } from "@/types/database"
import { submitRaceResult } from "@/actions/race"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import Link from 'next/link'

type ParticipantWithDetails = RaceParticipant & { player: Player; team: Team }

export function RaceInput({
    raceId,
    participants,
    raceIndex
}: {
    raceId: string,
    participants: ParticipantWithDetails[],
    raceIndex: number
}) {
    // State: map of playerId -> Rank (number)
    const [ranks, setRanks] = useState<Record<string, string>>({})
    const [submitting, setSubmitting] = useState(false)

    // BUG FIX: Reset state when race changes
    useEffect(() => {
        setSubmitting(false)
        setRanks({})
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
                rank: parseInt(r)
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

    return (
        <Card className="bg-neutral-900 border-neutral-800 mb-8 border-2 border-blue-900/50">
            <CardHeader>
                <div className="flex justify-between items-center">
                    <div>
                        <CardTitle className="text-2xl text-white">Carrera #{raceIndex}</CardTitle>
                        <CardDescription className="text-neutral-400">Introduce el orden de llegada</CardDescription>
                    </div>
                    <div className="px-3 py-1 bg-blue-900/40 text-blue-200 rounded text-sm font-mono border border-blue-800">
                        EN VIVO
                    </div>
                </div>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="grid gap-4">
                    {participants.map((p) => (
                        <div key={p.id} className="flex items-center justify-between bg-neutral-800/50 p-3 rounded border border-neutral-700">
                            <div className="flex items-center gap-3 w-1/3">
                                {/* Avatar */}
                                {p.player.avatar_url ? (
                                    <img src={p.player.avatar_url} className="w-10 h-10 rounded-full object-cover border border-neutral-700" />
                                ) : (
                                    <div className="w-10 h-10 rounded-full bg-neutral-800 flex items-center justify-center text-sm font-bold text-neutral-400">
                                        {p.player.number}
                                    </div>
                                )}
                                <div className="flex flex-col">
                                    <div className="flex items-center gap-2">
                                        <div className="w-2 h-2 rounded-full" style={{ backgroundColor: p.team.color }}></div>
                                        {p.player.global_player_id ? (
                                            <Link href={`/stats/${p.player.global_player_id}`} className="font-medium text-lg text-white hover:underline hover:text-blue-400 transition-colors" target="_blank">
                                                {p.player.name}
                                            </Link>
                                        ) : (
                                            <span className="font-medium text-lg">{p.player.name}</span>
                                        )}
                                    </div>
                                    <span className="text-xs text-neutral-500">{p.team.name}</span>
                                </div>
                            </div>

                            <Select
                                value={ranks[p.player.id] || ''}
                                onValueChange={(val) => setRanks(prev => ({ ...prev, [p.player.id]: val }))}
                            >
                                <SelectTrigger className="w-[100px] bg-neutral-900 border-neutral-600 text-white">
                                    <SelectValue placeholder="Pos" />
                                </SelectTrigger>
                                <SelectContent className="bg-neutral-800 border-neutral-700 text-white">
                                    {availableRanks.map(r => (
                                        <SelectItem key={r} value={r} className="focus:bg-neutral-700 focus:text-white">
                                            {r}{r === '1' ? 'st' : r === '2' ? 'nd' : r === '3' ? 'rd' : 'th'}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    ))}
                </div>

                <Button
                    className="w-full h-12 text-lg font-bold bg-blue-600 hover:bg-blue-500 mt-4"
                    onClick={handleSubmit}
                    disabled={submitting}
                >
                    {submitting ? 'Guardando...' : 'Confirmar Resultados'}
                </Button>
            </CardContent>
        </Card>
    )
}

import { RaceParticipant, Team, Player } from "@/types/database"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { ArrowRight, Clock } from 'lucide-react'

// Define enhanced type manually since generated types might be slightly off
type RaceDetails = {
    id: string
    order_index: number
    race_participants: (RaceParticipant & { player: Player, team: Team })[]
}

export function UpNextPreview({ races }: { races: RaceDetails[] }) {
    if (!races || races.length === 0) return null

    const nextOne = races[0]
    const later = races.slice(1) // Up to 2 more?

    return (
        <div className="space-y-4">
            {/* List All */}
            {races.map((race, idx) => {
                const isNext = idx === 0;
                return (
                    <Card key={race.id} className={`border-neutral-800 bg-neutral-900/50 backdrop-blur transition-all ${isNext ? 'border-l-4 border-l-blue-500 shadow-lg bg-neutral-900' : 'opacity-80'}`}>
                        <CardHeader className="py-3 pb-2">
                            <div className="flex justify-between items-center">
                                <CardTitle className={`text-sm tracking-wider font-bold flex items-center gap-2 ${isNext ? 'text-blue-400' : 'text-neutral-500'}`}>
                                    {isNext && <Clock className="w-4 h-4" />}
                                    {isNext ? 'A CONTINUACIÓN' : 'PRÓXIMAMENTE'} (Carrera #{race.order_index})
                                </CardTitle>
                            </div>
                        </CardHeader>
                        <CardContent className="py-3 pt-0">
                            <div className="flex flex-col gap-2 mt-2">
                                {race.race_participants.map(p => (
                                    <div key={p.id} className="flex items-center gap-3 bg-white/5 p-2 rounded-lg border border-white/5">
                                        <div className="relative w-8 h-8 flex-shrink-0">
                                            {p.player.avatar_url ? (
                                                <img src={p.player.avatar_url} className="w-full h-full rounded-full object-cover border border-neutral-600" />
                                            ) : (
                                                <div className="w-full h-full rounded-full bg-neutral-800 flex items-center justify-center text-xs font-bold">{p.player.number}</div>
                                            )}
                                            <div className="absolute -bottom-1 -right-1 w-3 h-3 rounded-full border border-neutral-900" style={{ backgroundColor: p.team.color }}></div>
                                        </div>
                                        <div className="min-w-0">
                                            <div className="font-medium text-sm text-neutral-200 truncate">{p.player.name}</div>
                                            <div className="text-[10px] text-neutral-500 uppercase tracking-wider truncate">{p.team.name}</div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </CardContent>
                    </Card>
                )
            })}
        </div>
    )
}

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

            {/* Next One - Featured */}
            <h3 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-purple-400">
                Próximas Carreras
            </h3>

            {
                nextOne && (
                    <Card className="border-l-4 border-l-blue-500 shadow-lg bg-neutral-900 border-neutral-800">
                        <CardHeader className="py-3 pb-2">
                            <div className="flex justify-between items-center">
                                <CardTitle className="text-sm tracking-wider font-bold flex items-center gap-2 text-blue-400">
                                    <Clock className="w-4 h-4" />
                                    A CONTINUACIÓN (Carrera #{nextOne.order_index})
                                </CardTitle>
                            </div>
                        </CardHeader>
                        <CardContent className="py-3 pt-0">
                            <div className="flex flex-col gap-2 mt-2">
                                {nextOne.race_participants.map(p => (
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
            }

            {/* Rest - Compact List */}
            {
                later.length > 0 && (
                    <div className="space-y-2">
                        <h4 className="text-xs font-bold text-neutral-500 uppercase tracking-wider mt-4">En Cola</h4>
                        <div className="max-h-[400px] overflow-y-auto pr-2 space-y-2 custom-scrollbar">
                            {later.map((race) => (
                                <div key={race.id} className="bg-neutral-900/40 p-3 rounded border border-white/5 flex items-center gap-4 text-sm">
                                    <span className="text-neutral-500 font-mono text-xs font-bold w-6">#{race.order_index}</span>
                                    <div className="flex flex-wrap gap-2 items-center flex-1">
                                        {race.race_participants.map((p, i) => (
                                            <div key={p.id} className="flex items-center gap-1.5">
                                                <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: p.team.color }}></div>
                                                <span className="text-neutral-300">{p.player.name}</span>
                                                {i < race.race_participants.length - 1 && <span className="text-neutral-600">vs</span>}
                                            </div>
                                        ))}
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

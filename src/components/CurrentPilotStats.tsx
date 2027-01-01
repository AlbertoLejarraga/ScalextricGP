import { createClient } from "@/lib/supabase";
import { Trophy, Medal, Star } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
// Actually, relying on server actions inside a component passed as prop or fetching:
// The LivePage is a Server Component, so we can fetch data there and pass it down.
// BUT, the prompt asked to put "statistics of the pilots who are CURRENTLY PLAYING".
// "Currently playing" means the ones in `currentRace`.

// We need to fetch stats for these specific players.
// We can assume LivePage generates this data or we fetch it.
// Let's make this a Server Component if possible, or accept props.
// Since LivePage is server, we can calculate stats there and pass them.

interface CurrentPilotStatsProps {
    participants: {
        player_id: string;
        player: {
            id: string;
            name: string;
            avatar_url?: string;
        };
        team: {
            color: string;
        };
    }[];
    // We need their total stats (Wins, Pts) from the COMPREHENSIVE standings, not just this race.
    // So we need to pass the global standings map or look it up.
    allPlayerStats: any[];
}

export function CurrentPilotStats({ participants, allPlayerStats }: CurrentPilotStatsProps) {
    if (!participants || participants.length === 0) return null;

    return (
        <Card className="bg-neutral-900 border-neutral-800">
            <CardHeader className="pb-2">
                <CardTitle className="text-base text-neutral-100 uppercase tracking-wide flex items-center gap-2">
                    <Star className="w-4 h-4 text-yellow-500" /> Stats Pilotos en Pista
                </CardTitle>
            </CardHeader>
            <CardContent>
                <div className="grid grid-cols-3 gap-4">
                    {participants.map((p) => {
                        const stats = allPlayerStats.find((s: any) => s.player_id === p.player_id) || { total_points: 0, wins: 0 };
                        return (
                            <div key={p.player_id} className="bg-neutral-800/50 rounded-lg p-3 border border-white/5 flex items-center gap-3">
                                <div className="relative">
                                    {p.player.avatar_url ? (
                                        <img src={p.player.avatar_url} className="w-10 h-10 rounded-full object-cover border-2" style={{ borderColor: p.team.color }} />
                                    ) : (
                                        <div className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-neutral-700 bg-neutral-200 border-2" style={{ borderColor: p.team.color }}>
                                            {p.player.name.charAt(0)}
                                        </div>
                                    )}
                                </div>
                                <div className="flex flex-col min-w-0">
                                    <span className="text-sm font-bold text-neutral-100 truncate">{p.player.name}</span>
                                    <div className="flex items-center gap-3 text-xs text-neutral-200">
                                        <span className="flex items-center gap-1"><Trophy className="w-3 h-3 text-yellow-500" /> {stats.wins || 0}</span>
                                        <span className="font-mono text-neutral-100">{stats.total_points} pts</span>
                                    </div>
                                </div>
                            </div>
                        )
                    })}
                </div>
            </CardContent>
        </Card>
    );
}

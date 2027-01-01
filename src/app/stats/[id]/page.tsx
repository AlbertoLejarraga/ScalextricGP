import { createClient } from "@/lib/supabase";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Trophy, Medal, Flag, Users, CreditCard } from 'lucide-react';
import Link from 'next/link';
import { AvatarEditor } from "@/components/AvatarEditor";
import { PilotCardDialog } from "@/components/PilotCard";

export default async function PlayerStatsPage(props: { params: Promise<{ id: string }> }) {
    const params = await props.params;
    const { id } = params;
    const supabase = await createClient();

    // Fetch Global Player
    const { data: player } = await supabase
        .from('global_players')
        .select('*')
        .eq('id', id)
        .single();

    if (!player) return <div className="p-8 text-neutral-400">Piloto no encontrado</div>

    // 1. Get all local player IDs for this global player
    const { data: localPlayers } = await supabase
        .from('players')
        .select('id')
        .eq('global_player_id', id);

    const localIds = localPlayers?.map(p => p.id) || [];

    // 2. Get results for this player
    let results: any[] = [];
    let rivalsMap: Record<string, any[]> = {};

    if (localIds.length > 0) {
        // Fetch races first to keep query simple
        const { data: participations } = await supabase
            .from('race_participants')
            .select(`
                *,
                race:races(
                    id,
                    created_at,
                    competition:competitions(name, created_at)
                ),
                team:teams(name, color)
            `)
            .in('player_id', localIds)
            .not('result_rank', 'is', null)
            .order('created_at', { ascending: false, foreignTable: 'races' });

        results = participations || [];

        // 3. Get Rivals: Fetch all participants for these race IDs
        const raceIds = results.map(r => r.race_id);
        if (raceIds.length > 0) {
            const { data: allParts } = await supabase
                .from('race_participants')
                .select(`
                    race_id,
                    player:players(name, avatar_url),
                    result_rank
                `)
                .in('race_id', raceIds);

            // Group by race_id
            if (allParts) {
                allParts.forEach((p: any) => {
                    if (!rivalsMap[p.race_id]) rivalsMap[p.race_id] = [];
                    // Exclude self matching by name since we don't have direct "is me" check easily across local/global
                    if (p.player && p.player.name !== player.name) {
                        rivalsMap[p.race_id].push(p);
                    }
                });
            }
        }

        // Sort results by date
        results.sort((a, b) => new Date(b.race?.created_at || 0).getTime() - new Date(a.race?.created_at || 0).getTime());
    }

    // Calc Stats
    const totalRaces = results.length;
    const wins = results.filter(r => r.result_rank === 1).length;
    const podiums = results.filter(r => r.result_rank <= 3).length;
    const winRate = totalRaces > 0 ? ((wins / totalRaces) * 100).toFixed(1) : '0';

    return (
        <div className="min-h-screen bg-neutral-950 text-neutral-100 p-6 pb-20">
            <div className="max-w-3xl mx-auto space-y-8">
                {/* Header */}
                <div className="flex items-center gap-6">
                    <div className="relative group">
                        {player.avatar_url ? (
                            <img src={player.avatar_url} className="w-24 h-24 rounded-full border-4 border-neutral-800 object-cover" />
                        ) : (
                            <div className="w-24 h-24 rounded-full bg-neutral-800 flex items-center justify-center text-4xl">?</div>
                        )}
                        <AvatarEditor playerId={player.id} currentAvatar={player.avatar_url} />
                    </div>
                    <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-4">
                            <h1 className="text-4xl sm:text-5xl font-semibold wrap-anywhere text-shadow-[0_1px_2px_#0008]">{player.name}</h1>
                            <PilotCardDialog
                                // @ts-ignore
                                player={player}
                                // @ts-ignore
                                team={{ name: 'SCALEXTRIC', color: '#3b82f6' }} // Default color for global view
                                stats={{
                                    player_id: player.id,
                                    player_name: player.name,
                                    total_points: results.reduce((acc, r) => acc + (r.result_points || 0), 0),
                                    wins: wins,
                                    races_played: totalRaces,
                                    average_points: totalRaces > 0 ? results.reduce((acc, r) => acc + (r.result_points || 0), 0) / totalRaces : 0
                                } as any}
                            />
                        </div>
                        <p className="text-neutral-200">Estadísticas Históricas</p>
                    </div>
                </div>

                {/* KPI Grid */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <Card className="bg-neutral-900 border-neutral-800">
                        <CardHeader className="pb-2"><CardTitle className="text-neutral-400 text-sm">Carreras</CardTitle></CardHeader>
                        <CardContent><div className="text-3xl font-bold text-neutral-100">{totalRaces}</div></CardContent>
                    </Card>
                    <Card className="bg-neutral-900 border-neutral-800">
                        <CardHeader className="pb-2"><CardTitle className="text-neutral-400 text-sm">Victorias</CardTitle></CardHeader>
                        <CardContent>
                            <div className="text-3xl font-bold text-yellow-500 flex items-center gap-2">
                                {wins} <Trophy className="w-5 h-5" />
                            </div>
                        </CardContent>
                    </Card>
                    <Card className="bg-neutral-900 border-neutral-800">
                        <CardHeader className="pb-2"><CardTitle className="text-neutral-400 text-sm">Podios</CardTitle></CardHeader>
                        <CardContent>
                            <div className="text-3xl font-bold text-gray-300 flex items-center gap-2">
                                {podiums} <Medal className="w-5 h-5" />
                            </div>
                        </CardContent>
                    </Card>
                    <Card className="bg-neutral-900 border-neutral-800">
                        <CardHeader className="pb-2"><CardTitle className="text-neutral-400 text-sm">Win Rate</CardTitle></CardHeader>
                        <CardContent><div className="text-3xl font-bold text-blue-400">{winRate}%</div></CardContent>
                    </Card>
                </div>

                {/* History List */}
                <div className="space-y-4">
                    <h3 className="text-2xl font-semibold text-neutral-100">Historial de Carreras</h3>
                    <div className="space-y-3">
                        {results.map((r) => {
                            const rivals = rivalsMap[r.race_id] || [];
                            return (
                                <Card key={r.id} className="bg-neutral-900/50 border-neutral-800">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between p-4 gap-4">
                                        <div className="space-y-1">
                                            <div className="text-neutral-100 font-medium text-lg">{r.race?.competition?.name || 'Competición Desconocida'}</div>
                                            <div className="text-sm text-neutral-400 flex items-center gap-2">
                                                <span className="flex items-center gap-1">
                                                    <div className="w-2 h-2 rounded-full" style={{ backgroundColor: r.team?.color }}></div>
                                                    {r.team?.name}
                                                </span>
                                                <span>•</span>
                                                <span>{r.race?.created_at ? new Date(r.race.created_at).toLocaleDateString() : '-'}</span>
                                            </div>

                                            {/* Rivals Section */}
                                            {rivals.length > 0 && (
                                                <div className="flex flex-wrap items-center gap-2 mt-2 pt-2 border-t border-white/5">
                                                    <span className="text-xs text-neutral-400 uppercase tracking-wide flex items-center gap-1">
                                                        <Users className="w-3 h-3" /> VS:
                                                    </span>
                                                    {rivals.map((rival: any, idx) => (
                                                        <span key={idx} className={`text-xs px-1.5 py-0.5 rounded bg-neutral-800 border border-neutral-700 ${rival.result_rank < r.result_rank ? 'text-red-400' : 'text-green-400'}`}>
                                                            {rival.player.name}
                                                        </span>
                                                    ))}
                                                </div>
                                            )}
                                        </div>

                                        <div className={`flex-shrink-0 w-16 h-16 flex items-center justify-center rounded-xl font-black text-2xl border-2 ${r.result_rank === 1 ? 'bg-yellow-900/20 text-yellow-500 border-yellow-500/50' :
                                            r.result_rank === 2 ? 'bg-gray-800/50 text-gray-300 border-gray-600/50' :
                                                r.result_rank === 3 ? 'bg-orange-900/20 text-orange-400 border-orange-500/50' :
                                                    'bg-neutral-800 text-neutral-200 border-neutral-700'
                                            }`}>
                                            {r.result_rank}º
                                        </div>
                                    </div>
                                </Card>
                            )
                        })}
                        {results.length === 0 && <div className="text-neutral-400 text-center py-4">Sin carreras registradas</div>}
                    </div>
                </div>
            </div>
        </div>
    )
}

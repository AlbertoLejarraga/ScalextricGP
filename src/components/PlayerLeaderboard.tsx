import { PlayerStats } from "@/types/database";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import Link from "next/link";

export function PlayerLeaderboard({ stats }: { stats: PlayerStats[] }) {
    return (
        <Card className="bg-neutral-900 border-neutral-800">
            <CardHeader>
                <CardTitle className="text-white">Pilotos</CardTitle>
            </CardHeader>
            <CardContent>
                <div className="overflow-y-auto max-h-[600px]">
                    <Table>
                        <TableHeader className="bg-neutral-800 sticky top-0 z-10">
                            <TableRow className="border-white/10 hover:bg-transparent">
                                <TableHead className="w-8 text-center text-neutral-400 font-bold text-xs p-1">#</TableHead>
                                <TableHead className="text-neutral-400 font-bold text-xs p-1">Piloto</TableHead>
                                <TableHead className="text-center text-neutral-400 font-bold text-xs p-1">Pts</TableHead>
                                <TableHead className="text-center text-neutral-400 font-bold text-xs p-1">Vic</TableHead>
                                <TableHead className="hidden md:table-cell text-right text-neutral-400 font-bold text-xs">Av</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {stats.map((s, i) => (
                                <TableRow key={s.player_id} className="border-white/5 hover:bg-white/5 transition-colors">
                                    <TableCell className="text-center font-mono font-bold text-neutral-500 text-xs">
                                        {i + 1}
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex items-center gap-2">
                                            {/* We need avatar_url here. If it's not in PlayerStats type, we might need to cast or update type. 
                                                I added it to the scoring logic, let's assume it's passed. 
                                                Type needs update in database.ts ideally, but I'll cast for now.
                                            */}
                                            {(s as any).avatar_url ? (
                                                <img src={(s as any).avatar_url} className="w-5 h-5 rounded-full object-cover hidden sm:block" />
                                            ) : null}
                                            <div className="flex flex-col">
                                                {/* Link to stats */}
                                                {/* We need global_player_id if we want link. We only have player_id (local). 
                                                     We'd need to fetch global ID. For now just show Name.
                                                 */}
                                                <span className="text-sm font-medium text-white truncate max-w-[80px] sm:max-w-none">{s.player_name}</span>
                                            </div>
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-center font-bold text-white text-sm p-1">
                                        {s.total_points}
                                    </TableCell>
                                    <TableCell className="text-center font-mono text-xs text-neutral-400 p-1">
                                        {(s as any).wins || 0}
                                    </TableCell>
                                    <TableCell className="hidden md:table-cell text-right text-neutral-500 font-mono text-xs">
                                        {(s.total_points / ((s as any).races_played || 1)).toFixed(1)}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            </CardContent>
        </Card>
    )
}

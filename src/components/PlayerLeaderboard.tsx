'use client'

import { Users } from "lucide-react";
import type { MouseEvent } from "react";
import type { PlayerStats, Team } from "@/types/database";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { PilotCardDialog } from "./PilotCard";
import { LeaderboardStoryDialog } from "./LeaderboardStory";

function openPilotCardFromRow({ currentTarget: row, target }: MouseEvent<HTMLTableRowElement>) {
    if (!(target instanceof Node) || !row.contains(target)) return;

    const trigger = row.querySelector<HTMLButtonElement>('button[data-pilot-card-trigger]');
    if (trigger && !trigger.contains(target)) trigger.click();
}

export function PlayerLeaderboard({ 
    stats, 
    teams,
    competitionName, 
    competitionDate,
    compact = false
}: { 
    stats: PlayerStats[], 
    teams: Pick<Team, 'id' | 'name' | 'color'>[],
    competitionName?: string, 
    competitionDate?: string,
    compact?: boolean 
}) {
    const teamsById = new Map(teams.map(({ id, name, color }) => [id, { name, color: color ?? '#ffffff' }]));
    return (
        <Card className="bg-neutral-900 border-neutral-800">
            <CardHeader className={compact ? "py-2.5 px-4" : ""}>
                <h2 className="flex items-center gap-2 text-2xl font-semibold leading-tight uppercase tracking-wide text-purple-400">
                    <Users aria-hidden="true" className="size-5 shrink-0" /> Pilotos
                </h2>
                <div className="flex items-center justify-between gap-2">
                    <CardTitle className={`text-neutral-100 ${compact ? "leading-4" : ""}`}>Clasificación</CardTitle>
                    <LeaderboardStoryDialog stats={stats} type="pilots" competitionName={competitionName} competitionDate={competitionDate} />
                </div>
            </CardHeader>
            <CardContent className={compact ? "p-3 pt-0" : ""}>
                <div className={`overflow-y-auto custom-scrollbar ${compact ? "max-h-[290px]" : "max-h-[600px]"}`}>
                    <Table>
                        <TableHeader>
                            <TableRow className="border-white/10 hover:bg-transparent">
                                <TableHead className="w-8 text-center text-neutral-400 font-bold text-xs p-2">#</TableHead>
                                <TableHead className="text-neutral-400 font-bold text-xs p-2">PILOTO</TableHead>
                                <TableHead className="text-center text-neutral-400 font-bold text-xs p-2">PTS</TableHead>
                                <TableHead className="text-center text-neutral-400 font-bold text-xs p-2">WINS</TableHead>
                                <TableHead className="hidden md:table-cell text-right text-neutral-400 font-bold text-xs p-2">AVG</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {stats.map((s, i) => (
                                <TableRow key={s.player_id} className="border-white/5 hover:bg-white/5 transition-colors group cursor-pointer" onClick={openPilotCardFromRow}>
                                    <TableCell className="text-center font-mono font-bold text-neutral-200 text-xs p-2 group-hover:text-neutral-100">
                                        {i + 1}
                                    </TableCell>
                                    <TableCell className="p-2">
                                        <div className="flex items-center gap-2">
                                            {s.avatar_url ? (
                                                <img src={s.avatar_url} alt="" className="w-6 h-6 rounded-lg object-cover hidden sm:block border border-white/10" />
                                            ) : null}
                                            <div className="flex flex-col min-w-0">
                                                <div className="flex items-center gap-1.5 min-w-0">
                                                    <PilotCardDialog
                                                        player={{ name: s.player_name, avatar_url: s.avatar_url, number: s.player_number || '?' }}
                                                        team={teamsById.get(s.team_id) ?? { name: 'SCALEXTRIC', color: '#ffffff' }}
                                                        stats={s}
                                                        trigger={
                                                            <button
                                                                type="button"
                                                                data-pilot-card-trigger=""
                                                                className="cursor-pointer text-sm font-bold text-neutral-100 truncate max-w-[140px] sm:max-w-none uppercase tracking-tight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-400"
                                                            >
                                                                {s.player_name}
                                                            </button>
                                                        }
                                                    />
                                                    {(s.current_streak ?? 0) >= 3 && (
                                                        <div className="flex items-center gap-0.5" title={`${s.current_streak} victorias seguidas`}>
                                                            <span className="text-orange-500 animate-pulse text-[10px]">🔥</span>
                                                            <span className="text-yellow-500 text-[10px]">👑</span>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-center font-black text-neutral-100 text-lg p-2">
                                        {s.total_points}
                                    </TableCell>
                                    <TableCell className="text-center font-mono text-xs text-neutral-200 p-2">
                                        {s.wins ?? 0}
                                    </TableCell>
                                    <TableCell className="hidden md:table-cell text-right text-neutral-200 font-mono text-xs p-2">
                                        {(s.total_points / (s.races_played || 1)).toFixed(1)}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            </CardContent>
        </Card >
    )
}

import { Trophy } from "lucide-react";
import type { TeamStats } from "@/types/database";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { LeaderboardStoryDialog } from "./LeaderboardStory";

export function Leaderboard({ stats, competitionName, competitionDate, embedded = false }: {
    stats: TeamStats[],
    competitionName?: string,
    competitionDate?: string,
    embedded?: boolean
}) {
    const Surface = embedded ? 'div' : Card;
    return (
        <Surface className={embedded ? undefined : "bg-neutral-900 border-neutral-800"}>
            <CardHeader className={embedded ? "px-4 pt-0 pb-2.5" : undefined}>
                <h2 className="flex items-center gap-2 text-2xl font-semibold leading-tight uppercase tracking-wide text-blue-400">
                    <Trophy aria-hidden="true" className="size-5 shrink-0" /> Escuderías
                </h2>
                <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-neutral-100">Clasificación</CardTitle>
                    <LeaderboardStoryDialog stats={stats} type="teams" competitionName={competitionName} competitionDate={competitionDate} />
                </div>
            </CardHeader>
            <CardContent className={embedded ? "px-3 pb-3" : undefined}>
                <Table>
                    <TableHeader>
                        <TableRow className="border-white/10 hover:bg-transparent">
                            <TableHead className="w-12 text-center text-neutral-400 font-bold">#</TableHead>
                            <TableHead className="text-neutral-400 font-bold">ESCUDERÍA</TableHead>
                            <TableHead className="text-right text-neutral-400 font-bold">PTS</TableHead>
                            <TableHead className="hidden md:table-cell text-right text-neutral-400 font-bold">WINS</TableHead>
                            <TableHead className="hidden md:table-cell text-right text-neutral-400 font-bold">AVG</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {stats.map((s, i) => (
                            <TableRow key={s.team_id} className="border-white/5 hover:bg-white/5 transition-colors">
                                <TableCell className="text-center font-mono font-bold text-neutral-200 group-hover:text-neutral-100">
                                    {i + 1}
                                </TableCell>
                                <TableCell>
                                    <div className="font-bold flex items-center gap-2">
                                        <div className="w-3 h-3 rounded-full" style={{ backgroundColor: s.team_color }}></div>
                                        <span className="truncate max-w-[120px] sm:max-w-none">{s.team_name}</span>
                                    </div>
                                </TableCell>
                                <TableCell className="text-right font-black text-lg text-neutral-100">
                                    {s.total_points}
                                </TableCell>
                                <TableCell className="hidden md:table-cell text-right text-neutral-200 font-mono">
                                    {s.wins}
                                </TableCell>
                                <TableCell className="hidden md:table-cell text-right text-neutral-200 font-mono text-xs">
                                    {s.average_points.toFixed(1)}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </CardContent>
        </Surface>
    )
}

import { getNextRaces, undoLastRace } from "@/actions/race";
import { createClient } from "@/lib/supabase";
import { calculateTeamStandings, calculatePlayerStandings } from "@/lib/logic/scoring";
import { RaceInput } from "@/components/RaceInput";
import { Leaderboard } from "@/components/Leaderboard";
import { PlayerLeaderboard } from "@/components/PlayerLeaderboard";
import { UpNextPreview } from "@/components/UpNextPreview";
import { CurrentPilotStats } from "@/components/CurrentPilotStats";
import { UndoButton } from "@/components/UndoButton";
import { ReorganizeButton } from "@/components/ReorganizeButton";
import { AddRoundButton } from "@/components/AddRoundButton";
import { QRToggle, QRDisplay } from "@/components/QRComponents";
import { WinnerModal } from "@/components/WinnerModal";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Trophy, Users } from "lucide-react";

async function getCompetitionState(id: string) {
    const supabase = await createClient();

    // 0. Competition
    const { data: competition } = await supabase.from('competitions').select('*').eq('id', id).single();

    // 1. Teams
    const { data: teams } = await supabase.from('teams').select('*').eq('competition_id', id);

    // 2. Participants (All) needed for standings
    const { data: participants } = await supabase
        .from('race_participants')
        .select(`
            *,
            player:players(*),
            team:teams(*),
            race:races!inner(competition_id)
        `)
        .eq('race.competition_id', id);

    // 3. Races (All) needed for streaks
    const { data: races } = await supabase.from('races').select('*').eq('competition_id', id).order('order_index');

    return {
        competition: competition || null,
        teams: teams || [],
        participants: participants || [],
        races: races || []
    }
}

export default async function LivePage(props: { params: Promise<{ id: string }> }) {
    const params = await props.params;
    const { id } = params;

    const nextRaces = await getNextRaces(id);

    const { competition, teams, participants, races } = await getCompetitionState(id);
    const compName = competition?.name || 'Scalextric GP';
    const compDate = competition ? new Date(competition.created_at).toLocaleDateString() : '';

    // Calc Standings
    const teamStandings = calculateTeamStandings(teams, participants as any);
    const playerStandings = calculatePlayerStandings(participants as any, races as any);

    const isFinished = nextRaces.length === 0 && participants.length > 0;
    const currentRace = nextRaces[0];

    // Check if tournament has started (any race finished)
    const hasStarted = races.some((r: any) => r.status === 'finished');

    // Winner Data
    const winnerTeam = teamStandings.length > 0 ? teamStandings[0] : null;

    // Check if current race is 6+ drivers (multi-driver mode)
    const isWideLayout = (currentRace?.race_participants?.length || 0) >= 6;

    return (
        <div className="min-h-[calc(100vh-3.5rem)] bg-gradient-to-br from-neutral-950 via-slate-950 to-neutral-950 text-white p-2 lg:p-4 relative">
            <div className="w-full max-w-[1850px] mx-auto space-y-3">

                {/* Header Actions */}
                <div className="flex justify-between items-center mb-1">
                    <div className="flex items-center gap-2">
                        <h1 className="text-lg sm:text-xl font-semibold text-white/75">
                            GP LIVE
                        </h1>
                        <QRToggle />
                    </div>
                    <div className="flex items-center gap-4">
                        <ReorganizeButton competitionId={id} disabled={hasStarted} />
                        <UndoButton competitionId={id} disabled={participants.length === 0} />
                    </div>
                </div>

                {isFinished ? (
                    <div className="p-12 text-center space-y-6 bg-yellow-500/10 rounded-3xl border border-yellow-500/20 backdrop-blur-sm animate-in fade-in zoom-in duration-500 mt-10">
                        <Trophy className="w-32 h-32 text-yellow-500 mx-auto" />
                        <div>
                            <h2 className="text-3xl min-[400px]:text-4xl sm:text-6xl font-bold text-yellow-500 text-shadow-[0_1px_2px_#0008] mb-4">¡FINALIZADO!</h2>
                            <p className="text-2xl text-neutral-300">Una carrera histórica.</p>
                        </div>
                    </div>
                ) : isWideLayout ? (
                    /* WIDE LAYOUT (6+ DRIVERS): RACE FULL WIDTH + 3 COLUMNS BELOW */
                    <div className="space-y-3">
                        {/* 1. Carrera en juego a todo lo ancho de pantalla */}
                        <div className="w-full">
                            <RaceInput
                                raceId={currentRace.id}
                                // @ts-ignore
                                participants={currentRace.race_participants}
                                raceIndex={currentRace.order_index}
                                playerStats={playerStandings}
                                isWideMode={true}
                            />
                        </div>

                        {/* 2. Tres columnas inferiores sin scroll general */}
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                            {/* A la izquierda: Clasificación de Escuderías (3/12) */}
                            <div className="lg:col-span-3 space-y-1.5">
                                <h2 className="text-sm leading-4 font-semibold flex items-center gap-1.5 text-blue-400 uppercase tracking-wide">
                                    <Trophy className="w-3.5 h-3.5" /> Escuderías
                                </h2>
                                <Leaderboard stats={teamStandings} competitionName={compName} competitionDate={compDate} />
                            </div>

                            {/* En la central, más ancha: Próxima carrera y partidas en cola (6/12) */}
                            <div className="lg:col-span-6 space-y-2">
                                {!isFinished && nextRaces.length > 1 ? (
                                    <UpNextPreview competitionId={id} races={nextRaces.slice(1) as any} compact={true} />
                                ) : (
                                    <div className="text-xs text-neutral-600 italic p-4 bg-neutral-900/40 rounded-xl border border-white/5 text-center">
                                        No hay más carreras en cola
                                    </div>
                                )}
                                <AddRoundButton competitionId={id} />
                            </div>

                            {/* A la derecha: Clasificación de Pilotos con scroll interno (3/12) */}
                            <div className="lg:col-span-3 space-y-1.5">
                                <h2 className="text-sm leading-4 font-semibold flex items-center gap-1.5 text-purple-400 uppercase tracking-wide">
                                    <Users className="w-3.5 h-3.5" /> Pilotos
                                </h2>
                                <PlayerLeaderboard stats={playerStandings} teams={teams} competitionName={compName} competitionDate={compDate} compact={true} />
                            </div>
                        </div>
                    </div>
                ) : (
                    /* CLASSIC LAYOUT (< 6 DRIVERS): 3 COLUMNS */
                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-x-6 gap-y-4">
                        {/* LEFT COLUMN: TEAM STANDINGS + UP NEXT (3/12) */}
                        <div className="xl:col-span-3 order-2 xl:order-1 space-y-6">
                            <div className="space-y-2">
                                <h2 className="text-base leading-5 font-semibold flex items-center gap-2 text-blue-400 uppercase tracking-wide">
                                    <Trophy className="w-4 h-4" /> Escuderías
                                </h2>
                                <Leaderboard stats={teamStandings} competitionName={compName} competitionDate={compDate} />
                            </div>

                            <div className="space-y-2">
                                {!isFinished && nextRaces.length > 1 ? (
                                    <UpNextPreview competitionId={id} races={nextRaces.slice(1) as any} />
                                ) : (
                                    <div className="text-xs text-neutral-600 italic pl-6 pt-4">No hay más carreras en cola</div>
                                )}
                                <AddRoundButton competitionId={id} />
                            </div>
                        </div>

                        {/* CENTER COLUMN: ACTION & CURRENT STATS (6/12) */}
                        <div className="xl:col-span-6 order-1 xl:order-2 space-y-6">
                            <div className="relative z-10 scale-100 origin-top">
                                <RaceInput
                                    raceId={currentRace.id}
                                    // @ts-ignore
                                    participants={currentRace.race_participants}
                                    raceIndex={currentRace.order_index}
                                    playerStats={playerStandings}
                                />
                            </div>

                            <div className="animate-in fade-in slide-in-from-bottom-4 duration-700 delay-300">
                                <CurrentPilotStats
                                    // @ts-ignore
                                    participants={currentRace.race_participants}
                                    allPlayerStats={playerStandings}
                                />
                            </div>
                        </div>

                        {/* RIGHT COLUMN: PLAYER STANDINGS (3/12) */}
                        <div className="xl:col-span-3 order-3">
                            <div className="sticky top-20 space-y-2">
                                <h2 className="text-base leading-5 font-semibold flex items-center gap-2 text-purple-400 uppercase tracking-wide">
                                    <Users className="w-4 h-4" /> Pilotos
                                </h2>
                                <PlayerLeaderboard stats={playerStandings} teams={teams} competitionName={compName} competitionDate={compDate} />
                            </div>
                        </div>
                    </div>
                )}

                {/* Modals */}
                {isFinished && winnerTeam && (
                    <WinnerModal
                        isOpen={true}
                        winnerName={winnerTeam.team_name}
                        teamColor={winnerTeam.team_color}
                    />
                )}
            </div>

            {/* Persistent QR (Fixed Bottom Right) */}
            <QRDisplay />
        </div>
    )
}

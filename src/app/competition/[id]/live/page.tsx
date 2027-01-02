import { getNextRaces } from "@/actions/race";
import { createClient } from "@/lib/supabase";
import { calculateTeamStandings, calculatePlayerStandings } from "@/lib/logic/scoring";
import { buildStartingGrid } from "@/lib/logic/starting-grid";
import { RaceInput } from "@/components/RaceInput";
import { Leaderboard } from "@/components/Leaderboard";
import { PlayerLeaderboard } from "@/components/PlayerLeaderboard";
import { LiveStandings } from "@/components/LiveStandings";
import { UpNextPreview } from "@/components/UpNextPreview";
import { UndoButton } from "@/components/UndoButton";
import { ReorganizeButton } from "@/components/ReorganizeButton";
import { AddRoundButton } from "@/components/AddRoundButton";
import { QRToggle, QRDisplay } from "@/components/QRComponents";
import { WinnerModal } from "@/components/WinnerModal";
import type { RaceParticipant } from "@/types/database";
import { Trophy } from "lucide-react";
import styles from "./live.module.css";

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
    const lastFinished = currentRace && races.findLast(
        race => race.status === 'finished' && race.order_index < currentRace.order_index,
    );
    const previousRace = lastFinished ? {
        raceId: lastFinished.id,
        finishOrder: participants
            .filter((entry: RaceParticipant): entry is RaceParticipant & { result_rank: number } =>
                entry.race_id === lastFinished.id && typeof entry.result_rank === 'number')
            .sort((a, b) => a.result_rank - b.result_rank)
            .map(entry => entry.player_id),
    } : undefined;

    // Check if tournament has started (any race finished)
    const hasStarted = races.some((r: any) => r.status === 'finished');

    // Winner Data
    const winnerTeam = teamStandings.length > 0 ? teamStandings[0] : null;

    const compactSidePanels = (currentRace?.race_participants?.length || 0) >= 6;

    return (
        <div className="relative isolate min-h-[calc(100vh-3.5rem)] bg-gradient-to-br from-neutral-950 via-slate-950 to-neutral-950 p-2 text-neutral-100 lg:p-4">
            <div aria-hidden="true" className={styles.backdrop}>
                <span className={styles.stripe} />
                <span className={styles.stripe} />
                <span className={styles.stripe} />
            </div>
            <div className="relative z-10 mx-auto w-full max-w-[1850px] space-y-3">

                {/* Header Actions */}
                <div className="flex justify-between items-center mb-1">
                    <div className="flex items-center gap-2">
                        <h1 className="text-lg sm:text-xl font-semibold text-neutral-100">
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
                            <p className="text-2xl text-neutral-200">Una carrera histórica.</p>
                        </div>
                    </div>
                ) : (
                    <div className={styles.panels}>
                        <div className={styles.current}>
                            {currentRace && (
                                <RaceInput
                                    raceId={currentRace.id}
                                    competitionId={id}
                                    participants={currentRace.race_participants}
                                    startingGridIds={buildStartingGrid(currentRace, currentRace.race_participants, races, participants)}
                                    raceIndex={currentRace.order_index}
                                    playerStats={playerStandings}
                                    previousRace={previousRace}
                                />
                            )}
                        </div>
                        <div className={styles.upcoming}>
                            <UpNextPreview
                                competitionId={id}
                                races={nextRaces.slice(1)}
                                compact={compactSidePanels}
                                roundAction={<AddRoundButton competitionId={id} />}
                            />
                        </div>

                        <div className={styles.standings}>
                            <LiveStandings
                                pilots={<PlayerLeaderboard embedded compact={compactSidePanels} stats={playerStandings} teams={teams} competitionName={compName} competitionDate={compDate} />}
                                teams={<Leaderboard embedded stats={teamStandings} competitionName={compName} competitionDate={compDate} />}
                            />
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

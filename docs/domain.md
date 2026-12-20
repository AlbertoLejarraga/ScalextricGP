# Tournament rules and data model

A **competition** owns teams and races. A **team** has a roster of competition-local **players** (drivers). A **race participant** ties one driver and team to a race, with optional result data. A **global player** is a cross-competition profile; it does not replace the local player or their number and team.

## Scheduling

Let `P` be the number of drivers on each team and `D` the number each team fields in a race. [Setup](../src/app/competition/[id]/setup/page.tsx) and [`startCompetition`](../src/actions/competition.ts) require at least two teams, equally sized nonempty rosters, and enough drivers to field `D`. At start, teams and each roster are sorted by ID to map scheduler indices to persisted rows.

- **Setup defaults:** Two drivers per team and nine initial races. The buttons offer one or two drivers per team and 3, 6, 9 or 12 initial races. Choosing classic sets the displayed count to `P²` for the current roster (or nine if empty); choosing two drivers resets it to nine.
- **Action defaults:** `startCompetition` takes the first truthy value from explicit options, the corresponding stored config, and its fallback: `1` for `drivers_per_team`; nine for `total_races` if `D = 2`, otherwise `P²`. It writes the resolved values to `config`. Classic generates `P²` races regardless of the requested/stored race count.

[`pairing.ts`](../src/lib/logic/pairing.ts) implements both formats:

| Format | Race composition and ordering |
| --- | --- |
| Classic (`D = 1`) | `generateSchedule` produces `P²` races, one driver per team per race and `P` starts per driver. The strict backtracker seeks exactly one meeting per pair of drivers on different teams. If it finds no strict schedule, the deterministic greedy fallback retains the race and appearance counts while preferring fewer repeated matchups locally. It does not guarantee minimum repeats overall. The action returns an imperfect-schedule warning on fallback; setup does not display it. |
| Multi-driver (`D > 1`) | `generateMultiDriverSchedule` uses the resolved race count and fields `D` drivers per team. In each team it rests a contiguous block of `P − D` driver indices, wrapping around the roster. That block advances one slot per race, with starting offset `teamIndex % P`. Each complete `P`-race cycle gives every driver `D` starts, but a truncated cycle can give uneven counts. With `D < P`, a driver's run in generated order is at most `D` races (two in the two-driver format only if there are bench drivers). With `D = P`, everyone races every time. The pattern repeats after `P` races and does not guarantee once-only rival matchups. |

For classic, `optimizeScheduleOrder` reorders the generated lineups without changing them. Its greedy cost favors even progress toward each driver's expected starts and penalizes short rests and consecutive starts. It does not impose a hard streak limit or guarantee an optimal order.

### Changing the queue

- [`addExtraRound`](../src/actions/competition.ts) appends `P` pending races after the highest existing `order_index` and attempts to set the competition to `active`. It does not change `config.total_races`. Classic independently shuffles each roster so every driver appears once in the round; it does not check previous matchups or optimize the join. Multi-driver starts the rotation at the previous max index; it continues the original sequence when lineups are intact and have not been reordered. Any full appended cycle still gives each driver `D` starts with unchanged valid rosters.
- `reorganizePendingRaces` applies the classic order heuristic to existing lineups only when no race is finished. In multi-driver mode the action returns success without changing order, even when the button is shown.
- [`UpNextPreview`](../src/components/UpNextPreview.tsx) offers move controls on races after the featured next one. `moveRaceOrder` swaps adjacent **pending** entries, skipping finished rows. The action itself has no format restriction or special protection for the current race; manual swaps can disrupt the generated rest pattern.

## Results and standings

[`RaceInput`](../src/components/RaceInput.tsx) requires unique positions for the whole grid and offers a single optional fastest-lap selection. [`submitRaceResult`](../src/actions/race.ts) takes `N` from the submitted positions and stores `N + 1 − rank` for a valid rank, plus three if marked fastest lap, in `result_points`. `extra_point` is a separate boolean. Competition standings add one for that flag; the database does not store a separate fastest-lap flag or lap time. Undo clears ranks, points and extra-point flags for the finished race with the highest `order_index`, then makes it pending.

| View | Aggregation and ties |
| --- | --- |
| Team standings | [`calculateTeamStandings`](../src/lib/logic/scoring.ts) sums each team's scored participant points, including extras. `Avg` is that total divided by the number of distinct races with at least one scored driver from that team, or zero if none. Teams sort by total points, then counts of first, second, third and fourth places, all descending. A scored first place credits a win to the driver's team. |
| Competition driver standings | `calculatePlayerStandings` groups by local player ID, sums points including extras, and sorts by total points then wins, descending. Average is points per scored participation. The current win streak walks only finished races in `order_index` order. A scored win extends it; a scored non-win resets it. Sit-outs and unscored results do neither. The UI shows a streak badge at three or more. |
| Global profiles | [`/stats/[id]`](../src/app/stats/[id]/page.tsx) includes linked participations with a non-null rank, lists them by race creation date (newest first), and counts first places, ranks up to third for podiums, and wins as a percentage of participations. The profile card's points and average use stored `result_points` only, so they include fastest laps but exclude extra points. The directory is alphabetical; there is no cross-profile score leaderboard or global scoring tie-break. |

Both competition standings treat a result as scored when its rank is a positive integer and its stored points are present, including zero. A scored zero still counts for appearances and placements and earns the extra point if flagged. Missing points (`null` or `undefined`) count for none of these, even with a first-place rank. For example, if two teammates earn 5 and 3 points in one race (including an extra point in the 5), then 2 and 1 in the next, the team displays `Avg` as 5.5 (11 ÷ 2 races, not 11 ÷ 4 driver appearances). A later race where all that team's results lack points does not increase the denominator.

Competition standings are recalculated from rows; no standings or ranked ties are persisted. Both tables display sequential positions and neither comparator defines another tie-break once its listed criteria are equal. The winner dialog selects the first team from the team standings. The standings query does not restrict results to finished races; only the streak calculation explicitly checks that status.

## Driver identity and avatars

[`addPlayer`](../src/actions/competition.ts) finds or creates a unique global profile by exact name as supplied, with no case folding or trimming. It creates a new local player linked by `global_player_id`; a reused number is not carried across from history. The history picker supplies a name and any available avatar, rather than a global ID. The stats profile follows the ID links to find results, but excludes rivals by comparing their names to the profile name.

Adding a driver with an avatar URL updates the existing global avatar and uses that URL for the new local row; it does not update older local rows. If no URL is supplied, the new row normally inherits the existing global avatar. Editing an avatar on the global profile calls [`uploadAndSetAvatar`](../src/actions/profile.ts) and [`updateGlobalPlayerAvatar`](../src/actions/players.ts), which update the global row and attempt to sync **all** linked local rows. Live components read local avatars, while the stats directory and profile header read the global avatar.

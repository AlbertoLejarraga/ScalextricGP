# Known limitations

These are observations from the current source and SQL. Failure and concurrency effects describe what the code allows, not incidents verified against a deployed project.

## Schedule and competition state

- [Setup](../src/app/competition/[id]/setup/page.tsx) offers an initial race count in classic mode although [`startCompetition`](../src/actions/competition.ts) always generates `P²` classic races. Config can therefore record a different count from the generated schedule. Setup also discards the best-effort warning returned by the action. Its round labels divide counts by three regardless of actual roster size.
- Comments about a two-race multi-driver maximum or optimal rest are broader than the [generator](../src/lib/logic/pairing.ts) supports. Rotation depends on roster size, grid size and the generated order. In particular there is no rest when the entire roster is on track. The [ordering rules](domain.md#changing-the-queue) explain which operations preserve the generated pattern.
- The [live route](../src/app/competition/[id]/live/page.tsx) treats an empty result from [`getNextRaces`](../src/actions/race.ts) plus existing participant rows as completion. That query excludes subsequently participant-less pending races through an inner join, caps the visible queue at 100, and returns an empty list on read error, so the finished banner is not proof every race is finished. If both the pending result and participant rows are empty, the normal layout still dereferences `currentRace`, which can fail on an empty or invalid competition. The comment saying the query returns up to two races is stale.
- Completing the live queue leaves `competitions.status` unchanged. Home may still label the competition active; the finished screen hides standings, export and add-round controls. Planned fields such as `points_structure` in the handwritten types, and the optional `lane` in SQL, do not implement a custom points table or lane assignment.

## Data integrity and error handling

- The database does not make race order unique. Queue reordering uses multiple writes and is not atomic. See the [tournament rules](domain.md#changing-the-queue) for scheduling behavior.
- Several reads fall back to empty data. [`uploadAndSetAvatar`](../src/actions/profile.ts) uploads before updating the profile, so a failed update can leave an unused storage object; there is no cleanup step. Name matching can merge distinct people with the same exact name or split a person across variant names.
- The global profile card sums `result_points` without adding `extra_point`, so it can differ from competition standings.

## Verification and type coverage

- Automated coverage is broader than the former logic-only suite: Node tests exercise scheduling, scoring and mocked server actions, while jsdom tests exercise selected components and interactions. These doubles do not prove real database behavior, and jsdom does not prove browser or Next.js runtime behavior. See [Verification](verification.md#automated-test-and-coverage-gates) for exact exclusions and CI, and the [testing defect register](testing-defects.md) for source-inspected regression targets that are not production incidents.
- [`src/types/supabase.ts`](../src/types/supabase.ts) is empty and the [server client](../src/lib/supabase.ts) uses `createServerClient<any>`. [Handwritten types](../src/types/database.ts) omit the `drivers_per_team` and `total_races` config keys and have no global player row type. `RaceWithParticipants` uses `participants` while the live action returns `race_participants`. Some optional or non-null properties also differ from SQL nullability, so type declarations cannot verify the query shapes or deployed schema.
- [Security and operations](security-and-operations.md) describes the policies and app boundaries visible in the repository. No claims are made here about the effective configuration of a deployed project, operational recovery or behavior under real event load.

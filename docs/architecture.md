# Application architecture

The [package manifest](../package.json) defines a Next.js 16 App Router app with React 19, TypeScript, Tailwind CSS 4 and Supabase. Routes live under [`src/app`](../src/app); UI components live under [`src/components`](../src/components), including Radix-based primitives in [`ui`](../src/components/ui). `@/…` resolves to `src/` through [`tsconfig.json`](../tsconfig.json).

## Route data paths

| Route | Reads | Writes and refresh behavior |
| --- | --- | --- |
| [`/`](../src/app/page.tsx) | Server component selects the latest ten `competitions` by creation time. | [`CreateCompetitionForm`](../src/components/CreateCompetitionForm.tsx) calls `createCompetition`, which inserts a `setup` row. The browser navigates to setup. |
| [`/competition/[id]/setup`](../src/app/competition/[id]/setup/page.tsx) | Client page loads global player suggestions and the competition's teams with local players via server actions. | [`competition.ts`](../src/actions/competition.ts) performs team and player CRUD used by setup. [`AddPlayerForm`](../src/components/AddPlayerForm.tsx) can upload an avatar first via [`storage.ts`](../src/actions/storage.ts). Local UI state reflects edits; `startCompetition` generates the lineups, inserts races and participants, and attempts to save status/config before the client navigates to live. |
| [`/competition/[id]/live`](../src/app/competition/[id]/live/page.tsx) | Server component loads up to 100 pending races with participant, player and team details via [`getNextRaces`](../src/actions/race.ts). Separately it fetches competition metadata, teams, participant rows and races to derive standings, streaks and completion. | Client components call actions to submit or undo a result, reorder the queue or add a round. Actions request path revalidation; add-round and reorganize controls also call `router.refresh()`. Result entry clears its form state when the active race ID changes. |
| [`/stats`](../src/app/stats/page.tsx), [`/stats/[id]`](../src/app/stats/[id]/page.tsx) | Server components read `global_players`; the detail route reads linked local players, ranked participations with team, race and competition data, and participants in those races for rivals. | [`AvatarEditor`](../src/components/AvatarEditor.tsx) calls [`profile.ts`](../src/actions/profile.ts), which uploads to storage and calls [`players.ts`](../src/actions/players.ts) to update avatars and request path revalidation. |

## Server, browser and state

- [`src/lib/supabase.ts`](../src/lib/supabase.ts) creates the cookie-aware Supabase server client used by route reads and server actions. [`src/lib/supabase-client.ts`](../src/lib/supabase-client.ts) is the browser client; [`GlobalNav`](../src/components/GlobalNav.tsx) uses it to read the competition name on ID changes. Both use the same public environment variables. See [access and operations](security-and-operations.md) for the permission boundary.
- Scheduling and scoring run in the application via [`pairing.ts`](../src/lib/logic/pairing.ts) and [`scoring.ts`](../src/lib/logic/scoring.ts); Supabase persists the inputs and results. The experimental [`pairing_solver.ts`](../src/lib/pairing_solver.ts) and [`auxiliar`](../auxiliar) are outside the route/action path.
- The live view uses the in-memory Zustand store in [`ui-store.ts`](../src/store/ui-store.ts) for QR visibility, which defaults to visible and is not shared across devices or persisted. The queue no longer reads the store's race-duration value. The navigation clock is a separate local display.
- The live route renders the data read from Supabase on the server. It has no Supabase Realtime subscription or periodic data polling; the header's one-second timer only updates the clock.

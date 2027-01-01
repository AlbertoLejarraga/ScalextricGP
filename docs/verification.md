# Verification

## Automated test and coverage gates

The test suite uses Vitest 5 with separate Node and jsdom projects ([configuration](../vitest.config.mts), [tests](../tests/)). `npm test` runs once without watch mode; `npm run test:watch` is the interactive local mode. `npm run test:ci` runs once with coverage, rejects focused tests (`--allowOnly=false`), and emits `test-results/junit.xml`.

- **Node project:** scheduling and scoring logic, UI store, server actions through a Supabase test double, and a small UI dependency/render smoke test. These are unit/component tests; the action double does not establish actual database semantics.
- **jsdom project:** selected setup, race entry, avatars, queue controls, standings, winner dialog, QR and store/component behavior through React Testing Library. jsdom is not a real browser or the Next.js request/navigation/hydration runtime.
- **Not covered by Vitest:** async Server Component pages, actual Next.js request runtime, browser navigation/hydration/layout, native file validation and serialization, real PNG exports, Supabase persistence/storage/RLS, and database concurrency or transaction atomicity. Avatar editor tests use an adapter that bypasses native file-input validation. No test establishes deployed behavior.

The V8 coverage configuration includes application JavaScript/TypeScript under `src/` and excludes declaration files, `src/types/`, and the experimental `src/lib/pairing_solver.ts`. Zero-coverage production files remain in the report. It enforces global floors of 74% statements, 59% branches, 66% functions, and 74% lines, plus path-specific floors for scheduling logic, selected actions, `RaceInput`, and setup. The exact thresholds are in [`vitest.config.mts`](../vitest.config.mts). Thresholds are regression floors, not a measure of test quality or proof of untested behavior. A coverage percentage is a snapshot, not a permanent value; the measured modernization snapshot (December 19, 2026) contained 153 tests in 20 test files and measured 74.44% statements, 59.94% branches, 66.92% functions, and 74.50% lines across 44 reported source files.

Generated `coverage/` and `test-results/` output is ignored by Git and ESLint. Root `test_*.ts` files are standalone diagnostics/experiments and are not discovered by Vitest.

[`npm run typecheck`](../package.json) and [`npm run typecheck:compat`](../package.json) run TypeScript 7 and TypeScript 6 checks without emitting files or writing an incremental cache. See [Local development](development.md#commands).

For docs-only changes, review scope and claim accuracy, check Markdown links and paths, and inspect whitespace (including new files). `git diff --check` checks tracked diff whitespace. `npm run lint` checks the configured source and test files but does not verify runtime behavior, database behavior, or Markdown links. The full lint command currently exits nonzero on the repository's existing debt; the December 19, 2026 measured baseline is 94 errors and 54 warnings. It is not a CI gate. No build or typecheck is required by default.

## Automated dependency checks

The [dependency checks workflow](../.github/workflows/dependency-checks.yml) runs on pull requests, pushes to `main`, Mondays at 07:23 UTC, and manual dispatch, without path filters. It has three stable jobs: `dependency-checks` installs from the lockfile with lifecycle scripts disabled and audits full and production dependency trees at `--audit-level=low`; `quality-tests` runs `npm run test:ci` and uploads coverage/JUnit artifacts for 14 days; `quality-types` runs TypeScript 7 and then TypeScript 6 if installation succeeded. It does not build or start the application, use application secrets, or access Supabase. These jobs run automatically but are not yet required checks in the repository's ruleset.

Full lint is intentionally not a CI check yet. The measured 94-error/54-warning baseline is tracked separately; address that existing debt before making full lint a required gate. Test and configuration lint can be run with scoped ESLint paths, but that does not make full lint pass.

### Production deployment gates: pending owner activation

The workflow alone does **not** protect production. At the time this documentation was prepared, the GitHub main ruleset had no required checks, and the repository account had write access but not admin access. No policy change or Vercel project configuration has been made here. An owner/admin must activate and verify the external settings:

1. In GitHub, preserve existing rules and configure the mainline protection/ruleset to require the stable checks `quality-tests` and `quality-types`; also require `dependency-checks` as the security gate (recommended). Verify these exact check names appear for the intended PR/base and mainline commits. A PR merge check applies to its checked commit; independently verify checks on the resulting main commit before production promotion.
2. In Vercel's **Deployment Checks** for `albertolejarragas-projects/scalextric-gp`, select the same GitHub checks for the production deployment target/promotion. Verify that a production deployment cannot receive production traffic/domain promotion until the selected checks pass for that deployment's commit. Do not assume preview deployments are blocked by a production-only gate.
3. Confirm the Vercel Git integration's production branch and automatic alias/domain promotion behavior. Do not describe production as protected until an owner has verified both GitHub and Vercel settings in their authenticated consoles.
4. Validate the gate with an authorized, controlled production-gate test or an isolated project. Do not create a real production deployment merely to test the setting without separate approval.

If (and only if) an owner confirms Vercel Deployment Checks are unavailable for this project, the documented fallback is to configure the Vercel **Build Command** as `npm run test:ci && npm run build`, so a failing test gate prevents that build from succeeding. This command is not configured in the repository or verified in Vercel. Applying or validating it requires owner action and explicit build/deployment approval; it may run for previews as well as production depending on Vercel settings. Do not treat absence of console access as proof Deployment Checks are unavailable.

## Supabase integration smoke test

The separate [Supabase integration workflow](../.github/workflows/supabase-integration.yml) runs on pull requests and manual dispatch when enabled. It starts a fresh, unlinked Supabase CLI stack on the hosted runner, replays the base schema and all numbered migrations in order, and applies the avatar storage SQL as a local seed. It stops the stack without a backup and removes the temporary project on exit. It uses no hosted project or Next.js build and does not change the offline Vitest suite.

The [Node smoke test](../tests/integration/competition-persistence.test.mjs) uses the loopback API and local publishable key to insert a synthetic setup competition and read it back in a separate request. It relies on the CLI's fresh-project default Data API grants as well as the checked-in table policies. It does not verify grants on hosted projects, exercise storage or the atomic RPCs, or cover Next.js or deployed behavior.

## Manual checks for behavior changes

These checks use the app and can write records, results and avatar files or delete data. Use a dedicated test database and synthetic driver names/images, and obtain explicit approval before accessing Supabase. SQL execution, if needed to inspect or prepare a project, requires its own approval. No build is needed for this checklist.

| Flow | Evidence to look for |
| --- | --- |
| Setup and classic queue | Create two teams of two drivers. Confirm missing or uneven rosters block starting. With one driver per team, expect four races and two appearances per driver, even if a different initial race count is displayed. Every cross-team pair should meet once in this fixture. Before recording results, reorganization should retain the same lineups. |
| Multi-driver and extra round | Use four teams of three drivers, two drivers per team and nine races. Expect eight distinct driver entries per race and six starts per driver before any reorders. One extra round adds three races and two appearances per driver. With two-driver rosters in the same format, expect both drivers to start every race. |
| Results, undo and finish | Drag and drop a driver to change their finishing position. Repeat with the keyboard using Space to pick up and drop, arrow keys to move, and Escape to cancel. Confirm that each driver appears exactly once, with consecutive positions, and that bonuses stay with their drivers. In a four-driver race, first with fastest lap and an extra point contributes eight points in the competition and seven in the global card. After the last race, expect the finished banner and winner dialog; after reopening from history, the normally persisted status is still active. Undo should reopen the highest-order finished race and remove its scores. |
| Global profiles and export | Reuse an exact driver name with a different number in another competition. Check both sets of results under the same global profile; the number is local. Compare adding with an avatar (new row and global profile) with editing the global profile avatar (also syncs linked rows when successful). Before finishing the queue, check both leaderboard story exports and the competition driver card PNG; after completion those controls disappear, but the global profile card remains accessible. Enable QR at an `xl`-or-wider viewport and verify its live URL from a device able to reach it; a `localhost` URL is not usable from a different device. |

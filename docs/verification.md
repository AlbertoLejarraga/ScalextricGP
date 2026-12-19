# Verification

## Checks available in the repository

- For docs-only changes, review the diff for scope, check Markdown links and paths, and compare behavioral claims against the cited source. `git diff --check` checks tracked diff whitespace; include new, untracked Markdown files in review as well.
- [`npm run lint`](../package.json) runs ESLint with [`eslint.config.mjs`](../eslint.config.mjs). It checks code and does not verify scheduling behavior, database behavior or documentation links. Report lint only if it was run; a build or typecheck is not required by default.
- [`npm run typecheck`](../package.json) runs native TypeScript 7 against [`tsconfig.json`](../tsconfig.json). `npm run typecheck:compat` checks the same project with TypeScript 6. Neither emits files or writes an incremental cache. See [local development](development.md#commands) for the compiler aliases.
- [`npm test`](../package.json) runs the offline assertions in [`tests/`](../tests) using Node.js 24's built-in test runner. It checks classic and multi-driver schedules, scoring and standings, and smoke-tests server rendering of the QR, icon, and slot dependencies. It does not start Next.js or verify browser interactions, hydration, server actions, or database integration.
- The root diagnostics are not run by `npm test`. [`test_schedule.ts`](../test_schedule.ts) prints classic lineups and [`test_consecutive.ts`](../test_consecutive.ts) reports consecutive starts. [`test_variance.ts`](../test_variance.ts), [`test_explicit_consecutive.ts`](../test_explicit_consecutive.ts) and [`test_ideal_consecutive.ts`](../test_ideal_consecutive.ts) copy optimizer code and print observations about experimental ordering approaches.

## Automated dependency checks

The [dependency checks workflow](../.github/workflows/dependency-checks.yml) runs on pull requests, pushes to `main`, Mondays at 07:23 UTC, and manual dispatch. It uses [`.nvmrc`](../.nvmrc), installs from the lockfile with lifecycle scripts disabled, audits both the full and production dependency trees at `--audit-level=low`, and runs the offline tests and both typechecks. It does not build or start the application, use application secrets, or access Supabase.

Full lint is intentionally not a CI check yet. The modernization baseline is 94 errors and 54 warnings; address that existing debt separately before making lint a CI requirement. The preset versions changed, but the lint configuration was not relaxed and the final diagnostic counts match the pre-existing baseline.

## Manual checks for behavior changes

These checks use the app and can write records, results and avatar files or delete data. Use a dedicated test database and synthetic driver names/images, and obtain explicit approval before accessing Supabase. SQL execution, if needed to inspect or prepare a project, requires its own approval. No build is needed for this checklist.

| Flow | Evidence to look for |
| --- | --- |
| Setup and classic queue | Create two teams of two drivers. Confirm missing or uneven rosters block starting. With one driver per team, expect four races and two appearances per driver, even if a different initial race count is displayed. Every cross-team pair should meet once in this fixture. Before recording results, reorganization should retain the same lineups. |
| Multi-driver and extra round | Use four teams of three drivers, two drivers per team and nine races. Expect eight distinct driver entries per race and six starts per driver before any reorders. One extra round adds three races and two appearances per driver. With two-driver rosters in the same format, expect both drivers to start every race. |
| Results, undo and finish | Confirm duplicate or missing places are blocked by the form. In a four-driver race, first with fastest lap and an extra point contributes eight points in the competition and seven in the global card. After the last race, expect the finished banner and winner dialog; after reopening from history, the normally persisted status is still active. Undo should reopen the highest-order finished race and remove its scores. |
| Global profiles and export | Reuse an exact driver name with a different number in another competition. Check both sets of results under the same global profile; the number is local. Compare adding with an avatar (new row and global profile) with editing the global profile avatar (also syncs linked rows when successful). Before finishing the queue, check both leaderboard story exports and the competition driver card PNG; after completion those controls disappear, but the global profile card remains accessible. Enable QR at an `xl`-or-wider viewport and verify its live URL from a device able to reach it; a `localhost` URL is not usable from a different device. |

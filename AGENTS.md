# Repository guidance

- Treat application code as the source of truth for current behavior. Read the relevant routes, actions, logic, and SQL before making claims or changes.
- Keep documentation on demand: update only the docs needed for the task. Documentation-only tasks must not introduce functional code changes.
- Preserve existing user changes. Do not overwrite or revert unrelated work.
- Write all new repository prose in English. Do not translate existing user-facing UI text as part of documentation work.
- Do not expose secrets or credentials. Do not assume public Supabase policies protect data; review the actual policies before making security claims.
- Editing files, running lint/tests, and installing or updating dependencies are allowed within the requested task scope, subject to the build approval rule below.
- Ask for explicit approval individually before creating branches, committing, pushing, opening PRs, accessing Supabase, executing SQL, deploying, or running any build. Build consent also covers indirect compilation and install/build hooks; permission to change dependencies does not imply build consent.
- Use the `main` branch as the mainline. Do not impose a Gitflow `develop` or `release` branch model. Git read operations are allowed.
- Keep commits atomic and use Conventional Commit format with a past-tense description starting with an uppercase letter, for example: `docs(project): Established project documentation entry points`.
- Delegate substantial tasks with bounded briefs that state acceptance criteria, files in scope, and evidence expected. Trivial tasks may be handled directly. Run at most two child agents concurrently, keep a single writer, and do not recursively delegate. Escalate after two failed attempts on the same blocker. Verify which custom agents are installed before attempting to use them.
- Keep model assignments in agent configuration and the model policy rather than duplicating them here. Do not invent subscription quota estimates.

For detailed contribution workflow and documentation-maintenance expectations, read [CONTRIBUTING.md](CONTRIBUTING.md). Use [docs/index.md](docs/index.md) to navigate project documentation.

## Task guidance

- For agent work, read the [workflow](docs/agents/workflow.md) and [roles](docs/agents/roles.md); see the [model policy](docs/agents/model-policy.md) for client configuration and validation. OpenCode defaults to the `sgp-orchestrator` primary; in Codex the root thread coordinates.
- For pairing and scoring, read [src/lib/logic/AGENTS.md](src/lib/logic/AGENTS.md). For Supabase schema, migrations, or storage, read [supabase/AGENTS.md](supabase/AGENTS.md). Open these with repository tools when they are not already in context; discovery differs between clients.

## Repository map

- `src/app/` contains the current Next.js routes.
- `src/actions/` contains server-side reads and write operations.
- `src/lib/logic/` contains pairing and scoring logic.
- `src/lib/supabase.ts` and `src/lib/supabase-client.ts` initialize server and browser Supabase clients.
- `src/store/ui-store.ts` holds transient UI state.
- `src/types/database.ts` contains handwritten application types; `src/types/supabase.ts` is currently empty.
- `supabase/` contains schema, migrations, and storage SQL. Review these files and the live project state before proposing database actions.
- `auxiliar/` and `src/lib/pairing_solver.ts` are experimental/supporting material, not the authoritative application implementation.

## Checks

- `npm run lint` runs the full ESLint configuration. The repository has an existing full-lint baseline; see [Verification](docs/verification.md) before interpreting its result.
- `npm test` runs the offline Vitest suite; `npm run test:ci` adds coverage thresholds and JUnit output. See [Verification](docs/verification.md) for environments, scope, coverage gates, and CI limitations. Root `test_*.ts` diagnostics are not part of the suite.
- `npm run typecheck` and `npm run typecheck:compat` run the TypeScript 7 and TypeScript 6 no-emit checks. Do not claim checks were run unless they were. No build is required by default.

# Contributing

## Before changing code or documentation

Read the relevant implementation and any existing documentation first. Application code is the source of truth for current behavior. Keep the change within the requested scope, preserve unrelated user changes, and prefer focused, reviewable edits.

All new repository prose must be in English. Existing UI text may be in another language; do not translate it as part of documentation work. Documentation should be added or expanded when useful for the task, not speculatively: do not create empty placeholders or describe planned behavior as implemented.

## Development setup

Use Node.js 24 LTS and npm. Run `nvm use` to select the version in [`.nvmrc`](.nvmrc). `package-lock.json` is the dependency lockfile, so use npm. Local development needs the environment variables `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` and a configured, reachable Supabase database. `npm run dev` is not an offline mode.

The root `supabase/` SQL files include a base schema, migrations, and storage setup, but do not constitute complete database operations documentation. Inspect SQL and the destination project's state before recommending changes. Never access Supabase or execute remote SQL without explicit approval.

## Change workflow

For coding agents, see [Agent workflow](docs/agents/workflow.md) for delegation, approvals, and verification.

1. Confirm the task's acceptance criteria and identify the files in scope.
2. Inspect relevant implementation, configuration, SQL, and documentation before editing.
3. Make the smallest coherent change and keep documentation claims grounded in current code.
4. Review the diff for scope, accuracy, and accidental changes.
5. Run checks only when appropriate and authorized; report exactly what ran and its outcome.

File edits, lint/tests, and dependency installation or updates are permitted within the requested task scope. This does not authorize unrelated upgrades, builds, or remote operations.

Use `npm test` for the offline Vitest suite, `npm run test:ci` for its coverage-gated CI mode, and the two typecheck scripts for no-emit TypeScript checks. The suite does not run the root `test_*.ts` diagnostic experiments or cover real database and browser integration. See [Verification](docs/verification.md) for exact coverage and CI scope, and [Known limitations](docs/known-limitations.md) for gaps and accumulated test targets. No build or typecheck is required by default. Any build, including one triggered indirectly, requires explicit approval for that build; dependency-change permission does not override this requirement.

## Git and approvals

Git read operations are allowed. The mainline is `main`; this repository does not require Gitflow `develop` or `release` branches. Do not create a branch, commit, push, or open a PR without separate, explicit approval for that action.

Keep commits atomic and use Conventional Commit format: `type(scope): Past-tense description`, with the description starting uppercase. Example: `docs(project): Established project documentation entry points`.

## Database and security

Do not include secrets or credentials in source, documentation, logs, or examples. Never infer that public Supabase policies protect data. The current SQL must be reviewed directly before describing access controls or making changes. Supabase access, SQL execution, and deployment each require explicit approval.

## Documentation navigation

Use [docs/index.md](docs/index.md) for existing documentation and planned document locations. Keep links limited to files that exist; planned documents should be labeled as pending paths, not linked as if available. Update navigation when documentation is added, moved, or removed.

Keep documentation concise, actionable, and aligned with verified behavior. Do not create empty placeholder documents or present design intentions as current implementation.

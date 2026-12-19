# Scalextric GP

Scalextric GP is a private web application for managing Scalextric tournaments. It supports competition setup, race scheduling and result entry, and team and player standings.

## What the application includes

- Create competitions and configure teams and players.
- Set up a competition and manage its race schedule.
- Record race results, review live standings, and undo the last race.
- View competition and player statistics, share leaderboard stories, and use player avatars and QR displays.

The main routes are `/` for competition creation and recent history, `/competition/[id]/setup` for setup, `/competition/[id]/live` for live competition management, `/stats` for statistics, and `/stats/[id]` for a player's statistics.

## Technology

The application uses Next.js 16, React 19, TypeScript, Tailwind CSS 4, Supabase, and Zustand. It is an npm project; use `package-lock.json` and npm rather than another package manager.

## Local development

Prerequisites: Node.js 24 LTS and npm, access to a configured Supabase project, and the project's database schema, migrations, and storage setup applied appropriately. Use `nvm use` to select the version in [`.nvmrc`](.nvmrc).

Set these environment variables in your local environment:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

Do not put secret values in source control or documentation. The application reads and writes Supabase data; `npm run dev` requires a reachable, configured database and is not an offline demo.

The SQL files under `supabase/` describe schema, migrations, and avatar storage setup. They are not a complete database operations guide. Review SQL and the target project's current state carefully before applying anything; do not execute SQL against a remote database blindly.

Install dependencies with `npm ci` when setting up a local checkout, then start the development server with `npm run dev`. Use `npm test` for offline Node/jsdom tests, `npm run test:ci` for coverage-gated tests and a JUnit report, and `npm run typecheck` / `npm run typecheck:compat` for TypeScript 7 / 6 checks. `npm run lint` runs the full ESLint configuration. See [Verification](docs/verification.md) for test scope, CI gates, and limitations; none of these test commands accesses Supabase.

For repository guidance, see [CONTRIBUTING.md](CONTRIBUTING.md), [AGENTS.md](AGENTS.md), and the [documentation index](docs/index.md).

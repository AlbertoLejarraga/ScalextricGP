# Local development

## Requirements

- Use Node.js and npm with [`package-lock.json`](../package-lock.json). The repo does not pin a Node version; the locked Next.js 16.1.6 package declares Node `>=20.9.0`. That is Next's minimum, so choose a Node version compatible with the rest of the lockfile as well.
- Configure `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in the local environment, for example in an ignored `.env.local`. Both the [server](../src/lib/supabase.ts) and [browser](../src/lib/supabase-client.ts) clients use them. Do not copy credential values into source, docs or logs, or substitute a privileged key.
- Use a reachable, configured Supabase project approved for the work. [Database](database.md) describes the checked-in SQL and its prerequisites. Accessing Supabase and executing SQL require separate explicit approvals.

## Commands

| Command | Purpose and constraints |
| --- | --- |
| `npm ci` | Installs from the lockfile. The manifest has no project install lifecycle script, but the lockfile marks dependencies including `sharp` and `unrs-resolver` as having install scripts. Check the hooks before installation; any build, including one triggered by an install hook, needs explicit approval for that build. |
| `npm run dev` | Runs `next dev` and serves the local app (by default on port 3000). It reads from the configured Supabase project and normal UI actions write to it. There is no offline demo mode. Approval to work on local files alone does not authorize running the app against Supabase. |
| `npm run lint` | Runs ESLint with the Next.js Core Web Vitals and TypeScript rules in [`eslint.config.mjs`](../eslint.config.mjs). See [verification](verification.md) for the scope of the available checks. |
| `npm run build`, `npm run start` | The first runs `next build` and requires explicit build approval. The second runs `next start` and expects existing production build output. Neither is needed for routine documentation verification. |

The scripts are defined in [`package.json`](../package.json). Follow [CONTRIBUTING.md](../CONTRIBUTING.md) and [AGENTS.md](../AGENTS.md) for change workflow and approvals.

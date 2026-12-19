# Local development

## Requirements

- Use Node.js `>=24.15.0 <25` and npm with [`package-lock.json`](../package-lock.json). Run `nvm use` to select the patch version pinned in [`.nvmrc`](../.nvmrc). This is within the Node.js 24 LTS line.
- Configure `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in the local environment, for example in an ignored `.env.local`. Both the [server](../src/lib/supabase.ts) and [browser](../src/lib/supabase-client.ts) clients use them. Do not copy credential values into source, docs or logs, or substitute a privileged key.
- Use a reachable, configured Supabase project approved for the work. [Database](database.md) describes the checked-in SQL and its prerequisites. Accessing Supabase and executing SQL require separate explicit approvals.

## Supabase SSR cookie handling

The server client is created per call and reads request cookies with Next.js `cookies()`, so pages using it render dynamically. The application does not implement sign-in or have a proxy that refreshes sessions. For the current anonymous data flows, the adapter does not need to write session cookies.

If a request carries a Supabase session that the SDK refreshes, `@supabase/ssr` supplies `Cache-Control`, `Expires`, and `Pragma` as the second argument to `setAll`. The current adapter does not forward these headers, and Server Components cannot write cookies. Before supporting authenticated SSR, handle refreshes where the same outgoing response can carry both the cookies and the supplied headers, and verify that any CDN or reverse proxy does not cache those responses.

## Commands

| Command | Purpose and constraints |
| --- | --- |
| `npm ci` | Installs from the lockfile. The manifest has no project install lifecycle script, but the lockfile marks `unrs-resolver` as having one. Check the hooks before installation; any build, including one triggered by an install hook, needs explicit approval for that build. |
| `npm run dev` | Runs `next dev` and serves the local app (by default on port 3000). It reads from the configured Supabase project and normal UI actions write to it. There is no offline demo mode. Approval to work on local files alone does not authorize running the app against Supabase. |
| `npm run lint` | Runs ESLint with the Next.js Core Web Vitals and TypeScript rules in [`eslint.config.mjs`](../eslint.config.mjs). See [verification](verification.md) for the scope of the available checks. |
| `npm test` | Runs Vitest once, using the configured Node and jsdom projects. It runs offline without a build or Supabase project. |
| `npm run test:watch` | Runs Vitest in watch mode for local development. |
| `npm run test:ci` | Runs Vitest with coverage thresholds, rejects focused tests, and writes a JUnit report to `test-results/junit.xml`. See [Verification](verification.md#automated-test-and-coverage-gates). |
| `npm run typecheck` | Checks the project with native TypeScript 7 (`tsc`) without emitting files or writing an incremental cache. |
| `npm run typecheck:compat` | Runs the same check with the TypeScript 6 compiler (`tsc6`) used for compatibility. |
| `npm run build`, `npm run start` | The first runs `next build` and requires explicit build approval. The second runs `next start` and expects existing production build output. Neither is needed for routine documentation verification. |

The [Next.js side-by-side setup](https://nextjs.org/docs/app/api-reference/config/eslint#with-typescript-7) aliases `@typescript/native` to TypeScript 7 for `tsc` and `typescript` to `@typescript/typescript6` for the compiler API used by ESLint and for `tsc6`.

Next.js supports ESLint 10, but `eslint-plugin-import`, `eslint-plugin-jsx-a11y`, and `eslint-plugin-react` still declare peer support only through ESLint 9. Normal `npm ci` succeeds and ESLint 10 runs the configured rules; `npm ls` exits nonzero with `ELSPROBLEMS` for those peer ranges.

The scripts are defined in [`package.json`](../package.json). Follow [CONTRIBUTING.md](../CONTRIBUTING.md) and [AGENTS.md](../AGENTS.md) for change workflow and approvals. The test/coverage and typecheck scopes are described in [Verification](verification.md).

## Dependency maintenance

[Dependabot](../.github/dependabot.yml) checks npm and GitHub Actions for version updates on Mondays. It groups minor and patch updates separately by ecosystem and leaves major updates in individual pull requests. It opens at most five npm and two GitHub Actions version-update pull requests at a time. Review each update and its [dependency checks](verification.md#automated-dependency-checks) before merging; this configuration does not auto-approve or auto-merge updates.

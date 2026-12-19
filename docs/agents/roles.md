# Agent roles

The main session coordinates the work described in [Agent workflow](workflow.md). OpenCode's default primary is `sgp-orchestrator`; in Codex the root thread serves that role. Both clients use the same five `sgp-*` child names.

| Profile | Use it to | Expected evidence |
| --- | --- | --- |
| `sgp-explorer` | Trace existing behavior and identify affected files without changing them. | Code paths, symbols or lines, relevant data flow, and uncertainties. |
| `sgp-implementer` | Make a bounded implementation change as the designated writer. | Changed paths, behavior covered, checks and outcomes, and remaining gaps. |
| `sgp-verifier` | Run brief-scoped checks without changing project files. | Exact commands, actual outcomes, and skipped or blocked checks. |
| `sgp-reviewer` | Independently assess a defined change for correctness, regressions, and verification gaps without changing files. | Findings in severity order, with paths, line references, and impact. |
| `sgp-documenter` | Write brief-scoped Markdown as the designated writer, grounded in existing source. | Changed Markdown paths, source evidence, and link or consistency checks. |

Children read this file and [Agent workflow](workflow.md) using repository tools. They keep within their briefs, send approval requests and blockers to the main agent, and do not spawn other agents.

## Client permission boundaries

- **OpenCode V2:** [Project rules](../../opencode.json) allow local file tools, prompt for environment-file reads and external directories, and ask for unlisted actions and shell commands except `git status --short`, `git diff --check`, and `npm run lint`. Dependency installs prompt because hooks may build. Unlisted MCP tools also prompt under these rules; Supabase access still needs explicit user approval. The primary profile can launch only the five named children; the two-child concurrency limit is an instruction. Child rules disable delegation; explorer and reviewer also deny shell and edits. Verifier denies edits and asks before shell commands other than lint. Documenter permits edit tools only on Markdown inside `docs/`, the root `README.md`, `AGENTS.md`, and `CONTRIBUTING.md`, and the two task-specific `AGENTS.md` files; its shell commands still prompt. Implementer can use edit tools within its brief and asks before shell commands other than lint.
- **Codex:** A trusted project loads [project defaults](../../.codex/config.toml) and the custom profiles. The project config caps open child threads at two. Children inherit the main thread's sandbox, approval settings, provider, and MCP servers. Explorer and reviewer can use read-only shell commands for source and diff inspection when dedicated file tools are unavailable; they must not execute application scripts or use commands to mutate files. Read-only and Markdown-only instructions do not establish separate sandboxes or shell allowlists.

OpenCode matches the last applicable rule, applies agent rules after shared rules, and can merge other config layers. Saved approvals can allow operations configured as `ask`; managed policy may impose tighter limits. Check effective settings in the client. A file-tool restriction does not prevent an approved shell command or another tool from writing; respect the brief and repository approvals regardless of what the client permits.

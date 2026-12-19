# Agent workflow

Follow [repository guidance](../../AGENTS.md) and [contribution rules](../../CONTRIBUTING.md). The main session owns scope, approvals, the final diff review, and the answer to the user.

## Plan and delegate

1. Establish the goal, acceptance criteria, affected paths, and verification needed. Ask when scope or a required approval is unresolved. Inspect the worktree and preserve unrelated changes.
2. Handle small tasks directly. For substantial work, choose the [roles](roles.md) that add useful expertise, parallelism, or independent review. Verify the named profiles and tools are available first; if a profile is unavailable, handle its work in the main session or report the blocker. A task need not use all five roles.
3. Give each child a bounded brief: goal, acceptance criteria, allowed paths and operations, relevant facts and source evidence, docs to read, forbidden actions, and the expected output. Give reviewers the diff or enough evidence to review it without a shell.
4. Run at most two children at once and never have a child delegate. Parallelize independent read-only work. Use one writer at a time: the main agent for direct work, or one implementer or documenter for delegated work. Finish one write phase before handing off to another writer; verify or review the resulting stable diff.
5. Escalate after two failed attempts on the same blocker. Report what failed, what was tried, and what decision or access is needed.

## Approvals and verification

- Task-scoped edits, lint/tests, and dependency changes are allowed. Inspect scripts and lifecycle hooks before running them. Get explicit approval for each build, including any compilation triggered indirectly by an install, script, or hook. Never expose secrets.
- Get explicit approval for branch creation, commits, pushes, PR creation, any Supabase access (including live inspection), SQL execution, and deployment. Keep Git mutations in the main session; the user may approve an enumerated batch that covers each Git action explicitly. Git inspection is allowed. Use `main` as mainline and keep commits atomic using `type(scope): Past-tense description` with an uppercase first letter, for example `docs(agents): Established agent workflow`.
- For a user-approved PR merge, the maintainer has authorized `gh pr merge --admin` to use an existing ruleset bypass granted to the authenticated account. Recheck `current_user_can_bypass` and passing required checks; repository `permissions.admin` alone does not determine bypass eligibility. Do not change branch protections or use this permission as standing approval to merge future PRs. Account for automatic deployment effects before merging.
- Children return evidence: changed paths or findings with references, commands and actual outcomes, skipped checks and why, and any known limits or blockers. The main agent reviews the full diff itself, including new files, and reconciles reports with the task.
- Choose checks from [Verification](../verification.md). For docs-only work, check links, accuracy, scope, and whitespace; dependency installation and app lint are unnecessary. For config work, check syntax and distinguish native client validation from static checks. Report `npm test` separately from the root diagnostic scripts.

## Finding instructions

Use the links in [AGENTS.md](../../AGENTS.md) to read task-specific guidance with repository tools. Before working on pairing/scoring or Supabase SQL, explicitly read the linked local instructions if they are not already in context. Markdown links do not load instructions by themselves.

OpenCode V2 [discovers nested guidance](https://opencode.ai/docs/instructions#discovery) when its file tools read or list the affected area. Codex [builds the instruction chain at startup](https://developers.openai.com/codex/guides/agents-md.md) from the project root down to its working directory. Codex started at the repository root therefore needs to read nested guidance explicitly for work below it.

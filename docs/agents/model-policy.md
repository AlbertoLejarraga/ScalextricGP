# Agent model policy

Use the model settings in each client profile. Sol handles coordination, implementation, and review; Luna handles the narrower exploration, verification, and documentation briefs.

| Role | OpenCode V2 | Codex |
| --- | --- | --- |
| Main | `openai/gpt-6.2-sol#high` | `gpt-6.2-sol`, `high` |
| Explorer | `openai/gpt-6-luna#high` | `gpt-6-luna`, `high` |
| Implementer | `openai/gpt-6.2-sol#medium` | `gpt-6.2-sol`, `medium` |
| Verifier | `openai/gpt-6-luna#high` | `gpt-6-luna`, `high` |
| Reviewer | `openai/gpt-6.2-sol#high` | `gpt-6.2-sol`, `high` |
| Documenter | `openai/gpt-6-luna#high` | `gpt-6-luna`, `high` |

OpenCode's root model default is `openai/gpt-6.2-sol` without a variant. The primary profile records `#high`, but the session stores its model separately: neither changing the default nor selecting the primary profile replaces an existing model selection. Use `/models` to set the main session to Sol with high effort as needed. Codex sets the root model and effort in project config; custom agent files set the child model and effort.

Do not use Fast mode for project work. The project does not set a service tier or change provider/authentication settings; check the current client selection. Astra is an optional escalation only with explicit user approval, with no default Astra profile. Check availability in the actual client and account. A model in a subscription catalog does not guarantee quota or availability for a particular plan, and delegation adds model and tool work.

## Validate in the clients

1. In OpenCode V2, open the repository root in a fresh session. Use `/agents` to verify `sgp-orchestrator` and `/models` to check the required models and variants. The documented CLI API command `opencode api get /api/agent` lists profiles for the active location, including subagents.
2. In a trusted local Codex session opened at the repository root, use `/model` to confirm the main model and reasoning effort. Ask the main thread to delegate a small read-only task to `sgp-explorer` by name, and use `/subagents` in the CLI to inspect the child.
3. In either client, a read-only smoke task is enough: ask `sgp-explorer` to identify the two scheduling entry points and report their paths. Do not edit files or execute application scripts. OpenCode's explorer must use file tools; Codex's explorer may use read-only shell inspection. Check that the selected custom profile returns evidence. If discovery, permissions, or model resolution differs from the config, report the client version, effective settings, and observed behavior.

Static JSON, YAML frontmatter, and TOML parsing helps catch syntax errors. It cannot confirm profile discovery, inherited permissions, or runtime model resolution.

Sources checked 2026-12-19: OpenCode V2 [Agents](https://opencode.ai/docs/agents), [Permissions](https://opencode.ai/docs/permissions), [Config](https://opencode.ai/docs/config), [TUI](https://opencode.ai/docs/cli/tui), and [API](https://opencode.ai/docs/build/api); Codex [Subagents](https://developers.openai.com/codex/agent-configuration/subagents.md) and [Config basics](https://developers.openai.com/codex/config-file/config-basic.md).

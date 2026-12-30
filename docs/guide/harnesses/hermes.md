# AI-DLC on Nous Research Hermes Agent

Hermes uses the AI-DLC projection in `.hermes/`. Its skills are not discovered
from a project automatically, and its shell hooks are configured only in the
person's global `~/.hermes/config.yaml`.

## Install and configure

Select Hermes from the project root:

```bash
aidlc config --harness hermes
```

Then, personally add the block in `.hermes/hooks-snippet.yaml` to
`~/.hermes/config.yaml`, and add the project's `.hermes/skills` directory to
`skills.external_dirs`. AI-DLC does not edit Hermes's global configuration or
accept its first-use hook consent for you.

Start a new Hermes session in the project and ask it to run the `aidlc` skill.
Run `aidlc doctor` from the project root when checking setup.

## What Hermes supports

The adapter maps session start/end, LLM turns, terminal calls, and clarify
results to the shared AI-DLC hooks. Human presence is recorded only for CLI or
TUI turns that are not cron, kanban-worker, system, continuation, or other
non-human messages. A successful `clarify` result with a real response counts
as a choice; errors, cancellations, timeouts, and unavailable responses do not.

Hermes has no project-local hook registry, so the global configuration snippet
must be added by each person who wants the hooks enabled. The adapter exits
quietly in a cwd without an AI-DLC `.hermes` install.

Hermes's `on_session_end` event cannot block a turn. AI-DLC can run its
session-end reconciliation there, but blocking decisions must come from the
`pre_tool_call` guard.

# AI-DLC on Z.ai ZCode

ZCode uses the AI-DLC projection in `.zcode/` and discovers the orchestrator and runner skills from the project's `.agents/skills/` tree. The shared engine, records, stages, and checks remain the same as on every other harness.

## Setup

Run the normal AI-DLC configuration command with ZCode selected. It writes the project hook configuration to `.zcode/config.json` and places the skills under `.agents/skills/`.

Open ZCode in the project, then run:

```text
zcode hooks trust review/grant
```

That trust action belongs to the person. AI-DLC never grants project-hook trust itself. After granting it, ask ZCode to run the `aidlc` skill. The doctor and setup next step repeat this instruction when the hooks have not run.

For a headless run, use ZCode's edit mode explicitly:

```bash
zcode --prompt "Run the aidlc skill for: <what you want built>" --cwd <project> --mode edit
```

## Hooks and presence

The adapter accepts ZCode's camelCase hook fields and their snake_case aliases, then passes the normalized payload to the shared AI-DLC hooks. It uses the ZCode project/session environment markers ahead of the Claude compatibility markers that ZCode also exposes.

ZCode does not fire `UserPromptSubmit` for background-task notifications or subagent-message turns. It does fire it for goal auto-continuation prompts whose entire prompt is a `<system-reminder>...</system-reminder>` block and for child sessions whose id contains `subagent_` or whose `agent_type` starts with `zcode-`; neither is treated as a person. The adapter ignores any model-supplied `origin` field.

## Event limits

ZCode has no `SessionEnd`, `PreCompact`, or `SubagentStop` event. AI-DLC therefore cannot run its session-end reconciliation, compaction validation, or stop-time subagent-completion audit on ZCode. The supported hook wiring uses `SessionStart`, `UserPromptSubmit`, `PreToolUse`, `PostToolUse`, and `Stop`; ZCode's `PermissionRequest` and `PostToolUseFailure` are not used by the shared AI-DLC hook set.

The project hook file defaults to disabled in ZCode. If the file is present but hooks still do not run, check that `hooks.enabled` is true and repeat the person-run trust command above. `zcode.json` is ZCode's alternate project configuration location; AI-DLC emits `.zcode/config.json`.

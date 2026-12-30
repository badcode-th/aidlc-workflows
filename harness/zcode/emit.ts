// harness/zcode/emit.ts — ZCode's project config and .agents/skills emission.

import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import type { EmitContext } from "../../scripts/manifest-types.ts";

const HOOK_WIRING: Array<{ event: string; matcher?: string; target: string }> = [
  { event: "SessionStart", target: "session-start" },
  { event: "UserPromptSubmit", target: "record-human-turn" },
  { event: "PreToolUse", target: "guard-tool-call" },
  { event: "PreToolUse", matcher: "Task|Agent|spawn_agent", target: "deliver-stage-rules" },
  { event: "PostToolUse", matcher: "AskUserQuestion", target: "record-human-turn" },
  { event: "PostToolUse", matcher: "Write|Edit", target: "audit-and-sensors" },
  { event: "PostToolUse", matcher: "TaskUpdate", target: "sync-workflow-state" },
  { event: "PostToolUse", matcher: "Bash", target: "rebuild-stage-graph" },
  { event: "Stop", target: "continue-workflow" },
];

function hookConfig(target: string): Record<string, unknown> {
  return {
    type: "process",
    command: "bun",
    args: [".zcode/hooks/aidlc-zcode-adapter.ts", target],
    timeoutMs: 10_000,
  };
}

function emitConfig(): string {
  const events: Record<string, Array<Record<string, unknown>>> = {};
  for (const { event, matcher, target } of HOOK_WIRING) {
    const entry: Record<string, unknown> = { hooks: [hookConfig(target)] };
    if (matcher) entry.matcher = matcher;
    (events[event] ??= []).push(entry);
  }
  return `${JSON.stringify({ hooks: { enabled: true, events } }, null, 2)}\n`;
}

function walk(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir).sort()) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) files.push(...walk(full));
    else files.push(full);
  }
  return files;
}

export default function emit(ctx: EmitContext): void {
  const zcodeRoot = join(ctx.distRoot, ctx.harnessDir);
  const skillsRoot = join(ctx.distRoot, ".agents", "skills");
  const configPath = join(zcodeRoot, "config.json");
  mkdirSync(dirname(configPath), { recursive: true });
  writeFileSync(configPath, emitConfig(), "utf-8");

  // ZCode discovers the same project skill tree as Codex. The authored
  // orchestration prose is shared with Claude because ZCode's question tool
  // and hook payload family are Claude-shaped; only the discovery location is
  // different here.
  const skillSource = join(ctx.repoRoot, "harness", "claude", "skills", "aidlc");
  const runnerGen = require(join(zcodeRoot, "tools", "aidlc-runner-gen.ts")) as {
    runnableStages: () => Array<{ slug: string }>;
    renderStageRunner: (node: { slug: string }) => string;
    renderInitRunner: () => string;
    renderComposeRunner: () => string;
    defaultScopeBatch: (discovered?: Record<string, { name: string; description: string; plugin?: string; runner?: boolean }>) => string[];
    discoverScopes: () => Record<string, { name: string; description: string; plugin?: string; runner?: boolean }>;
    renderRunner: (scope: string, description: string) => string;
  };
  process.env.AIDLC_HARNESS_DIR = ctx.harnessDir;
  process.env.AIDLC_HARNESS_NAME = ctx.harnessName;
  const files: Array<{ path: string; content: string }> = [];
  const add = (path: string, content: string): void => files.push({ path, content: ctx.substituteToken(content) });
  for (const file of ["SKILL.md", "question-rendering.md", "composer.md", "tables.md"]) {
    add(join(skillsRoot, "aidlc", file), readFileSync(join(skillSource, file), "utf-8"));
  }
  for (const node of runnerGen.runnableStages()) {
    add(join(skillsRoot, `aidlc-${node.slug}`, "SKILL.md"), runnerGen.renderStageRunner(node));
  }
  add(join(skillsRoot, "aidlc-init", "SKILL.md"), runnerGen.renderInitRunner());
  add(join(skillsRoot, "aidlc-compose", "SKILL.md"), runnerGen.renderComposeRunner());
  const scopes = runnerGen.discoverScopes();
  for (const scope of runnerGen.defaultScopeBatch(scopes).filter((name) => name in scopes)) {
    add(join(skillsRoot, `aidlc-${scope}`, "SKILL.md"), runnerGen.renderRunner(scope, scopes[scope].description));
  }
  for (const skill of ["aidlc-session-cost", "aidlc-replay", "aidlc-outcomes-pack", "aidlc-knowledge", "aidlc-issue-report"]) {
    const source = join(ctx.coreRoot, "skills", skill);
    if (!existsSync(source)) continue;
    for (const file of walk(source)) {
      add(join(skillsRoot, skill, relative(source, file)), readFileSync(file, "utf-8"));
    }
  }
  rmSync(skillsRoot, { recursive: true, force: true });
  for (const file of files) {
    mkdirSync(dirname(file.path), { recursive: true });
    writeFileSync(file.path, file.content, "utf-8");
  }
}

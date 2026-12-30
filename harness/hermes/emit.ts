// harness/hermes/emit.ts — compose Hermes's external skill directory.

import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import type { EmitContext } from "../../scripts/manifest-types.ts";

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
  const skillsRoot = join(ctx.distRoot, ctx.harnessDir, "skills");
  const runnerGen = require(join(ctx.distRoot, ctx.harnessDir, "tools", "aidlc-runner-gen.ts")) as {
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
  const sourceSkill = join(ctx.repoRoot, "harness", "claude", "skills", "aidlc");
  for (const file of ["SKILL.md", "question-rendering.md", "composer.md", "tables.md"]) {
    add(join(skillsRoot, "aidlc", file), readFileSync(join(sourceSkill, file), "utf-8"));
  }
  for (const node of runnerGen.runnableStages()) add(join(skillsRoot, `aidlc-${node.slug}`, "SKILL.md"), runnerGen.renderStageRunner(node));
  add(join(skillsRoot, "aidlc-init", "SKILL.md"), runnerGen.renderInitRunner());
  add(join(skillsRoot, "aidlc-compose", "SKILL.md"), runnerGen.renderComposeRunner());
  const scopes = runnerGen.discoverScopes();
  for (const scope of runnerGen.defaultScopeBatch(scopes).filter((name) => name in scopes)) {
    add(join(skillsRoot, `aidlc-${scope}`, "SKILL.md"), runnerGen.renderRunner(scope, scopes[scope].description));
  }
  for (const skill of ["aidlc-session-cost", "aidlc-replay", "aidlc-outcomes-pack", "aidlc-knowledge", "aidlc-issue-report"]) {
    const source = join(ctx.coreRoot, "skills", skill);
    if (!existsSync(source)) continue;
    for (const file of walk(source)) add(join(skillsRoot, skill, relative(source, file)), readFileSync(file, "utf-8"));
  }
  rmSync(skillsRoot, { recursive: true, force: true });
  for (const file of files) {
    mkdirSync(dirname(file.path), { recursive: true });
    writeFileSync(file.path, file.content, "utf-8");
  }
  writeFileSync(
    join(ctx.distRoot, ctx.harnessDir, "hooks-snippet.yaml"),
    ctx.substituteToken(readFileSync(join(ctx.harnessRoot, "hooks-snippet.yaml"), "utf-8")),
    "utf-8",
  );
}

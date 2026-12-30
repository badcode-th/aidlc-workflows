// harness/zcode/manifest.ts — the Z.ai ZCode CLI / desktop distribution row.
//
// ZCode reads project skills from .agents/skills and project hooks from
// .zcode/config.json. The emitter keeps the full skill set in the former while
// the adapter translates ZCode's camelCase hook payload into AI-DLC's shared
// hook contract.

import type { HarnessManifest } from "../../scripts/manifest-types.ts";
import emit from "./emit.ts";

const manifest: HarnessManifest = {
  name: "zcode",
  productName: "Z.ai ZCode",
  configNextStep:
    "open ZCode in this project, then run `zcode hooks trust review/grant` and ask ZCode to run the `aidlc` skill",
  hookActivation: {
    recovery:
      "ZCode does not trust this project's hooks yet. Run `zcode hooks trust review/grant` yourself, then ask ZCode to run the `aidlc` skill again.",
    notRunYet:
      "This is expected before your first ZCode chat in this folder. If you already started one, run `zcode hooks trust review/grant` yourself and run the AI-DLC doctor again.",
    registration: {
      file: ".zcode/config.json",
      missing:
        ".zcode/config.json is missing, so ZCode has no AI-DLC hook registrations here. Run the AI-DLC config command again, then run `zcode hooks trust review/grant` yourself and ask ZCode to run the `aidlc` skill.",
      invalid:
        "ZCode cannot read .zcode/config.json because it is not valid JSON, so it runs none of AI-DLC's hooks here. Correct the file, then run `zcode hooks trust review/grant` yourself and ask ZCode to run the `aidlc` skill.",
      unwired:
        ".zcode/config.json does not register AI-DLC's hooks, so ZCode runs none of them here. Run the AI-DLC config command again, then run `zcode hooks trust review/grant` yourself and ask ZCode to run the `aidlc` skill.",
    },
  },
  hostShell: { env: ["ZCODE_SESSION_ID"] },
  newChatStep: { text: "start a new ZCode chat, then ask it to run the `aidlc` skill" },
  questionOptions: 4,
  harnessDir: ".zcode",
  orchestratorSkillPath: ".agents/skills/aidlc/SKILL.md",
  tierFlavor: "copilot",
  coreDirs: [
    { src: "tools", dst: "tools" },
    { src: "aidlc-common", dst: "aidlc-common" },
    { src: "knowledge", dst: "knowledge" },
    { src: "sensors", dst: "sensors" },
    { src: "scopes", dst: "scopes" },
    { src: "agents", dst: "agents" },
    { src: "hooks", dst: "hooks" },
    { src: "skills/aidlc-session-cost", dst: "skills/aidlc-session-cost" },
    { src: "skills/aidlc-replay", dst: "skills/aidlc-replay" },
    { src: "skills/aidlc-outcomes-pack", dst: "skills/aidlc-outcomes-pack" },
    { src: "skills/aidlc-issue-report", dst: "skills/aidlc-issue-report" },
    { src: "skills/aidlc-knowledge", dst: "skills/aidlc-knowledge" },
  ],
  harnessFiles: [
    { src: "hooks/aidlc-zcode-adapter.ts", dst: "hooks/aidlc-zcode-adapter.ts" },
    { src: "dot-gitignore", dst: ".gitignore", projectRoot: true },
  ],
  rootIntegrations: [
    { path: ".gitattributes", policy: "managed-block", marker: "gitattributes", shared: "union" },
    { path: ".gitignore", policy: "managed-block", marker: "gitignore", shared: "union" },
    { path: ".zcode/config.json", policy: "whole-file" },
  ],
  rulesRename: null,
  skipRunnerGen: true,
  onboarding: null,
  emit,
};

export default manifest;

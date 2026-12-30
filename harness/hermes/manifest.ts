// harness/hermes/manifest.ts — the Nous Research Hermes Agent distribution row.
//
// Hermes reads project skills only from configured external directories and
// reads shell hooks only from the person's global Hermes config. The project
// projection therefore carries the skill tree and a snippet for the person to
// merge; it never edits Hermes's home configuration.

import type { HarnessManifest } from "../../scripts/manifest-types.ts";
import emit from "./emit.ts";

const manifest: HarnessManifest = {
  name: "hermes",
  productName: "Nous Research Hermes Agent",
  configNextStep:
    "add the block from `.hermes/hooks-snippet.yaml` to your `~/.hermes/config.yaml`, add `.hermes/skills` to `skills.external_dirs`, then run `hermes` and ask it to run the `aidlc` skill",
  hookActivation: {
    recovery:
      "Add the block from `.hermes/hooks-snippet.yaml` to your `~/.hermes/config.yaml` yourself, add `.hermes/skills` to `skills.external_dirs`, then start a new Hermes session and ask it to run the `aidlc` skill.",
    notRunYet:
      "This is expected before your first Hermes session in this folder. If you already started one, check that you personally added `.hermes/hooks-snippet.yaml` to `~/.hermes/config.yaml` and `.hermes/skills` to `skills.external_dirs`, then run doctor again.",
  },
  hostShell: { env: ["HERMES_SESSION_ID"] },
  newChatStep: { text: "start a new Hermes session, then ask it to run the `aidlc` skill" },
  harnessDir: ".hermes",
  orchestratorSkillPath: ".hermes/skills/aidlc/SKILL.md",
  tierFlavor: "copilot",
  rootIntegrations: [
    { path: ".gitattributes", policy: "managed-block", marker: "gitattributes", shared: "union" },
    { path: ".gitignore", policy: "managed-block", marker: "gitignore", shared: "union" },
  ],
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
    { src: "hooks/aidlc-hermes-adapter.ts", dst: "hooks/aidlc-hermes-adapter.ts" },
    { src: "dot-gitignore", dst: ".gitignore", projectRoot: true },
  ],
  rulesRename: null,
  skipRunnerGen: true,
  onboarding: null,
  emit,
};

export default manifest;

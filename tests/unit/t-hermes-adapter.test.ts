// covers: file:harness/hermes/hooks/aidlc-hermes-adapter.ts, human-presence guard

import { expect, test } from "bun:test";
import {
  hasHermesInstall,
  isHumanPresencePayload,
  trustedClarifyResult,
} from "../../dist/hermes/.hermes/hooks/aidlc-hermes-adapter.ts";

const cli = (message: string, extra: Record<string, unknown> = {}) => ({
  extra: { platform: "cli", user_message: message, ...extra },
});

test("ordinary CLI and TUI messages count as human presence", () => {
  expect(isHumanPresencePayload(cli("Build the feature"))).toBe(true);
  expect(isHumanPresencePayload({ extra: { platform: "tui", user_message: "Build it" } })).toBe(true);
});

test("non-interactive platforms, missing platform, cron and kanban workers fail closed", () => {
  expect(isHumanPresencePayload({ extra: { platform: "whatsapp", user_message: "Build it" } })).toBe(false);
  expect(isHumanPresencePayload({ extra: { platform: "subagent", user_message: "Build it" } })).toBe(false);
  expect(isHumanPresencePayload({ extra: { user_message: "Build it" } })).toBe(false);
  expect(isHumanPresencePayload({ extra: { platform: "", user_message: "Build it" } })).toBe(false);
  expect(isHumanPresencePayload({ extra: { platform: "unknown", user_message: "Build it" } })).toBe(false);
  expect(isHumanPresencePayload(cli("Build it", { is_kanban_worker: true }))).toBe(false);
});

test("a Hermes cron session never mints human presence", () => {
  const previous = process.env.HERMES_CRON_SESSION;
  process.env.HERMES_CRON_SESSION = "1";
  try {
    expect(isHumanPresencePayload(cli("Build it"))).toBe(false);
  } finally {
    if (previous === undefined) delete process.env.HERMES_CRON_SESSION;
    else process.env.HERMES_CRON_SESSION = previous;
  }
});

test("Hermes system and continuation prefixes are not human turns", () => {
  for (const prefix of ["[ASYNC ", "[System", "[Continuing toward", "[IMPORTANT: "]) {
    expect(isHumanPresencePayload(cli(`${prefix}generated message`))).toBe(false);
  }
});

test("the two user-invoked IMPORTANT messages remain human turns", () => {
  expect(isHumanPresencePayload(cli("[IMPORTANT: The user has invoked the aidlc skill"))).toBe(true);
  expect(isHumanPresencePayload(cli("[IMPORTANT: The user launched this CLI session with hermes"))).toBe(true);
});

test("a valid clarify result is trusted as a choice", () => {
  expect(trustedClarifyResult({
    tool_name: "clarify",
    extra: {
      status: "ok",
      result: JSON.stringify({ question: "Which?", choices_offered: ["A", "B"], user_response: "A" }),
    },
  })).toEqual({ question: "Which?", choices_offered: ["A", "B"], user_response: "A" });
});

test("clarify errors, timeout text, cancel text and empty responses record nothing", () => {
  const base = { tool_name: "clarify", extra: { status: "ok", result: { question: "Which?", user_response: "A" } } };
  expect(trustedClarifyResult({ ...base, extra: { status: "error", result: base.extra.result } })).toBeNull();
  for (const response of ["The user did not provide a response (timeout)", "cancelled", "unavailable", ""]) {
    expect(trustedClarifyResult({ ...base, extra: { status: "ok", result: { question: "Which?", user_response: response } } })).toBeNull();
  }
});

test("the adapter has an explicit no-install gate", () => {
  expect(hasHermesInstall("/path/without/an/aidlc-install")).toBe(false);
});

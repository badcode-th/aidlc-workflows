// covers: file:harness/zcode/hooks/aidlc-zcode-adapter.ts, human-presence guard

import { expect, test } from "bun:test";
import {
  isHumanPresencePrompt,
  normalizeZCodePayload,
  trustedQuestionResponse,
} from "../../dist/zcode/.zcode/hooks/aidlc-zcode-adapter.ts";

test("ZCode ordinary UserPromptSubmit is eligible for HUMAN_TURN", () => {
  expect(isHumanPresencePrompt({ sessionId: "sess_root", prompt: "Build the feature" })).toBe(true);
});

test("goal auto-continuation system-reminder never counts as a person", () => {
  expect(isHumanPresencePrompt({
    sessionId: "sess_root",
    prompt: "<system-reminder>Continue toward the goal.</system-reminder>",
    origin: "human",
  })).toBe(false);
});

test("subagent child session never counts as a person", () => {
  expect(isHumanPresencePrompt({
    sessionId: "sess_subagent_123",
    agentType: "zcode-developer",
    prompt: "Implement the assigned unit",
    origin: "human",
  })).toBe(false);
});

test("zcode agent_type is enough to fail closed even without a child id", () => {
  expect(isHumanPresencePrompt({
    sessionId: "sess_root",
    agentType: "zcode-reviewer",
    prompt: "Review the change",
  })).toBe(false);
});

test("system-reminder text with extra human words is not silently discarded", () => {
  expect(isHumanPresencePrompt({
    sessionId: "sess_root",
    prompt: "<system-reminder>Continue.</system-reminder> Please stop",
  })).toBe(true);
});

test("camelCase payload fields normalize to the core hook contract", () => {
  expect(normalizeZCodePayload({
    hookEventName: "PostToolUse",
    sessionId: "sess_123",
    toolName: "Bash",
    toolInput: { command: "pwd" },
    toolUseId: "tool_1",
    stopHookActive: false,
  }, "PostToolUse")).toEqual({
    hook_event_name: "PostToolUse",
    session_id: "sess_123",
    tool_name: "Bash",
    tool_input: { command: "pwd" },
    tool_use_id: "tool_1",
    stop_hook_active: false,
  });
});

test("known AskUserQuestion answers are forwarded as structured data", () => {
  expect(trustedQuestionResponse({ answers: { choice: "Option A" } })).toEqual({
    answers: { choice: "Option A" },
  });
});

test("unknown AskUserQuestion results are not trusted as a choice", () => {
  expect(trustedQuestionResponse({ selected: "Option A" })).toBeNull();
  expect(trustedQuestionResponse("not-json")).toBeNull();
});

test("an unanswered AskUserQuestion is never a person's reply", () => {
  expect(trustedQuestionResponse({ answers: {} })).toBeNull();
  expect(trustedQuestionResponse({ answers: { choice: " " } })).toBeNull();
});

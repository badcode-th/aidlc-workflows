#!/usr/bin/env bun
// Hermes shell-hook shim. Hermes invokes project commands from a global config,
// so this adapter first proves that the current cwd has an AI-DLC .hermes tree.

import { existsSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { bunLaunchFlags } from "../tools/aidlc-runtime-paths.ts";
import { validSessionId } from "../tools/aidlc-lib.ts";

type HermesPayload = Record<string, unknown>;

const EVENT_NAMES: Record<string, string> = {
  on_session_start: "SessionStart",
  pre_llm_call: "UserPromptSubmit",
  pre_tool_call: "PreToolUse",
  post_tool_call: "PostToolUse",
  on_session_end: "SessionEnd",
};

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function object(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function parseJson(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try { return JSON.parse(value); } catch { return null; }
}

function extraOf(payload: HermesPayload): Record<string, unknown> {
  return object(payload.extra) ?? {};
}

function valueIsTrue(value: unknown): boolean {
  return value === true || value === 1 || value === "1" || value === "true";
}

function isKanbanWorker(payload: HermesPayload): boolean {
  if (process.env.HERMES_KANBAN_WORKER !== undefined) return true;
  const extra = extraOf(payload);
  return ["kanban_worker", "is_kanban_worker", "kanbanWorker", "isKanbanWorker"]
    .some((key) => valueIsTrue(extra[key])) ||
    [extra.platform, extra.worker_type, extra.workerType, extra.role]
      .some((value) => typeof value === "string" && /kanban[_ -]?worker/i.test(value));
}

const nonHumanPrefix = ["[ASYNC ", "[System", "[Continuing toward", "[IMPORTANT: "];
const allowedImportantPrefix = [
  "[IMPORTANT: The user has invoked the ",
  "[IMPORTANT: The user launched this CLI session with ",
];

export function isHumanPresencePayload(payload: HermesPayload): boolean {
  const extra = extraOf(payload);
  const platform = text(extra.platform);
  if (platform !== "cli" && platform !== "tui") return false;
  if (process.env.HERMES_CRON_SESSION !== undefined || isKanbanWorker(payload)) return false;
  const message = typeof extra.user_message === "string" ? extra.user_message : "";
  if (!message) return false;
  if (allowedImportantPrefix.some((prefix) => message.startsWith(prefix))) return true;
  return !nonHumanPrefix.some((prefix) => message.startsWith(prefix));
}

function unavailableClarifyResponse(response: string): boolean {
  const lower = response.trim().toLowerCase();
  return lower.startsWith("the user did not provide a response") ||
    /(?:cancelled|canceled|unavailable|not available|timed out|timeout|no response|interrupted|aborted)/i.test(lower);
}

export type TrustedClarify = {
  question: string;
  choices_offered: string[];
  user_response: string;
};

export function trustedClarifyResult(payload: HermesPayload): TrustedClarify | null {
  if (text(payload.tool_name) !== "clarify") return null;
  const extra = extraOf(payload);
  if (text(extra.status).toLowerCase() === "error") return null;
  const result = object(parseJson(extra.result));
  if (result === null || Object.hasOwn(result, "error")) return null;
  const question = text(result.question);
  const userResponse = text(result.user_response);
  if (!question || !userResponse || unavailableClarifyResponse(userResponse)) return null;
  const choices = Array.isArray(result.choices_offered)
    ? result.choices_offered.filter((choice): choice is string => typeof choice === "string")
    : [];
  return { question, choices_offered: choices, user_response: userResponse };
}

function projectDir(payload: HermesPayload): string {
  const raw = text(payload.cwd) || process.cwd();
  return isAbsolute(raw) ? raw : resolve(process.cwd(), raw);
}

export function hasHermesInstall(dir: string): boolean {
  const root = join(dir, ".hermes");
  return existsSync(join(root, "tools", "aidlc.ts")) &&
    (existsSync(join(root, "tools", "data", "harness.json")) ||
      existsSync(join(root, "tools", "data", "aidlc-stamp.json"))) &&
    existsSync(join(root, "hooks", "aidlc-hermes-adapter.ts"));
}

function sessionId(payload: HermesPayload): string {
  return validSessionId(text(payload.session_id)) ?? validSessionId(process.env.HERMES_SESSION_ID) ?? "";
}

function normalize(payload: HermesPayload, event: string, toolName = text(payload.tool_name)): Record<string, unknown> {
  const normalized: Record<string, unknown> = {
    hook_event_name: EVENT_NAMES[event] ?? event,
    cwd: projectDir(payload),
  };
  const session = sessionId(payload);
  if (session) normalized.session_id = session;
  if (toolName) normalized.tool_name = toolName === "terminal" ? "Bash" : toolName === "clarify" ? "AskUserQuestion" : toolName;
  if (payload.tool_input !== undefined) normalized.tool_input = payload.tool_input;
  return normalized;
}

function clarifyInput(result: TrustedClarify): Record<string, unknown> {
  return {
    questions: [{
      question: result.question,
      options: result.choices_offered.map((label) => ({ label })),
    }],
  };
}

function clarifyResponse(result: TrustedClarify): Record<string, unknown> {
  return { answers: { [result.question]: result.user_response } };
}

function runCore(target: string, input: Record<string, unknown>, cwd: string): { stdout: string; stderr: string; code: number } {
  const root = dirname(fileURLToPath(import.meta.url));
  const executable = process.env.AIDLC_COMPILED_EXECUTABLE;
  const command = executable
    ? [executable, "engine", "hook", target]
    : [process.execPath, ...bunLaunchFlags(), join(root, "..", "tools", "aidlc.ts"), "engine", "hook", target];
  const session = text(input.session_id);
  const env = {
    ...process.env,
    AIDLC_PROJECT_DIR: cwd,
    AIDLC_HARNESS_DIR: ".hermes",
    AIDLC_HARNESS_NAME: "hermes",
    ...(session ? { AIDLC_SESSION_OVERRIDE: session, AIDLC_SESSION_OVERRIDE_SOURCE: "payload" } : {}),
  };
  const result = Bun.spawnSync(command, { cwd, env, stdin: Buffer.from(JSON.stringify(input)), stdout: "pipe", stderr: "pipe" });
  return {
    stdout: result.stdout?.toString() ?? "",
    stderr: result.stderr?.toString() ?? "",
    code: result.exitCode ?? 0,
  };
}

function contextResponse(stdout: string): string | null {
  const parsed = object(parseJson(stdout));
  const nested = parsed ? object(parsed.hookSpecificOutput) : null;
  const value = parsed?.context ?? parsed?.additionalContext ?? nested?.additionalContext;
  return typeof value === "string" && value.trim() ? value : null;
}

export async function run(target: string, rawInput: string): Promise<number> {
  let payload: HermesPayload;
  try { payload = object(JSON.parse(rawInput)) ?? {}; } catch { return 0; }
  const cwd = projectDir(payload);
  if (!hasHermesInstall(cwd)) return 0;

  if (target === "record-human-turn") {
    // Only a person's turn start may mint presence; any other event records nothing.
    if (text(payload.hook_event_name) !== "pre_llm_call" || !isHumanPresencePayload(payload)) return 0;
    const input = normalize(payload, "pre_llm_call");
    input.prompt = text(extraOf(payload).user_message);
    const result = runCore(target, input, cwd);
    const context = contextResponse(result.stdout);
    if (context) process.stdout.write(`${JSON.stringify({ context })}\n`);
    return 0;
  }

  if (target === "post-tool") {
    const clarify = trustedClarifyResult(payload);
    if (clarify) {
      const input = normalize(payload, "post_tool_call", "clarify");
      input.tool_input = clarifyInput(clarify);
      input.tool_response = clarifyResponse(clarify);
      input.picker_reply = input.tool_response;
      runCore("record-human-turn", input, cwd);
      return 0;
    }
    if (text(payload.tool_name) !== "terminal") return 0;
    runCore("rebuild-stage-graph", normalize(payload, "post_tool_call", "terminal"), cwd);
    return 0;
  }

  const input = normalize(payload, text(payload.hook_event_name) || target, text(payload.tool_name));
  const result = runCore(target, input, cwd);
  if (target === "guard-tool-call" && result.code === 2) {
    process.stdout.write(`${JSON.stringify({ decision: "block", reason: result.stderr.trim() || "Blocked by AI-DLC." })}\n`);
  } else if (target === "session-start") {
    const context = contextResponse(result.stdout);
    if (context) process.stdout.write(`${JSON.stringify({ context })}\n`);
  }
  return target === "guard-tool-call" ? 0 : result.code;
}

if (import.meta.main) process.exit(await run(process.argv[2] ?? "", await Bun.stdin.text()));

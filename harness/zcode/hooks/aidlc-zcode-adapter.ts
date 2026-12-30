#!/usr/bin/env bun
// ZCode's hook shim. ZCode sends camelCase fields and also exposes Claude-style
// aliases; this adapter normalizes both into the shared core hook contract.

import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { bunLaunchFlags } from "../tools/aidlc-runtime-paths.ts";
import { validSessionId } from "../tools/aidlc-lib.ts";

type ZCodePayload = Record<string, unknown>;

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function field(payload: ZCodePayload, camel: string, snake: string): unknown {
  return payload[camel] ?? payload[snake];
}

function promptText(payload: ZCodePayload): string {
  return text(field(payload, "prompt", "prompt")) ?? "";
}

function sessionText(payload: ZCodePayload): string {
  return text(field(payload, "sessionId", "session_id")) ?? "";
}

function agentType(payload: ZCodePayload): string {
  return text(field(payload, "agentType", "agent_type")) ?? "";
}

function isSystemReminderPrompt(prompt: string): boolean {
  return /^<system-reminder>[\s\S]*<\/system-reminder>$/.test(prompt.trim());
}

export function isHumanPresencePrompt(payload: ZCodePayload): boolean {
  const session = sessionText(payload);
  const agent = agentType(payload);
  if (session.includes("subagent_") || agent.startsWith("zcode-")) return false;
  return !isSystemReminderPrompt(promptText(payload));
}

function parseJson(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try { return JSON.parse(value); } catch { return undefined; }
}

// ZCode answers AskUserQuestion with { answers: { [question]: string } }. An
// empty object is what it returns when nobody answered.
export function trustedQuestionResponse(value: unknown): unknown | null {
  const parsed = parseJson(value);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const answers = (parsed as Record<string, unknown>).answers;
  if (!answers || typeof answers !== "object" || Array.isArray(answers)) return null;
  const values = Object.values(answers as Record<string, unknown>);
  if (!values.length || values.some((answer) => typeof answer !== "string" || !answer.trim())) return null;
  return parsed;
}

export function normalizeZCodePayload(payload: ZCodePayload, eventName: string): Record<string, unknown> {
  const normalized: Record<string, unknown> = {
    hook_event_name: text(field(payload, "hookEventName", "hook_event_name")) ?? eventName,
  };
  const mappings: Array<[string, string, string]> = [
    ["sessionId", "session_id", "session_id"],
    ["permissionMode", "permission_mode", "permission_mode"],
    ["transcriptPath", "transcript_path", "transcript_path"],
    ["agentType", "agent_type", "agent_type"],
    ["cwd", "cwd", "cwd"],
    ["toolName", "tool_name", "tool_name"],
    ["toolUseId", "tool_use_id", "tool_use_id"],
    ["lastAssistantMessage", "last_assistant_message", "last_assistant_message"],
  ];
  for (const [camel, snake, target] of mappings) {
    const value = field(payload, camel, snake);
    if (value !== undefined) normalized[target] = value;
  }
  const input = field(payload, "toolInput", "tool_input");
  if (input !== undefined) normalized.tool_input = input;
  const response = field(payload, "toolResponse", "tool_response");
  if (response !== undefined) normalized.tool_response = response;
  const prompt = field(payload, "prompt", "prompt");
  if (prompt !== undefined) normalized.prompt = prompt;
  const stopActive = field(payload, "stopHookActive", "stop_hook_active");
  if (stopActive !== undefined) normalized.stop_hook_active = stopActive;
  return normalized;
}

function projectDir(): string {
  const raw = process.env.ZCODE_PROJECT_DIR ?? process.env.AIDLC_PROJECT_DIR ?? process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
  return isAbsolute(raw) ? raw : resolve(process.cwd(), raw);
}

function runCore(target: string, input: Record<string, unknown>): { stdout: string; stderr: string; code: number } {
  const root = dirname(fileURLToPath(import.meta.url));
  const command = [process.execPath, ...bunLaunchFlags(), join(root, "..", "tools", "aidlc.ts"), "engine", "hook", target];
  const pd = projectDir();
  const session = validSessionId(String(input.session_id ?? ""));
  const env = {
    ...process.env,
    AIDLC_PROJECT_DIR: pd,
    ZCODE_PROJECT_DIR: pd,
    CLAUDE_PROJECT_DIR: pd,
    ...(session ? { AIDLC_SESSION_OVERRIDE: session, AIDLC_SESSION_OVERRIDE_SOURCE: "payload" } : {}),
  };
  const result = Bun.spawnSync(command, { cwd: pd, env, stdin: Buffer.from(JSON.stringify(input)), stdout: "pipe", stderr: "pipe" });
  return { stdout: result.stdout?.toString() ?? "", stderr: result.stderr?.toString() ?? "", code: result.exitCode ?? 0 };
}

export async function run(target: string, rawInput: string): Promise<number> {
  let payload: ZCodePayload;
  try { payload = JSON.parse(rawInput) as ZCodePayload; } catch { return 0; }
  const eventName = text(field(payload, "hookEventName", "hook_event_name")) ?? "";
  if (target === "record-human-turn" && eventName === "UserPromptSubmit" && !isHumanPresencePrompt(payload)) return 0;
  let normalized = normalizeZCodePayload(payload, eventName);
  const toolName = String(normalized.tool_name ?? "");
  if (target === "record-human-turn" && toolName === "AskUserQuestion") {
    const response = field(payload, "toolResponse", "tool_response");
    const trusted = trustedQuestionResponse(response);
    // No readable answer from the person: record nothing.
    if (trusted === null) return 0;
    normalized = { ...normalized, picker_reply: trusted, tool_response: trusted };
  }
  const result = runCore(target, normalized);
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  return result.code;
}

if (import.meta.main) process.exit(await run(process.argv[2] ?? "", await Bun.stdin.text()));

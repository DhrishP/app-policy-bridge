#!/usr/bin/env node
import { computeStatus, loadPolicies, savePolicies } from "./policy-engine.js";
import { listRunningAppsMac } from "./macos-processes.js";
import type { PolicyFileV1 } from "./types.js";

type IncomingMessage =
  | { type: "getStatus"; policiesPath?: string }
  | { type: "ping" }
  | { type: "getRunningApps" }
  | { type: "getPolicies"; policiesPath?: string }
  | { type: "savePolicies"; policies: PolicyFileV1; policiesPath?: string };

type ErrorResponse = { ok: false; error: string };

function writeNativeMessage(obj: object): void {
  const json = Buffer.from(JSON.stringify(obj), "utf8");
  const header = Buffer.alloc(4);
  header.writeUInt32LE(json.length, 0);
  process.stdout.write(Buffer.concat([header, json]));
}

function safeError(e: unknown): string {
  if (e instanceof Error) return e.message;
  try {
    return JSON.stringify(e);
  } catch {
    return String(e);
  }
}

function handle(msg: IncomingMessage): object {
  if (msg.type === "ping") return { ok: true, pong: true };
  if (msg.type === "getStatus") return computeStatus(msg.policiesPath);
  if (msg.type === "getRunningApps") {
    return { ok: true, now: new Date().toISOString(), runningApps: listRunningAppsMac() };
  }
  if (msg.type === "getPolicies") {
    return { ok: true, policies: loadPolicies(msg.policiesPath) };
  }
  if (msg.type === "savePolicies") {
    savePolicies(msg.policies, msg.policiesPath);
    return { ok: true, saved: true };
  }
  return { ok: false, error: "unknown_message_type" } satisfies ErrorResponse;
}

let buf = Buffer.alloc(0);

function tryParseAndHandle(): void {
  // Parse as many full messages as we have buffered.
  while (buf.length >= 4) {
    const len = buf.readUInt32LE(0);
    if (buf.length < 4 + len) return;

    const body = buf.subarray(4, 4 + len);
    buf = buf.subarray(4 + len);

    try {
      const msg = JSON.parse(body.toString("utf8")) as IncomingMessage;
      const resp = handle(msg);
      writeNativeMessage(resp);
    } catch (e) {
      writeNativeMessage({ ok: false, error: safeError(e) } satisfies ErrorResponse);
    }
  }
}

process.stdin.on("data", (chunk: Buffer) => {
  buf = Buffer.concat([buf, chunk]);
  tryParseAndHandle();
});



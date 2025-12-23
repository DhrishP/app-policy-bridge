import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isAppRunningMac, listRunningAppsMac } from "./macos-processes.js";
import type { HostResponse, PolicyFileV1 } from "./types.js";

function uniqNormalizedDomains(domains: string[]): string[] {
  const out = new Set<string>();
  for (const d of domains) {
    const s = d.trim().toLowerCase();
    if (!s) continue;
    out.add(s);
  }
  return Array.from(out).sort((a, b) => a.localeCompare(b));
}

function uniqStrings(values: string[]): string[] {
  const out = new Set<string>();
  for (const v of values) {
    const s = v.trim();
    if (!s) continue;
    out.add(s);
  }
  return Array.from(out);
}

function getDefaultPoliciesPath(): string {
  // native-host/dist/* → policies/policies.json
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  return path.resolve(__dirname, "..", "..", "policies", "policies.json");
}

export function loadPolicies(policiesPath?: string): PolicyFileV1 {
  const p = policiesPath ?? getDefaultPoliciesPath();
  const raw = fs.readFileSync(p, "utf8");
  const json = JSON.parse(raw) as PolicyFileV1;
  if (json.version !== 1) {
    throw new Error(`Unsupported policies version: ${(json as any).version}`);
  }
  if (!Array.isArray(json.policies)) {
    throw new Error("Invalid policies.json: `policies` must be an array");
  }
  return json;
}

function isCanonicalAppRunning(policies: PolicyFileV1, canonicalAppName: string): boolean {
  const appConfig = policies.apps?.[canonicalAppName];
  const aliases = (appConfig?.aliases ?? []).map((a) => a.trim()).filter(Boolean);

  // Check canonical name too.
  // Process names can be case sensitive, but many apps have predictable casing.
  // We'll check canonical + aliases plus their lowercased variants.
  const checkList = uniqStrings([
    canonicalAppName,
    ...aliases,
    canonicalAppName.toLowerCase(),
    ...aliases.map((a) => a.toLowerCase())
  ]);
  for (const name of checkList) {
    if (isAppRunningMac(name)) return true;
  }
  return false;
}

function conditionMatches(policies: PolicyFileV1, when: PolicyFileV1["policies"][number]["when"]): boolean {
  const any = when.anyAppRunning ?? [];
  const all = when.allAppsRunning ?? [];
  const none = when.noAppsRunning ?? [];

  if (any.length > 0) {
    let ok = false;
    for (const app of any) {
      if (isCanonicalAppRunning(policies, app)) {
        ok = true;
        break;
      }
    }
    if (!ok) return false;
  }

  if (all.length > 0) {
    for (const app of all) {
      if (!isCanonicalAppRunning(policies, app)) return false;
    }
  }

  if (none.length > 0) {
    for (const app of none) {
      if (isCanonicalAppRunning(policies, app)) return false;
    }
  }

  return true;
}

export function savePolicies(newPolicies: PolicyFileV1, policiesPath?: string): void {
  const p = policiesPath ?? getDefaultPoliciesPath();
  // Basic validation
  if (newPolicies.version !== 1 || !Array.isArray(newPolicies.policies)) {
    throw new Error("Invalid policy structure");
  }
  fs.writeFileSync(p, JSON.stringify(newPolicies, null, 2), "utf8");
}

export function computeStatus(policiesPath?: string): HostResponse {
  const policies = loadPolicies(policiesPath);
  const runningApps = listRunningAppsMac();

  const blockDomains = new Set<string>();
  const exceptionDomains = new Set<string>();
  const matchedPolicyIds: string[] = [];

  for (const policy of policies.policies) {
    const enabled = policy.enabled !== false;
    if (!enabled) continue;
    if (!conditionMatches(policies, policy.when)) continue;

    matchedPolicyIds.push(policy.id);
    for (const domain of policy.block.domains) {
      const d = domain.trim().toLowerCase();
      if (d) blockDomains.add(d);
    }
    
    if (policy.block.exceptions) {
      for (const ex of policy.block.exceptions) {
        const d = ex.trim().toLowerCase();
        if (d) exceptionDomains.add(d);
      }
    }
  }

  return {
    ok: true,
    now: new Date().toISOString(),
    runningApps,
    blockDomains: Array.from(blockDomains).sort((a, b) => a.localeCompare(b)),
    exceptionDomains: Array.from(exceptionDomains).sort((a, b) => a.localeCompare(b)),
    matchedPolicyIds
  };
}



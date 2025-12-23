import { execSync } from "node:child_process";
import path from "node:path";

function safeExec(cmd: string): string {
  return execSync(cmd, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
}

function normalizeAppName(name: string): string {
  return name.trim();
}

/**
 * Returns a best-effort list of “app-ish” names from running processes.
 * On macOS, app binaries often live under `.../Some.app/Contents/MacOS/Some`.
 */
export function listRunningAppsMac(): string[] {
  // `comm` is the executable path or name; works well for app bundles.
  // Note: `ps` output varies; this is intentionally best-effort.
  const out = safeExec("ps -axo comm=");
  const lines = out
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const names = new Set<string>();
  for (const comm of lines) {
    // If it's an app bundle binary path, extract `Some.app` name.
    const appIdx = comm.toLowerCase().indexOf(".app/contents/macos/");
    if (appIdx !== -1) {
      const before = comm.slice(0, appIdx);
      const base = path.basename(before);
      const appName = base.endsWith(".app") ? base.slice(0, -4) : base;
      if (appName) names.add(normalizeAppName(appName));
      continue;
    }

    // Otherwise, take basename (process name).
    const base = path.basename(comm);
    if (base) names.add(normalizeAppName(base));
  }

  return Array.from(names).sort((a, b) => a.localeCompare(b));
}

export function isAppRunningMac(appNameOrAlias: string): boolean {
  const name = appNameOrAlias.trim();
  if (!name) return false;
  try {
    execSync(`pgrep -x ${JSON.stringify(name)}`, {
      stdio: ["ignore", "ignore", "ignore"]
    });
    return true;
  } catch {
    return false;
  }
}



# App Policy Bridge (macOS + Brave/Chromium)

This is a small “framework” that:

- Detects **which apps are currently running** on macOS
- Evaluates **policies/rules** (ex: “if Obsidian is running → block x.com/twitter.com”)
- Sends the current **effective blocklist** to a **Brave (Chromium) MV3 extension**
- The extension applies blocking using **`declarativeNetRequest`** (like typical website blocker extensions)

## Repo layout

- `native-host/`: macOS native messaging host (Node.js, TypeScript)
- `extension/`: MV3 extension (Brave/Chrome-compatible)
- `policies/policies.json`: your rules/policies

## How it works (high level)

1. Extension polls the native host every few seconds via **Native Messaging**.
2. Native host:
   - snapshots running processes
   - maps them to “app names”
   - evaluates policies
   - returns `{ runningApps: [...], blockDomains: [...] }`
3. Extension converts domains to DNR dynamic rules and updates Brave’s blocker rules.

## Setup (macOS + Brave)

### 1) Build the native host

From `app-policy-bridge/native-host/`:

```bash
npm install
npm run build
```

### 2) Load the extension in Brave

- Open `brave://extensions`
- Turn on **Developer mode**
- Click **Load unpacked**
- Select `app-policy-bridge/extension/`
- Copy the **Extension ID**

### 3) Register the native messaging host (Brave)

Run (replace with your Brave extension ID):

```bash
cd app-policy-bridge/native-host
./scripts/install-native-host-macos.sh YOUR_EXTENSION_ID
```

Then fully quit and relaunch Brave.

Native host name used by the extension: `com.app_policy_bridge`.

### 4) Edit your policies

Edit `app-policy-bridge/policies/policies.json`.

Example: block twitter/x only while Obsidian is running.

## Notes / limitations

- This is macOS-focused (process detection uses `ps` / `pgrep`).
- Native Messaging requires the host manifest to be installed under Brave’s NativeMessagingHosts directory.
- Brave profiles: native host registration is per-user install; rules apply per-extension/profile where the extension is enabled.



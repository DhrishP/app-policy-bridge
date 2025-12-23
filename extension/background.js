const NATIVE_HOST_NAME = "com.app_policy_bridge";
const POLL_MS = 2500;

console.log("[BG] Service Worker loaded");

async function sendNative(message) {
  return new Promise((resolve, reject) => {
    console.log("[BG] Sending native message:", message);
    chrome.runtime.sendNativeMessage(NATIVE_HOST_NAME, message, (resp) => {
      const err = chrome.runtime.lastError;
      if (err) {
        console.error("[BG] Native messaging error:", err);
        return reject(err);
      }
      console.log("[BG] Received native response:", resp);
      resolve(resp);
    });
  });
}

async function getCurrentDynamicRuleIds() {
  const rules = await chrome.declarativeNetRequest.getDynamicRules();
  console.log("[BG] Current dynamic rules:", rules);
  return rules.map((r) => r.id);
}

function buildRules(blockDomains, exceptionDomains) {
  const rules = [];
  let id = 1000;

  // 1. Block rules (Priority 1)
  blockDomains.forEach((domain) => {
    rules.push({
      id: id++,
      priority: 1,
      action: { type: "block" },
      condition: {
        urlFilter: `||${domain}^`,
        resourceTypes: ["main_frame", "sub_frame", "xmlhttprequest", "script", "other"]
      }
    });
  });

  // 2. Exception/Allow rules (Priority 2 - overrides block)
  if (exceptionDomains) {
    exceptionDomains.forEach((domain) => {
      rules.push({
        id: id++,
        priority: 2,
        action: { type: "allow" },
        condition: {
          urlFilter: `||${domain}^`,
          resourceTypes: ["main_frame", "sub_frame", "xmlhttprequest", "script", "other"]
        }
      });
    });
  }

  return rules;
}

function sameArray(a, b) {
  if (a === b) return true;
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  if (a.length !== b.length) return false;
  // fast check for sorted arrays
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

async function syncOnce() {
  console.log("[BG] syncOnce started");
  let status;
  try {
    status = await sendNative({ type: "getStatus" });
  } catch (e) {
    console.error("[BG] Failed to contact native host:", e);
    // Native host not installed / not reachable: fail-open (clear blocks).
    const prev = await chrome.storage.local.get(["lastBlockDomains"]);
    if (Array.isArray(prev.lastBlockDomains) && prev.lastBlockDomains.length > 0) {
      console.log("[BG] Clearing blocks due to host failure");
      const removeRuleIds = await getCurrentDynamicRuleIds();
      await chrome.declarativeNetRequest.updateDynamicRules({
        removeRuleIds,
        addRules: []
      });
      await chrome.storage.local.set({ lastBlockDomains: [] });
    }
    return;
  }

  if (!status || status.ok !== true) {
    console.warn("[BG] Host returned bad status:", status);
    return;
  }
  
  const blockDomains = Array.isArray(status.blockDomains) ? status.blockDomains : [];
  const exceptionDomains = Array.isArray(status.exceptionDomains) ? status.exceptionDomains : [];
  
  console.log("[BG] Host says block:", blockDomains, "allow:", exceptionDomains);

  const prev = await chrome.storage.local.get(["lastBlockDomains", "lastExceptionDomains"]);
  
  // Check if anything changed
  if (sameArray(prev.lastBlockDomains, blockDomains) && sameArray(prev.lastExceptionDomains, exceptionDomains)) {
    console.log("[BG] No change in rules, skipping update");
    return;
  }

  const removeRuleIds = await getCurrentDynamicRuleIds();
  const addRules = buildRules(blockDomains, exceptionDomains);

  console.log("[BG] Updating DNR rules. Add:", addRules.length, "Remove:", removeRuleIds.length);
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds,
    addRules
  });

  await chrome.storage.local.set({ 
    lastBlockDomains: blockDomains,
    lastExceptionDomains: exceptionDomains
  });
  console.log("[BG] Rules updated successfully");
}

setInterval(() => {
  syncOnce().catch(() => {});
}, POLL_MS);

chrome.runtime.onInstalled.addListener(() => {
  syncOnce().catch(() => {});
});



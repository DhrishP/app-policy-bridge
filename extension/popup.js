const NATIVE_HOST_NAME = "com.app_policy_bridge";

let currentPolicies = null;
let currentStatus = null;

const statusDot = document.getElementById("status-dot");
const statusText = document.getElementById("status-text");
const runningAppsList = document.getElementById("running-apps-list");
const policiesList = document.getElementById("policies-list");
const editorOverlay = document.getElementById("editor-overlay");

// Editor Elements
const editId = document.getElementById("edit-id");
const editApps = document.getElementById("edit-apps");
const editBlock = document.getElementById("edit-block");
const editExceptions = document.getElementById("edit-exceptions");
const editEnabled = document.getElementById("edit-enabled");

let isNewPolicy = false;

function sendNative(message) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendNativeMessage(NATIVE_HOST_NAME, message, (resp) => {
      const err = chrome.runtime.lastError;
      if (err) return reject(err);
      resolve(resp);
    });
  });
}

async function loadData() {
  try {
    const [statusResp, policiesResp] = await Promise.all([
      sendNative({ type: "getStatus" }),
      sendNative({ type: "getPolicies" })
    ]);

    if (!statusResp.ok || !policiesResp.ok) throw new Error("Host error");
    
    currentStatus = statusResp;
    currentPolicies = policiesResp.policies;
    
    renderStatus(true);
    renderRunningApps(currentStatus.runningApps);
    renderPolicies(currentPolicies);
  } catch (e) {
    console.error(e);
    renderStatus(false);
  }
}

function renderStatus(ok) {
  if (ok) {
    statusDot.className = "dot green";
    statusText.textContent = "Connected";
  } else {
    statusDot.className = "dot red";
    statusText.textContent = "Host Disconnected";
  }
}

function renderRunningApps(apps) {
  if (!apps || apps.length === 0) {
    runningAppsList.textContent = "None";
    return;
  }
  // Just show top 10 to save space, or just commonly interesting ones?
  // Let's show all but small.
  runningAppsList.innerHTML = apps.map(a => `<span class="tag">${a}</span>`).join("");
}

function renderPolicies(policyFile) {
  policiesList.innerHTML = "";
  (policyFile.policies || []).forEach(p => {
    const el = document.createElement("div");
    el.className = `policy-card ${p.enabled === false ? "disabled" : ""}`;
    
    // Check if this policy is currently active (matched)
    const isMatched = currentStatus.matchedPolicyIds.includes(p.id);
    
    const appsStr = (p.when.anyAppRunning || []).join(", ");
    const blockStr = (p.block.domains || []).join(", ");
    const exceptStr = (p.block.exceptions || []).join(", ");
    
    el.innerHTML = `
      <div class="policy-header">
        <span>${p.id}</span>
        ${isMatched ? '<span class="policy-match">ACTIVE</span>' : ''}
      </div>
      <div class="policy-desc">
        <div><strong>When:</strong> ${appsStr}</div>
        <div><strong>Block:</strong> ${blockStr}</div>
        ${exceptStr ? `<div><strong>Allow:</strong> ${exceptStr}</div>` : ''}
      </div>
    `;
    
    el.onclick = () => openEditor(p);
    policiesList.appendChild(el);
  });
}

function openEditor(policy) {
  isNewPolicy = !policy;
  editorOverlay.classList.remove("hidden");
  
  if (policy) {
    editId.value = policy.id;
    editApps.value = (policy.when.anyAppRunning || []).join(", ");
    editBlock.value = (policy.block.domains || []).join(", ");
    editExceptions.value = (policy.block.exceptions || []).join(", ");
    editEnabled.checked = policy.enabled !== false;
    document.getElementById("delete-btn").style.display = "block";
  } else {
    editId.value = "policy-" + Date.now();
    editApps.value = "";
    editBlock.value = "";
    editExceptions.value = "";
    editEnabled.checked = true;
    document.getElementById("delete-btn").style.display = "none";
  }
}

function closeEditor() {
  editorOverlay.classList.add("hidden");
}

async function savePolicy() {
  const newApps = editApps.value.split(",").map(s => s.trim()).filter(Boolean);
  const newBlock = editBlock.value.split(",").map(s => s.trim()).filter(Boolean);
  const newExcept = editExceptions.value.split(",").map(s => s.trim()).filter(Boolean);
  
  const newPolicyObj = {
    id: editId.value,
    enabled: editEnabled.checked,
    when: { anyAppRunning: newApps },
    block: {
      domains: newBlock,
      exceptions: newExcept
    }
  };

  let newPoliciesList = [...currentPolicies.policies];
  
  if (isNewPolicy) {
    newPoliciesList.push(newPolicyObj);
  } else {
    const idx = newPoliciesList.findIndex(p => p.id === newPolicyObj.id);
    if (idx !== -1) newPoliciesList[idx] = newPolicyObj;
  }

  const newPolicyFile = { ...currentPolicies, policies: newPoliciesList };
  
  try {
    await sendNative({ type: "savePolicies", policies: newPolicyFile });
    closeEditor();
    loadData(); // Refresh
  } catch (e) {
    alert("Failed to save: " + e.message);
  }
}

async function deletePolicy() {
  if (!confirm("Delete this policy?")) return;
  
  const id = editId.value;
  const newPoliciesList = currentPolicies.policies.filter(p => p.id !== id);
  const newPolicyFile = { ...currentPolicies, policies: newPoliciesList };
  
  try {
    await sendNative({ type: "savePolicies", policies: newPolicyFile });
    closeEditor();
    loadData();
  } catch (e) {
    alert("Failed to delete: " + e.message);
  }
}

document.getElementById("add-policy-btn").onclick = () => openEditor(null);
document.getElementById("cancel-btn").onclick = closeEditor;
document.getElementById("save-btn").onclick = savePolicy;
document.getElementById("delete-btn").onclick = deletePolicy;

// Initial load
loadData();
setInterval(loadData, 5000); // Poll status


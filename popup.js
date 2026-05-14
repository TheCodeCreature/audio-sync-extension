/* popup.js – controls the dual-tab sync workflow */

const offsetInput = document.getElementById("offset");
const applyBtn    = document.getElementById("apply");
const resetBtn    = document.getElementById("reset");
const increaseBtn = document.getElementById("increase");
const decreaseBtn = document.getElementById("decrease");
const statusEl    = document.getElementById("status");

let syncing = false;

/* ── helpers ── */

function showStatus(msg, type) {
  statusEl.textContent = msg;
  statusEl.className = "status " + type;
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function sendToBackground(message) {
  try {
    return await chrome.runtime.sendMessage(message);
  } catch {
    return null;
  }
}

/* ── actions ── */

async function applyOffset(ms) {
  // Persist the offset
  await chrome.storage.local.set({ offsetMs: ms });

  if (!syncing) {
    // First apply – start the sync session
    showStatus("Opening sync tab…", "");
    const tab = await getActiveTab();
    const res = await sendToBackground({
      type: "SYNC_START",
      tabId: tab.id,
      offsetMs: ms
    });

    if (!res || !res.success) {
      showStatus(res ? res.error : "Failed to start sync.", "error");
      return;
    }
    syncing = true;
    const sign = ms > 0 ? "+" : "";
    showStatus(`Syncing · offset: ${sign}${ms} ms`, "success");
  } else {
    // Re-sync with new offset
    showStatus("Re-syncing…", "");
    const res = await sendToBackground({
      type: "SYNC_APPLY",
      offsetMs: ms
    });

    if (!res || !res.success) {
      showStatus(res ? res.error : "Failed to re-sync.", "error");
      return;
    }
    const sign = ms > 0 ? "+" : "";
    showStatus(`Syncing · offset: ${sign}${ms} ms`, "success");
  }
}

async function resetSync() {
  offsetInput.value = 0;
  await chrome.storage.local.set({ offsetMs: 0 });
  if (syncing) {
    await sendToBackground({ type: "SYNC_STOP" });
    syncing = false;
  }
  showStatus("Sync stopped. Tab unmuted.", "success");
}

/* ── load current state ── */

async function loadCurrentStatus() {
  // Restore persisted offset
  const stored = await chrome.storage.local.get({ offsetMs: 0 });
  offsetInput.value = stored.offsetMs;

  const status = await sendToBackground({ type: "SYNC_STATUS" });
  if (status && status.active) {
    syncing = true;
    offsetInput.value = status.offsetMs;
    const sign = status.offsetMs > 0 ? "+" : "";
    showStatus(`Syncing · offset: ${sign}${status.offsetMs} ms`, "success");
  }
}

/* ── event listeners ── */

applyBtn.addEventListener("click", () => {
  applyOffset(parseInt(offsetInput.value, 10) || 0);
});

resetBtn.addEventListener("click", () => {
  resetSync();
});

increaseBtn.addEventListener("click", () => {
  offsetInput.value = (parseInt(offsetInput.value, 10) || 0) + 1000;
});

decreaseBtn.addEventListener("click", () => {
  offsetInput.value = (parseInt(offsetInput.value, 10) || 0) - 1000;
});

offsetInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    applyOffset(parseInt(offsetInput.value, 10) || 0);
  }
});

/* ── init ── */
loadCurrentStatus();

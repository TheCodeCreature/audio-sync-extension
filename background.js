/* background.js – manages the sync tab lifecycle */

let state = {
  originalTabId: null,
  syncTabId: null,
  offsetMs: 0,
  active: false
};

/* ── Helpers ── */

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/** Send message to a tab, retrying until a frame with a video answers. */
async function sendToTab(tabId, message, retries = 15, interval = 500) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await chrome.tabs.sendMessage(tabId, message);
      if (res) return res;
    } catch { /* content script not ready yet */ }
    if (i < retries - 1) await sleep(interval);
  }
  return null;
}

/** Wait for a tab to reach status "complete". */
function waitForTabLoad(tabId) {
  return new Promise((resolve) => {
    function onUpdated(changedId, info) {
      if (changedId === tabId && info.status === "complete") {
        chrome.tabs.onUpdated.removeListener(onUpdated);
        resolve();
      }
    }
    chrome.tabs.onUpdated.addListener(onUpdated);
    // Already loaded?
    chrome.tabs.get(tabId).then((tab) => {
      if (tab.status === "complete") {
        chrome.tabs.onUpdated.removeListener(onUpdated);
        resolve();
      }
    });
  });
}

/** Poll until a video element is detected in the tab (up to 15s). */
async function waitForVideo(tabId, timeout = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const res = await sendToTab(tabId, { type: "GET_VIDEO_TIME" }, 1, 0);
    if (res && res.success) return;
    await sleep(500);
  }
}

/* ── Sync operations ── */

async function handleSyncStart(msg) {
  try {
    const { tabId, offsetMs } = msg;

    // Clean up any previous session
    await cleanupSync();

    // Duplicate the original tab
    const syncTab = await chrome.tabs.duplicate(tabId);

    // Mute the sync tab (audio comes from original, video from sync)
    await chrome.tabs.update(syncTab.id, { muted: true });

    state = {
      originalTabId: tabId,
      syncTabId: syncTab.id,
      offsetMs,
      active: true
    };

    // Wait for the sync tab page + video player to initialise
    await waitForTabLoad(syncTab.id);
    await waitForVideo(syncTab.id);

    // Sync the timeline: reads original's CURRENT time, accounts for load delay
    const syncResult = await syncTimeline(offsetMs);
    if (!syncResult.success) return syncResult;

    return { success: true, offset: offsetMs };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

async function handleSyncApply(msg) {
  try {
    if (!state.active) {
      return { success: false, error: "No sync session active." };
    }
    state.offsetMs = msg.offsetMs;
    return await syncTimeline(msg.offsetMs);
  } catch (e) {
    return { success: false, error: e.message };
  }
}

/**
 * Seek the sync tab so its audio lines up with the original tab's video.
 *
 *   syncTime = originalTime − (offsetMs / 1000)
 *
 *   +offset → sync tab behind → audio heard later
 *   −offset → sync tab ahead  → audio heard earlier (fixes late dubs)
 */
async function syncTimeline(offsetMs) {
  const timeInfo = await sendToTab(state.originalTabId, { type: "GET_VIDEO_TIME" });
  if (!timeInfo || !timeInfo.success) {
    return { success: false, error: "Could not read video time from original tab." };
  }

  const syncTime = timeInfo.currentTime - (offsetMs / 1000);

  const seekRes = await sendToTab(state.syncTabId, {
    type: "SEEK_VIDEO",
    time: syncTime
  });
  if (!seekRes || !seekRes.success) {
    return { success: false, error: "Could not seek video in sync tab." };
  }

  // Make sure the sync tab is playing
  await sendToTab(state.syncTabId, { type: "PLAY_VIDEO" });

  return { success: true, offset: offsetMs };
}

async function handleSyncStop() {
  try {
    await cleanupSync();
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

async function cleanupSync() {
  if (state.syncTabId !== null) {
    try { await chrome.tabs.remove(state.syncTabId); } catch (_) { }
  }
  state = { originalTabId: null, syncTabId: null, offsetMs: 0, active: false };
}

/* ── Auto-cleanup if the sync tab is closed manually ── */

chrome.tabs.onRemoved.addListener((tabId) => {
  if (tabId === state.syncTabId) {
    state = { originalTabId: null, syncTabId: null, offsetMs: 0, active: false };
  }
});

/* ── Message router ── */

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === "SYNC_START") {
    handleSyncStart(msg).then(sendResponse);
    return true;
  }
  if (msg.type === "SYNC_APPLY") {
    handleSyncApply(msg).then(sendResponse);
    return true;
  }
  if (msg.type === "SYNC_STOP") {
    handleSyncStop().then(sendResponse);
    return true;
  }
  if (msg.type === "SYNC_STATUS") {
    sendResponse({ ...state });
    return false;
  }
});

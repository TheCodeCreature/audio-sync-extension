/* popup.js – runs inside the extension popup */

const offsetInput = document.getElementById("offset");
const applyBtn   = document.getElementById("apply");
const resetBtn   = document.getElementById("reset");
const increaseBtn = document.getElementById("increase");
const decreaseBtn = document.getElementById("decrease");
const statusEl   = document.getElementById("status");

/* ── helpers ── */

function showStatus(msg, type) {
  statusEl.textContent = msg;
  statusEl.className = "status " + type;
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function sendToContent(message) {
  const tab = await getActiveTab();
  try {
    return await chrome.tabs.sendMessage(tab.id, message);
  } catch {
    return null;
  }
}

/* ── actions ── */

async function applyOffset(ms) {
  showStatus("Applying…", "");
  const res = await sendToContent({ type: "SET_AUDIO_DELAY", delayMs: ms });

  if (!res) {
    showStatus("No video found on this page.", "error");
    return;
  }
  if (res.success) {
    const sign = res.delay > 0 ? "+" : "";
    showStatus(`Offset applied: ${sign}${res.delay} ms`, "success");
  } else {
    showStatus(res.error, "error");
  }
}

async function loadCurrentStatus() {
  const res = await sendToContent({ type: "GET_STATUS" });
  if (res && res.success && res.initialized) {
    offsetInput.value = res.delay;
    const sign = res.delay > 0 ? "+" : "";
    showStatus(`Current offset: ${sign}${res.delay} ms`, "success");
  }
}

/* ── event listeners ── */

applyBtn.addEventListener("click", () => {
  applyOffset(parseInt(offsetInput.value, 10) || 0);
});

resetBtn.addEventListener("click", () => {
  offsetInput.value = 0;
  applyOffset(0);
});

increaseBtn.addEventListener("click", () => {
  offsetInput.value = (parseInt(offsetInput.value, 10) || 0) + 100;
});

decreaseBtn.addEventListener("click", () => {
  offsetInput.value = (parseInt(offsetInput.value, 10) || 0) - 100;
});

offsetInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    applyOffset(parseInt(offsetInput.value, 10) || 0);
  }
});

/* ── init ── */
loadCurrentStatus();

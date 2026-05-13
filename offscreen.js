/* offscreen.js – captures tab audio and applies delay via Web Audio API */

let audioCtx = null;
let sourceNode = null;
let delayNode = null;
let destNode = null;
let mediaStream = null;
let audioEl = null;

async function startCapture(streamId, delayMs) {
  // Stop any existing capture
  stopCapture();

  // Obtain the tab's audio stream using the provided stream ID
  mediaStream = await navigator.mediaDevices.getUserMedia({
    audio: {
      mandatory: {
        chromeMediaSource: "tab",
        chromeMediaSourceId: streamId
      }
    },
    video: false
  });

  audioCtx   = new AudioContext();
  sourceNode = audioCtx.createMediaStreamSource(mediaStream);
  delayNode  = audioCtx.createDelay(180);    // up to 180 s
  delayNode.delayTime.value = Math.max(0, delayMs / 1000);

  // Route delayed audio to a MediaStreamDestination and play via <audio>
  destNode = audioCtx.createMediaStreamDestination();
  sourceNode.connect(delayNode);
  delayNode.connect(destNode);

  audioEl = document.createElement("audio");
  audioEl.srcObject = destNode.stream;
  audioEl.autoplay = true;
  document.body.appendChild(audioEl);
  await audioEl.play();

  if (audioCtx.state === "suspended") {
    await audioCtx.resume();
  }
}

function setDelay(delayMs) {
  if (delayNode) {
    delayNode.delayTime.value = Math.max(0, delayMs / 1000);
  }
}

function stopCapture() {
  if (audioEl) {
    audioEl.pause();
    audioEl.srcObject = null;
    audioEl.remove();
    audioEl = null;
  }
  if (mediaStream) {
    for (const track of mediaStream.getTracks()) {
      track.stop();
    }
    mediaStream = null;
  }
  if (audioCtx) {
    try { audioCtx.close(); } catch (_) { /* ignore */ }
    audioCtx = null;
    sourceNode = null;
    delayNode = null;
    destNode = null;
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === "OFFSCREEN_START") {
    startCapture(msg.streamId, msg.delayMs)
      .then(() => sendResponse({ success: true }))
      .catch((e) => sendResponse({ success: false, error: e.message }));
    return true;
  }

  if (msg.type === "OFFSCREEN_SET_DELAY") {
    setDelay(msg.delayMs);
    sendResponse({ success: true });
    return false;
  }

  if (msg.type === "OFFSCREEN_STOP") {
    stopCapture();
    sendResponse({ success: true });
    return false;
  }
});

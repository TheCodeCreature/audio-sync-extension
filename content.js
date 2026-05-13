/* content.js – injected into every page, listens for offset messages */

(() => {
  "use strict";

  let audioCtx    = null;
  let delayNode   = null;
  let sourceNode  = null;
  let activeVideo = null;
  let appliedDelay = 0;          // ms currently applied (positive or negative)
  let videoTimeOffset = 0;       // seconds video.currentTime has been shifted back

  /* ── Locate the <video> element (including inside shadow DOM) ── */

  function findVideo(root) {
    root = root || document;
    // Prefer the largest visible video (most likely the main player)
    const videos = root.querySelectorAll("video");
    let best = null;
    let bestArea = 0;

    for (const v of videos) {
      const rect = v.getBoundingClientRect();
      const area = rect.width * rect.height;
      if (area > bestArea) {
        bestArea = area;
        best = v;
      }
    }
    if (best) return best;

    // Recurse into shadow roots
    for (const el of root.querySelectorAll("*")) {
      if (el.shadowRoot) {
        const v = findVideo(el.shadowRoot);
        if (v) return v;
      }
    }
    return null;
  }

  /* ── Wire up Web Audio API ── */

  function initAudio(video) {
    // Already wired to the same element
    if (activeVideo === video && audioCtx) return;

    // Tear down any previous context
    if (audioCtx) {
      try { audioCtx.close(); } catch (_) { /* ignore */ }
      audioCtx = null;
      delayNode = null;
      sourceNode = null;
      activeVideo = null;
    }

    audioCtx   = new (window.AudioContext || window.webkitAudioContext)();
    sourceNode = audioCtx.createMediaElementSource(video);
    delayNode  = audioCtx.createDelay(180);   // supports up to 180 s
    delayNode.delayTime.value = 0;

    sourceNode.connect(delayNode);
    delayNode.connect(audioCtx.destination);

    activeVideo = video;

    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
  }

  /* ── Message handler ── */

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {

    /* --- status query --- */
    if (msg.type === "GET_STATUS") {
      const video = findVideo();
      if (!video) return false;            // let another frame answer
      sendResponse({
        success: true,
        delay: appliedDelay,
        hasVideo: true,
        initialized: !!audioCtx
      });
      return false;
    }

    /* --- apply offset --- */
    if (msg.type === "SET_AUDIO_DELAY") {
      const video = findVideo();
      if (!video) return false;            // let another frame answer

      const offsetMs = msg.delayMs;

      if (Math.abs(offsetMs) > 180000) {
        sendResponse({
          success: false,
          error: "Maximum supported offset is ±180 000 ms (3 minutes)."
        });
        return false;
      }

      try {
        if (offsetMs >= 0) {
          /* ── Positive offset: delay audio via DelayNode ── */

          // Undo any previous video seek
          if (videoTimeOffset !== 0) {
            video.currentTime += videoTimeOffset;
            videoTimeOffset = 0;
          }

          initAudio(video);
          delayNode.delayTime.value = offsetMs / 1000;
          appliedDelay = offsetMs;

        } else {
          /* ── Negative offset: seek video backward ── */
          // Audio is late → delay video to match by seeking it back.

          // Reset any audio delay first
          if (audioCtx && delayNode) {
            delayNode.delayTime.value = 0;
          }

          // Undo any previous video seek
          if (videoTimeOffset !== 0) {
            video.currentTime += videoTimeOffset;
            videoTimeOffset = 0;
          }

          // Seek video backward by |offset|
          const seekSec = Math.abs(offsetMs) / 1000;
          video.currentTime = Math.max(0, video.currentTime - seekSec);
          videoTimeOffset = seekSec;
          appliedDelay = offsetMs;
        }

        sendResponse({ success: true, delay: appliedDelay });
      } catch (e) {
        sendResponse({ success: false, error: e.message });
      }
      return false;
    }
  });
})();

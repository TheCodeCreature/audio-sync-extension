/* content.js – injected into every page/frame, exposes video controls */

(() => {
  "use strict";

  let cachedVideo = null;

  /* ── Locate the <video> element ── */

  function findVideo(root) {
    if (!root && cachedVideo && cachedVideo.isConnected) return cachedVideo;

    root = root || document;
    const videos = root.querySelectorAll("video");
    let best = null;
    let bestArea = 0;

    for (const v of videos) {
      const rect = v.getBoundingClientRect();
      const area = rect.width * rect.height;
      if (area > bestArea) { bestArea = area; best = v; }
    }
    if (!best && videos.length > 0) best = videos[0];
    if (best) { cachedVideo = best; return best; }

    for (const el of root.querySelectorAll("*")) {
      if (el.shadowRoot) {
        const v = findVideo(el.shadowRoot);
        if (v) { cachedVideo = v; return v; }
      }
    }
    return null;
  }

  /* ── Cache videos as they appear ── */

  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      for (const node of m.addedNodes) {
        if (node.nodeType !== 1) continue;
        if (node.tagName === "VIDEO") { cachedVideo = node; return; }
        const v = node.querySelector && node.querySelector("video");
        if (v) { cachedVideo = v; return; }
      }
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  /* ── Message handler ── */

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {

    if (msg.type === "PING") {
      const video = findVideo();
      sendResponse({ hasVideo: !!video });
      return false;
    }

    if (msg.type === "GET_VIDEO_TIME") {
      const video = findVideo();
      if (!video) return false;   // let another frame answer
      sendResponse({
        success: true,
        currentTime: video.currentTime,
        duration: video.duration,
        paused: video.paused
      });
      return false;
    }

    if (msg.type === "SEEK_VIDEO") {
      const video = findVideo();
      if (!video) return false;
      video.currentTime = Math.max(0, msg.time);
      sendResponse({ success: true, currentTime: video.currentTime });
      return false;
    }

    if (msg.type === "PLAY_VIDEO") {
      const video = findVideo();
      if (!video) return false;
      video.play()
        .then(() => sendResponse({ success: true }))
        .catch((e) => sendResponse({ success: false, error: e.message }));
      return true;   // async
    }

    if (msg.type === "PAUSE_VIDEO") {
      const video = findVideo();
      if (!video) return false;
      video.pause();
      sendResponse({ success: true });
      return false;
    }
  });
})();

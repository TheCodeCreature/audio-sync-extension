# Audio Sync – Chrome Extension

Manually adjust audio delay on any page with a `<video>` element.

## Install (Developer Mode)

1. Open **chrome://extensions** in Chrome.
2. Enable **Developer mode** (toggle in the top-right).
3. Click **Load unpacked** and select the `audio-sync-extension` folder.
4. The 🔊 **Audio Sync** icon appears in the toolbar.

## Usage

1. Navigate to a page with a video (e.g. Crunchyroll, YouTube).
2. Click the **Audio Sync** extension icon.
3. Enter an offset in **milliseconds** (positive = delay audio).
4. Click **Apply** (or press Enter).
5. Use the **+/−** buttons for fine-tuning in 100 ms steps.
6. Click **Reset** to remove the delay.

## How It Works

The extension uses the **Web Audio API** to route the video element's audio
through a `DelayNode`, adding a configurable delay between 0 and 180 seconds.

### Limitations

| Scenario | Supported? |
|---|---|
| Audio **ahead** of video (needs delay) | ✅ Yes |
| Audio **behind** video (needs advance) | ❌ No — browser APIs cannot play audio from the future |
| DRM-protected streams (Widevine/EME) | ⚠️ May produce silence — the browser blocks decoded audio from entering Web Audio |
| Video inside an `<iframe>` | ✅ Yes (content script runs in all frames) |
| Shadow DOM video players | ✅ Yes (recursive search) |

### After Applying a Large Delay

When you first apply a delay (e.g. 30 000 ms), audio will be **silent for
that duration** while the internal buffer fills. This is expected — after
the buffer period, audio plays in sync at the chosen offset.

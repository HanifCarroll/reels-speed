# Reels Speed

Speed up Instagram videos in desktop Chrome. Hold the primary mouse button over a video for a quarter second to play it at **2×**, even when the speed switch is off or set higher. Release, move the pointer out of the window, or switch away from the tab to restore the previous speed. A quick click still does what it normally does on Instagram.

Use the pill above Messages to set the speed for every video on the page. The slider runs from **1× to 4×** in quarter steps. When the switch is off, videos play at 1× and the slider only changes the saved setting. Chrome remembers both settings in your local Chrome profile. The switch starts off, with 1.5× selected. There are no keyboard shortcuts.

## Install in Chrome

1. Keep a local copy of this repo. On the Air, the install copy is `~/projects/reels-speed`.
2. Open `chrome://extensions` in Chrome and turn on **Developer mode**.
3. Click **Load unpacked** and select the repo root (the folder containing `manifest.json`). No build or dependency install is needed.
4. Refresh any Instagram tabs you already have open.

To update, pull `main` in the install copy, click the extension's reload icon on `chrome://extensions`, and refresh Instagram.

The extension runs only on `https://www.instagram.com/*`. Its only requested permission is `storage`. It has no background worker, analytics, or network requests.

## How it works

The content script finds the visible video under the pointer by its bounds, even when an Instagram overlay receives the click. A completed hold consumes just its release click. The 2× badge and speed controls live in a closed shadow root. The extension applies the selected rate to new videos and restores it if the page resets it while playing or navigating.

Chrome stores one local settings record with the keys `enabled` (boolean) and `speed` (number from 1 to 4, rounded to the nearest quarter).

## Test

```sh
mise install
mise exec -- bun install --frozen-lockfile
mise exec -- bunx playwright install chromium --only-shell
mise exec -- bun run test
```

Bun runs both the unit tests and the Playwright test against a synthetic fixture. The browser test saves `proof/reels-speed.png`.

# Reels Speed

Reels Speed is a small Chrome extension that adds speed controls to desktop Instagram and YouTube Shorts. Hold the mouse button on a video to watch it at 2×, or set a speed from 1× to 4×.

![An Instagram Reel playing at 2× while the mouse button is held, with the speed control above the Messages button](docs/screenshot.png)

<sub>The video in the screenshot is blurred.</sub>

## What it does

- **Hold to play at 2×.** Press and hold the primary mouse button on a video for a quarter of a second. It plays at 2× and shows a 2× badge, even when the switch is off or set to another speed. Let go, move the pointer out of the window, or switch tabs, and the video returns to its previous speed. A short click still pauses and plays the video as usual.
- **Set a speed for every video.** The control in the bottom-right corner has a switch and a slider. Turn the switch on to apply the slider's speed, from 1× to 4× in steps of 0.25. New Reels and Shorts use that speed as you scroll. Turning the switch off restores 1× on Instagram and hands speed control back to YouTube on Shorts.
- **Remember your choice.** Chrome saves the switch and the speed in your Chrome profile, so the settings carry between Instagram and YouTube Shorts. The switch starts off, with 1.5× selected.

There are no keyboard shortcuts. The extension requests access to `www.instagram.com` and `www.youtube.com` so it can appear when you navigate directly to Shorts or open Shorts from another YouTube page. On YouTube, the extension shows controls and changes playback speed only in the Shorts player. It uses the `storage` permission and makes no network requests.

## Install

Reels Speed is not in the Chrome Web Store, so you install it from this repo:

1. Download `reels-speed.zip` from the [latest release](https://github.com/HanifCarroll/reels-speed/releases/latest) and unzip it. You can also clone the repo instead.
2. Open `chrome://extensions` in Chrome and turn on **Developer mode** in the top right corner.
3. Click **Load unpacked** and choose the folder that contains `manifest.json`.
4. Reload any Instagram or YouTube tabs you already have open.

Keep the folder where it is, because Chrome loads the extension from it each time it starts.

To update, replace the folder's contents with the new release (or run `git pull` in your clone). Then click the reload icon on the extension's card in `chrome://extensions` and reload Instagram or YouTube. Chrome does not update an unpacked extension by itself.

## How it works

The extension is two plain JavaScript files that Chrome loads into Instagram and YouTube pages. There is no build step and no background worker.

- `content.js` finds the video under the pointer by comparing the pointer's position with each visible video's bounds. Instagram covers its player with transparent layers, so the element under the pointer is usually not the video itself.
- After the button has been down for 250 ms, the video switches to 2× and the badge appears. On release, the video returns to its previous speed, and the extension cancels the one click that the release produces, so the video keeps playing.
- Both sites can reset a video's speed when loading a new clip or reusing a player. The extension listens for `play`, `loadedmetadata`, and `ratechange` events and watches the page for new `<video>` elements, then applies the chosen speed again.
- The badge and the control live in a closed shadow root, so the site's styles and the extension's styles stay independent.
- `logic.js` holds the parts that don't touch the page: rounding the speed, the hold state machine, and picking the video at a point. The unit tests cover these.

## Privacy

Reels Speed stores two values in `chrome.storage.local`: `enabled` (whether the switch is on) and `speed` (a number from 1 to 4, rounded to the nearest 0.25). They stay in your Chrome profile. The extension does not read your posts, messages, or account details, and it sends nothing anywhere. [PRIVACY.md](PRIVACY.md) has the full policy.

## Develop

You need [Bun](https://bun.sh) 1.3 or later. If you use [mise](https://mise.jdx.dev), `mise install` sets up the versions pinned in `mise.toml`.

```sh
bun install --frozen-lockfile
bunx playwright install chromium --only-shell
bun run test
```

The unit tests cover `logic.js`. The browser tests use synthetic pages in headless Chromium. They check holding, quick clicks, the switch, the slider, saved settings, and video replacement. They also verify that the controls appear when entering Shorts from a watch page and disappear on exit. The Instagram test saves a screenshot to `proof/reels-speed.png`, which git ignores.

After you change the code, click the reload icon on the extension's card in `chrome://extensions` and reload Instagram or YouTube to try it on the real site.

To build the zip for a release:

```sh
bun run package
```

This writes `dist/reels-speed.zip` from the last commit, with only the files Chrome needs.

| Path | Contents |
| --- | --- |
| `manifest.json` | The Manifest V3 extension manifest |
| `content.js` | The page script: the hold gesture, the speed control, and reapplying the speed |
| `logic.js` | Pure helpers shared by `content.js` and the tests |
| `icons/` | Toolbar and store icons |
| `tests/` | Unit tests, browser tests, and their test pages and video |

## Contributing

Issues and pull requests are welcome. Instagram and YouTube change their pages often, so if something stops working, open an issue with your Chrome version and what you saw. Please run `bun run test` before you open a pull request.

## License

Reels Speed is released under the [MIT License](LICENSE).

Reels Speed is not affiliated with, endorsed by, or sponsored by Instagram, Meta, YouTube, or Google. Instagram is a trademark of Meta Platforms, Inc. YouTube is a trademark of Google LLC.

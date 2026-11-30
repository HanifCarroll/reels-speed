import { expect, test } from "bun:test";
import { mkdir, readFile } from "node:fs/promises";
import { chromium } from "playwright";
import manifest from "../manifest.json";

const origin = "https://instagram.test";
const fromRepo = (path) => new URL(`../${path}`, import.meta.url);

function installFixtureHooks() {
  const attachShadow = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (options) {
    const root = attachShadow.call(this, options);
    if (this.id === "reels-speed-controls") window.fixtureControls = root;
    return root;
  };
  const key = "fixture-chrome-storage";
  window.chrome ??= {};
  window.chrome.storage = {
    local: {
      get: async (defaults) => ({ ...defaults, ...JSON.parse(localStorage.getItem(key) ?? "{}") }),
      set: async (item) => localStorage.setItem(key, JSON.stringify(item)),
    },
  };
}

test("desktop holds, quick clicks, and persistent speeds work on a changing feed", async () => {
  const fixture = await readFile(fromRepo("tests/fixture.html"), "utf8");
  const clip = await readFile(fromRepo("tests/clip.webm"));
  const scripts = [`(${installFixtureHooks.toString()})();`];
  for (const path of manifest.content_scripts[0].js) {
    scripts.push(await readFile(fromRepo(path), "utf8"));
  }
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 640 } });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === "/clip.webm") return route.fulfill({ body: clip, contentType: "video/webm" });
      return route.fulfill({ body: fixture, contentType: "text/html" });
    });
    await page.addInitScript({ content: scripts.join("\n") });
    await page.goto(origin);

    const ready = () => page.waitForFunction(() => {
      const toggle = window.fixtureControls?.querySelector('[role="switch"]');
      const videos = [...document.querySelectorAll("video")];
      return toggle && !toggle.disabled && videos.length === 2 && videos.every((video) => !video.paused);
    });
    const rates = (expected) => page.waitForFunction((expected) => {
      const videos = [...document.querySelectorAll("video")];
      return videos.length === expected.length && videos.every((video, i) => video.playbackRate === expected[i]);
    }, expected);
    const control = async (role) => {
      const point = await page.evaluate((role) => {
        const input = window.fixtureControls.querySelector(`[aria-label="${role}"]`);
        const { x, y, width, height } = input.getBoundingClientRect();
        return { x: x + width / 2, y: y + height / 2 };
      }, role);
      await page.mouse.click(point.x, point.y);
    };
    const clickCounts = () => page.evaluate(() => [
      document.querySelector("#overlay-1").dataset.clicks,
      document.body.dataset.windowClicks,
    ]);
    const badgeText = () => page.evaluate(() => window.fixtureControls.querySelector(".badge").innerText);
    const switchName = "Apply speed to all videos";

    await ready();
    expect(await page.locator("#reels-speed-controls").evaluate((host) => getComputedStyle(host).position)).toBe("fixed");
    expect(await page.evaluate(() => document.activeElement.tagName)).toBe("BODY");
    const box = await page.locator("#overlay-1").boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.waitForTimeout(400);
    await rates([2, 1]);
    expect(await badgeText()).toBe("2×");
    expect(await page.evaluate(() => ["selectstart", "dragstart"].map((type) => {
      const event = new Event(type, { bubbles: true, cancelable: true });
      document.querySelector("#overlay-1").dispatchEvent(event);
      return event.defaultPrevented;
    }))).toEqual([true, true]);
    await page.mouse.up();
    await rates([1, 1]);
    expect(await clickCounts()).toEqual(["0", "0"]);
    expect(await page.evaluate(() => window.fixtureControls.querySelector(".badge").hidden)).toBe(true);

    await page.mouse.click(x, y, { delay: 100 });
    await rates([1, 1]);
    expect(await clickCounts()).toEqual(["1", "1"]);

    await control("Playback speed");
    await page.keyboard.press("Home");
    for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowRight");
    await rates([1, 1]);
    await page.reload();
    await ready();
    expect(await page.evaluate(() => window.fixtureControls.querySelector('input[type="range"]').value)).toBe("2.5");
    await control(switchName);
    await rates([2.5, 2.5]);

    await page.mouse.move(x, y);
    await page.mouse.down();
    await rates([2, 2.5]);
    await page.evaluate(() => { document.querySelector("#video-1").playbackRate = 1; });
    await rates([2, 2.5]);
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await rates([2.5, 2.5]);
    await page.mouse.up();
    expect(await clickCounts()).toEqual(["0", "0"]);

    await page.mouse.move(x, y);
    await page.mouse.down();
    await rates([2, 2.5]);
    await page.locator("#overlay-1").dispatchEvent("mouseout", { relatedTarget: null });
    await rates([2.5, 2.5]);
    await page.mouse.up();

    await page.locator("#navigate").click();
    expect(new URL(page.url()).pathname).toBe("/reel/3");
    await page.waitForFunction(() => document.body.dataset.rateAfterReset === "1");
    expect(await page.locator("body").getAttribute("data-rate-before-reset")).toBe("2.5");
    expect(await page.locator("#video-2").count()).toBe(0);
    await rates([2.5, 2.5]);
    expect(await page.locator("#reels-speed-controls").count()).toBe(1);
    expect(await page.locator("#reels-speed-controls").evaluate((host) => host.shadowRoot)).toBeNull();

    const proof = fromRepo("proof/reels-speed.png");
    await mkdir(new URL(".", proof), { recursive: true });
    await page.screenshot({ path: proof.pathname });

    await page.reload();
    await ready();
    await rates([2.5, 2.5]);
    await control(switchName);
    await rates([1, 1]);
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
});

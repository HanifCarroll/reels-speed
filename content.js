(() => {
  const { defaults, idle, normalizeSpeed, videoAtPoint, nextHold, holdMs, holdRate } = reelsSpeed;
  const isYouTube = location.hostname === "www.youtube.com";
  const shortsRenderer = "ytd-shorts ytd-reel-video-renderer";
  const videoSelector = isYouTube ? `${shortsRenderer} video.html5-main-video` : "video";
  const youtubeRates = new Map();
  const onShorts = () => location.pathname === "/shorts" || location.pathname.startsWith("/shorts/");
  let active = !isYouTube || onShorts();
  let { enabled, speed } = defaults;
  let hold = idle;
  let timer;

  const host = document.createElement("div");
  host.id = "reels-speed-controls";
  const shadow = host.attachShadow({ mode: "closed" });
  // A page's style policy can block an inline <style> inside the shadow root.
  const style = new CSSStyleSheet();
  style.replaceSync(`
    :host {
      all: initial !important;
      position: fixed !important;
      inset: 0 !important;
      z-index: 2147483647 !important;
      pointer-events: none !important;
    }
    .pill, .badge {
      position: absolute;
      background: rgba(20, 20, 23, 0.9);
      color: white;
      color-scheme: dark;
      font: 13px/1.3 system-ui, sans-serif;
      border: 1px solid rgba(255, 255, 255, 0.13);
      border-radius: 999px;
      padding: 8px 12px;
    }
    .pill {
      right: 16px;
      bottom: ${isYouTube ? 16 : 104}px;
      display: flex;
      align-items: center;
      gap: 8px;
      pointer-events: auto;
    }
    label { display: flex; align-items: center; gap: 5px; }
    input { margin: 0; accent-color: #e6e6ed; }
    input[type=range] { width: 82px; }
    span { min-width: 5ch; text-align: right; font-variant-numeric: tabular-nums; }
  `);
  shadow.adoptedStyleSheets = [style];
  const toggle = document.createElement("input");
  toggle.type = "checkbox";
  toggle.setAttribute("role", "switch");
  toggle.setAttribute("aria-label", isYouTube ? "Apply speed to YouTube Shorts" : "Apply speed to all videos");
  const slider = document.createElement("input");
  Object.assign(slider, { type: "range", min: "1", max: "4", step: "0.25" });
  slider.setAttribute("aria-label", "Playback speed");
  const label = document.createElement("label");
  label.append(toggle, "Speed");
  const value = document.createElement("span");
  const pill = document.createElement("div");
  pill.className = "pill";
  pill.append(label, slider, value);
  const badge = document.createElement("div");
  badge.className = "badge";
  badge.textContent = "2×";
  badge.hidden = true;
  shadow.append(pill, badge);

  function mount() {
    if (active && !host.isConnected) document.body?.append(host);
  }

  function updateControls() {
    toggle.checked = enabled;
    slider.value = speed;
    slider.setAttribute("aria-valuetext", `${speed} times`);
    value.textContent = `${speed}×`;
  }

  function desiredRate() {
    return enabled ? speed : 1;
  }

  function setRate(video, rate) {
    if (video.playbackRate !== rate) video.playbackRate = rate;
  }

  function restoreYouTubeRate(video) {
    const rate = youtubeRates.get(video);
    if (rate === undefined) return;
    youtubeRates.delete(video);
    setRate(video, rate);
  }

  function applyRate(video) {
    if (!active || !video.matches(videoSelector)) return;
    if (hold.phase === "holding" && hold.target === video) {
      setRate(video, holdRate);
    } else if (!isYouTube) {
      setRate(video, desiredRate());
    } else if (enabled) {
      if (!youtubeRates.has(video)) youtubeRates.set(video, video.playbackRate);
      setRate(video, speed);
    } else {
      restoreYouTubeRate(video);
    }
  }

  function applyAll() {
    if (active) document.querySelectorAll(videoSelector).forEach(applyRate);
  }

  function settingsChanged() {
    enabled = toggle.checked;
    speed = normalizeSpeed(slider.valueAsNumber);
    updateControls();
    applyAll();
    chrome.storage.local.set({ enabled, speed }).catch(warnStorage);
  }

  function warnStorage(error) {
    console.warn("Reels Speed could not access its settings:", error);
  }

  toggle.addEventListener("change", settingsChanged);
  slider.addEventListener("input", settingsChanged);
  // Hand keyboard focus back so the site's arrow keys keep moving between reels.
  toggle.addEventListener("change", () => toggle.blur());
  slider.addEventListener("change", () => slider.blur());
  toggle.disabled = slider.disabled = true;
  updateControls();
  chrome.storage.local.get(defaults).then((saved) => {
    enabled = saved.enabled === true;
    speed = normalizeSpeed(saved.speed);
    updateControls();
    applyAll();
  }).catch(warnStorage).finally(() => {
    toggle.disabled = slider.disabled = false;
  });

  let rateBeforeHold;
  function placeBadge() {
    if (hold.phase !== "holding") return;
    const { left, top, right, bottom } = hold.target.getBoundingClientRect();
    badge.hidden = right <= 0 || bottom <= 0 || left >= innerWidth || top >= innerHeight;
    badge.style.top = `${Math.max(8, top + 8)}px`;
    if (isYouTube) {
      badge.style.left = `${Math.min(innerWidth - 28, Math.max(28, (left + right) / 2))}px`;
      badge.style.transform = "translateX(-50%)";
      return;
    }
    badge.style.right = `${Math.max(8, innerWidth - right + 8)}px`;
  }

  function startHold() {
    if (!active || hold.phase !== "pending" || !hold.target.isConnected ||
        !hold.target.matches(videoSelector) || document.hidden) {
      endHold();
      return;
    }
    rateBeforeHold = desiredRate();
    hold = nextHold(hold, { type: "threshold", rate: hold.target.playbackRate });
    applyRate(hold.target);
    window.getSelection()?.removeAllRanges();
    placeBadge();
  }

  function endHold() {
    clearTimeout(timer);
    const previous = hold;
    hold = nextHold(hold, { type: "release" });
    if (previous.phase !== "holding") return;
    badge.hidden = true;
    if (isYouTube) {
      if (!youtubeRates.has(previous.target)) setRate(previous.target, previous.previousRate);
      applyRate(previous.target);
      return;
    }
    const desired = desiredRate();
    setRate(previous.target, desired === rateBeforeHold ? previous.previousRate : desired);
  }

  window.addEventListener("pointerdown", (event) => {
    if (!active || !event.isTrusted || event.pointerType !== "mouse" || event.button !== 0) return;
    const renderer = isYouTube && event.target.closest(shortsRenderer);
    const overControl = isYouTube && event.target.closest(
      "button, a, input, [role=button], [role=slider], [contenteditable=true]",
    );
    const candidates = event.target === host || (isYouTube && (!renderer || overControl))
      ? [] : (renderer || document).querySelectorAll(videoSelector);
    const target = videoAtPoint(
      Array.from(candidates, (video) => ({
        target: video,
        rect: video.checkVisibility({ opacityProperty: true, visibilityProperty: true })
          ? video.getBoundingClientRect() : null,
      })), event.clientX, event.clientY,
    );
    const next = nextHold(hold, { type: "press", target });
    if (next !== hold && next.phase === "pending") timer = setTimeout(startHold, holdMs);
    hold = next;
  }, true);

  for (const eventName of ["pointerup", "mouseup"]) {
    window.addEventListener(eventName, (event) => {
      if (event.button === 0) endHold();
    }, true);
  }
  window.addEventListener("pointercancel", endHold, true);
  window.addEventListener("mouseout", (event) => {
    if (!event.relatedTarget) endHold();
  }, true);
  window.addEventListener("blur", endHold);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) endHold();
  });
  window.addEventListener("click", (event) => {
    if (!event.isTrusted || event.pointerType !== "mouse" || event.detail === 0 || hold.phase !== "consume-click") return;
    hold = nextHold(hold, { type: "click" });
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  for (const eventName of ["selectstart", "dragstart"]) {
    window.addEventListener(eventName, (event) => {
      if (hold.phase === "holding") event.preventDefault();
    }, true);
  }
  window.addEventListener("scroll", placeBadge, true);
  window.addEventListener("resize", placeBadge);

  for (const eventName of ["play", "loadedmetadata", "ratechange"]) {
    document.addEventListener(eventName, (event) => {
      if (event.target.localName === "video") applyRate(event.target);
    }, true);
  }
  if (isYouTube) {
    // YouTube opens and closes Shorts without loading a new document.
    navigation.addEventListener("currententrychange", () => {
      const wasActive = active;
      active = onShorts();
      if (active === wasActive) return;
      if (active) {
        mount();
        applyAll();
      } else {
        endHold();
        hold = idle;
        youtubeRates.forEach((_, video) => restoreYouTubeRate(video));
        host.remove();
      }
    });
  }
  new MutationObserver((records) => {
    if (!active) return;
    mount();
    if (hold.target && (!hold.target.isConnected || !hold.target.matches(videoSelector))) endHold();
    youtubeRates.forEach((_, video) => {
      if (!video.isConnected || !video.matches(videoSelector)) restoreYouTubeRate(video);
    });
    for (const { addedNodes } of records) {
      for (const node of addedNodes) {
        if (node.nodeType !== Node.ELEMENT_NODE || !node.isConnected) continue;
        if (node.localName === "video") applyRate(node);
        node.querySelectorAll(videoSelector).forEach(applyRate);
      }
    }
  }).observe(document, { childList: true, subtree: true });

  mount();
  applyAll();
})();

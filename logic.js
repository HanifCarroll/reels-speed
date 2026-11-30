const reelsSpeed = (() => {
  const defaults = { enabled: false, speed: 1.5 };
  const idle = { phase: "idle" };

  function normalizeSpeed(speed) {
    return Number.isFinite(speed)
      ? Math.round(Math.min(4, Math.max(1, speed)) * 4) / 4
      : defaults.speed;
  }

  function videoAtPoint(candidates, x, y) {
    // shortcut: last visible video wins overlaps, inspect stacking if Instagram layers two visible players.
    for (let i = candidates.length - 1; i >= 0; i--) {
      const { target, rect } = candidates[i];
      if (rect && x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom) {
        return target;
      }
    }
    return null;
  }

  function nextHold(state, event) {
    switch (event.type) {
      case "press":
        if (state.phase === "pending" || state.phase === "holding") return state;
        return event.target ? { phase: "pending", target: event.target } : idle;
      case "threshold":
        return state.phase === "pending"
          ? { phase: "holding", target: state.target, previousRate: event.rate }
          : state;
      case "release":
        if (state.phase === "holding") return { phase: "consume-click" };
        return state.phase === "pending" ? idle : state;
      case "click":
        return state.phase === "consume-click" ? idle : state;
    }
  }

  return { defaults, idle, normalizeSpeed, videoAtPoint, nextHold, holdMs: 250, holdRate: 2 };
})();

if (typeof module !== "undefined") module.exports = reelsSpeed;

import { expect, test } from "bun:test";
import logic from "../logic.js";

const { normalizeSpeed, videoAtPoint, nextHold, idle } = logic;

test("speeds stay between 1× and 4× and snap to the nearest quarter", () => {
  expect([0, 1, 1.74, 2.13, 4, 7].map(normalizeSpeed)).toEqual([1, 1, 1.75, 2.25, 4, 4]);
  expect([undefined, null, "2", NaN, Infinity].map(normalizeSpeed)).toEqual(Array(5).fill(1.5));
});

test("hit testing picks the video at the point and ignores invisible videos", () => {
  const candidates = [
    { target: "first", rect: { left: 0, right: 10, top: 0, bottom: 10 } },
    { target: "second", rect: { left: 10, right: 20, top: 0, bottom: 10 } },
    { target: "hidden", rect: null },
  ];
  expect(videoAtPoint(candidates, 4, 3)).toBe("first");
  expect(videoAtPoint(candidates, 10, 3)).toBe("second");
  expect(videoAtPoint(candidates, 20, 3)).toBeNull();
  expect(videoAtPoint(candidates, 4, 10)).toBeNull();
});

test("the last visible video wins when visible bounds overlap", () => {
  const rect = { left: 0, right: 10, top: 0, bottom: 10 };
  expect(videoAtPoint([{ target: 1, rect }, { target: 2, rect }], 3, 3)).toBe(2);
});

test("releasing before the hold threshold doesn't consume the click", () => {
  const pressed = nextHold(idle, { type: "press", target: "video" });
  const released = nextHold(pressed, { type: "release" });
  expect(released).toEqual(idle);
  expect(nextHold(released, { type: "threshold", rate: 1 })).toEqual(idle);
  expect(nextHold(released, { type: "click" })).toEqual(idle);
});

test("a completed hold remembers its target and rate and consumes one click", () => {
  const pressed = nextHold(idle, { type: "press", target: "video" });
  const held = nextHold(pressed, { type: "threshold", rate: 2.5 });
  expect(held).toEqual({ phase: "holding", target: "video", previousRate: 2.5 });
  const released = nextHold(held, { type: "release" });
  expect(released.phase).toBe("consume-click");
  expect(nextHold(released, { type: "release" })).toEqual(released);
  expect(nextHold(released, { type: "click" })).toEqual(idle);
});

test("a fresh press doesn't inherit suppression if the prior release made no click", () => {
  const pressed = nextHold(idle, { type: "press", target: "video" });
  const held = nextHold(pressed, { type: "threshold", rate: 1 });
  const released = nextHold(held, { type: "release" });
  expect(nextHold(released, { type: "press", target: null })).toEqual(idle);
  expect(nextHold(released, { type: "press", target: "another video" })).toEqual({
    phase: "pending", target: "another video",
  });
});

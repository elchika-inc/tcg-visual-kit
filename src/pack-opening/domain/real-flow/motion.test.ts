import { expect, test } from "bun:test";
import { type Flow, fit, flip, next, order, slot, width, zoom } from "./motion";

test("めくりの両端 → 正面から最後尾へ戻る", () => {
  expect(flip(0, 0, 5, false, "layers")).toEqual(slot(0, "layers"));
  expect(flip(0, 1, 5, false, "layers")).toEqual(slot(4, "layers"));
});
test("めくりの途中 → 左へ傾いて縮み、影を落として束の奥へ回る", () => {
  const mid = flip(0, 0.5, 5, false, "layers");
  expect(mid.x).toBeLessThan(-width);
  expect(mid.roll).toBeGreaterThan(0);
  expect(mid.yaw).toBeLessThan(0);
  expect(mid.scale).toBeCloseTo(0.92);
  expect(mid.shadow).toBe(1);
  for (let i = 55; i < 100; i++)
    expect(flip(0, i / 100, 5, false, "layers").z).toBeLessThan(slot(4, "layers").z);
});
test("後続の各カード → 単調に一つ手前へ詰まる", () => {
  for (let i = 1; i < 5; i++) {
    let prev = flip(i, 0, 5, false, "layers");
    expect(prev).toEqual(slot(i, "layers"));
    for (let t = 1; t <= 100; t++) {
      const cur = flip(i, t / 100, 5, false, "layers");
      expect(cur.x).toBeLessThanOrEqual(prev.x);
      expect(cur.y).toBeLessThanOrEqual(prev.y);
      expect(cur.z).toBeGreaterThanOrEqual(prev.z);
      prev = cur;
    }
    expect(prev).toEqual(slot(i - 1, "layers"));
  }
});
test("動きを減らす → 元の位置と次の位置だけを使う", () => {
  for (let i = 0; i < 5; i++) {
    expect(flip(i, 0.49, 5, true, "layers")).toEqual(slot(i, "layers"));
    expect(flip(i, 0.5, 5, true, "layers")).toEqual(slot((i + 4) % 5, "layers"));
  }
});
test("引き出し完了 → 自動で束に移り、連打を無視して順にめくり、最後の一枚を収めて戻る", () => {
  let s: Flow = next({ phase: "out", seen: 0 }, "done", 5);
  for (const [seen, rarity] of (["sr", "n", "r", "sr", "ur"] as const).entries()) {
    expect(s).toEqual({ phase: "browsing", seen });
    expect(order[s.seen]).toBe(rarity);
    s = next(s, "tap", 5);
    expect(s.phase).toBe(seen === 4 ? "casing" : "flipping");
    expect(next(s, "tap", 5)).toBe(s);
    s = next(s, "done", 5);
  }
  expect(s).toEqual({ phase: "cased", seen: 4 });
  expect(next(s, "tap", 5)).toEqual({ phase: "sealed", seen: 0 });
});
test("一枚だけ → めくらずにケースへ進む", () => {
  expect(next({ phase: "browsing", seen: 0 }, "tap", 1)).toEqual({ phase: "casing", seen: 0 });
});

test("縦長の画面で往復する → 傾きの余白を含めて両端が収まる", () => {
  const room = 2 * 3.66 * Math.tan(Math.PI / 12) * 0.72;
  expect(fit(room, 0)).toEqual({ size: zoom, shift: 0 });
  for (let t = 0; t <= 100; t++) {
    const { size, shift } = fit(room, flip(0, t / 100, 5, false, "layers").shadow);
    for (let i = 0; i < 5; i++) {
      const at = flip(i, t / 100, 5, false, "layers");
      const center = shift + size * at.x;
      expect(Math.abs(center) + 0.61 * width * size * at.scale).toBeLessThanOrEqual(room / 2);
    }
  }
});

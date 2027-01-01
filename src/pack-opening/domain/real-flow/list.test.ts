import { expect, test } from "bun:test";
import { angles, focusScale, inGrid, inStack, layout, lengthOf, lighting, tiers } from "./list";
import { type Flow, next, pick, slot, width } from "./motion";
import { ratio } from "./rare";

for (const count of [5, 11]) {
  test(`${count} 枚を引き出す → 1 枚ずつ送り、最後の演出から一覧へ進む`, () => {
    let state: Flow = { phase: "sealed", seen: 0 };
    function step(event: "done" | "tap", phase: Flow["phase"], seen: number) {
      state = next(state, event, count, "list");
      expect(state).toEqual({ phase, seen });
    }
    step("tap", "sealed", 0);
    // 袋を引き出すまでの段は袋の側が進める。
    state = { phase: "out", seen: 0 };
    step("done", "browsing", 0);
    for (let i = 0; i < count - 1; i++) {
      step("tap", "sending", i);
      step("tap", "sending", i);
      step("done", i === count - 2 ? "reveal" : "browsing", i + 1);
    }
    step("tap", "reveal", count - 1);
    step("done", "shown", count - 1);
    step("tap", "listing", count - 1);
    step("tap", "listing", count - 1);
    step("done", "listed", count - 1);
    step("tap", "listed", count - 1);
  });
  test(`${count} 枚で case を指定 → 省略時と同じ段でケースから袋まで戻る`, () => {
    let state: Flow = { phase: "out", seen: 0 };
    for (let i = 0; i < 2 * count + 2; i++) {
      const event = i % 2 ? "tap" : "done";
      const explicit = next(state, event, count, "case");
      state = next(state, event, count);
      expect(explicit).toEqual(state);
      expect(state).not.toHaveProperty("focus");
      if (i === 2 * count) expect(state.phase).toBe("cased");
    }
    expect(state).toEqual({ phase: "sealed", seen: 0 });
  });
}
test("一覧で選ぶ → 拡大からは選択を保って戻り、袋では解除する", () => {
  const base: Flow = { phase: "listed", seen: 4 };
  const selected = pick(base, 0);
  expect(selected).toEqual({ ...base, focus: 0 });
  expect(pick(selected)).toEqual(base);
  const focus = next(selected, "tap", 5, "list");
  expect(focus.phase).toBe("focus");
  expect(pick(focus, 2)).toBe(focus);
  expect(next(focus, "tap", 5, "list")).toEqual(selected);
  expect(next(focus, "back", 5, "list")).toEqual(selected);
  expect(next(selected, "back", 5, "list")).toEqual({ phase: "sealed", seen: 0 });
});
test("1 枚だけで段 0 → 送らずに溜めへ進み、次のフレームで見せる", () => {
  const state = next({ phase: "browsing", seen: 0 }, "tap", 1, "list");
  expect(state.phase).toBe("reveal");
  expect(lengthOf(state.phase, tiers.n, false)).toBe(0);
  expect(next(state, "done", 1, "list")).toEqual({ phase: "shown", seen: 0 });
});
test("レア度 → 段 0〜3 と溜めの秒数を対応させる", () => {
  expect(tiers).toEqual({ n: 0, r: 1, sr: 2, ur: 3 });
  expect(Object.values(tiers).map((level) => lengthOf("reveal", level, false))).toEqual([
    0, 0, 0.5, 1.05,
  ]);
});
test("右に送る → 後ろは前の位置に寄る", () => {
  expect(inStack(0, "block", 1, 0)).toEqual(slot(0, "block"));
  expect(inStack(0, "block", 1, 0.4).x).toBeGreaterThan(width);
  expect(inStack(2, "block", 1, 0.4).z).toBeCloseTo(slot(1, "block").z, 3);
});
test("動きを減らす → 送る時間と並ぶ時間を縮め、暗さだけを残して揺れとズームを止める", () => {
  for (const reduced of [true, false]) {
    expect(lengthOf("sending", 3, reduced)).toBe(reduced ? 0.12 : 0.42);
    expect(lengthOf("listing", 3, reduced)).toBe(reduced ? 0.2 : 1.2);
  }
  for (const t of [0.7, 1.15]) {
    expect(lighting(3, t, true)).toMatchObject({ shake: 0, tremor: 0, zoom: 0, dark: 1 });
  }
  expect(lighting(3, 1.4, false, 0.6)).toMatchObject({ gain: 0, dark: 0, zoom: 0 });
});
for (const [w, h, unit, front] of [
  [1200, 800, 404.61, 415.88],
  [390, 844, 273.96, 278.81],
] as const) {
  for (const count of [5, 11]) {
    test(`${w}×${h} に ${count} 枚 → 重ならず画面に収まる`, () => {
      const g = layout(w, h, unit, count);
      expect(g.cells).toHaveLength(count);
      const cells = g.cells.map((_, i) => inGrid(g, i, false, false));
      const size = g.scale * unit;
      expect(size).toBeGreaterThan(0);
      for (const [i, a] of cells.entries()) {
        expect((Math.abs(a.x) * unit) / width + size / 2).toBeLessThanOrEqual(w / 2);
        expect((Math.abs(a.y) * unit) / width + (size * ratio) / 2).toBeLessThanOrEqual(h / 2);
        for (const b of cells.slice(i + 1)) {
          expect(
            Math.abs(a.x - b.x) >= g.scale * width ||
              Math.abs(a.y - b.y) >= g.scale * width * ratio,
          ).toBe(true);
        }
      }
    });
  }
  test(`${w}×${h} で手前に出す → 幅 86%・高さ 80% の範囲で最大にする`, () => {
    const pixels = front * focusScale(w, h, front);
    expect(pixels).toBeCloseTo(Math.min(w * 0.86, (h * 0.8) / ratio));
    expect(pixels).toBeLessThanOrEqual(w * 0.86);
    expect(pixels * ratio).toBeLessThanOrEqual(h * 0.8);
  });
}
test("大きくドラッグする → 裏が見える前に回転が止まる", () => {
  expect(angles(0.1, 0.2).y).toBeCloseTo(0.46);
  for (const sign of [-1, 1])
    expect(angles(sign * 5, sign * 5)).toEqual({ x: sign * 0.63, y: sign * 1.2 });
});

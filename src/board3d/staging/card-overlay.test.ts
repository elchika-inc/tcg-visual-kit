import { expect, test } from "bun:test";
import { boardLayout } from "../board-layout";
import { slots as fields } from "../board-state";
import { labelPoint, opacityAt, slotCorners, zoomBox } from "./card-overlay";

test("横長と縦長 → 絵は高さの62%で説明欄は幅に収まる", () => {
  for (const [w, h] of [
    [1080, 900],
    [390, 422],
  ] as const) {
    const box = zoomBox(w, h);
    expect(box?.art).toBeCloseTo(h * 0.62);
    expect(box?.width).toBeLessThanOrEqual(w);
  }
});
test("乗せて外す → 0.12秒ずつ一方向に変わり両端で止まる", () => {
  const times = [-1, 0, 0.03, 0.06, 0.09, 0.12, 1];
  for (const show of [true, false]) {
    const values = times.map((t) => opacityAt(show ? 0 : 1, show, t));
    const rising = [0, 0, 0.25, 0.5, 0.75, 1, 1];
    expect(values).toEqual(show ? rising : rising.reverse());
  }
  expect(opacityAt(0.75, false, 0.03)).toBe(0.5);
  expect(opacityAt(0.25, true, 0.03)).toBe(0.5);
});
test("縦と横のカード → 画面の上辺の中央に追従する", () => {
  expect(
    labelPoint([
      [0, 8],
      [1, 1],
      [6, 9],
      [5, 3],
    ]),
  ).toEqual({ x: 3, y: 2 });
  expect(
    labelPoint([
      [0, 1],
      [8, 1],
      [0, 7],
      [8, 7],
    ]),
  ).toEqual({ x: 4, y: 1 });
});
test("中央の空き枠 → 左上から時計回りの四隅を返す", () => {
  const layout = boardLayout(2);
  expect(slotCorners(layout, 2)).toEqual(
    [-0.74, 0.74, 0.74, -0.74].map((x, i) => ({ x, z: -0.84 + (i < 2 ? -0.88 : 0.88) })),
  );
});
test("不正な寸法・番号・時刻・座標 → 描画対象を返さない", () => {
  for (const n of [NaN, -1, 0]) {
    expect(zoomBox(n, 10)).toBeUndefined();
    expect(zoomBox(10, n)).toBeUndefined();
    const layout = boardLayout(1);
    for (const slot of fields(layout.zones).slice(0, 1)) slot.width = n;
    expect(slotCorners(layout, 0)).toEqual([]);
  }
  expect(slotCorners(boardLayout(1), -1)).toEqual([]);
  expect(opacityAt(0, true, NaN)).toBe(0);
  expect(labelPoint([])).toBeUndefined();
  expect(
    labelPoint([
      [0, 0],
      [NaN, 2],
      [2, 0],
      [2, 2],
    ]),
  ).toBeUndefined();
});

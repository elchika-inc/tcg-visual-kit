import { expect, test } from "bun:test";
import { DEPTHS, layerOffset, MARGIN, MAX_TILT, pointerToTilt } from "./tilt";

test("ポインタが中央 → 正面になる", () => {
  expect(pointerToTilt(0.5, 0.5)).toEqual({ x: 0, y: 0 });
});
test("ポインタが端 → 傾きが上限に届く", () => {
  expect(pointerToTilt(1, 0)).toEqual({ x: MAX_TILT, y: -MAX_TILT });
});
test("ポインタが範囲外 → 上限で止まる", () => {
  expect(pointerToTilt(-2, 3)).toEqual({ x: -MAX_TILT, y: MAX_TILT });
});
const corner = pointerToTilt(0, 1);
test("文字と枠の深さが 0 → 端でも動かない", () => {
  expect(DEPTHS[3]).toBe(0);
  expect(layerOffset(corner, DEPTHS[3])).toEqual({ x: 0, y: 0 });
});
test("層が深い → 両軸のずれが大きい", () => {
  let previous = layerOffset(corner, DEPTHS[0]);
  for (const depth of DEPTHS.slice(1)) {
    const current = layerOffset(corner, depth);
    expect(Math.abs(current.x)).toBeLessThan(Math.abs(previous.x));
    expect(Math.abs(current.y)).toBeLessThan(Math.abs(previous.y));
    previous = current;
  }
});
test("左下に傾く → 層は右上にずれる", () => {
  const offset = layerOffset(corner, 1);
  expect(offset.x).toBeGreaterThan(0);
  expect(offset.y).toBeLessThan(0);
});
test("最大まで傾く → どの層も余白の内側に収まる", () => {
  for (const depth of DEPTHS) {
    const { x, y } = layerOffset(corner, depth);
    expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThan(MARGIN);
  }
});

import { expect, test } from "bun:test";
import { boundaries, depthAt, layerOpacity, layerSize, paintedDepth } from "./layer-maker";

test("下ほど手前 → 縦の位置がそのまま深さになる", () => {
  expect(depthAt("bottom", 1, 0.7, 0, 0, 0)).toBe(0.7);
  expect(depthAt("bottom", 0, 2, 0, 0, 0)).toBe(1);
});
test("中央ほど手前 → 中心から端まで減り、隅でも負にならない", () => {
  expect(depthAt("center", 0.5, 0.5, 0, 0, 0)).toBe(1);
  expect(depthAt("center", 0.25, 0.5, 0, 0, 0)).toBe(0.5);
  expect(depthAt("center", 1, 1, 0, 0, 0)).toBe(0);
});
test("明暗の地図 → 各色を輝度で重み付けし、暗いほど手前なら反転する", () => {
  expect(depthAt("bright", 0, 0, 255, 0, 0)).toBeCloseTo(0.2126);
  expect(depthAt("bright", 0, 0, 0, 255, 0)).toBeCloseTo(0.7152);
  expect(depthAt("dark", 0, 0, 0, 0, 255)).toBeCloseTo(1 - 0.0722);
  expect(depthAt("dark", 0, 0, 0, 0, 0)).toBe(1);
  expect(depthAt("bright", 0, 0, 300, 300, 300)).toBe(1);
});
test("ぼかしなし → 境目を超えた画素から層が変わる", () => {
  const at = layerOpacity(0.3, 0.7, 0);
  expect(at(0.3).aboveBack).toBe(0);
  expect(at(0.31).middle).toBe(1);
  expect(at(0.7).middle).toBe(1);
  expect(at(0.71).near).toBe(1);
});
test("ぼかしあり → 境目で半分、幅の両端で切り替わる", () => {
  const at = layerOpacity(0.25, 0.75, 0.25);
  expect(at(0.125).middle).toBe(0);
  expect(at(0.25).middle).toBe(0.5);
  expect(at(0.375).middle).toBe(1);
  expect(at(0.75).near).toBe(0.5);
  expect(at(0.875).near).toBe(1);
  expect(at(0.8125).near).toBe(0.84375);
});
test("境目が逆か一致 → 奥を手前に合わせて中を空にする", () => {
  expect(boundaries(0.8, 0.2)).toEqual({ back: 0.2, front: 0.2 });
  expect(layerOpacity(0.8, 0.2, 0.1)(0.2).middle).toBe(0);
  expect(layerOpacity(0, 0, 0)(1).near).toBe(1);
  expect(layerOpacity(1, 1, 0)(1).aboveBack).toBe(0);
});
test("範囲外と非有限の入力 → 範囲に収め、非有限なら 0 として扱う", () => {
  expect(boundaries(-1, 2)).toEqual({ back: 0, front: 1 });
  expect(layerOpacity(NaN, Infinity, -1)(NaN)).toEqual({ middle: 0, near: 0, aboveBack: 0 });
});

test("切り抜いた絵が大きい → 地図と共通の長辺を1024に抑える", () => {
  expect(layerSize(1466, 2048)).toEqual({ width: 733, height: 1024 });
  expect(layerSize(735, 1024)).toEqual({ width: 735, height: 1024 });
  expect(layerSize(63, 88)).toEqual({ width: 63, height: 88 });
  expect(layerSize(1, 1)).toEqual({ width: 1, height: 1 });
});
test("筆が不透明 → 白は手前、黒は奥になる", () => {
  expect(paintedDepth(0, 255, 255)).toBe(1);
  expect(paintedDepth(1, 0, 255)).toBe(0);
});
test("消した所と筆の端 → 元の地図と塗りを被覆率で混ぜる", () => {
  expect(paintedDepth(0.32, 255, 0)).toBe(0.32);
  expect(paintedDepth(0.6, 0, 85)).toBeCloseTo(0.4);
  expect(paintedDepth(0.25, 255, 170)).toBeCloseTo(0.75);
  expect(paintedDepth(-1, 300, 300)).toBe(1);
  expect(paintedDepth(1, 0, NaN)).toBe(1);
});

import { expect, test } from "bun:test";
import { findRim, type Rim, rimWeights, rimWidths, ringPitchMm } from "./rim";
import { changeSetting, initialState } from "./simulator-state";

test("最初の状態 → 縁はなし", () => {
  expect(initialState().rim).toBe("なし");
});

test("未知の縁を指定 → なしに戻り、金の枠を保つ", () => {
  const state = changeSetting(initialState(), "frame", "金");
  expect(findRim("未知")).toBe("なし");
  expect(changeSetting(state, "rim", "未知" as Rim)).toEqual(state);
});

test("なし・細い箔・特別 → 特別のときだけ箔に同心円を加える", () => {
  expect(rimWeights("なし")).toEqual({ foil: 0, rings: 0 });
  expect(rimWeights("細い箔")).toEqual({ foil: 1, rings: 0 });
  expect(rimWeights("細い箔（特別）")).toEqual({ foil: 1, rings: 1 });
});

test("外から金属・暗線・金属・暗線 → 合計は1.5mm以内", () => {
  expect(rimWidths).toEqual({ outer: 0.5, gap: 0.3, inner: 0.3, outline: 0.18 });
  expect(Object.values(rimWidths).reduce((sum, width) => sum + width, 0)).toBeLessThanOrEqual(1.5);
});

test("表示幅を縮小 → 同心円の周期は0.55mm以上かつ5画素以上を保つ", () => {
  expect(ringPitchMm(954)).toBe(0.55);
  expect(ringPitchMm(200)).toBeCloseTo(1.575);
});

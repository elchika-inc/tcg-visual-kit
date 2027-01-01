import { expect, test } from "bun:test";
import { ringPitchMm } from "./ring-light";

test("表示幅を縮小 → 同心円の周期は0.55mm以上かつ5画素以上を保つ", () => {
  expect(ringPitchMm(954)).toBe(0.55);
  expect(ringPitchMm(200)).toBeCloseTo(1.575);
});

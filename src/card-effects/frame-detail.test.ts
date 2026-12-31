import { expect, test } from "bun:test";
import { doubleLine } from "./frame-detail";

test("外から金属・暗線・金属・暗線 → 合計は1.5mm以内", () => {
  expect(doubleLine).toEqual({ outer: 0.5, gap: 0.3, inner: 0.3, outline: 0.18 });
  expect(Object.values(doubleLine).reduce((sum, width) => sum + width, 0)).toBeLessThanOrEqual(1.5);
});

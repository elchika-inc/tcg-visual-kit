import { expect, test } from "bun:test";
import { doubleLine, frameDetailShader } from "./frame-detail";

test("外から金属・暗線・金属・暗線 → 合計は1.5mm以内", () => {
  expect(doubleLine).toEqual({ outer: 0.5, gap: 0.3, inner: 0.3, outline: 0.18 });
  expect(Object.values(doubleLine).reduce((sum, width) => sum + width, 0)).toBeLessThanOrEqual(1.5);
});

test("虹の箔の縞 → 画素ごとの分岐や早期終了より前に微分を求める", () => {
  // 隣り合う画素が異なる分岐に入ると、stripe 内の fwidth の結果が未定義になる。
  const body = frameDetailShader.split("vec3 detailedFrame(")[1] ?? "";
  const surface = body.search(/\bfoilSurface\s*\(/);
  const branch = body.search(/\bif\s*\(\s*[ew]\s*[<>]/);
  expect(surface).toBeGreaterThanOrEqual(0);
  expect(surface).toBeLessThan(branch);
});

import { expect, test } from "bun:test";
import { cardCrop, checkFile } from "./card-image";

for (const [width, height] of [
  [4000, 3000],
  [900, 4800],
  [630, 880],
  [1, 39000],
  [30000, 1],
] as const) {
  test(`${width}×${height} → 中央の最大の63:88を切り抜き長辺を2048以下にする`, () => {
    const crop = cardCrop(width, height);
    if (!crop) throw new Error("切り抜き失敗");
    expect(crop.w / crop.h).toBeCloseTo(63 / 88, 8);
    expect(crop.x * 2 + crop.w).toBeCloseTo(width);
    expect(crop.y * 2 + crop.h).toBeCloseTo(height);
    expect(crop.w).toBeCloseTo(Math.min(width, (height * 63) / 88));
    expect(crop.outputHeight).toBe(Math.min(2048, Math.round(crop.h)));
    expect(crop.outputWidth).toBe(Math.round((crop.outputHeight * 63) / 88));
  });
}
const file = { name: "絵.png", type: "image/png" };
test("20 MBちょうど → 受け付ける", () => {
  expect(checkFile({ ...file, size: 20_000_000 })).toBeNull();
});
test("20 MBより1バイト多い → 断る", () => {
  expect(checkFile({ ...file, size: 20_000_001 })).toBeTruthy();
});
test("4,000万画素ちょうど → 受け付ける", () => {
  expect(cardCrop(8000, 5000)).not.toBeNull();
});
test("4,000万画素より1画素多い → 断る", () => {
  expect(cardCrop(40_000_001, 1)).toBeNull();
});
test("SVGの形式か拡張子 → 断る", () => {
  expect(checkFile({ ...file, size: 42, type: "image/svg+xml" })).toBeTruthy();
  expect(checkFile({ ...file, size: 42, name: "絵.SVG" })).toBeTruthy();
});

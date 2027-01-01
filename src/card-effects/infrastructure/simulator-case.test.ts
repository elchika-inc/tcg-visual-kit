import { expect, test } from "bun:test";
import { caseOffset, caseRarity, caseScale } from "./simulator-case";

test("絵を選ぶ → 札は絵と同じレア度で、絵なしとファイルは N になる", () => {
  for (const art of ["n", "r", "sr", "ur"] as const) expect(caseRarity(art)).toBe(art);
  expect(caseRarity("none")).toBe("n");
  expect(caseRarity("file")).toBe("n");
});

test("ケースを付ける → カードの左右と下は内枠に収まり、上は札に重ならない", () => {
  // real-case の内枠の穴から面取り分を引き、札の下端までを使う。
  const halfWidth = (2.44 - 0.34) / 2 - 0.006;
  const halfHeight = (3.68 - 0.34) / 2 - 0.006;
  expect(0.5).toBeLessThan(halfWidth * caseScale);
  expect(44 / 63).toBeLessThan((halfHeight - caseOffset) * caseScale);
  expect(44 / 63).toBeLessThan((1.375 - 0.44 / 2 + caseOffset) * caseScale);
});

import { expect, test } from "bun:test";
import { centerY, slabHeight, slabLabel, slabPose, slabTilt } from "./slab";

const at = (t: number) => slabPose(t, 1.7, false);
test("縮小・上昇・光 → 境界で切り替わり、同時刻で同じ姿勢を再現する", () => {
  expect(at(0).scale).toBe(1);
  expect(at(0.2).scale).toBe(0.9);
  expect((at(0.2).y + slabHeight / 2 + centerY) * at(0.2).scale).toBeLessThanOrEqual(-1.7);
  expect(at(0.7).y).toBeCloseTo(0);
  expect(at(0.85).shine).toBeCloseTo(0.5);
  for (let i = 1; i <= 1000; i++) {
    const t = i / 1000,
      a = at((i - 1) / 1000),
      b = at(t);
    expect(b).toEqual(at(t));
    expect(b.scale < a.scale).toBe(i <= 200);
    expect(b.y > a.y).toBe(i > 200 && i <= 700);
    if (i > 700 && i < 1000) {
      expect(b.shine).toBeGreaterThan(a.shine ?? 0);
      expect(b.shine).toBeLessThan(1);
    } else expect(b.shine).toBeNull();
  }
});
test("範囲外の時刻 → 始点か終点で止まる", () => {
  for (const t of [NaN, -Infinity, -1, 2, Infinity]) expect(at(t)).toEqual(at(t > 1 ? 1 : 0));
});
test("画面外まで動かす → 傾きは両軸12度以内で、離すと正面に戻る", () => {
  for (const v of [-10, 10]) {
    const { x, y } = slabTilt({ x: v, y: v }, false);
    expect(y).toBeCloseTo((Math.sign(v) * Math.PI) / 15);
    expect(x).toBe(-y);
  }
  expect(slabTilt(undefined, false)).toEqual({ x: 0, y: 0 });
});
test("動きを減らす → 正面のまま最終位置に収まり光は走らない", () => {
  for (const t of [0, 0.45, 0.85, 1]) expect(slabPose(t, 1.7, true)).toEqual(at(1));
  expect(slabTilt({ x: 1, y: 1 }, true)).toEqual({ x: 0, y: 0 });
});
test("札を作る → 名前と大文字のレアリティを別の行に出す", () => {
  expect(slabLabel({ name: "天の稜線", rarity: "ur" })).toEqual(["天の稜線", "UR ・ 封入済み"]);
});

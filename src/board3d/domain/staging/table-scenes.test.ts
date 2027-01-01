import { expect, test } from "bun:test";
import { handAt, handLayout, introAt } from "./table-scenes";

test("導入を再生する → 0.9秒、2秒、2.4秒で区間が切り替わる", () => {
  const ages = [NaN, -1, 0, 0.899, 0.9, 1.999, 2, 2.399, 2.4, Infinity];
  expect(ages.map((t) => introAt(t, false)?.phase)).toEqual([
    undefined,
    undefined,
    "対戦開始",
    "対戦開始",
    "対",
    "対",
    "開幕",
    "開幕",
    undefined,
    undefined,
  ]);
  expect(introAt(0.9, false)).toEqual(introAt(1.99, false));
});

test("同じ時刻を繰り返す → 帯と幕の位置は同じで、時間に沿って一方向に進む", () => {
  let slide = -1;
  let open = -1;
  for (let i = 0; i < 240; i++) {
    const frame = introAt(i / 100, false);
    expect(frame).toEqual(introAt(i / 100, false));
    if (frame?.phase === "対戦開始") {
      expect(frame.slide).toBeGreaterThan(slide);
      slide = frame.slide;
    }
    if (frame?.phase === "開幕") {
      expect(frame.open).toBeGreaterThan(open);
      open = frame.open;
    }
  }
  expect(slide).toBeGreaterThan(0.48);
  expect(open).toBeGreaterThan(0.97);
});

test("動きを減らす → 導入は静止した2区間だけで、手札は即座に出入りする", () => {
  expect(introAt(0, true)).toEqual({ phase: "対戦開始", slide: 0 });
  expect(introAt(0.89, true)).toEqual(introAt(0, true));
  expect(introAt(0.9, true)).toEqual({ phase: "対" });
  expect(introAt(1.99, true)).toEqual(introAt(0.9, true));
  expect(introAt(2, true)).toBeUndefined();
  expect(handAt(0, undefined, true)).toEqual({ rise: 1, opacity: 1 });
  expect(handAt(1, 0, true)).toBeUndefined();
});

test("手札を並べて選ぶ → 0.3秒で上がり、選ぶまで止まり、0.2秒で消える", () => {
  expect([NaN, -1, 0, 0.15, 0.3, 10].map((t) => handAt(t, undefined, false)?.rise)).toEqual([
    undefined,
    undefined,
    0,
    0.5,
    1,
    1,
  ]);
  expect([NaN, -1, 0, 0.1, 0.2, 10].map((t) => handAt(1, t, false)?.opacity)).toEqual([
    undefined,
    undefined,
    1,
    0.5,
    undefined,
    undefined,
  ]);
});

test("縦長と横長の卓に1〜10枚を並べる → 最大5枚が余白込みで収まる", () => {
  for (const size of [
    { width: 390, height: 385 },
    { width: 1110, height: 850 },
  ]) {
    for (let n = 1; n <= 10; n++) {
      const row = handLayout(n, size);
      if (!row) throw new Error("並びが無い");
      expect(handLayout(n, size)).toEqual(row);
      expect(row.cards).toBe(Math.min(5, n));
      expect(row.cardWidth).toBeGreaterThan(0);
      expect(row.cards * row.cardWidth + (row.cards - 1) * row.gap).toBeLessThan(size.width);
      expect((row.cardWidth * 88) / 63).toBeLessThan(size.height);
    }
  }
});

test("枚数か寸法が不正 → 並びを作らない", () => {
  for (const n of [NaN, -1, 0, Infinity]) {
    expect(handLayout(n, { width: 400, height: 400 })).toBeUndefined();
    expect(handLayout(1, { width: n, height: 400 })).toBeUndefined();
    expect(handLayout(1, { width: 400, height: n })).toBeUndefined();
  }
});

import { expect, test } from "bun:test";
import { type Card, draw, initialBoxes, rates, record, resetBox, sizes, tiers, tiles } from "./box";

const options = { seed: 1, level: "抽選", middle: false } as const;
const first = draw(options, 0);
const sample = Array.from({ length: 2000 }, (_, i) => draw(options, i));

test("同じ種と回数 → 同じ6枚、10種類の種 → 複数の並び", () => {
  expect(first).toHaveLength(6);
  expect(draw(options, 7)).toEqual(sample[7] ?? []);
  expect(first).not.toEqual(sample[1] ?? []);
  expect(
    new Set(Array.from({ length: 10 }, (_, seed) => JSON.stringify(draw({ ...options, seed }, 0))))
      .size,
  ).toBeGreaterThan(1);
});
test("2000パック → 位置ごとの段と番号が範囲内", () => {
  for (const pack of sample) {
    expect(pack).toHaveLength(6);
    for (const [i, card] of pack.entries()) {
      expect(i === 5 ? [1, 2, 3, 4] : [0, 1]).toContain(card.tier);
      expect(Number.isInteger(card.number)).toBe(true);
      expect(card.number).toBeGreaterThanOrEqual(1);
      expect(card.number).toBeLessThanOrEqual(sizes[card.tier]);
    }
  }
});
test("種1で2000パック → 最後の各段の割合が規定の±4ポイント、途中のRは±3ポイント", () => {
  for (const tier of [1, 2, 3, 4] as const) {
    const count = sample.filter((pack) => pack[5]?.tier === tier).length;
    expect(count).toBeGreaterThan(0);
    expect(Math.abs(count / 20 - rates[1][tier])).toBeLessThanOrEqual(4);
  }
  const count = sample.flatMap((pack) => pack.slice(0, 5)).filter((c) => c.tier === 1).length;
  expect(Math.abs(count / 100 - 22)).toBeLessThanOrEqual(3);
});
test("封入率 → どちらの列も合計100%", () => {
  expect(rates.map((row) => row.reduce<number>((a, b) => a + b, 0))).toEqual([100, 100]);
});
test("最後の段を指定 → 最後だけ変更、途中にもレア → 3枚目が段2", () => {
  for (const level of tiers) {
    const pack = draw({ ...options, level }, 0);
    expect(pack[5]?.tier).toBe(level);
    expect(pack.slice(0, 5)).toEqual(first.slice(0, 5));
  }
  expect(draw({ ...options, middle: true }, 0)[2]?.tier).toBe(2);
});
test("種がNaN・負・小数 → 既定値または絶対値の整数部で再現", () => {
  for (const seed of [NaN, -1, 1.9]) expect(draw({ ...options, seed }, 0)).toEqual(first);
});
test("1パック記録 → 残り23で6枚、24回 → 空で追加不可", () => {
  let box = record(initialBoxes.天の稜線, first);
  expect(box).toEqual({ left: 23, log: first });
  for (let i = 1; i < 24; i++) box = record(box, draw(options, i));
  expect(box.left).toBe(0);
  expect(box.log).toHaveLength(144);
  expect(record(box, first)).toBe(box);
});
test("箱を最初に戻す → 選んだ種類だけ残り24で空の記録", () => {
  const box = record(initialBoxes.天の稜線, first);
  const boxes = resetBox({ ...initialBoxes, 天の稜線: box, 霧の稜線: box }, "天の稜線");
  expect(boxes.天の稜線).toEqual({ left: 24, log: [] });
  expect(boxes.霧の稜線).toBe(box);
});
const a: Card = { tier: 0, number: 2 },
  b: Card = { tier: 4, number: 1 },
  c: Card = { tier: 0, number: 1 };
const log = [a, b, a, c, a];
test("同じカード3枚 → 1種で枚数3、空 → 空、2000パック → 全19種", () => {
  expect(tiles([a, a, a], "レア順")).toEqual([{ ...a, count: 3 }]);
  expect(tiles([], "レア順")).toEqual([]);
  expect(tiles(sample.flat(), "レア順")).toHaveLength(19);
});
test("重複あり → レア順は段と番号、出た順は直近、枚数順の同数はレア順", () => {
  const A = { ...a, count: 3 },
    B = { ...b, count: 1 },
    C = { ...c, count: 1 };
  expect(tiles(log, "レア順")).toEqual([B, C, A]);
  expect(tiles(log, "出た順")).toEqual([A, C, B]);
  expect(tiles(log, "枚数順")).toEqual([A, B, C]);
});

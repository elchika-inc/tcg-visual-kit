import { expect, test } from "bun:test";
import { cutPack, PACK_HEIGHT, PACK_WIDTH } from "./cut";

import { cutSegment } from "./cut-segment";

test("角を落として逆向きに切り直す → 残った切り口の右端から粒が出る", () => {
  const first = cutPack({ x: 0, y: 1 }, { x: 1, y: 0 });
  if (!first) throw Error("切断なし");
  const segment = cutSegment({ x: 1, y: 0.6 }, { x: -1, y: 0.6 }, [first]);
  expect(segment?.origin.x).toBeCloseTo(0.4);
  expect(segment?.origin.y).toBeCloseTo(0.6);
  expect(segment?.cut.width).toBeCloseTo(0.99);
});

test("横に袋の外まで切る → カードより広い口で上側が外れる", () => {
  const cut = cutPack({ x: -0.3, y: 0.7 }, { x: 2, y: 0.7 });
  expect(cut?.width).toBeCloseTo(PACK_WIDTH);
  expect(cut?.width).toBeGreaterThan(1);
  expect(cut?.normal.y).toBe(1);
  expect(cut?.offset).toBeCloseTo(0.7);
});
test("縦に切る → 袋の高さだけ開く", () => {
  const cut = cutPack({ x: -0.4, y: -1 }, { x: -0.4, y: 1 });
  expect(cut?.normal.x).toBe(-1);
  expect(cut?.width).toBeCloseTo(PACK_HEIGHT);
});
test("角を斜めに落とす → 口が狭く、切り直すと残った範囲だけ開く", () => {
  const cut = cutPack({ x: 0, y: 1 }, { x: 1, y: 0 });
  if (!cut) throw Error("切断なし");
  expect(cut.width).toBeCloseTo(Math.sqrt(2) * 0.56);
  expect(cut.width).toBeLessThan(1);
  expect(cutPack({ x: -1, y: 0.6 }, { x: 1, y: 0.6 }, [cut])?.width).toBeCloseTo(0.99);
  expect(cutPack({ x: 1, y: 0 }, { x: 0, y: 1 }, [cut])).toBeNull();
});
test("幅の15%未満 → 無効、境界と直後 → 有効", () => {
  for (const ratio of [0, 0.14999, 0.15, 0.15001]) {
    expect(!!cutPack({ x: 0, y: 0 }, { x: PACK_WIDTH * ratio, y: 0 })).toBe(ratio >= 0.15);
  }
});
test("延長部分だけが交わる、または外周に重なる → 切らない", () => {
  expect(cutPack({ x: 1, y: 0 }, { x: 2, y: 0 })).toBeNull();
  expect(cutPack({ x: 0, y: PACK_HEIGHT / 2 }, { x: 1, y: PACK_HEIGHT / 2 })).toBeNull();
});

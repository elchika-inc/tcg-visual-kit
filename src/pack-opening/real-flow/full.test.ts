import { expect, test } from "bun:test";
import { departing } from "../real-case/motion";
import { departure, fit, flip, next, orders, packed, slot, thickness, width } from "./motion";

test("枚数を選ぶ → 手前から決まった順で最後は UR", () => {
  expect(orders[5]).toEqual(["sr", "n", "r", "sr", "ur"]);
  expect(orders[11]).toEqual(["n", "n", "r", "n", "n", "r", "n", "sr", "r", "sr", "ur"]);
});
test("11 枚を 9 回、10 回めくる → 次の操作は順にめくり、ケース", () => {
  expect(next({ phase: "browsing", seen: 9 }, "tap", 11).phase).toBe("flipping");
  expect(next({ phase: "browsing", seen: 10 }, "tap", 11).phase).toBe("casing");
});
test("5 枚から 4 枚が飛ぶ → Case の変化と一致する", () => {
  for (let i = 0; i < 4; i++)
    for (const p of [0, 0.5, 1]) expect(departure(i, p, 5)).toEqual(departing(i, p));
});
test("11 枚から 10 枚が飛ぶ → 左右に 5 枚ずつ高さを変えて分かれ、終盤には消える", () => {
  const cards = Array.from({ length: 10 }, (_, i) => departure(i, 0.5, 11));
  for (const sign of [-1, 1]) {
    const side = cards.filter((c) => Math.sign(c.x) === sign);
    expect(side).toHaveLength(5);
    expect(new Set(side.map((c) => c.y)).size).toBe(5);
    expect(new Set(side.map((c) => c.x)).size).toBe(5);
  }
  for (let i = 0; i < 10; i++)
    for (const p of [0.88, 0.94, 1]) expect(departure(i, p, 11).visible).toBe(false);
});
test("1 枚だけ → 飛ぶカードは見えない", () => {
  expect(departure(0, 0, 1).visible).toBe(false);
});
test("束を切り替える → 板は厚み以上離れ、平面は右上にずれる", () => {
  for (let i = 0; i < 10; i++) {
    expect(slot(i, "block").z - slot(i + 1, "block").z).toBeGreaterThanOrEqual(thickness);
    const layer = slot(i, "layers");
    expect(layer.x).toBe(width * 0.012 * i);
    expect(layer.y).toBe(width * 0.012 * i);
    expect(layer.z).toBe(0.01 - i * 0.005);
  }
});
test("縦長の画面で 11 枚が往復する → 全カードが傾きの余白を含めて収まる", () => {
  const room = 2 * 3.66 * Math.tan(Math.PI / 12) * 0.72;
  for (let t = 0; t <= 100; t++) {
    const { size, shift } = fit(room, flip(0, t / 100, 11, false, "block").shadow);
    for (let i = 0; i < 11; i++) {
      const at = flip(i, t / 100, 11, false, "block");
      expect(Math.abs(shift + size * at.x) + 0.61 * width * size * at.scale).toBeLessThanOrEqual(
        room / 2,
      );
    }
  }
});

test("開いた袋に束を置く → 一番手前の表と最後尾の裏が袋の内側に収まる", () => {
  for (const [count, stack] of [
    [11, "block"],
    [11, "layers"],
    [5, "block"],
  ] as const) {
    const { offset, clearance } = packed(count, stack);
    expect(slot(0, stack).z + offset).toBeLessThan(clearance);
    expect(slot(count - 1, stack).z + offset - (stack === "block" ? thickness : 0)).toBeGreaterThan(
      -clearance,
    );
  }
});

test("板を左へめくる往路 → 左端の裏も次の表より手前にある", () => {
  for (let i = 0; i <= 45; i++) {
    const p = i / 100;
    const at = flip(0, p, 11, false, "block");
    const leftBack =
      at.z - at.scale * ((width / 2) * Math.abs(Math.sin(at.yaw)) + thickness * Math.cos(at.yaw));
    expect(leftBack).toBeGreaterThan(flip(1, p, 11, false, "block").z);
  }
});

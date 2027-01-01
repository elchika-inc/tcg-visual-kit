import { expect, test } from "bun:test";
import { foilNormals, size } from "./normals";
import { columns, depth, height, minimum, ripple, vertex } from "./shape";

const state = { air: 1, u: 0.5, v: 0.5, press: 0 };
test("閉じた袋 → 中央が最大で左右端とシールは最小、裏は表の逆符号", () => {
  const max = depth(0.5, 0.5, state);
  expect(max).toBeGreaterThan(0.1);
  for (let i = 0; i <= columns; i++) {
    for (let j = 0; j <= 44; j++) {
      const { u, v, z } = vertex(i, j, false, 1, state);
      expect(z).toBeLessThanOrEqual(max);
      if (!u || u === 1 || v <= 0.07 || j === 44) expect(z).toBe(minimum);
      expect(vertex(i, j, false, -1, state).z).toBe(-z);
    }
    for (let j = 0; j <= 8; j++) expect(vertex(i, j, true, 1, state).z).toBe(minimum);
  }
  expect(depth(0.5, 0.5, { ...state, air: 0.2 })).toBeLessThan(max);
});
test("押す → 接点だけ薄く周囲が盛り上がり、強さゼロで戻る", () => {
  const pressed = { ...state, u: 0.3, press: 1 };
  expect(depth(0.3, 0.5, pressed)).toBeLessThan(depth(0.3, 0.5, state));
  expect(depth(0.5, 0.5, pressed)).toBeGreaterThan(depth(0.5, 0.5, state));
  expect(depth(0.3, 0.5, { ...pressed, press: 0 })).toBe(depth(0.3, 0.5, state));
  for (let i = 0; i <= 100; i++)
    expect(depth(i / 100, 0.5, pressed)).toBeGreaterThanOrEqual(minimum);
});
test("上下端 → 奇数の列だけ内側へ動き、隣の行とUVは動かない", () => {
  for (let i = 0; i <= columns; i++) {
    for (const [band, row, sign] of [
      [false, 0, 1],
      [true, 8, -1],
    ] as const) {
      const p = vertex(i, row, band, 1, state);
      expect(p.v).toBe(band ? 1 : 0);
      expect(p.y).toBeCloseTo(sign * height * (-0.5 + (i % 2) * 0.013), 8);
      const q = vertex(i, row + sign, band, 1, state);
      expect(q.y).toBe(height * (q.v - 0.5));
    }
  }
});
test("切り取り線 → 両端の揺れはゼロで帯と本体の全頂点が一致する", () => {
  expect(ripple(0)).toBe(0);
  expect(ripple(1)).toBe(0);
  expect(ripple(0.5)).not.toBe(0);
  for (let i = 0; i <= columns; i++)
    expect(vertex(i, 44, false, 1, state)).toEqual(vertex(i, 0, true, 1, state));
});
test("銀の法線を繰り返す → 横と縦の継ぎ目の平均差が内部と同程度になる", () => {
  const data = foilNormals();
  for (const vertical of [true, false]) {
    const pixel = (x: number, y: number, k: number) =>
      data[4 * (vertical ? x * size + y : y * size + x) + k] ?? 0;
    let seam = 0,
      inside = 0;
    for (let y = 0; y < size; y++) {
      for (let k = 0; k < 3; k++) {
        seam += Math.abs(pixel(0, y, k) - pixel(size - 1, y, k));
        for (let x = 1; x < size; x++) inside += Math.abs(pixel(x, y, k) - pixel(x - 1, y, k));
      }
    }
    expect(inside).toBeGreaterThan(size * size);
    const ratio = (seam * (size - 1)) / inside;
    expect(ratio).toBeGreaterThan(0.5);
    expect(ratio).toBeLessThan(1.5);
  }
});

import { expect, test } from "bun:test";
import { BoxGeometry, Euler, Vector3 } from "three";
import { diceAt, edge, faceOrder, rolls } from "./dice";

test("順に振る → 左右の目と札が決まった順になる", () => {
  expect(rolls.map((r) => [...r.faces, diceAt(r, 1.2, false)?.label])).toEqual([
    [3, 5, "先攻: 相手"],
    [6, 2, "先攻: あなた"],
    [1, 4, "先攻: 相手"],
    [5, 5, "もう一度"],
  ]);
});

test("開始前・終了以降・不正な時刻 → 何も出ない", () => {
  for (const reduced of [false, true]) {
    for (const age of [-1, NaN, reduced ? 1 : 2.5, Infinity])
      expect(diceAt(rolls[0], age, reduced)).toBeUndefined();
  }
});

test("転がってから消えるまで → 前進と減光が一方向で、全頂点が卓より上にある", () => {
  const cube = new BoxGeometry(edge, edge, edge);
  for (const result of rolls) {
    let offset = Infinity;
    let opacity = 1;
    for (let i = 0; i < 250; i++) {
      const age = i / 100;
      const frame = diceAt(result, age, false);
      if (!frame) throw new Error("表示区間に姿勢がない");
      expect(diceAt(result, age, false)).toEqual(frame);
      expect(frame.opacity).toBeGreaterThan(0);
      expect(frame.opacity).toBeLessThanOrEqual(opacity);
      opacity = frame.opacity;
      expect(frame.label).toBe(age >= 1.2 && age < 2.2 ? result.label : undefined);
      for (const p of frame.poses) {
        expect(p.offset).toBeLessThanOrEqual(offset);
        const rotation = new Euler(p.pitch, 0, p.roll);
        checkVertices(cube, rotation, p.y);
      }
      offset = frame.poses[0].offset;
    }
    expect(offset).toBe(0);
    expect(opacity).toBeLessThan(0.04);
  }
  cube.dispose();
});

test("停止中と動きを減らす設定 → 姿勢と札が変わらない", () => {
  for (const result of rolls) {
    const stopped = diceAt(result, 1.2, false);
    expect(diceAt(result, 2.199, false)).toEqual(stopped);
    expect(diceAt(result, 0, true)).toEqual(stopped);
    expect(diceAt(result, 0.999, true)).toEqual(stopped);
  }
});

test("停止したとき → 左右とも指定した面が真上を向く", () => {
  const cube = new BoxGeometry(edge, edge, edge);
  for (const result of rolls) {
    const frame = diceAt(result, 1.2, false);
    if (!frame) throw new Error("停止時に姿勢がない");
    for (const index of [0, 1] as const) {
      const p = frame.poses[index];
      const face = faceOrder.indexOf(result.faces[index]);
      const up = new Vector3().fromBufferAttribute(cube.getAttribute("normal"), face * 4);
      expect(up.applyEuler(new Euler(p.pitch, 0, p.roll)).y).toBeCloseTo(1, 8);
    }
  }
  cube.dispose();
});

function checkVertices(cube: BoxGeometry, rotation: Euler, height: number) {
  const position = cube.getAttribute("position");
  for (let j = 0; j < position.count; j++) {
    const v = new Vector3().fromBufferAttribute(position, j).applyEuler(rotation);
    expect(v.y + height).toBeGreaterThan(0);
  }
}

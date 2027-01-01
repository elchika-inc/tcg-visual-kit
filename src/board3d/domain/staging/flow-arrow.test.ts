import { expect, test } from "bun:test";
import {
  arrowHead,
  bandWidth,
  type Corners,
  extend,
  flowArrow,
  flowPath,
  flowTiming,
  lightAt,
  pulse,
  spring,
} from "./flow-arrow";

const from = { x: 0, y: 0 };
const to = { x: 120, y: -120 };
function square(x: number, y: number): Corners {
  return [
    [x - 20, y + 20],
    [x - 20, y - 20],
    [x + 20, y + 20],
    [x + 20, y - 20],
  ];
}

for (const [name, x, y] of [
  ["縦", 0, -1],
  ["横", 1, 0],
  ["斜め", 1, 1],
] as const) {
  test(`${name}並び → 始点は出どころの中心、終点は縁から6px手前`, () => {
    const goal = { x: x * 120, y: y * 120 };
    const path = flowPath(from, goal, square(goal.x, goal.y));
    expect(path?.v0.x).toBeCloseTo(from.x);
    expect(path?.v0.y).toBeCloseTo(from.y);
    expect(Math.hypot((path?.v3.x ?? 0) - 100 * x, (path?.v3.y ?? 0) - 100 * y)).toBeCloseTo(6);
    if (!x) expect(path?.v1.x).toBeGreaterThan(0);
  });
}
test("四隅なし → 中心を使い、10px未満は描かない", () => {
  expect(flowPath(from, to)?.v0.toArray()).toEqual([0, 0]);
  expect(flowPath(from, to)?.v3.toArray()).toEqual([120, -120]);
  expect(flowPath(from, { x: 9, y: 0 })).toBeUndefined();
  expect(flowPath(from, { x: 10, y: 0 })).toBeDefined();
  expect(flowPath(from, { x: 35, y: 0 }, square(35, 0))).toBeUndefined();
});

test("ばねに負の時刻・NaN・0・正の時刻 → 0から1へ単調に近づき行き過ぎない", () => {
  for (const t of [-1, Number.NaN, 0]) expect(spring(t, 30)).toBe(0);
  let prev = 0;
  for (let i = 1; i <= 100; i++) {
    const value = spring(i / 100, 30);
    expect(value).toBeGreaterThanOrEqual(prev);
    expect(value).toBeLessThanOrEqual(1);
    prev = value;
  }
  expect(prev).toBeCloseTo(1, 8);
});

function example() {
  const path = flowPath(from, to);
  if (!path) throw Error("通り道がない");
  return path;
}
for (const leading of [true, false]) {
  test(`${leading ? "線が先" : "同時"}で伸びる → 全点が始点から出て到達時の先は97%以上`, () => {
    const path = example();
    const start = leading ? -0.3 : 0;
    const arrival = leading ? 0 : 0.165;
    const curve = extend(path, flowTiming(start, 0.3, leading));
    for (const v of [curve.v0, curve.v1, curve.v2, curve.v3]) expect(v).toEqual(path.v0);
    const at = flowTiming(arrival, 0.3, leading);
    expect(
      extend(path, at).v3.distanceTo(path.v0) / path.v3.distanceTo(path.v0),
    ).toBeGreaterThanOrEqual(0.97);
    expect(flowTiming(arrival - 0.01, 0.3, leading).lock).toBe(0);
    expect(flowTiming(arrival + 0.14, 0.3, leading).lock).toBeCloseTo(1);
  });
  test(`${leading ? "線が先" : "同時"}の消え際 → 帯の始点が1まで単調に進む`, () => {
    let prev = flowTiming(leading ? 0 : 0.225, 0.3, leading).tail;
    expect(prev).toBeLessThanOrEqual(0.1);
    for (let i = 1; i <= 30; i++) {
      const tail = flowTiming(i / 100, 0.3, leading).tail;
      expect(tail).toBeGreaterThanOrEqual(prev);
      prev = tail;
    }
    expect(prev).toBe(1);
  });
}

test("根もとから先へ → 帯の太さは最大の30%から100%へ増える", () => {
  const max = 11 * 1.1;
  expect(bandWidth(0, 1)).toBeCloseTo(max * 0.3);
  for (let i = 1; i <= 100; i++)
    expect(bandWidth(i / 100, 1)).toBeGreaterThan(bandWidth((i - 1) / 100, 1));
  expect(bandWidth(1, 1)).toBeCloseTo(max);
});
test("曲がる矢印 → 0.8倍手前の接線を向き、帯は1.05倍手前で終わる", () => {
  const path = example();
  const { size, angle, shaft } = arrowHead(path, 0);
  const tangent = path.getTangentAt(1 - (0.8 * size) / path.getLength());
  expect(angle).toBeCloseTo(Math.atan2(tangent.y, tangent.x), 6);
  expect(path.getLength() - shaft).toBeCloseTo(1.05 * size);
});
test("70pxより短い → 矢じりは45%まで縮む", () => {
  for (const x of [15, 35, 69]) {
    const path = flowPath(from, { x, y: 0 });
    if (!path) throw Error("通り道がない");
    const { size } = arrowHead(path, 0);
    expect(size).toBeLessThan(34);
    expect(size).toBeGreaterThanOrEqual(34 * 0.45);
  }
});
test("狙いが決まる途中 → ふくらみは中間で最大、両端で0", () => {
  expect(pulse(0)).toBe(0);
  expect(pulse(1)).toBe(0);
  expect(pulse(0.5)).toBe(0.2);
  for (let i = 0; i <= 100; i++) expect(pulse(i / 100)).toBeLessThanOrEqual(0.2);
});
test("時刻を戻す → 曲線・光・向き・太さが同じ", () => {
  const read = (t: number) => flowArrow(example(), flowTiming(t, 0.3, true));
  const first = read(0.05);
  expect(first).toBeDefined();
  expect(read(0.15)).not.toEqual(first);
  expect(read(0.05)).toEqual(first);
});

test("帯が曲線の9割まで縮む → 始点は矢じりを含めた全長の9割で帯の終端を越える", () => {
  const arrow = flowArrow(example(), { ...flowTiming(0.19, 0.2, true), tail: 0.9 });
  if (!arrow) throw Error("矢印がない");
  expect(arrow.start).toBeCloseTo(0.9 * arrow.length);
  expect(arrow.start).toBeGreaterThan(arrow.shaft);
});

test("短い矢印で光が終点を通過 → 接線に沿って同じ距離を進む", () => {
  const curve = flowPath(from, { x: 40, y: 0 });
  if (!curve) throw Error("通り道がない");
  const length = curve.getLength();
  const { p, dir } = lightAt(curve, length + 12);
  expect(p.distanceTo(curve.v3)).toBeCloseTo(12);
  expect(p.sub(curve.v3).dot(dir)).toBeCloseTo(12);
});

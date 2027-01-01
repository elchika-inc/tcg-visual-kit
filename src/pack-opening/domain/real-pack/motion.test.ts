import { expect, test } from "bun:test";
import { opening } from "../../application/real-pack/opening";
import { NOOP_SOUND } from "../../application/sound/sound-port";
import { advance, breathe, destination, initial, peek, pinch } from "./motion";
import { columns, cut, depth, height, vertex } from "./shape";
import { chain, falling } from "./strip";

const closed = initial();
const open = { ...closed, tear: 1, gape: 1 };

test("追加の変形がゼロ → F1a の本体、切り取り線、帯、厚みが一致する", () => {
  for (const [column, row, band, x, y, z] of [
    [21, 22, false, 0, -0.09315, 0.10600000000000001],
    [7, 13, false, -0.33333333333333337, -0.3864068181818182, 0.08979063134508045],
    [17, 44, false, -0.09523809523809523, 0.6193337921957786, 0.001],
    [15, 8, true, -0.14285714285714285, 0.7889400000000001, 0.001],
  ] as const) {
    const point = vertex(column, row, band, 1, closed);
    expect(point.x).toBeCloseTo(x, 12);
    expect(point.y).toBeCloseTo(y, 12);
    expect(point.z).toBeCloseTo(z, 12);
  }
  expect(depth(0.35, 0.36, closed)).toBeCloseTo(0.10299660195042688, 12);
});
test("張りを増やす → つまんだ側にしわが寄り、遠方の変化は小さい", () => {
  for (const direction of [1, -1]) {
    const delta = (i: number, j: number, tension: number) =>
      Math.abs(
        vertex(i, j, false, 1, { ...closed, direction, tension }).z -
          vertex(i, j, false, 1, closed).z,
      );
    const start = direction === 1 ? 0 : columns;
    expect(delta(start, 44, 0)).toBe(0);
    expect(delta(start, 44, 1)).toBeGreaterThan(0.03);
    expect(delta(columns - start, 0, 1)).toBeLessThan(0.004);
  }
});
test("口を開く → 上の表裏が離れ、下と左右端は動かない", () => {
  for (const side of [1, -1] as const) {
    const p = vertex(21, 44, false, side, closed),
      q = vertex(21, 44, false, side, open);
    expect((q.z - p.z) * side).toBeGreaterThan(0.1);
    expect((p.y - q.y) * side).toBeGreaterThan(0);
    for (const [i, j] of [
      [0, 44],
      [42, 44],
      [21, 12],
    ] as const)
      expect(vertex(i, j, false, side, open)).toEqual(vertex(i, j, false, side, closed));
  }
  expect(depth(0.5, cut, { ...open, extract: 0.5 })).toBeGreaterThan(depth(0.5, cut, open));
});
test("半分だけ切る → 切れた側だけ開く", () => {
  for (const direction of [1, -1]) {
    const s = { ...open, direction, tear: 0.5, gape: 0.21 };
    const first = direction === 1 ? 0.25 : 0.75;
    expect(depth(first, cut, s)).toBeGreaterThan(depth(first, cut, closed));
    expect(depth(1 - first, cut, s)).toBe(depth(1 - first, cut, closed));
  }
});
test("張りと進みが境界を越える → 切れ、空気が抜け、後戻りせずに外れる", () => {
  expect(pinch(27).phase).toBe("pinching");
  expect(pinch(28)).toEqual({ phase: "tearing", tear: 0.05, tension: 0 });
  expect(advance(0.7, 0.2)).toBe(0.7);
  expect(advance(0, 0.939)).toBe(0.939);
  expect(advance(0, 0.94)).toBe(1);
  expect(breathe({ ...closed, tear: 0.159 }, 1).air).toBe(1);
  expect(breathe({ ...closed, tear: 0.16 }, 1).air).toBeCloseTo(0.55, 2);
  expect(depth(0.5, 0.5, { ...closed, air: 0.55 })).toBeLessThan(depth(0.5, 0.5, closed));
});
test("束を離す → 0.56 以下は戻り、超えると出きる", () => {
  expect(destination(0.56)).toBe(peek);
  expect(destination(0.561)).toBe(1);
});
test("帯を半分切る → 未切断部を固定し、等間隔の節が先端から順に離れる", () => {
  for (const direction of [1, -1]) {
    const links = chain({ ...closed, tear: 0.5, direction }, 0.38, 0.5, 0.21);
    expect(links).toHaveLength(43);
    if (direction === -1) links.reverse();
    let distance = Infinity;
    for (const [i, { point }] of links.entries()) {
      const gap = point.distanceTo(
        point.clone().set(direction * (i / columns - 0.5), height * (cut - 0.5), 0),
      );
      if (i >= 21) expect(gap).toBeCloseTo(0, 10);
      else expect(gap).toBeLessThan(distance);
      distance = gap;
      const next = links[i + 1];
      if (next) expect(next.point.distanceTo(point)).toBeCloseTo(1 / columns, 10);
    }
    const mean = (t: number) =>
      falling(links, direction, t).reduce((sum, j) => sum + j.point.y, 0) / links.length;
    expect(mean(2)).toBeLessThan(mean(1));
  }
});
test("開いた直後に上へ116px引く → 離す前に出きり、効果音が順番に鳴る", () => {
  const s = initial(),
    sounds: string[] = [];
  const action = opening(s, {
    ...NOOP_SOUND,
    play: (name) => sounds.push(name),
    ripStart: () => sounds.push("開始"),
    ripStop: () => sounds.push("停止"),
    ripUpdate: (speed) => expect(speed).toBeGreaterThan(0),
  });
  action.down({ x: -0.45, y: 0.7 });
  action.move({ x: -0.35, y: 0.7 }, 400, 100);
  action.move({ x: 0.48, y: 0.7 }, 400, 200);
  action.release(true);
  expect(s.phase).toBe("open");
  action.down({ x: 0, y: 0.5 });
  action.move({ x: 0, y: 0.79 }, 400, 300);
  action.tick(0.61, 910, false, 400);
  expect(s.phase).toBe("out");
  expect(sounds).toEqual(["pop", "開始", "停止", "whoosh", "flip"]);
});

test("端から端へ一度に動く → ポインタの中間イベントがなくても外れる", () => {
  const s = initial();
  const action = opening(s, NOOP_SOUND);
  action.down({ x: 0.45, y: 0.7 });
  action.move({ x: -0.46, y: 0.7 }, 400, 100);
  action.release(true);
  expect(s.phase).toBe("open");
  expect(s.tear).toBe(1);
});

test("帯を飛ばして再開封する → 最初のフレームから帯が元の形に戻る", () => {
  const s = initial();
  const action = opening(s, NOOP_SOUND);
  const first = action.tick(1 / 60, 0, false, 400).band.position(0, 8, 1);
  action.step();
  action.tick(1.2, 1200, false, 400);
  action.tick(0.5, 1700, false, 400);
  action.step();
  action.tick(0.7, 2400, false, 400);
  action.step();
  const again = action.tick(1 / 60, 2417, false, 400);
  expect(s.phase).toBe("sealed");
  expect(again.band.position(0, 8, 1)).toEqual(first);
});
test("自動引き出しの途中で動きを減らす設定を解除する → 束が逆行しない", () => {
  const s = initial();
  const action = opening(s, NOOP_SOUND);
  action.step();
  action.tick(0.25, 250, true, 400);
  action.step();
  action.tick(0.09, 340, true, 400);
  const before = s.extract;
  action.tick(0.01, 350, false, 400);
  expect(s.extract).toBeGreaterThan(before);
});

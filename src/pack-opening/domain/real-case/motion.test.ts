import { expect, test } from "bun:test";
import { Box2, Vector2 } from "three";
import { departing, frame, pose, snaps, tilt } from "./motion";

test("進みが 0 から 1 → 奥の小さい横向きから単調に正面へ来る", () => {
  let prev = pose(0, false, false);
  expect(prev.y).toBe(-0.18);
  expect(prev.z).toBe(-2.4);
  expect(prev.yaw).toBeCloseTo((-79 * Math.PI) / 180);
  expect(prev.scale).toBe(0.76);
  for (let i = 1; i <= 100; i++) {
    const now = pose(i / 100, false, false);
    for (const k of ["y", "z", "yaw", "scale"] as const) expect(now[k]).toBeGreaterThan(prev[k]);
    prev = now;
  }
  for (const k of ["y", "z", "yaw"] as const) expect(prev[k]).toBeCloseTo(0);
  expect(prev.scale).toBe(1.04);
  expect(pose(1, true, false).scale).toBe(0.98);
});

test("進みが 0.55 以上 → カードは枠と一緒に回り、0.92 から中の深さにある", () => {
  let previous = pose(0.35, false, false).card.depth;
  for (const p of [0.55, 0.71, 0.81, 0.92, 0.98, 1]) {
    const { card, y, z, yaw, scale } = pose(p, false, false);
    expect(card.yaw).toBe(yaw);
    expect(card.scale).toBe(scale);
    expect((card.y - y) / scale).toBeCloseTo(-0.255);
    expect(card.x * Math.cos(yaw) - (card.z - z) * Math.sin(yaw)).toBeCloseTo(0);
    const depth = (card.x * Math.sin(yaw) + (card.z - z) * Math.cos(yaw)) / scale;
    if (p >= 0.92) expect(depth).toBeCloseTo(0.028);
    else expect(depth).toBeLessThan(previous);
    previous = depth;
  }
});

test("残りの4枚 → 前半は左、後半は右へ遠ざかり、暗く縮んで 0.88 で消える", () => {
  for (let i = 0; i < 4; i++) {
    const start = departing(i, 0),
      mid = departing(i, 0.44),
      end = departing(i, 0.88);
    const direction = i < 2 ? -1 : 1;
    expect(mid.x * direction).toBeGreaterThan(start.x * direction);
    expect(end.x * direction).toBeGreaterThan(mid.x * direction);
    for (const key of ["z", "scale", "brightness"] as const) {
      expect(mid[key]).toBeLessThan(start[key]);
      expect(end[key]).toBeLessThan(mid[key]);
    }
    expect(end.scale).toBeCloseTo(0.58);
    expect(end.brightness).toBeCloseTo(0.45);
    expect(departing(i, 0.879).visible).toBe(true);
    expect(end.visible).toBe(false);
    expect(departing(i, 1).visible).toBe(false);
  }
});
test("進みが 0.81 を下から越える → 越えるたびに一度だけはまる", () => {
  expect(snaps(0, 0.81)).toBe(false);
  expect(snaps(0.81, 0.82)).toBe(true);
  expect(snaps(0.82, 0.93)).toBe(false);
  expect(snaps(0.93, 0.2)).toBe(false);
  expect(snaps(0.2, 1)).toBe(true);
});
test("外枠の輪郭と穴 → 指定寸法で穴の全周が輪郭内に収まる", () => {
  const shape = frame();
  const size = (points: Vector2[]) => new Box2().setFromPoints(points).getSize(new Vector2());
  const outer = size(shape.getPoints());
  expect(outer.x).toBeCloseTo(2.44);
  expect(outer.y).toBeCloseTo(3.68);
  expect(shape.holes).toHaveLength(1);
  const points = shape.holes.flatMap((path) => path.getPoints());
  const hole = size(points);
  expect(hole.x).toBeCloseTo(2.18);
  expect(hole.y).toBeCloseTo(3.42);
  for (const { x, y } of points)
    expect(
      Math.hypot(Math.max(0, Math.abs(x) - 1.06), Math.max(0, Math.abs(y) - 1.68)),
    ).toBeLessThan(0.16);
});
test("上下左右へ大きくドラッグ → 上下は ±0.6、左右は ±0.78 で止まる", () => {
  expect(tilt(2, -2)).toEqual({ x: 0.6, y: -0.78 });
  expect(tilt(-1, 1)).toEqual({ x: -0.6, y: 0.78 });
  expect(tilt(0.2, -0.1)).toEqual({ x: 0.2, y: -0.1 });
});
test("動きを減らす → 途中も回らず定位置にある", () => {
  for (const narrow of [true, false])
    for (const p of [0, 0.3, 0.6, 1]) expect(pose(p, narrow, true)).toEqual(pose(1, narrow, false));
});

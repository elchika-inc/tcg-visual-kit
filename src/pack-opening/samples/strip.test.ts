import { expect, test } from "bun:test";
import { PACK_HEIGHT, PACK_WIDTH } from "../presentations/foil3d/cut-segment";
import { stripPose, stripSegment } from "./strip";

test("帯をちぎる → 上から12%で袋の幅いっぱいに横に切る", () => {
  expect(stripSegment?.cut.offset).toBeCloseTo(PACK_HEIGHT * 0.38);
  expect(stripSegment?.cut.width).toBe(PACK_WIDTH);
  expect(stripSegment?.cut.direction).toEqual({ x: 1, y: 0 });
});

test("帯を起こして飛ばす → 35度から右上へ2回転し、最後の0.2秒で消える", () => {
  const pose = (ms: number) => stripPose(ms / 800, 1.7);
  expect(pose(0)).toEqual({ x: 0, y: 0, angle: 0, opacity: 1 });
  expect(pose(200)).toEqual({ x: 0, y: 0, angle: (35 * Math.PI) / 180, opacity: 1 });
  expect(pose(600).opacity).toBe(1);
  expect(pose(800)).toEqual({
    x: 1.35,
    y: 1.7,
    angle: (35 * Math.PI) / 180 + 4 * Math.PI,
    opacity: 0,
  });
  for (let ms = 1; ms <= 800; ms++) {
    const prev = pose(ms - 1),
      next = pose(ms);
    expect(next).toEqual(pose(ms));
    expect(next.angle).toBeGreaterThan(prev.angle);
    expect(next.x).toBeGreaterThanOrEqual(prev.x);
    expect(next.y).toBeGreaterThanOrEqual(prev.y);
    expect(next.opacity).toBeLessThanOrEqual(prev.opacity);
  }
});

test("帯の時刻が範囲外 → 始点か終点の姿勢になる", () => {
  for (const t of [NaN, -Infinity, -1, 2, Infinity])
    expect(stripPose(t, 1.7)).toEqual(stripPose(t > 1 ? 1 : 0, 1.7));
});

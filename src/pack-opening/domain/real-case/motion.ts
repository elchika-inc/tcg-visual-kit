import { MathUtils, Path, Shape } from "three";

function contour(path: Path, inset: number, r: number) {
  const x = (2.44 - inset) / 2 - r,
    y = (3.68 - inset) / 2 - r,
    q = Math.PI / 2;
  path.absarc(x, y, r, 0, q, false);
  path.absarc(-x, y, r, q, 2 * q, false);
  path.absarc(-x, -y, r, 2 * q, 3 * q, false);
  path.absarc(x, -y, r, 3 * q, 4 * q, false);
  path.closePath();
}
export function frame(inner = false) {
  const shape = new Shape();
  contour(shape, inner ? 0.24 : 0, inner ? 0.1 : 0.16);
  const hole = new Path();
  contour(hole, inner ? 0.34 : 0.26, inner ? 0.07 : 0.09);
  shape.holes.push(hole);
  return shape;
}

export function pose(progress: number, narrow: boolean, reduced: boolean) {
  const p = reduced ? 1 : progress;
  const scale = MathUtils.lerp(0.76, narrow ? 0.98 : 1.04, p);
  const yaw = MathUtils.degToRad(-79) * (1 - p);
  const y = -0.18 * (1 - p),
    z = -2.4 * (1 - p);
  const join = MathUtils.smoothstep(p, 0, 0.55);
  const depth = 0.028 + 0.48 * (1 - MathUtils.smoothstep(p, 0.35, 0.92));
  // カードの中心をケースの座標から舞台へ移し、初期位置から合流させる。
  return {
    y,
    z,
    yaw,
    p,
    scale,
    card: {
      x: join * Math.sin(yaw) * depth * scale,
      y: join * (y - 0.255 * scale),
      z: MathUtils.lerp(0.16, z + Math.cos(yaw) * depth * scale, join),
      yaw: yaw * join,
      scale: MathUtils.lerp(1, scale, join),
      depth,
    },
  };
}

export function departing(index: number, p: number) {
  const side = index < 2 ? -1 : 1;
  const offset = 1 + (index % 2);
  const t = Math.min(1, p / 0.88);
  return {
    x: side * (offset * 0.115 + (2.35 + offset * 0.6) * t),
    y: offset * 0.055 + (index % 2 ? 1 : -1) * t * 0.84,
    z: -index * 0.04 - 3.6 * t,
    scale: 1 - 0.42 * t,
    brightness: 1 - 0.55 * t,
    visible: p < 0.88,
  };
}
export function hasSnapped(p: number) {
  return p > 0.81;
}
export function snaps(previous: number, next: number) {
  return !hasSnapped(previous) && hasSnapped(next);
}
export function tilt(x: number, y: number) {
  return { x: MathUtils.clamp(x, -0.6, 0.6), y: MathUtils.clamp(y, -0.78, 0.78) };
}

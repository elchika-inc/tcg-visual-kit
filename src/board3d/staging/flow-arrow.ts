import { CubicBezierCurve, Vector2 } from "three";
import { lineLead, type Point } from "./overlay";

export type Corners = [number, number][];
const vector = ({ x, y }: Point) => new Vector2(x, y);
const clamp = (x: number) => Math.max(0, Math.min(1, x));

export function perimeter(corners?: Corners) {
  if (corners?.length !== 4) return [];
  // projectedCorners は左列、右列の順に返す。
  const [a, b, c, d] = corners.map(([x, y]) => new Vector2(x, y));
  if (!a || !b || !c || !d) return [];
  return [
    [a, b, c],
    [b, d, a],
    [d, c, b],
    [c, a, d],
  ] as const;
}

function targetEdge(center: Vector2, direction: Vector2, corners?: Corners) {
  for (const [p, next] of perimeter(corners)) {
    const side = next.clone().sub(p);
    const det = direction.cross(side);
    if (!det) continue;
    const offset = p.clone().sub(center);
    const distance = offset.cross(side) / det;
    const fraction = offset.cross(direction) / det;
    if (distance >= 0 && fraction >= -1e-8 && fraction <= 1 + 1e-8)
      return center.addScaledVector(direction, distance + 6);
  }
  return center;
}

export function flowPath(from: Point, to: Point, target?: Corners) {
  const start = vector(from);
  const direction = vector(to).sub(start).normalize();
  const end = targetEdge(vector(to), direction.clone().negate(), target);
  const length = end.clone().sub(start).dot(direction);
  if (length < 10) return;
  // 縦並びほど横へ逃がし、直線に戻る浅い弧を残す。
  const launch = direction
    .clone()
    .multiplyScalar(0.8)
    .add(new Vector2(-0.18 * direction.y, direction.y > 0 ? 0.2 : -0.2))
    .normalize();
  return new CubicBezierCurve(
    start,
    start.clone().addScaledVector(launch, 0.34 * length),
    end.clone().addScaledVector(direction, -0.34 * length),
    end,
  );
}

export function spring(seconds: number, omega: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return 0;
  const x = seconds * omega;
  return 1 - Math.exp(-x) * (1 + x);
}

export function flowTiming(age: number, duration: number, leading: boolean) {
  const arrival = leading ? lineLead : duration * 0.55;
  const elapsed = leading ? age + lineLead : age;
  const after = Math.max(0, elapsed - arrival);
  const lock = clamp(after / 0.14);
  const shrink = clamp(leading ? age / duration : (age / duration - 0.75) * 4);
  const rate = Math.max(30, 6 / arrival);
  return {
    lock,
    tail: 0.1 + 0.9 * shrink ** 2.3,
    controls: spring(elapsed, 60),
    tip: spring(elapsed, rate + (40 - rate) * lock),
    light: 120 * (0.7 * elapsed + 0.7 * after),
  };
}

export function extend(path: CubicBezierCurve, time: ReturnType<typeof flowTiming>) {
  const { v0, v1, v2, v3 } = path;
  const { tip, controls } = time;
  // 先が追いつくまでは制御点が先を追い越して折り返さないようにする。
  return new CubicBezierCurve(
    v0,
    v0.clone().lerp(v1, Math.min(controls, tip * 1.5)),
    v0.clone().lerp(v2, Math.min(controls, tip * 1.2)),
    v0.clone().lerp(v3, tip),
  );
}

export function bandWidth(c: number, lock: number) {
  return 11 * (0.86 + 0.24 * lock) * (0.3 + 0.7 * c ** 0.8);
}

export function pulse(lock: number) {
  return 0.8 * lock * (1 - lock);
}

export function arrowHead(curve: CubicBezierCurve, lock: number) {
  const length = curve.getLength();
  const size = 34 * Math.max(0.45, Math.min(1, length / 70)) * (1 + 0.1 * lock + pulse(lock));
  const tangent = curve.getTangentAt(Math.max(0, 1 - (0.8 * size) / length));
  const angle = Math.atan2(tangent.y, tangent.x);
  const shaft = Math.max(0, length - 1.05 * size);
  return { size, angle, shaft, length };
}

// 光の先が終点を越えても、帯に残る尾は同じ速さで進む。
export function lightAt(curve: CubicBezierCurve, distance: number) {
  const length = curve.getLength();
  const u = Math.min(1, distance / length);
  const dir = curve.getTangentAt(u);
  const p = curve.getPointAt(u).addScaledVector(dir, Math.max(0, distance - length));
  return { p, dir };
}

export function flowArrow(path: CubicBezierCurve, time: ReturnType<typeof flowTiming>) {
  const curve = extend(path, time);
  if (curve.getLength() < 10) return;
  const head = arrowHead(curve, time.lock);
  return { ...time, ...head, curve, start: head.length * time.tail };
}
export type FlowArrow = NonNullable<ReturnType<typeof flowArrow>>;

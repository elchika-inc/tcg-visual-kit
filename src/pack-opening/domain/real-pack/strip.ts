import { MathUtils, Vector3 } from "three";
import type { Motion } from "./motion";
import { columns, cut, height, minimum, ripple, vertex } from "./shape";

const seam = height * (cut - 0.5);
const joint = () => ({
  point: new Vector3(),
  axis: new Vector3(),
  normal: new Vector3(),
  twist: 0,
});
type Joint = ReturnType<typeof joint>;

function at(links: Joint[], i: number) {
  const link = links[i];
  if (!link) throw new RangeError("帯の範囲外");
  return link;
}

export function chain(s: Motion, pitch: number, yaw: number, curl: number) {
  const links = Array.from({ length: columns + 1 }, joint);
  const front = Math.round(s.tear * columns);
  for (let i = columns; i >= 0; i--) {
    const j = s.direction === 1 ? i : columns - i;
    const link = at(links, j);
    if (i >= front) {
      const p = vertex(j, 0, true, 1, s);
      link.point.set(p.x, p.y - height * ripple(p.u), p.z - minimum);
    } else {
      const path = (front - i) / columns;
      const rise = MathUtils.smoothstep(path, 0, 0.2);
      const a = pitch * rise - path * curl * 0.44;
      const b = yaw * (0.55 + 0.45 * rise) + path * curl * 0.26;
      link.point
        .set(-s.direction * Math.cos(a) * Math.cos(b), Math.sin(a), Math.cos(a) * Math.sin(b))
        .multiplyScalar(1 / columns)
        .add(at(links, j + s.direction).point);
      link.twist = s.direction * (0.14 + 0.22 * path);
    }
  }
  return links;
}

const spinAxis = new Vector3(0, 0, 1);
export function falling(links: Joint[], direction: number, time: number) {
  const center = new Vector3();
  for (const link of links) center.add(link.point);
  center.divideScalar(links.length);
  // 連続時間で減衰を積分し、フレーム間隔に依存しない位置を求める。
  const drag = -60 * Math.log(0.96);
  const travel = (1 - Math.exp(-drag * time)) / drag;
  const offset = new Vector3(
    direction * 4.2 * travel,
    1.4 * travel - (4.2 * (time - travel)) / drag,
    0.55 * travel,
  );
  return links.map((link) => ({
    ...link,
    point: link.point
      .clone()
      .sub(center)
      .applyAxisAngle(spinAxis, -direction * 3.8 * time)
      .add(center)
      .add(offset),
    twist: link.twist + direction * time * 2,
  }));
}

function spring() {
  let value = 0,
    velocity = 0;
  return (target: number, held: boolean, dt: number) => {
    for (let left = Math.min(dt, 0.25); left > 0; left -= 1 / 120) {
      const step = Math.min(left, 1 / 120);
      velocity += ((target - value) * (held ? 190 : 120) - velocity * (held ? 20 : 14)) * step;
      value += velocity * step;
    }
    return value;
  };
}

function targetPitch(tear: number, lift: number, held: boolean, auto: boolean) {
  if (auto) return 0.24 + 0.18 * Math.sin(tear * Math.PI);
  return held ? MathUtils.clamp(0.12 + lift, 0.04, 0.72) : 0.09;
}

export function strip() {
  const pitch = spring(),
    yaw = spring(),
    curl = spring();
  let links = Array.from({ length: columns + 1 }, joint);
  let detached: Joint[] | undefined;
  let elapsed = 0;
  function update(s: Motion, lift: number, lead: number, held: boolean, auto: boolean, dt: number) {
    if (s.tear !== 1) detached = undefined;
    if (!detached) {
      const a = targetPitch(s.tear, lift, held, auto);
      const next = chain(
        s,
        pitch(a, held, dt),
        yaw(0.34 + 0.34 * s.tear, held, dt),
        curl(MathUtils.clamp(0.34 - lead, 0.12, 0.34), held, dt),
      );
      for (const [i, link] of next.entries())
        link.twist = MathUtils.damp(at(links, i).twist, link.twist, 22, dt);
      links = next;
      if (s.tear === 1) {
        detached = links;
        elapsed = 0;
      }
    } else {
      elapsed += dt;
      links = falling(detached, s.direction, elapsed);
    }
    for (const [i, link] of links.entries()) {
      const tangent = at(links, Math.min(columns, i + 1))
        .point.clone()
        .sub(at(links, Math.max(0, i - 1)).point)
        .normalize();
      const axis = link.axis.set(0, 1, -0.08 * Math.abs(link.twist));
      axis
        .addScaledVector(tangent, -axis.dot(tangent))
        .normalize()
        .applyAxisAngle(tangent, link.twist);
      link.normal.crossVectors(tangent, axis);
    }
    return links.some((link) => link.point.y > seam - 2.6);
  }
  function position(column: number, row: number, side: number) {
    const link = at(links, column);
    const y =
      row === 0
        ? ripple(column / columns)
        : ((1 - cut) * row) / 8 - (row === 8 ? (column % 2) * 0.013 : 0);
    return link.point
      .clone()
      .addScaledVector(link.axis, height * y)
      .addScaledVector(link.normal, side * minimum);
  }
  return { update, position };
}
export type Strip = ReturnType<typeof strip>;

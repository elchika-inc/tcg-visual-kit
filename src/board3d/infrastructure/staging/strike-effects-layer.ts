import * as THREE from "three";
import { cardHeight } from "../../domain/board-layout";
import { light, orange } from "../../domain/staging/contact";
import type { Part, StrikeMode } from "../../domain/staging/effects";
import type { Action } from "../../domain/staging/events";
import { fragmentLight, trail } from "../../domain/staging/soft-light";
import {
  arrowAt,
  ashAt,
  borderPoint,
  cancelAt,
  edgeLightAt,
  emberAt,
  fragmentAt,
  fragments,
  impactAt,
  lead,
  type Point,
  tileAt,
  tileDelay,
  tiles,
} from "../../domain/staging/strike-effects";
import type { Shape } from "./soft-textures";

export type StrikeContext = {
  action?: Action;
  origin?: Point;
  approach?: number;
  discard?: Point;
  map?: THREE.Texture;
  card?: THREE.Group;
};
type Hit = StrikeContext & { point: Point; age: number; rotation: number };
type Brush = {
  glow?: (
    shape: Shape,
    opacity: number,
    color: number,
  ) => THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  labels: string[];
  camera: THREE.PerspectiveCamera;
  piece: (
    kind: "dot" | "ray" | "panel",
    opacity: number,
    color: number,
  ) => THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  ring: (radius: number, width: number, opacity: number) => void;
  report: (part: Part, age: number, labels: string[]) => void;
};
const red = 0xf03824;
const axis = new THREE.Vector3(0, 1, 0);

const vector = ({ x, z }: Point, y = 0) => new THREE.Vector3(x, y, z);
function line(
  b: Brush,
  a: THREE.Vector3,
  end: THREE.Vector3,
  width: number,
  opacity: number,
  color = orange,
  shape: Shape = "line",
) {
  const delta = end.clone().sub(a);
  const length = delta.length();
  if (!length) return;
  delta.normalize();
  const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(b.camera.quaternion);
  const widthAxis = normal.cross(delta).normalize();
  const basis = new THREE.Matrix4().makeBasis(
    delta,
    widthAxis,
    new THREE.Vector3().crossVectors(delta, widthAxis),
  );
  if (b.glow) {
    const mesh = b.glow(shape, opacity, color);
    mesh.position.lerpVectors(a, end, 0.5);
    mesh.quaternion.setFromRotationMatrix(basis);
    mesh.scale.set(length, width * 9, 1);
    return;
  }
  for (const wide of [true, false]) {
    const mesh = b.piece("ray", wide ? opacity * 0.28 : opacity, wide ? color : light);
    mesh.position.lerpVectors(a, end, 0.5);
    mesh.quaternion.setFromRotationMatrix(basis);
    mesh.scale.set(length, width * (wide ? 4 : 1), 1);
  }
}
function dot(b: Brush, p: Point & { y: number; opacity: number }, size: number, color: number) {
  const mesh = b.piece("dot", p.opacity, color);
  mesh.position.set(p.x, p.y, p.z);
  mesh.quaternion.copy(b.camera.quaternion);
  mesh.scale.setScalar(size);
}

// 四角形の頂点を周順に入力。三角形では最後の辺を長さゼロにする。
function panel(
  b: Brush,
  vertices: THREE.Vector3[],
  opacity: number,
  color: number,
  map?: THREE.Texture,
) {
  const mesh = b.piece("panel", opacity, color);
  const mat = mesh.material;
  if (!!mat.map !== !!map) mat.needsUpdate = true;
  mat.map = map ?? null;
  mat.side = THREE.DoubleSide;
  mat.blending = map || color === 0x14121f ? THREE.NormalBlending : THREE.AdditiveBlending;
  mat.forceSinglePass = true;
  mesh.frustumCulled = false;
  const pos = mesh.geometry.getAttribute("position");
  for (const [i, index] of [0, 1, 3, 2].entries()) {
    const v = vertices[i] ?? vertices[0];
    if (v) pos.setXYZ(index, v.x, v.y, v.z);
  }
  pos.needsUpdate = true;
  return mesh;
}
function sparks(b: Brush, age: number, angle?: number) {
  b.report("散る火花", age, b.labels);
  for (let i = 0; i < (angle === undefined ? 14 : 18); i++) {
    const p = emberAt(i, age, angle);
    if (!p) continue;
    dot(b, p, 0.13, light);
    dot(b, { ...p, opacity: p.opacity * 0.42 }, 0.28, angle === undefined ? red : orange);
  }
}

// 卓に寝かせた光。長さ方向の座標を尾から先端へ振る。
function flat(
  b: Brush,
  shape: Shape,
  center: THREE.Vector3,
  angle: number,
  length: number,
  width: number,
  opacity: number,
) {
  const mesh = b.glow?.(shape, opacity, orange);
  if (!mesh) return;
  mesh.rotation.set(-Math.PI / 2, 0, -angle);
  mesh.position.copy(center);
  mesh.scale.set(length, width, 1);
}

function waveOpacity(b: Brush, s: number, tail: number, neck: number) {
  return b.glow ? (0.55 * (s - tail)) / (neck - tail) : 1;
}
function arrowBody(
  b: Brush,
  at: (s: number, w: number) => THREE.Vector3,
  angle: number,
  tail: number,
  neck: number,
  tip: number,
  tailRatio: number,
) {
  if (b.glow) {
    flat(b, "shaft", at((tail + neck) / 2, 0), angle, neck - tail, 0.272, 0.92);
    flat(
      b,
      neck > tail ? "joined" : "head",
      at((neck + tip) / 2, 0),
      angle,
      tip - neck,
      0.4352,
      0.92,
    );
  } else
    for (const [factor, opacity, color] of [
      [1.6, 0.22, orange],
      [1, 0.92, orange],
      [0.36, 0.92, light],
    ] as const) {
      const r = 0.085 * factor;
      const base = r * (0.45 + 0.55 * tailRatio);
      panel(b, [at(tail, -base), at(tail, base), at(neck, r), at(neck, -r)], opacity, color);
      panel(b, [at(neck, -1.6 * r), at(neck, 1.6 * r), at(tip, 0)], opacity, color);
    }
}
function arrow(hit: Hit, b: Brush) {
  const { point, origin, age } = hit;
  const direction = vector(point).sub(vector(origin ?? point));
  const distance = direction.length();
  const angle = Math.atan2(direction.z, direction.x);
  direction.normalize();
  const across = new THREE.Vector3(-direction.z, 0, direction.x);
  const at = (s: number, w: number) =>
    direction
      .clone()
      .multiplyScalar(s - distance)
      .addScaledVector(across, w)
      .setY(0.07);
  const state = arrowAt(age, hit.approach);
  if (state && distance) {
    b.report("矢の帯", age + lead, b.labels);
    const tip = distance * state.tip,
      tail = distance * state.tail;
    const v = at(tip, 0);
    b.labels.push(`矢先:${v.x + point.x}/0.15/${v.z + point.z}`, `到達:${state.tip}`);
    const neck = Math.max(tail, tip - 0.25);
    arrowBody(b, at, angle, tail, neck, tip, state.tail);
    for (let s = state.phase; s < neck; s += 0.36) {
      if (s < tail + 0.06) continue;
      const w = 0.07 * (0.45 + (0.55 * s) / distance);
      const wave = waveOpacity(b, s, tail, neck);
      for (const sign of [-1, 1]) line(b, at(s - 0.06, w * sign), at(s, 0), 0.021, wave);
    }
  }
  impact(age, b, point);
  sparks(b, age, angle);
}
function impact(age: number, b: Brush, point: Point) {
  const { flash, ring } = impactAt(age);
  if (flash) {
    b.report("閃光", age, b.labels);
    if (b.glow) {
      flat(b, "dot", new THREE.Vector3(), 0, flash.size, flash.size, flash.opacity);
      const beam = b.glow("column", flash.opacity, orange);
      beam.rotation.y = Math.atan2(b.camera.position.x - point.x, b.camera.position.z - point.z);
      beam.scale.set(flash.size * 0.25, flash.size, 1);
      beam.position.y = flash.size / 2;
    }
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const spike = (r: number, t: number) =>
        new THREE.Vector3(Math.cos(t) * r, 0.08, Math.sin(t) * r).multiplyScalar(flash.size);
      if (b.glow) {
        flat(b, "arm", spike(0.25, a), a, flash.size / 2, flash.size * 0.22, flash.opacity);
        continue;
      }
      panel(
        b,
        [spike(0, 0), spike(0.12, a - Math.PI / 8), spike(0.5, a), spike(0.12, a + Math.PI / 8)],
        flash.opacity,
        light,
      );
    }
  }
  if (ring) {
    b.report("命中の輪", age, b.labels);
    b.ring(ring.radius, 0.025, ring.opacity);
  }
}

function paint(
  b: Brush,
  corners: THREE.Vector3[],
  part: (typeof fragments)[number],
  opacity: number,
  map?: THREE.Texture,
) {
  const mesh = panel(b, corners, opacity, map ? 0xffffff : 0x14121f, map);
  mesh.renderOrder = 101;
  const uv = mesh.geometry.getAttribute("uv");
  for (const [j, index] of [0, 1, 3, 2].entries()) {
    const v = part.vertices[j] ?? part.vertices[0];
    if (v) uv.setXY(index, v.x + 0.5, 0.5 - v.z / cardHeight);
  }
  uv.needsUpdate = true;
}
function cracks(b: Brush, corners: THREE.Vector3[], age: number, opacity: number, tile?: number) {
  if (tile !== undefined && !b.glow) return;
  const fade = tile === undefined ? fragmentLight(age) : 0.6 * (1 - (age - tileDelay(tile)) / 0.09);
  if (b.glow && (fade > 0.6 || fade <= 0)) return;
  const width = age < 0.06 ? 0.024 : 0.009;
  const strength = age < 0.06 ? 1 : 0.65;
  for (const [j, start] of corners.entries()) {
    const end = corners[(j + 1) % corners.length];
    if (!end) continue;
    if (b.glow) line(b, start, end, 0.012, opacity * fade, orange, "edge");
    else line(b, start, end, width, opacity * strength);
  }
}
function ashes(b: Brush, age: number, rotation: number) {
  b.report("灰", age, b.labels);
  for (const i of tiles.keys()) {
    const ash = ashAt(i, age);
    if (ash)
      dot(
        b,
        { ...vector(ash, ash.y).applyAxisAngle(axis, rotation), opacity: ash.opacity },
        0.09,
        light,
      );
  }
}
function cards(hit: Hit, b: Brush, peel: boolean) {
  const { age, rotation, point, map } = hit;
  const dest = hit.discard
    ? vector(hit.discard).sub(vector(point)).applyAxisAngle(axis, -rotation)
    : undefined;
  const pieces = peel ? tiles : fragments;
  b.report(peel ? "タイル" : "割れ目", age, b.labels);
  if (peel) ashes(b, age, rotation);
  else if (age < 0.12) flat(b, "dot", new THREE.Vector3(), 0, 1.4, 1.4, 1 - age / 0.12);
  for (const [i, part] of pieces.entries()) {
    const p = peel ? tileAt(i, age, dest) : fragmentAt(i, age);
    if (!p?.opacity) continue;
    const center = vector(p, p.y).applyAxisAngle(axis, rotation);
    if (i === 0)
      b.labels.push(`先頭:${center.x + point.x}/${center.y + 0.08}/${center.z + point.z}`);
    const spin = new THREE.Vector3(Math.cos(i), 0, Math.sin(i));
    const corners = part.vertices.map((v) =>
      vector(v)
        .sub(vector(part))
        .multiplyScalar(p.scale)
        .applyAxisAngle(spin, p.spin)
        .applyAxisAngle(axis, rotation)
        .add(center),
    );
    paint(b, corners, part, p.opacity, map);
    cracks(b, corners, age, p.opacity, peel ? i : undefined);
  }
}
function cancel(age: number, b: Brush) {
  const state = cancelAt(age);
  if (!state) return;
  const { orb, ring, cross } = state;
  b.report("光の玉", age, b.labels);
  dot(b, { x: 0, y: 0.06, z: 0, opacity: orb.opacity }, 2 * orb.radius, red);
  if (ring) {
    b.report("縮む輪", age, b.labels);
    b.ring(ring.radius, 0.03, ring.opacity);
  }
  if (cross) {
    b.report("×印", age - 0.12, b.labels);
    for (const sign of [-1, 1]) {
      const v = new THREE.Vector3(1, 0, sign).setLength(cross.size / 2);
      line(b, v, v.clone().negate(), 0.065, cross.opacity, red);
    }
  }
  sparks(b, age);
}
function border({ age, rotation, card, point }: Hit, b: Brush) {
  const state = edgeLightAt(age);
  if (!state) return;
  b.report("歯車", age, b.labels);
  b.ring(0.9, 0.02, state.opacity);
  for (let i = 0; i < 12; i++) {
    const a = state.angle + (i * Math.PI) / 6;
    const v = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    line(b, v.clone().multiplyScalar(0.9), v, 0.048, state.opacity);
  }
  if (state.head === undefined) return;
  b.report("縁の帯", age, b.labels);
  // 「見せる」で持ち上げた札にも帯を沿わせる。歯車は卓に残す。
  card?.updateWorldMatrix(true, false);
  const edge = (turn: number) => {
    const v = borderPoint(turn);
    if (!card) return vector(v).applyAxisAngle(axis, rotation);
    return new THREE.Vector3(v.x, -v.z, 0).applyMatrix4(card.matrixWorld).sub(vector(point, 0.08));
  };
  if (b.glow) dot(b, { ...edge(state.head), opacity: 1 }, 0.25, light);
  for (let i = 0; i < 35; i++) {
    const t = state.head - i / 100;
    line(b, edge(t), edge(t - 0.01), 0.036, b.glow ? trail(i / 100) : 1 - i / 35, orange, "edge");
  }
}

export function drawStrike(mode: StrikeMode, hit: Hit, b: Brush) {
  switch (mode) {
    case "光の矢":
      return arrow(hit, b);
    case "打ち消し":
      return cancel(hit.age, b);
    case "縁を走る光":
      return border(hit, b);
    default:
      return cards(hit, b, mode === "はがれる");
  }
}

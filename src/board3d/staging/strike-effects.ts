import { cardHeight } from "../board-layout";
import { lengths, progress } from "./effects";

export type Point = { x: number; z: number };
export const lead = 0.15;
const clamp = (n: number) => Math.min(1, Math.max(0, n));

export function arrowAt(age: number, approach = lead) {
  if (progress("矢の帯", age + lead) === undefined || age < -approach - 1e-10) return;
  const p = age >= 0 ? 1 : clamp(1 + age / approach);
  return { tip: p * p, tail: clamp((age - 0.12) / 0.22), phase: ((age + lead) * 4) % 0.36 };
}

export function impactAt(age: number) {
  const flash = progress("閃光", age);
  const ring = progress("命中の輪", age);
  return {
    flash:
      flash === undefined ? undefined : { size: 0.5 + 0.7 * flash, opacity: (1 - flash) ** 1.2 },
    ring: ring === undefined ? undefined : { radius: 0.3 + 1.3 * ring, opacity: 1 - ring },
  };
}

// 最初の着地時刻から、跳ね返った後の放物線を直接求める。
function height(t: number, speed: number, gravity: number, bounce: number) {
  const landing = (2 * speed) / gravity;
  const time = t > landing ? t - landing : t;
  return Math.max(0, time * ((t > landing ? bounce : 1) * speed - (gravity * time) / 2));
}

export function emberAt(i: number, age: number, direction?: number) {
  const count = direction === undefined ? 14 : 18;
  const life = 0.26 + (0.16 * ((i * 5) % count)) / (count - 1);
  if (!(age >= 0 && age < life)) return;
  const angle =
    direction === undefined
      ? (2 * Math.PI * i) / count
      : direction + (((2 * i) / 17 - 1) * Math.PI) / 3;
  const distance = (2 + ((i * 7) % 11) * 0.28) * age;
  return {
    x: distance * Math.cos(angle),
    z: distance * Math.sin(angle),
    y: height(age, 1.8 + (i % 6) * 0.38, 25, 0.35),
    opacity: 1 - (age / life) ** 2,
  };
}

function corner(col: number, row: number): Point {
  const k = row * 4 + col;
  return {
    x: col / 3 - 0.5 + (col % 3 ? 0.084 * Math.sin(7 * k) : 0),
    z: cardHeight * (row / 4 - 0.5) + (row % 4 ? 0.08 * Math.cos(3 * k) : 0),
  };
}

export function fragment(i: number) {
  const col = Math.floor(i / 2) % 3,
    row = Math.floor(i / 6);
  const a = corner(col, row),
    b = corner(col + 1, row),
    c = corner(col + 1, row + 1),
    d = corner(col, row + 1);
  if ((row + col) % 2) return i % 2 ? [a, b, d] : [b, c, d];
  return i % 2 ? [a, b, c] : [a, c, d];
}

export function tile(i: number) {
  const x = (i % 4) / 4 - 0.5,
    z = (Math.floor(i / 4) / 6 - 0.5) * cardHeight;
  const right = x + 0.25,
    bottom = z + cardHeight / 6;
  return [
    { x, z },
    { x: right, z },
    { x: right, z: bottom },
    { x, z: bottom },
  ];
}

function section(vertices: Point[]) {
  const x = vertices.reduce((sum, v) => sum + v.x, 0) / vertices.length;
  const z = vertices.reduce((sum, v) => sum + v.z, 0) / vertices.length;
  return { x, z, vertices };
}
export const fragments = Array.from({ length: 24 }, (_, i) => section(fragment(i)));
export const tiles = Array.from({ length: 24 }, (_, i) => section(tile(i)));
const gravity = 24;
export function fragmentAt(i: number, age: number) {
  const part = fragments[i];
  if (!part || progress("破片", age) === undefined) return;
  const t = Math.max(0, age - lengths.割れ目);
  const k = 1 + (t * (0.8 + (1.2 * ((i * 7) % 24)) / 23)) / Math.hypot(part.x, part.z);
  return {
    x: part.x * k,
    z: part.z * k,
    y: height(t, 2 + (2.2 * ((i * 11) % 24)) / 23, gravity, 0.3),
    spin: t * (9 + (i % 9)),
    scale: 1,
    opacity: 1 - clamp((age - 0.3) / 0.22),
  };
}

export function tileDelay(i: number) {
  return (34 * Math.floor(i / 4) + 10 * (i % 4)) / 1000;
}
export function tileAt(i: number, age: number, destination?: Point) {
  const part = tiles[i];
  if (!part || !(age >= 0)) return;
  const p = clamp((age - tileDelay(i)) / 0.3);
  return {
    x: part.x * (1 - p) + (destination?.x ?? 0) * p,
    z: part.z * (1 - p) + (destination?.z ?? 0) * p,
    y: destination ? 1.6 * p * (1 - p) : 1.5 * p,
    spin: 0,
    scale: 1 - 0.7 * p,
    opacity: clamp((1 - p) * 5),
  };
}

export function ashAt(i: number, age: number) {
  const life = 0.4 + (0.24 * ((i * 7) % 24)) / 23;
  const part = tiles[i];
  if (!part || !(age >= 0 && age < life)) return;
  const p = age / life;
  return { x: part.x + 0.06 * Math.sin(5 * p + i), z: part.z, y: 0.8 * p, opacity: 0.55 * (1 - p) };
}

export function cancelAt(age: number) {
  if (progress("打ち消し", age) === undefined) return;
  const ring = progress("縮む輪", age);
  const cross = progress("×印", age - 0.12);
  return {
    orb: { radius: 0.55 * (0.3 + 0.7 * clamp(age / 0.12)), opacity: clamp((0.48 - age) / 0.24) },
    ring:
      ring === undefined ? undefined : { radius: 1.9 - 1.75 * ring, opacity: 0.15 + 0.85 * ring },
    cross:
      cross === undefined
        ? undefined
        : {
            size: 1.2 * (1 + 0.4 * clamp((0.2 - age) / 0.08)),
            opacity: clamp((0.48 - age) / 0.12),
          },
  };
}

export function borderPoint(turn: number) {
  const d = (turn - Math.floor(turn)) * 2 * (1 + cardHeight);
  const h = cardHeight / 2;
  if (d < 1) return { x: d - 0.5, z: -h };
  if (d < 1 + cardHeight) return { x: 0.5, z: d - 1 - h };
  if (d < 2 + cardHeight) return { x: 1.5 + cardHeight - d, z: h };
  return { x: -0.5, z: 2 + cardHeight + h - d };
}

export function edgeLightAt(age: number) {
  const p = progress("歯車", age);
  if (p === undefined) return;
  const head = progress("縁の帯", age);
  return { head, angle: p * 0.5, opacity: Math.sin(Math.PI * p) * 0.5 };
}

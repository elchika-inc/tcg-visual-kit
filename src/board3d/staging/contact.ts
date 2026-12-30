import { cardHeight } from "../board-layout";
import { type ContactMode, progress } from "./effects";

const diagonal = Math.hypot(1, cardHeight);
const ease = (p: number) => 1 - (1 - p) ** 3;
const gravity = 9;

export function doubleRingAt(seconds: number) {
  const p = progress("二重の輪", seconds);
  if (p === undefined) return;
  return {
    radius: 0.1 + 0.9 * ease(p),
    width: 0.044 * (1 - p),
    opacity: 0.9 * (1 - p),
    glow: 0.28 * (1 - p),
  };
}

export function sealAt(seconds: number) {
  const p = progress("印", seconds);
  if (p === undefined) return;
  const peak = Math.sin(Math.PI * p);
  return {
    radius: 1.1 * (0.62 + 0.38 * p),
    angle: 0.48 * p,
    opacity: 0.42 * peak,
    inner: 0.22 * peak,
  };
}

const waves = {
  縁の輪: [0.5, 1.05, 0.8],
  外輪: [0.5, 1.3, 0.85],
  内輪: [0.45, 0.9, 0.5],
} as const;

export function waveAt(part: keyof typeof waves, seconds: number) {
  const p = progress(part, seconds);
  if (p === undefined) return;
  const [from, to, alpha] = waves[part];
  return { radius: diagonal * (from + (to - from) * ease(p)), opacity: alpha * (1 - p) ** 2 };
}

export function columnAt(part: "縁の柱" | "上る柱", seconds: number) {
  const p = progress(part, seconds);
  if (p === undefined) return;
  return Math.min(1, seconds / 0.06, (1 - p) / 0.45) * (part === "上る柱" ? 1.3 : 1);
}

export const orange = 0xf08a24;
export const light = 0xf3edca;

export function sparkAt(i: number, t: number) {
  const life = 0.52 + (0.26 * ((i * 7) % 10)) / 9;
  if (!(t >= 0 && t < life)) return;
  const remaining = 1 - t / life;
  const angle = (i * Math.PI) / 5 + (0.5 * ((i * 3) % 10)) / 9;
  const distance = 3 * (0.5 + (0.8 * ((i * 9) % 10)) / 9) * t;
  return {
    x: Math.cos(angle) * distance,
    z: Math.sin(angle) * distance,
    y: (gravity * t * (life - t)) / 2,
    size: 0.22 * remaining,
    opacity: remaining,
    color: orange,
  };
}

// 放物線が卓と交わる時刻を求める。反発後の最高点が前の35%になるよう速度を縮める。
function bounce(height: number, speed: number, t: number) {
  const impact = Math.sqrt(speed ** 2 + 2 * gravity * height);
  const after = t - (speed + impact) / gravity;
  if (after < 0) return height + speed * t - (gravity * t * t) / 2;
  const rebound = impact * Math.sqrt(0.35);
  return Math.max(0, after * (rebound - (gravity * after) / 2));
}

export function edgeAt(i: number, t: number, rotation = 0) {
  const life = 0.3 + (0.16 * ((i * 7) % 18)) / 17;
  if (!(t >= 0 && t < life)) return;
  const angle = ((i + 0.25) * Math.PI) / 9;
  const dx = Math.cos(angle),
    dz = Math.sin(angle);
  const edge = 0.5 / Math.max(Math.abs(dx), Math.abs(dz) / cardHeight);
  const distance = edge + t * (1.2 + (1.8 * ((i * 13) % 18)) / 17);
  const size = 0.03 + (0.03 * ((i * 5) % 18)) / 17;
  return {
    x: Math.cos(angle - rotation) * distance,
    z: Math.sin(angle - rotation) * distance,
    y: bounce(0.02 + (0.04 * ((i * 11) % 18)) / 17, 0.6 + (0.4 * i) / 17, t),
    size,
    opacity: (1 - t / life) ** 1.4 * (0.5 + (0.25 * ((i * 5) % 18)) / 17),
    color: i % 4 === 3 ? orange : 0xffffff,
  };
}

export function riseAt(i: number, seconds: number) {
  const t = seconds - (0.09 * ((i * 9) % 22)) / 21;
  const life = 0.48 + (0.26 * ((i * 5) % 22)) / 21;
  if (!(t >= 0 && t < life)) return;
  const angle = i * 2.399963;
  const distance = 0.5 * Math.sqrt((i + 1) / 22);
  return {
    x: distance * Math.cos(angle),
    z: distance * Math.sin(angle),
    y: t * (1.4 + (1.6 * ((i * 13) % 22)) / 21 - 0.45 * t),
    size: 0.12,
    opacity: 1 - t / life,
    color: i % 3 === 0 ? light : orange,
  };
}

export const showers = {
  火花: { part: "火花", count: 10, sample: sparkAt },
  縁から散る: { part: "縁の粒", count: 18, sample: edgeAt },
  立ちのぼる: { part: "上る粒", count: 22, sample: riseAt },
} as const satisfies Partial<Record<ContactMode, unknown>>;

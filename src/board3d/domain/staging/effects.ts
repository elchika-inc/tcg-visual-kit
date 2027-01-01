import { MathUtils, type PerspectiveCamera, Vector3 } from "three";
import { cardHeight } from "../board-layout";
import type { Action } from "./events";

export const effectActions = [
  "play",
  "attack",
  "effect",
  "target",
] as const satisfies readonly Action[];
export const originalEffectModes = ["なし", "輪", "粒", "光", "全部"] as const;
export const contactModes = ["二重の輪", "印", "火花", "縁から散る", "立ちのぼる"] as const;
export type ContactMode = (typeof contactModes)[number];
export const strikeModes = ["光の矢", "破片", "はがれる", "打ち消し", "縁を走る光"] as const;
export type StrikeMode = (typeof strikeModes)[number];
export const effectModes = [
  ...originalEffectModes,
  "飛来",
  "斬撃",
  ...contactModes,
  ...strikeModes,
] as const;
export type EffectMode = (typeof effectModes)[number];
export const lengths = {
  光の矢: 0.57,
  矢の帯: 0.49,
  閃光: 0.13,
  命中の輪: 0.24,
  散る火花: 0.42,
  破片: 0.52,
  割れ目: 0.06,
  はがれる: 0.64,
  タイル: 0.5,
  灰: 0.64,
  打ち消し: 0.48,
  光の玉: 0.48,
  縮む輪: 0.36,
  "×印": 0.36,
  縁を走る光: 0.82,
  縁の帯: 0.28,
  歯車: 0.82,
  輪: 0.35,
  粒: 0.5,
  光: 0.25,
  飛来: 0.45,
  斬り跡: 0.315,
  紙片: 0.75,
  二重の輪: 0.48,
  印: 0.62,
  火花: 0.78,
  縁から散る: 0.68,
  立ちのぼる: 1,
  縁の粒: 0.46,
  縁の輪: 0.22,
  縁の柱: 0.38,
  上る粒: 0.83,
  外輪: 0.26,
  内輪: 0.26,
  上る柱: 0.42,
};
export type Part = keyof typeof lengths;
export const particleCount = 24;

export function parts(mode: "全部"): ("輪" | "粒" | "光")[];
export function parts(mode: EffectMode, action?: Action, hasOrigin?: boolean): Part[];
export function parts(mode: EffectMode, action?: Action, hasOrigin = true): Part[] {
  if (mode === "光の矢" && (!hasOrigin || (action && action !== "attack" && action !== "target")))
    return ["二重の輪"];
  if (mode === "なし") return [];
  if (mode === "斬撃") return ["斬り跡", "紙片"];
  return mode === "全部" ? ["輪", "粒", "光"] : [mode];
}

export function progress(part: Part, seconds: number) {
  return seconds >= 0 && seconds < lengths[part] - 1e-10 ? seconds / lengths[part] : undefined;
}

export function ringAt(seconds: number) {
  const t = progress("輪", seconds) ?? 1;
  return { radius: 0.25 + 1.15 * t, opacity: 0.9 * (1 - t) };
}

export function particleAt(index: number, seconds: number) {
  const t = progress("粒", seconds) ?? 1;
  const angle = index * 2.399963;
  const radius = (0.7 + (index % 7) * 0.16) * t;
  return {
    x: radius * Math.cos(angle),
    z: radius * Math.sin(angle),
    y: (2 + (index % 5) * 0.6) * t * (1 - t),
    opacity: 0.95 * (1 - t * t),
  };
}

export function flashAt(seconds: number) {
  const t = progress("光", seconds) ?? 0;
  return 0.22 * Math.sin(Math.PI * t) ** 2;
}

export function flashOpacity(times: number[]) {
  return Math.max(0, ...times.map(flashAt));
}

// 光の間隔だけは再生速度によらず、実際に描く時刻で測る。
export function canFlash(now: number, previous: number | undefined, age: number, peaks: number) {
  if (peaks >= 3 || lengths.光 - age < 0.2 - 1e-10) return false;
  return previous === undefined || now - previous >= 0.34 - 1e-10;
}

export function plateOpacity(seconds: number) {
  if (!(seconds >= 0 && seconds < 0.35 - 1e-10)) return 0;
  return seconds < 0.1 ? seconds / 0.1 : (0.35 - seconds) / 0.25;
}

// 対象を通る対角線を画面上で引き、そのコマの高さの水平面に戻す。
export function flybyAt(point: Vector3, camera: PerspectiveCamera, seconds: number) {
  const t = progress("飛来", seconds);
  if (t === undefined || !(camera.aspect > 0)) return;
  const target = point.clone().setY(0.3);
  const center = target.clone().project(camera);
  const depth = -target.applyMatrix4(camera.matrixWorldInverse).z;
  const halfHeight = depth * Math.tan(MathUtils.degToRad(camera.fov / 2));
  const reach = 1.45 + Math.max(center.x, -center.y);
  const height = 0.3 + 0.9 * Math.max(0, 1 - 2 * t);
  // 浅い視点でも上端の光線が水平にならないよう、傾きを抑える。
  const slope = Math.min(1, (camera.position.y - 0.3) / (halfHeight * (reach + 0.5)));
  // 端に近いカードでも通過が見えるように、対象の近くでは速度を落とす。
  const phase = 2 * t - 1;
  const offset =
    (0.35 * phase + 0.65 * phase ** 3) * (t < 0.5 ? reach : 1.45 + Math.max(-center.x, center.y));
  const ray = new Vector3(center.x + offset, center.y - slope * offset, 0)
    .unproject(camera)
    .sub(camera.position);
  const distance = (height - camera.position.y) / ray.y;
  if (!Number.isFinite(distance) || distance <= 0) return;
  return {
    position: ray.multiplyScalar(distance).add(camera.position),
    angle: -Math.atan2(slope, camera.aspect),
  };
}

export const scrapCount = 14;
export function slashAt(seconds: number) {
  if (progress("斬り跡", seconds) === undefined) return;
  const full = 1.3 * cardHeight;
  const length = full * Math.min(1, seconds / 0.03);
  const opacity = Math.min(1, (lengths.斬り跡 - seconds) / 0.16);
  return { length, offset: (length - full) / 2, width: full * 0.06 * opacity, opacity };
}

export function scrapAt(index: number, seconds: number) {
  const life = 0.35 + (0.4 * ((index * 5) % scrapCount)) / (scrapCount - 1);
  if (!(seconds >= 0 && seconds < life)) return;
  const angle = MathUtils.degToRad(72 * ((2 * ((index * 9) % scrapCount)) / (scrapCount - 1) - 1));
  const initial = 2 + 7 * (((index * 3) % scrapCount) / (scrapCount - 1)) ** 2;
  const speed = initial * Math.exp(-5.5 * seconds);
  // 減速する速度を積分した距離。途中停止でも同じ場所に描ける。
  const distance = (initial - speed) / 5.5;
  const size = 0.02 + (0.04 * ((index * 11) % scrapCount)) / (scrapCount - 1);
  return {
    life,
    angle,
    speed,
    distance,
    size,
    spin: index + ((index % 2 ? -1 : 1) * Math.PI * 7 * seconds * (index + 1)) / scrapCount,
    width: size * (0.1 + 0.55 * Math.abs(Math.cos(Math.PI * 2.7 * seconds + index))),
    opacity: 1 - (seconds / life) ** 2,
  };
}

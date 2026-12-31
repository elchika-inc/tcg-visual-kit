import { MathUtils } from "three";
import { type Flow, type Stack, slot, width } from "./motion";
import { clamp, duration, follow, grid, lights, ratio, toss } from "./rare";

export const tiers = { n: 0, r: 1, sr: 2, ur: 3 } as const;
export type Level = (typeof tiers)[keyof typeof tiers];
export const lift = 0.1 * width;
export const focusSpeed = 8.5;
export const returnSpeed = 5;
export function lengthOf(phase: Flow["phase"], level: Level, reduced: boolean) {
  if (phase === "sending") return reduced ? 0.12 : 0.42;
  if (phase === "reveal") return duration[level];
  if (phase === "listing") return reduced ? 0.2 : 1.2;
  return Infinity;
}

export function inStack(index: number, stack: Stack, half: number, elapsed: number) {
  if (elapsed === 0) return slot(index, stack);
  if (index > 0) return slot(index - follow(elapsed, 13), stack);
  const at = slot(0, stack);
  const move = toss(elapsed, half, 1);
  return {
    ...at,
    x: at.x + width * move.x,
    y: at.y + width * move.y,
    z: at.z + width * move.z,
    roll: move.roll,
    yaw: move.yaw,
  };
}

export function lighting(level: Level, elapsed: number, reduced: boolean, listing?: number) {
  const l = lights(level, elapsed, reduced, listing === undefined ? 1 : 1 - clamp(listing / 0.6));
  if (reduced) l.shake = l.tremor = l.zoom = 0;
  return l;
}

export function lastCard(light: ReturnType<typeof lighting>, clock: number) {
  const at = slot(0, "block");
  const jitter = light.tremor * width;
  return {
    ...at,
    x: at.x + jitter * Math.sin(181 * clock),
    y: at.y + jitter * Math.cos(227 * clock),
    scale: light.scale,
    brightness: 1 + 2 * light.white,
  };
}

export function layout(w: number, h: number, unit: number, count: number) {
  return grid(w / unit, (h * 0.8) / unit, count);
}

// 手前に出した面での幅を使い、遠近による拡大を含めて収める。
export function focusScale(w: number, h: number, frontUnit: number) {
  return Math.min((0.8 * h) / (frontUnit * ratio), (0.86 * w) / frontUnit);
}

export function inGrid(
  g: ReturnType<typeof grid>,
  i: number,
  selected: boolean,
  reduced: boolean,
  listing?: number,
) {
  const cell = g.cells[i];
  if (!cell) throw new Error("一覧の範囲外です");
  const t =
    listing === undefined ? 1 : reduced ? clamp(listing / 0.2) : follow(listing - 0.055 * i, 8.5);
  return {
    x: cell.x * width * t,
    y: cell.y * width * t,
    z: slot(0, "block").z * (1 - t),
    scale: MathUtils.lerp(1, g.scale * (selected ? 1.06 : 1), t),
  };
}

export function angles(dx: number, dy: number) {
  return { x: MathUtils.clamp(dy, -0.63, 0.63), y: MathUtils.clamp(dx * 4.6, -1.2, 1.2) };
}

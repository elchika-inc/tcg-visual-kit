import type { Point } from "../presentations/foil3d/cut";
import { progress } from "./sample-phases";

export const liftMs = 250;
export const removeMs = 500;
export const flipMs = 450;
export const cardHeight = 88 / 63;

export function stackSlot(depth: number) {
  return { x: depth * 0.012, y: depth * 0.012, z: -0.01 - depth * 0.004 };
}

export function liftHeight(offset: number, value: number) {
  return (offset - cardHeight * 0.44) * progress(value);
}

export function removePose(
  normal: Point,
  offset: number,
  value: number,
  right: number,
  top: number,
) {
  const t = progress(value);
  // 斜めに抜く場合も、画面の投影幅と袋の外接円を越える。
  const distance = (Math.abs(normal.x) * right + Math.abs(normal.y) * top + 1.2) * t;
  return { x: -normal.x * distance, y: -normal.y * distance, lift: liftHeight(offset, 1 - t) };
}

export function flipPose(value: number, right: number, top: number) {
  const t = progress(value);
  return {
    x: -(right + 1) * t * t,
    y: (top + 1) * t * t,
    angle: Math.PI * 0.6 * t,
    fade: progress((1 - t) * 4),
  };
}

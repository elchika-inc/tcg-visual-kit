import type { Point } from "../presentations/foil3d/cut";
import { progress } from "./sample-phases";
import { cardHeight } from "./stack";

export const slabMs = 1000;
export const seatTime = 0.7;
export const slabWidth = 1.16;
export const slabHeight = cardHeight + 0.32;
export const centerY = 0.08;

export function slabLabel({ name, rarity }: { name: string; rarity: string }) {
  return [name, `${rarity.toUpperCase()} ・ 封入済み`] as const;
}

export function slabPose(value: number, top: number, reduced: boolean) {
  const t = reduced ? 1 : progress(value);
  const rise = progress((t - 0.2) / (seatTime - 0.2));
  const sweep = progress((t - seatTime) / (1 - seatTime));
  return {
    scale: 1 - 0.1 * progress(t / 0.2),
    y: -(top / 0.9 + slabHeight / 2 + centerY) * (1 - rise) ** 2,
    shine: t > seatTime && t < 1 ? sweep : null,
  };
}

export function slabTilt(pointer: Point | undefined, reduced: boolean) {
  if (reduced || !pointer) return { x: 0, y: 0 };
  const radians = (v: number) => ((progress(v + 0.5) - 0.5) * Math.PI) / 7.5;
  return { x: radians(-pointer.y / cardHeight), y: radians(pointer.x) };
}

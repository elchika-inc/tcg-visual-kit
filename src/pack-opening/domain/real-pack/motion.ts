import { MathUtils } from "three";

export type Phase = "sealed" | "pinching" | "tearing" | "open" | "drawing" | "out";
export function initial() {
  return {
    phase: "sealed" as Phase,
    air: 1,
    press: 0,
    u: 0.5,
    v: 0.5,
    tension: 0,
    direction: 1,
    tear: 0,
    gape: 0,
    extract: 0,
  };
}
export type Motion = ReturnType<typeof initial>;

export function pinch(distance: number) {
  const tension = MathUtils.clamp(distance / 28, 0, 1);
  return tension === 1
    ? { tension: 0, tear: 0.05, phase: "tearing" as const }
    : { tension, tear: 0, phase: "pinching" as const };
}

export function advance(previous: number, position: number) {
  const tear = Math.max(previous, position);
  return tear >= 0.94 ? 1 : tear;
}

export function breathe(s: Motion, dt: number) {
  const detached = s.tear === 1;
  return {
    air: MathUtils.damp(s.air, s.tear >= 0.16 ? 0.55 : 1, 6.5, dt),
    gape: MathUtils.damp(s.gape, detached ? 1 : s.tear * 0.42, 7.5, dt),
  };
}

export const peek = 0.28;
export function destination(extract: number) {
  return extract > 0.56 ? 1 : peek;
}

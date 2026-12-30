import type { Vector3 } from "three";
import type { Motion } from "./motion";

export type Stretch = { forward: number; across: number };
export type StrikeStep = {
  offset?: number;
  lateral?: number;
  stretch?: Stretch;
};

const duration = 0.915;
const hit = 0.41;
const release = 0.515;
const raised = { travel: 0, height: 0.18, scale: 1.13 };

export function strikeAt(seconds: number) {
  if (!(seconds > 0 && seconds < duration))
    return { travel: 0, height: 0, turn: 0, scale: 1, offset: 0, lateral: 0, stretch: undefined };
  if (seconds <= 0.25) {
    const t = seconds / 0.25;
    const pull = 1 - Math.max(0, 1 - t / 0.77) ** 3;
    const offset = t > 0.7 ? 0.01 * Math.sin(60 * Math.PI * (seconds - 0.25)) : 0;
    return {
      travel: 0,
      height: raised.height * pull,
      turn: -0.15 * pull,
      scale: 1 + 0.13 * pull,
      offset,
    };
  }
  if (seconds <= hit) {
    const t = (seconds - 0.25) / 0.16;
    return {
      ...raised,
      turn: -0.15 + 1.15 * t ** 2.3,
      stretch: { forward: 1 + 0.1 * t, across: 1 - 0.06 * t },
    };
  }
  if (seconds < release) {
    return {
      ...raised,
      turn: 1,
      offset: 0.04,
      lateral: 0.01 * Math.sin(80 * Math.PI * (seconds - hit)),
      stretch: { forward: 0.93, across: 1.05 },
    };
  }
  const h = (seconds - release) / 0.4;
  const remaining = (1 - h) ** 2.6;
  return {
    travel: 0,
    turn: remaining,
    offset: 0.04 * remaining,
    lateral: 0.15 * Math.sin(Math.PI * h),
    scale: 1 + 0.13 * remaining,
    height: raised.height * remaining,
  };
}

export const strike: Motion = {
  name: "溜めて叩く",
  action: "attack",
  duration,
  landing: hit / duration,
  sounds: [
    [0.25, "whoosh"],
    [hit, "pop"],
  ],
  steps: (t) => strikeAt(t * duration),
};

export function hitDirection(origin: Vector3, target?: Vector3) {
  return target?.clone().sub(origin).setY(0).normalize();
}

export function recoilAt(age: number, direction?: Vector3) {
  if (!direction) return;
  const s = (age - 0.105) / 0.3;
  if (!(age >= 0 && s <= 0.6)) return { offset: 0, angle: 0, flash: 0, scale: 1 };
  if (s < 0)
    return {
      offset: 0.07 + 0.01 * Math.sin(76 * Math.PI * age),
      angle: 0,
      flash: age < 0.04 ? 1 : 0,
      scale: 0.975,
    };
  const decay = Math.exp(-7.5 * s);
  const wave = Math.sin(15 * s);
  return {
    offset: decay * (0.07 * Math.cos(15 * s) + 0.37 * wave),
    angle: decay * 0.17 * wave,
    flash: 0,
    scale: 1,
  };
}

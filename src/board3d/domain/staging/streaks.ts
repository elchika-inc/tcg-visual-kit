import { MathUtils } from "three";
import type { Size } from "./overlay";

const { clamp, lerp, smoothstep } = MathUtils;

// cubic-bezier(0.2, 0.8, 0.2, 1) の横座標が時刻に合う点の高さを返す。
function travel(t: number) {
  if (t === 0 || t === 1) return t;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 16; i++) {
    const u = (low + high) / 2;
    if (0.6 * u * (1 - u) + u ** 3 < t) low = u;
    else high = u;
  }
  const u = (low + high) / 2;
  return 1 - (1 - u) ** 2 * (1 - 0.4 * u);
}

function streak(t: number, i: number) {
  const p = clamp((t - i * 0.012) / 0.55, 0, 1);
  return {
    y: 8 + i * 10,
    angle: -14 + i * 3.5,
    x: lerp(-60, 40, travel(p)),
    opacity: 0.9 * Math.min(p / 0.3, (1 - p) / 0.7),
    color: i % 3 === 2 ? "#f3edca" : "#f08a24",
  };
}

function ease(t: number, start: number, end: number) {
  return 1 - (1 - clamp((t - start) / (end - start), 0, 1)) ** 3;
}

function cardAt(t: number) {
  if (t < 0.25) {
    const p = ease(t, 0, 0.25);
    return { y: lerp(18, -2, p), scale: lerp(0.6, 1.04, p), opacity: p };
  }
  if (t <= 0.72) {
    const p = ease(t, 0.25, 0.72);
    return { y: lerp(-2, 0, p), scale: lerp(1.04, 1, p), opacity: 1 };
  }
  const p = ease(t, 0.72, 1);
  return { y: 30 * p, scale: lerp(1, 0.35, p), opacity: 1 - p };
}

export function streaksAt(t: number, { width, height }: Size) {
  const small = width < 500;
  const enter = ease(t, 0, 0.22);
  const leave = ease(t, 0.75, 1);
  const title = smoothstep(t, 0.18, 0.32);
  const h = small ? Math.min(300, height * 0.42) : Math.min(420, height * 0.52);
  return {
    t,
    width: (h * 63) / 88,
    height: h,
    shade: 0.44 * (smoothstep(t, 0, 0.15) - smoothstep(t, 0.7, 1)),
    lines: Array.from({ length: 9 }, (_, i) => streak(t, i)),
    circle: {
      diameter: small ? Math.min(200, height * 0.28) : Math.min(280, height * 0.34),
      scale: lerp(1.6, 1, enter) - 0.2 * leave,
      angle: lerp(-20, 0, enter),
      opacity: enter * lerp(0.85, 0.7, ease(t, 0.22, 0.75)) * (1 - leave),
    },
    card: cardAt(t),
    title: {
      x: lerp(-8, 0, title),
      opacity: title - smoothstep(t, 0.72, 1),
      fontSize: clamp(width * 0.05, 32, 60),
    },
  };
}

import type { CameraMode, CameraStrength } from "./camera-rig";

export const poseModes = ["身を乗り出す", "回り込む", "とどめ", "卓に着く", "震える"] as const;
type Mode = (typeof poseModes)[number];
export function isPose(mode?: CameraMode): mode is Mode {
  return poseModes.some((name) => mode === name);
}

const poses = {
  身を乗り出す: { enter: 0.4, leave: 0.4, tilt: 2, zoom: 0.04, x: 0.05, y: 0 },
  回り込む: { enter: 0.35, leave: 0.45, tilt: -3, zoom: 0.1, x: 0.12, y: 0.12 },
  とどめ: { enter: 0.38, leave: 0.38, tilt: 4, zoom: 0.1, x: 0, y: 0.06 },
};

export function poseEnd(mode: CameraMode | undefined, duration: number, hit: number) {
  if (!isPose(mode)) return duration;
  if (mode === "卓に着く") return Math.max(duration, 0.9);
  if (mode === "震える") return Math.max(duration, hit + 0.26);
  return duration + poses[mode].leave;
}

function ease(t: number) {
  return (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, t)))) / 2;
}

// ベジェの横座標から媒介変数を二分探索し、定位置までの残りを返す。
function remaining(x: number) {
  if (x === 0) return 1;
  if (x >= 1) return 0;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 24; i++) {
    const t = (low + high) / 2;
    const value = 3 * (1 - t) * t * (0.16 * (1 - t) + 0.3 * t) + t ** 3;
    if (value < x) low = t;
    else high = t;
  }
  return (1 - low) ** 3;
}

const home = { tilt: 0, zoom: 0, x: 0, y: 0 };
export function poseAt(
  mode: Mode,
  seconds: number,
  hit: number,
  duration: number,
  strength: CameraStrength,
  x: number,
  z: number,
) {
  if (
    ![seconds, hit, duration, x, z].every(Number.isFinite) ||
    seconds < 0 ||
    seconds >= poseEnd(mode, duration, hit)
  )
    return home;
  const scale = { 弱: 0.5, 中: 1, 強: 1.5 }[strength];
  if (mode === "卓に着く") {
    const amount = remaining(seconds / 0.9) * scale;
    return { ...home, tilt: 22 * amount, zoom: -0.35 * amount };
  }
  if (mode === "震える") {
    const t = (seconds - hit) * 1000;
    if (t < 0 || t >= 260) return home;
    const amplitude = { 弱: 0.15, 中: 0.3, 強: 0.6 }[strength];
    return {
      ...home,
      tilt: amplitude * (1 - t / 260) * (Math.sin(0.093 * t) + 0.6 * Math.sin(0.217 * t + 1.3)),
      zoom: amplitude * 0.012 * Math.sin(0.151 * t + 0.4),
    };
  }
  const start = mode === "とどめ" ? hit : 0;
  const pose = poses[mode];
  const amount =
    scale *
    ease((Math.min(seconds, duration) - start) / pose.enter) *
    (1 - ease((seconds - duration) / pose.leave));
  if (!amount) return home;
  return {
    tilt: pose.tilt * amount,
    zoom: pose.zoom * amount,
    x: Math.sign(x) * pose.x * amount,
    y: Math.sign(z) * pose.y * amount,
  };
}

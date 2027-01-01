/** 描画側が受け取る光源。x・y は 0〜1、intensity は 0〜1 */
export interface FoilLight {
  x: number;
  y: number;
  intensity: number;
}

/** 静止時の光源。実物のカードは動かさなくても箔が見えるので 0 にはしない */
export const STATIC_LIGHT: FoilLight = { x: 0.5, y: 0.5, intensity: 0.25 };

/** 傾きとみなす最大角度（度）。これを超えても端で頭打ちにする */
const TILT_MAX_DEG = 30;

/** 傾き入力の強さの上限。ポインタ（1）より弱くする */
const TILT_MAX_INTENSITY = 0.8;

/** 0〜1 に収める。NaN は中央（0.5）に落とす */
export function clamp01(value: number): number {
  if (Number.isNaN(value)) return 0.5;
  return Math.min(1, Math.max(0, value));
}

/** カード内の相対位置（0〜1）を光源にする。触れている間は最大の強さ */
export function pointerToLight(nx: number, ny: number): FoilLight {
  return { x: clamp01(nx), y: clamp01(ny), intensity: 1 };
}

/**
 * deviceorientation の beta（前後）・gamma（左右）を光源にする。
 * orientationAngle が 90 または -90（landscape）のときは軸を入れ替える
 */
export function tiltToLight(
  beta: number | null,
  gamma: number | null,
  orientationAngle: number,
): FoilLight {
  if (beta === null || gamma === null) return STATIC_LIGHT;

  const norm = (deg: number): number => clamp01(deg / (TILT_MAX_DEG * 2) + 0.5);
  const landscape = Math.abs(orientationAngle) === 90;
  const x = landscape ? norm(beta) : norm(gamma);
  const y = landscape ? norm(gamma) : norm(beta);

  const tilt = Math.min(1, Math.hypot(beta, gamma) / TILT_MAX_DEG);
  const intensity = STATIC_LIGHT.intensity + (TILT_MAX_INTENSITY - STATIC_LIGHT.intensity) * tilt;

  return { x, y, intensity };
}

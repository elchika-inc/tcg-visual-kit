// 右・下を正とする角度（ラジアン）。ずれと余白は枠の幅・高さに対する割合。
export const MAX_TILT = 0.24;
export const MARGIN = 0.1;
export const DEPTHS = [1, 0.58, 0.19, 0] as const;

export type Tilt = { x: number; y: number };

function angle(position: number) {
  return MAX_TILT * Math.max(-1, Math.min(1, 2 * position - 1));
}

export function pointerToTilt(x: number, y: number): Tilt {
  return { x: angle(x), y: angle(y) };
}

export function layerOffset(tilt: Tilt, depth: number) {
  const scale = (-0.085 * depth) / MAX_TILT;
  return { x: tilt.x * scale || 0, y: tilt.y * scale || 0 };
}

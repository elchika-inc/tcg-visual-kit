/**
 * 効果音の純粋な計算（音程・速度の正規化・和音の予約表）。Web Audio には触れない。
 */

export const MASTER_GAIN = 0.25;
export const RIP_FILTER_MIN_HZ = 900;
export const RIP_FILTER_MAX_HZ = 3200;
export const RIP_GAIN_MAX = 0.08;
/** この速度（CSS px/秒）以上でなぞると rip が最大になる */
export const RIP_FULL_VELOCITY = 1000;

export const midiHz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

/** なぞる速度（px/秒）を 0〜1 に正規化。非有限値は 0 */
export function normalizeRipVelocity(velocityPxPerSec: number): number {
  if (!Number.isFinite(velocityPxPerSec)) return 0;
  return Math.max(0, Math.min(1, velocityPxPerSec / RIP_FULL_VELOCITY));
}

/** 正規化済み速度から rip の gain とバンドパス中心周波数 */
export function ripParams(v: number): { gain: number; frequency: number } {
  const t = Math.max(0, Math.min(1, v));
  return {
    gain: RIP_GAIN_MAX * t,
    frequency: RIP_FILTER_MIN_HZ + (RIP_FILTER_MAX_HZ - RIP_FILTER_MIN_HZ) * t,
  };
}

export interface Note {
  midi: number;
  /** 開始オフセット（ms） */
  atMs: number;
  durMs: number;
  gain: number;
}

export type StingName = "sting-r" | "sting-sr" | "sting-ur";

/** レアリティ別の和音・アルペジオ（C5=72, E5=76, G5=79, C6=84） */
export function stingNotes(name: StingName): Note[] {
  switch (name) {
    case "sting-r":
      return [
        { midi: 72, atMs: 0, durMs: 180, gain: 0.5 },
        { midi: 76, atMs: 0, durMs: 180, gain: 0.5 },
      ];
    case "sting-sr":
      return [
        { midi: 72, atMs: 0, durMs: 350, gain: 0.4 },
        { midi: 76, atMs: 100, durMs: 350, gain: 0.4 },
        { midi: 79, atMs: 200, durMs: 350, gain: 0.4 },
      ];
    case "sting-ur":
      return [
        { midi: 72, atMs: 0, durMs: 400, gain: 0.35 },
        { midi: 76, atMs: 120, durMs: 400, gain: 0.35 },
        { midi: 79, atMs: 240, durMs: 400, gain: 0.35 },
        { midi: 84, atMs: 360, durMs: 400, gain: 0.35 },
        { midi: 84, atMs: 360, durMs: 900, gain: 0.2 },
      ];
  }
}

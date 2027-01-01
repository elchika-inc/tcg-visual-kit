import type { Action } from "./events";

export function pauseFor(action: Action, enabled?: boolean) {
  if (!enabled) return 0;
  return action === "play" ? 0.06 : action === "attack" ? 0.07 : 0;
}

// 命中を原点に、速度を掛けた実時間から停止区間を除き、減速区間の倍率を積分する。
export function playbackAt(time: number, pause: number, slow: boolean) {
  if (!Number.isFinite(time)) return { elapsed: 0, rate: 1 };
  if (time < 0) return { elapsed: time, rate: 1 };
  if (time < pause) return { elapsed: 0, rate: 0 };
  const t = time - pause;
  if (!slow) return { elapsed: t, rate: 1 };
  const ramp = 0.06;
  const end = 0.42;
  const loss = 0.7;
  if (t >= end) return { elapsed: t - loss * (end - ramp), rate: 1 };
  const edge = Math.min(t, end - t);
  if (edge >= ramp) return { elapsed: t - loss * (t - ramp / 2), rate: 1 - loss };
  const angle = (Math.PI * edge) / ramp;
  const delay = (loss * (edge - (ramp * Math.sin(angle)) / Math.PI)) / 2;
  return {
    elapsed: t - (t < ramp ? delay : loss * (end - ramp) - delay),
    rate: 1 - (loss * (1 - Math.cos(angle))) / 2,
  };
}

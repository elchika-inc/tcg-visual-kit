import type { Action } from "../../domain/staging/events";
import {
  type Motion,
  type Pose,
  type Sound,
  samplePose,
  type View,
} from "../../domain/staging/motion";

export interface Run {
  id: number;
  action: Action;
  motion: Motion;
  view?: View;
  from: Pose;
  to: Pose;
  other: boolean;
  landing: boolean;
}
// ずらした時刻を差し引いた際の浮動小数点誤差で最後の1枚を残さない。
export function progressAt(elapsed: number, duration: number, start = 0) {
  if (elapsed >= duration - 1e-10) return 1;
  return Math.max(0, (elapsed / duration - start) / (1 - start));
}
type Active = Run & { elapsed: number; cursor: number; waiting: boolean; carry: number };

// 到達したコマは開始姿勢を描き、境界を越えた時間は次のコマで消化する。
export function nextElapsed(run: Active, delta: number) {
  const time = run.elapsed + delta + run.carry;
  return run.waiting && time >= -1e-10 ? 0 : time;
}

// nextElapsed で繰越を含めて時間変換したので、次の予測と再生では再加算しない。
export function takePlaybackDelta(run: Active, mappedDelta: number) {
  run.carry = 0;
  return Math.max(0, mappedDelta);
}

function advanceTime(run: Active, delta: number) {
  const elapsed = nextElapsed(run, delta);
  run.carry = run.waiting && elapsed === 0 ? Math.max(0, run.elapsed + delta) : 0;
  run.elapsed = elapsed;
  if (elapsed === 0) run.waiting = false;
}

export function createPlayer(sound: (name: Sound) => void) {
  const runs = new Map<number, Active>();
  let disposed = false;
  function cancel(id: number) {
    runs.delete(id);
  }
  return {
    start(run: Run, lead = 0) {
      if (disposed) return;
      const start = run.landing
        ? (run.motion.descentStart ?? run.motion.landing) * run.motion.duration
        : 0;
      const cursor = run.motion.sounds.filter(([time]) => time < start).length;
      const active = {
        ...run,
        waiting: lead > 0,
        carry: 0,
        elapsed: start - lead - (run.motion.delay ?? 0) * (run.view?.index ?? 0),
        cursor,
      };
      runs.set(run.id, active);
      return active;
    },
    cancel,
    get(id: number) {
      return runs.get(id);
    },
    labels() {
      return Array.from(runs.values(), (r) => `${r.action}:${r.motion.name}`).join(",");
    },
    advance(id: number, dt: number, speed: number) {
      const r = runs.get(id);
      if (!r) return;
      const delta = dt * speed;
      advanceTime(r, delta);
      if (r.elapsed < 0) return { t: 0, pose: r.from };
      const { duration, sounds, landing } = r.motion;
      while (r.cursor < sounds.length) {
        const cue = sounds[r.cursor];
        if (!cue || cue[0] > r.elapsed + 1e-10) break;
        sound(cue[1]);
        r.cursor++;
      }
      const start = Number(r.landing) * (r.motion.descentStart ?? landing);
      const t = progressAt(r.elapsed, duration, start);
      if (t === 1) cancel(id);
      return { t, pose: samplePose(r.motion, r.from, r.to, t, r.other, r.landing, r.view) };
    },
    dispose() {
      disposed = true;
      runs.clear();
    },
  };
}

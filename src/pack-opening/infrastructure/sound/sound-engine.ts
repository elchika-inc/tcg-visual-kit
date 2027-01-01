import type { SoundName, SoundPort } from "../../application/sound/sound-port";
import {
  MASTER_GAIN,
  midiHz,
  normalizeRipVelocity,
  ripParams,
  type StingName,
  stingNotes,
} from "../../domain/sound/synth";

export const MUTED_STORAGE_KEY = "pack-opening:muted";

export interface SoundEngine extends SoundPort {
  setMuted(value: boolean): void;
  isMuted(): boolean;
  getState(): AudioContextState | "none";
  /** 非表示になった: rip と予約済みの音を止めて suspend */
  hide(): void;
  dispose(): void;
}

function readMuted(): boolean {
  try {
    return window.localStorage.getItem(MUTED_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function saveMuted(value: boolean): void {
  try {
    window.localStorage.setItem(MUTED_STORAGE_KEY, value ? "true" : "false");
  } catch {
    // 保存できなくてもメモリ内の値で動く
  }
}

type Rig = { ctx: AudioContext; master: GainNode; noise: AudioBuffer };
type RipVoice = { source: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode };

function makeNoise(ctx: AudioContext): AudioBuffer {
  const seconds = 1;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/**
 * 効果音エンジン。AudioContext と master GainNode を 1 つ所有する。
 * 音声ファイルは持たず、全て合成する。
 */
export function createSoundEngine(): SoundEngine {
  let rig: Rig | null = null;
  let rip: RipVoice | null = null;
  let muted = readMuted();
  let dragging = false;
  let disposed = false;
  const voices = new Set<AudioScheduledSourceNode>();

  const audible = (): boolean =>
    !disposed &&
    rig !== null &&
    !muted &&
    rig.ctx.state === "running" &&
    document.visibilityState === "visible";

  const track = (node: AudioScheduledSourceNode): void => {
    voices.add(node);
    node.addEventListener("ended", () => {
      voices.delete(node);
      node.disconnect();
    });
  };

  /** ノイズを bandpass に通す短い音（中心周波数を from → to へ） */
  const noiseSweep = (
    r: Rig,
    at: number,
    durMs: number,
    fromHz: number,
    toHz: number,
    gain: number,
  ) => {
    const source = r.ctx.createBufferSource();
    source.buffer = r.noise;
    const filter = r.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 1.2;
    filter.frequency.setValueAtTime(fromHz, at);
    filter.frequency.exponentialRampToValueAtTime(Math.max(1, toHz), at + durMs / 1000);
    const g = r.ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(gain, at + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, at + durMs / 1000);
    source.connect(filter);
    filter.connect(g);
    g.connect(r.master);
    source.start(at);
    source.stop(at + durMs / 1000 + 0.02);
    track(source);
  };

  /** サイン波の単音 */
  const tone = (r: Rig, at: number, midi: number, durMs: number, gain: number) => {
    const osc = r.ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(midiHz(midi), at);
    const g = r.ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(gain, at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, at + durMs / 1000);
    osc.connect(g);
    g.connect(r.master);
    osc.start(at);
    osc.stop(at + durMs / 1000 + 0.02);
    track(osc);
  };

  const schedule = (r: Rig, name: SoundName): void => {
    const t = r.ctx.currentTime;
    switch (name) {
      case "pop": {
        // 低域のパルス（150 → 60Hz）+ 高域の短いクリック
        const osc = r.ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.setValueAtTime(150, t);
        osc.frequency.exponentialRampToValueAtTime(60, t + 0.09);
        const g = r.ctx.createGain();
        g.gain.setValueAtTime(0.6, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
        osc.connect(g);
        g.connect(r.master);
        osc.start(t);
        osc.stop(t + 0.11);
        track(osc);
        noiseSweep(r, t, 15, 4000, 6000, 0.3);
        return;
      }
      case "flip":
        noiseSweep(r, t, 120, 2600, 700, 0.35);
        return;
      case "whoosh":
        noiseSweep(r, t, 200, 500, 2800, 0.3);
        return;
      case "sting-r":
      case "sting-sr":
      case "sting-ur": {
        const notes = stingNotes(name as StingName);
        for (const n of notes) tone(r, t + n.atMs / 1000, n.midi, n.durMs, n.gain);
        return;
      }
    }
  };

  const silenceAndStop = (): void => {
    if (!rig) return;
    const t = rig.ctx.currentTime;
    for (const v of voices) {
      try {
        v.stop(t);
      } catch {
        // 既に停止済み
      }
      v.disconnect();
    }
    voices.clear();
  };

  const ripStop = (): void => {
    dragging = false;
    if (!rig || !rip) return;
    const old = rip;
    const t = rig.ctx.currentTime;
    rip = null;
    old.gain.gain.cancelScheduledValues(t);
    old.gain.gain.setValueAtTime(old.gain.gain.value, t);
    old.gain.gain.linearRampToValueAtTime(0, t + 0.02);
    old.source.stop(t + 0.03);
    old.source.onended = () => {
      old.source.disconnect();
      old.filter.disconnect();
      old.gain.disconnect();
    };
  };

  return {
    unlockFromGesture(): void {
      if (disposed) return;
      try {
        if (!rig) {
          const ctx = new AudioContext();
          const master = ctx.createGain();
          master.gain.value = muted ? 0 : MASTER_GAIN;
          master.connect(ctx.destination);
          rig = { ctx, master, noise: makeNoise(ctx) };
        }
        if (rig.ctx.state !== "running") {
          void rig.ctx.resume().catch(() => {
            // 次のユーザー操作で再試行する
          });
        }
      } catch {
        rig = null;
      }
    },
    play(name: SoundName): void {
      if (!audible() || !rig) return;
      schedule(rig, name);
    },
    ripStart(): void {
      if (!disposed) dragging = true;
    },
    ripUpdate(velocity: number): void {
      if (!dragging || !audible() || !rig) return;
      if (!rip) {
        const source = rig.ctx.createBufferSource();
        source.buffer = rig.noise;
        source.loop = true;
        const filter = rig.ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.Q.value = 1.5;
        const gain = rig.ctx.createGain();
        gain.gain.value = 0;
        source.connect(filter);
        filter.connect(gain);
        gain.connect(rig.master);
        source.start();
        track(source);
        rip = { source, filter, gain };
      }
      const t = rig.ctx.currentTime;
      const p = ripParams(normalizeRipVelocity(velocity));
      rip.gain.gain.cancelScheduledValues(t);
      rip.gain.gain.setTargetAtTime(p.gain, t, 0.02);
      // 入力が止まると pointermove も止まるので、60ms 後から無音へ戻す予約を毎回積む
      rip.gain.gain.setTargetAtTime(0, t + 0.06, 0.02);
      rip.filter.frequency.cancelScheduledValues(t);
      rip.filter.frequency.setTargetAtTime(p.frequency, t, 0.03);
    },
    ripStop,
    setMuted(value: boolean): void {
      muted = value;
      saveMuted(value);
      if (value) {
        ripStop();
        silenceAndStop();
      }
      if (rig) rig.master.gain.setValueAtTime(value ? 0 : MASTER_GAIN, rig.ctx.currentTime);
    },
    isMuted: (): boolean => muted,
    getState: (): AudioContextState | "none" => rig?.ctx.state ?? "none",
    hide(): void {
      ripStop();
      silenceAndStop();
      if (rig && rig.ctx.state === "running") {
        void rig.ctx.suspend().catch(() => {});
      }
    },
    dispose(): void {
      disposed = true;
      ripStop();
      silenceAndStop();
      if (rig) {
        void rig.ctx.close().catch(() => {});
        rig = null;
      }
    },
  };
}

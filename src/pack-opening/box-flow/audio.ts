import type { SoundName } from "../sound/sound-port";
import { MASTER_GAIN, midiHz, stingNotes } from "../sound/synth";

// 既存の音程表を使い、見本の再生状態は共有のミュート設定から切り離す。
export function sampleAudio() {
  let context: AudioContext | undefined;
  let rise: OscillatorNode | undefined;
  function unlock() {
    if (typeof AudioContext === "undefined") return;
    context ??= new AudioContext();
    if (context.state === "suspended") void context.resume().catch(() => {});
  }
  function stop() {
    rise = undefined;
    if (context) void context.close();
    context = undefined;
  }
  function tone(from: number, to: number, seconds: number, volume: number, delay = 0) {
    if (!context) return;
    const voice = context.createOscillator(),
      amp = context.createGain();
    const start = context.currentTime + delay,
      end = start + seconds;
    voice.frequency.setValueAtTime(from, start);
    voice.frequency.exponentialRampToValueAtTime(to, end);
    amp.gain.setValueAtTime(volume * MASTER_GAIN, start);
    amp.gain.exponentialRampToValueAtTime(0.0001, end);
    voice.connect(amp).connect(context.destination);
    voice.onended = () => {
      voice.disconnect();
      amp.disconnect();
    };
    voice.start(start);
    voice.stop(end);
    return voice;
  }
  function play(name: SoundName) {
    if (name === "pop") return tone(155, 62, 0.095, 0.25);
    if (name === "flip") return tone(820, 205, 0.13, 0.18);
    if (name === "whoosh") return tone(115, 540, 0.24, 0.2);
    for (const n of stingNotes(name)) {
      const hz = midiHz(n.midi);
      tone(hz, hz, n.durMs / 1000, n.gain, n.atMs / 1000);
    }
  }
  return {
    unlock,
    stop,
    play,
    charge(seconds: number) {
      rise = tone(160, 1060, seconds, 0.25);
    },
    cancel() {
      rise?.disconnect();
      rise = undefined;
    },
  };
}

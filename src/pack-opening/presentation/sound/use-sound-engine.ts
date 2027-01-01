import { useCallback, useEffect, useState } from "react";
import { NOOP_SOUND, type SoundPort } from "../../application/sound/sound-port";
import { createSoundEngine, type SoundEngine } from "../../infrastructure/sound/sound-engine";

export function useSoundEngine(): {
  engine: SoundPort;
  muted: boolean;
  toggleMuted: () => void;
  audioState: AudioContextState | "none";
} {
  const [engine, setEngine] = useState<SoundEngine | null>(null);
  const [muted, setMuted] = useState(false);
  const [audioState, setAudioState] = useState<AudioContextState | "none">("none");

  useEffect(() => {
    // StrictMode の setup → cleanup → setup でも、各 setup が自分のエンジンを作り自分で dispose する
    const created = createSoundEngine();
    setEngine(created);
    setMuted(created.isMuted());
    setAudioState(created.getState());
    const onVisibility = () => {
      if (document.visibilityState !== "visible") created.hide();
      setAudioState(created.getState());
    };
    document.addEventListener("visibilitychange", onVisibility);
    const timer = window.setInterval(() => setAudioState(created.getState()), 500);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(timer);
      created.dispose();
      setEngine((current) => (current === created ? null : current));
    };
  }, []);

  const toggleMuted = useCallback(() => {
    if (!engine) return;
    const next = !engine.isMuted();
    engine.setMuted(next);
    setMuted(next);
  }, [engine]);

  return { engine: engine ?? NOOP_SOUND, muted, toggleMuted, audioState };
}

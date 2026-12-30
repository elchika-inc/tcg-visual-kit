import { createContext, useContext } from "react";

export type SoundName = "pop" | "flip" | "whoosh" | "sting-r" | "sting-sr" | "sting-ur";

/** 演出から効果音エンジンへ渡す窓口。 */
export interface SoundPort {
  play(name: SoundName): void;
  ripStart(): void;
  /** なぞる速度（CSS px/秒）。エンジン側で 0〜1 に正規化する */
  ripUpdate(velocity: number): void;
  ripStop(): void;
  /** ユーザー操作のイベント内で呼ぶ（AudioContext の生成・resume） */
  unlockFromGesture(): void;
}

export const NOOP_SOUND: SoundPort = {
  play: () => {},
  ripStart: () => {},
  ripUpdate: () => {},
  ripStop: () => {},
  unlockFromGesture: () => {},
};

export const SoundContext = createContext<SoundPort>(NOOP_SOUND);

export function useSound(): SoundPort {
  return useContext(SoundContext);
}

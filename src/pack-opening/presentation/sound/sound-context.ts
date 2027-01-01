import { createContext, useContext } from "react";
import { NOOP_SOUND, type SoundPort } from "../../application/sound/sound-port";

export const SoundContext = createContext<SoundPort>(NOOP_SOUND);

export function useSound(): SoundPort {
  return useContext(SoundContext);
}

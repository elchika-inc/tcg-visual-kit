import { createShineFace } from "../card-effects/material-card";
import { RARITY_SHINE } from "../card-effects/rarity-shine";
import type { CardRarity } from "../shared/card";

export function createCardFace(card: { rarity: CardRarity }, url: string, toneMapped = true) {
  const face = createShineFace(RARITY_SHINE[card.rarity], url, toneMapped);
  return Object.assign(face, { rarity: card.rarity });
}

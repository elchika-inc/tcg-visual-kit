import { RARITY_SHINE } from "../../card-effects/domain/rarity-shine";
import { createShineFace } from "../../card-effects/infrastructure/material-card";
import type { CardRarity } from "../../shared/domain/card";

export function createCardFace(card: { rarity: CardRarity }, url: string, toneMapped = true) {
  const face = createShineFace(RARITY_SHINE[card.rarity], url, toneMapped);
  return Object.assign(face, { rarity: card.rarity });
}

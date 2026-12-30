import { createShineFace } from "../../../card-effects/material-card";
import { RARITY_SHINE } from "../../../card-effects/rarity-shine";
import type { CardRarity, DrawnCard } from "../../../shared/card";
import { type FoilLight, STATIC_LIGHT } from "../../../shared/light";

export function createCardFace(card: { rarity: CardRarity }, url: string, toneMapped = true) {
  const face = createShineFace(RARITY_SHINE[card.rarity], url, toneMapped);
  return Object.assign(face, { rarity: card.rarity });
}

export function createCard(card: DrawnCard, url: string) {
  const face = createCardFace(card, url);
  const setLight = face.illuminate;
  function illuminate(light: FoilLight) {
    setLight(light);
    face.mesh.rotation.set((light.y - 0.5) * 0.34, (light.x - 0.5) * 0.42, 0);
  }
  illuminate(STATIC_LIGHT);
  face.illuminate = illuminate;
  return face;
}

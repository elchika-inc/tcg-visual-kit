type CardRarity = "n" | "r" | "sr" | "ur";
type FoilPattern = "none" | "linear" | "cosmos" | "cracked-ice" | "prism" | "mirror";
type FoilTint = "rainbow" | "gold" | "silver" | "element";

export interface DrawnCard extends CardFoilOverrides {
  id: number;
  name: string;
}

/** 解決済みの箔の指定 */
export interface FoilSpec {
  pattern: FoilPattern;
  tint: FoilTint;
  textured: boolean;
}

/** rarity ごとの既定 */
export const RARITY_FOIL_DEFAULTS: Record<CardRarity, FoilSpec> = {
  n: { pattern: "none", tint: "silver", textured: false },
  r: { pattern: "linear", tint: "silver", textured: false },
  sr: { pattern: "cosmos", tint: "rainbow", textured: false },
  ur: { pattern: "prism", tint: "gold", textured: true },
};

/** カードの箔指定（未指定は rarity の既定に従う） */
export interface CardFoilOverrides {
  rarity: CardRarity;
  foilPattern?: FoilPattern | null;
  foilTint?: FoilTint | null;
  foilTextured?: boolean | null;
}

/**
 * rarity の既定にカードの上書きを重ねて FoilSpec を解決する。副作用なし
 */
export function resolveFoilSpec(card: CardFoilOverrides): FoilSpec {
  const base = RARITY_FOIL_DEFAULTS[card.rarity];
  return {
    pattern: card.foilPattern ?? base.pattern,
    tint: card.foilTint ?? base.tint,
    textured: card.foilTextured ?? base.textured,
  };
}

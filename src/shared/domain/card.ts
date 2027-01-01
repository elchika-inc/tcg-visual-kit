export type CardRarity = "n" | "r" | "sr" | "ur";

export interface DrawnCard {
  id: number;
  name: string;
  rarity: CardRarity;
}

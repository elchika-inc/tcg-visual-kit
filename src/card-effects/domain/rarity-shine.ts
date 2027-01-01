import type { CardRarity } from "../../shared/domain/card";
import type { ShineSettings } from "./materials";

const base = { apply: "overlay", bend: false, frame: "なし", filter: "なし" } as const;

export const RARITY_SHINE: Record<CardRarity, ShineSettings> = {
  n: { ...base, shine: "帯", tint: "銀", sparkle: false, strength: 0 },
  r: { ...base, shine: "帯", tint: "銀", sparkle: false, strength: 0.35 },
  sr: { ...base, shine: "粒", tint: "虹", sparkle: true, strength: 0.8 },
  ur: { ...base, shine: "光条", tint: "金", sparkle: true, strength: 0.8 },
};

import { random, type Tier } from "./motion";

export const packs = {
  天の稜線: 0,
  暁の稜線: 125,
  霧の稜線: -65,
};
export type Kind = keyof typeof packs;
export const tiers = [4, 3, 2, 1, 0] as const;
export const sizes = [8, 5, 3, 2, 1] as const;
export const rates = [
  [78, 22, 0, 0, 0],
  [0, 60, 28, 9, 3],
] as const;
export type Card = { tier: Tier; number: number };
export type Draw = { seed: number; level: Tier | "抽選"; middle: boolean };

function pick(row: (typeof rates)[number], value: number): Tier {
  let limit = 0;
  for (const tier of tiers) {
    limit += row[tier];
    if (value * 100 < limit) return tier;
  }
  throw new Error("封入率の合計が足りません");
}

// パックごとに段と番号の乱数を各6個確保し、上書きしても後続をずらさない。
export function draw({ seed, level, middle }: Draw, turn: number): Card[] {
  const start = (Number.isFinite(seed) ? Math.abs(Math.trunc(seed)) >>> 0 : 1) * 65536 + turn * 12;
  return Array.from({ length: 6 }, (_, i) => {
    const offset = start + i * 2;
    let tier = pick(rates[i === 5 ? 1 : 0], random(offset));
    if (i === 5 && level !== "抽選") tier = level;
    if (i === 2 && middle) tier = 2;
    return { tier, number: 1 + Math.floor(random(offset + 1) * sizes[tier]) };
  });
}

export type Box = { left: number; log: Card[] };
export type Boxes = Record<Kind, Box>;
const empty: Box = { left: 24, log: [] };
export const initialBoxes: Boxes = { 天の稜線: empty, 暁の稜線: empty, 霧の稜線: empty };
export function resetBox(boxes: Boxes, kind: Kind): Boxes {
  return { ...boxes, [kind]: empty };
}
export function record(box: Box, cards: Card[]): Box {
  if (!box.left) return box;
  return { left: box.left - 1, log: box.log.concat(cards) };
}
export type Order = "レア順" | "出た順" | "枚数順";
export function tiles(log: Card[], order: Order) {
  const map = new Map<string, Card & { count: number }>();
  for (const card of log.toReversed()) {
    const key = `${card.tier}-${card.number}`;
    const tile = map.get(key);
    if (tile) tile.count++;
    else map.set(key, { ...card, count: 1 });
  }
  const list = [...map.values()];
  if (order === "出た順") return list;
  return list.sort(
    (a, b) =>
      (order === "枚数順" ? b.count - a.count : 0) || b.tier - a.tier || a.number - b.number,
  );
}

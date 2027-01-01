import type { Size } from "./overlay";

export const handLimit = 5;
export const handChoices = ["このまま", "引き直す"] as const;

// dt の加算誤差で区間が 1 コマ延びるのを防ぐ。
const epsilon = 1e-10;

export function introAt(age: number, reduced: boolean) {
  if (!(age >= 0)) return;
  if (age < 0.9 - epsilon)
    return { phase: "対戦開始", slide: reduced ? 0 : age / 0.9 - 0.5 } as const;
  if (age < 2 - epsilon) return { phase: "対" } as const;
  if (!reduced && age < 2.4 - epsilon)
    return { phase: "開幕", open: Math.max(0, (age - 2) / 0.4) } as const;
}

export function handAt(age: number, closing: number | undefined, reduced: boolean) {
  if (!Number.isFinite(age) || age < 0) return;
  const rise = reduced ? 1 : Math.min(1, age / 0.3);
  if (closing === undefined) return { rise, opacity: 1 };
  if (reduced || !(closing >= 0 && closing < 0.2 - epsilon)) return;
  return { rise, opacity: 1 - closing / 0.2 };
}

// 左右に 4% ずつ残し、上下は選択ボタンの高さを確保する。
export function handLayout(count: number, { width, height }: Size) {
  if (![count, width, height].every((n) => Number.isFinite(n) && n > 0)) return;
  const cards = Math.min(handLimit, Math.floor(count));
  if (!cards) return;
  const gap = Math.min(16, width * 0.02);
  const cardWidth = Math.min((width * 0.92 - gap * (cards - 1)) / cards, (height * 0.55 * 63) / 88);
  return { cards, gap, cardWidth };
}

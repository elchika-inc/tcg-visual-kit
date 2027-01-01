import { cardHeight, type Layout } from "../board-layout";
import { slots } from "../board-state";

export const description = ["これは見本の説明文です。", "数値や効果は、まだありません。"] as const;
export type Mark = "なし" | "札" | "暗くする";
export type CardOptions = { mark: Mark; zoom: boolean; slots: boolean };

export function zoomBox(width: number, height: number) {
  if (![width, height].every((n) => Number.isFinite(n) && n > 0)) return;
  const art = height * 0.62;
  return {
    art,
    width: Math.min(width, Math.max(208, art / cardHeight)),
    font: Math.min(15, width / 18, height / 16),
  };
}

// 切り替えのコマの濃さを引き継ぐ。逆向きでも同じ速さで戻す。
export function opacityAt(start: number, show: boolean, elapsed: number) {
  if (!Number.isFinite(start) || !Number.isFinite(elapsed)) return 0;
  const delta = Math.max(0, elapsed) / 0.12;
  return Math.min(1, Math.max(0, start + (show ? delta : -delta)));
}

// 投影した四隅の順は左下・左上・右下・右上。横向きでも画面上で最も高い辺を選ぶ。
export function labelPoint(corners: [number, number][]) {
  if (corners.length !== 4 || !corners.flat().every(Number.isFinite)) return;
  let top: { x: number; y: number } | undefined;
  for (const [a, b] of [
    [0, 1],
    [1, 3],
    [3, 2],
    [2, 0],
  ] as const) {
    const left = corners[a],
      right = corners[b];
    if (!left || !right) continue;
    const y = (left[1] + right[1]) / 2;
    if (!top || y < top.y) top = { x: (left[0] + right[0]) / 2, y };
  }
  return top;
}

export function slotCorners({ zones }: Layout, index: number) {
  const slot = slots(zones)[index];
  if (!slot || ![slot.width, slot.height].every((n) => Number.isFinite(n) && n > 0)) return [];
  return (
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const
  ).map(([dx, dz]) => ({
    x: slot.x + (dx * slot.width) / 2,
    z: slot.z + (dz * slot.height) / 2,
  }));
}

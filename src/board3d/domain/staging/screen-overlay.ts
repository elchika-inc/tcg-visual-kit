import { cardName } from "../../../shared/domain/card-face";
import type { Layout } from "../board-layout";
import { type BoardState, slotCards } from "../board-state";
import type { Action } from "./events";
import type { Size } from "./overlay";
import { streaksAt } from "./streaks";

export const bannerModes = ["横から流れる", "中央でひらく"] as const;
export const messages = ["あなたの番", "相手の番"] as const;
export const originalCutModes = ["なし", "斜めの帯", "全面"] as const;
export const cutModes = [...originalCutModes, "集中線", "走る線"] as const;
export type Banner = { mode: (typeof bannerModes)[number]; text: (typeof messages)[number] };
export type CutMode = (typeof cutModes)[number];
export const bannerDuration = 1;
const cutDuration: Record<CutMode, number> = {
  なし: 0,
  斜めの帯: 0.9,
  全面: 0.9,
  集中線: 1.1,
  走る線: 0.98,
};

// 見えないカードは null、絵の読み込み待ちは undefined。
export function visibleCardFor<T>(
  id: number,
  self: BoardState,
  opponent: BoardState,
  image: T | undefined,
  layout: Layout,
) {
  const faceUp = (side: BoardState) =>
    slotCards(side, side === self ? layout.zones : layout.opponent.zones).some(
      (c) => c?.id === id && !c.back,
    );
  if (!self.hand.includes(id) && !faceUp(self) && !faceUp(opponent)) return null;
  if (image) return { image, title: cardName };
}

// 絵を引き伸ばさず、箱の比（幅 ÷ 高さ）で中央を切り出す範囲。
export function cropFor(width: number, height: number, ratio: number) {
  if (!(width > 0 && height > 0 && ratio > 0 && Number.isFinite(ratio))) return;
  const w = Math.min(width, height * ratio);
  const h = w / ratio;
  return { x: (width - w) / 2, y: (height - h) / 2, width: w, height: h };
}

export function canCut(action: Action, landing: boolean, mode: CutMode) {
  return action === "effect" && !landing && mode !== "なし";
}

// 境界の丸め誤差で最後にごく細い帯が残らないようにする。
function phase(age: number, duration: number, enter: number) {
  if (!(age >= 0 && age < duration - 1e-10)) return;
  const t = age / duration;
  const open = Math.min(1, t / enter, (1 - t) / 0.25);
  return { t, open, slide: t < enter ? open - 1 : 1 - open };
}

export function bannerAt(mode: Banner["mode"], age: number, { width, height }: Size) {
  const p = phase(age, bannerDuration, 0.25);
  if (!p) return;
  const flow = mode === "横から流れる";
  return {
    t: p.t,
    x: width * (0.5 + (flow ? p.slide : 0)),
    y: height / 2,
    width,
    height: height * 0.16 * (flow ? 1 : p.open),
    opacity: p.open,
  };
}

export function cutAt(mode: CutMode, age: number, { width, height }: Size) {
  if (mode === "走る線") {
    const p = phase(age, cutDuration[mode], 0.25);
    if (!p || !(width > 0 && height > 0 && Number.isFinite(width + height))) return;
    const parts = streaksAt(p.t, { width, height });
    return {
      ...parts,
      x: width / 2,
      y: height / 2,
      angle: 0,
      opacity: parts.card.opacity,
    };
  }
  if (mode === "集中線") {
    const duration = cutDuration[mode];
    const short = Math.min(width, height);
    if (!(short > 0 && Number.isFinite(width + height) && age >= 0 && age < duration - 1e-10))
      return;
    const opacity = Math.min(1, age / 0.15, (duration - age) / 0.25);
    const h = short * 0.6;
    return {
      t: age / duration,
      x: width / 2,
      y: height / 2,
      width: (h * 63) / 88,
      height: h,
      angle: 0,
      opacity,
      rotation: 8 * Math.min(1, Math.max(0, (age - 0.15) / 0.7)),
    };
  }
  const p = phase(age, cutDuration[mode], 0.2);
  if (!p || mode === "なし") return;
  const short = Math.min(width, height);
  if (mode === "全面") {
    const h = short * 0.7 * (0.75 + 0.25 * p.open);
    return {
      t: p.t,
      x: width / 2,
      y: height / 2,
      width: (h * 63) / 88,
      height: h,
      angle: 0,
      opacity: p.open,
    };
  }
  // 回転後の外接矩形も卓に収める。
  const angle = -12;
  const h = short * 0.36;
  const radians = (Math.abs(angle) * Math.PI) / 180;
  const w = Math.min(width * 0.9, (height * 0.94 - h * Math.cos(radians)) / Math.sin(radians));
  return {
    t: p.t,
    x: width * (0.5 + p.slide),
    y: height / 2,
    width: w,
    height: h,
    angle,
    opacity: p.open,
  };
}

import {
  type Cut,
  type Filter,
  type Frame,
  type FrameDetail,
  findCut,
  findFilter,
  findFrame,
  findFrameDetail,
  findStone,
  type ShineSettings,
  type Stone,
} from "./materials";

import { findRim, type Rim } from "./rim";

export const floaterTypes = ["なし", "紙片", "輪", "星"] as const;
export type Floater = (typeof floaterTypes)[number];

export type SimulatorState = ShineSettings & {
  cased: boolean;
  floaters: Floater;
  stone: Stone;
  cut: Cut;
  frame: Frame;
  rim: Rim;
  frameDetail: FrameDetail;
  filter: Filter;
  hue: number;
  art: "n" | "r" | "sr" | "ur" | "none" | "file";
  backdrop: "dark" | "light";
};

export function initialState(): SimulatorState {
  return {
    cased: false,
    floaters: "なし",
    frame: "なし",
    stone: "ルビー",
    cut: "ラウンド",
    rim: "なし",
    frameDetail: "簡易",
    filter: "なし",
    hue: 0,
    art: "sr",
    shine: "帯",
    apply: "overlay",
    tint: "虹",
    sparkle: false,
    strength: 0.8,
    bend: true,
    backdrop: "dark",
  };
}

export function changeSetting<K extends keyof SimulatorState>(
  state: SimulatorState,
  key: K,
  value: SimulatorState[K],
): SimulatorState {
  const next = { ...state, [key]: value };
  if (next.art === "none") next.apply = "full";
  next.strength = Math.max(0, Math.min(1, next.strength));
  next.frameDetail = findFrameDetail(next.frameDetail);
  next.rim = findRim(next.rim);
  next.stone = findStone(next.stone);
  next.cut = findCut(next.cut);
  next.frame = findFrame(next.frame);
  if (!floaterTypes.includes(next.floaters)) next.floaters = "なし";
  next.filter = findFilter(next.filter);
  if (!Number.isFinite(next.hue)) next.hue = 0;
  if (next.hue < 0 || next.hue > 360) next.hue = ((next.hue % 360) + 360) % 360;
  return next;
}

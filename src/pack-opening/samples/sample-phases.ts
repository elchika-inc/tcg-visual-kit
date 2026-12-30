import type { Point } from "../presentations/foil3d/cut";
import { type Action, type Phase, transition } from "../presentations/foil3d/phases";

import { stripSegment } from "./strip";

export type SampleOptions = {
  opening: "slice" | "strip";
  delivery: "single" | "stack";
  finish: "none" | "case" | "resin";
};

export const current: SampleOptions = { opening: "slice", delivery: "single", finish: "none" };

export type SamplePhase =
  | Phase
  | { kind: "case" | "sealed"; index: number }
  | { kind: "lift" }
  | { kind: "ready" }
  | { kind: "remove" }
  | { kind: "flip"; index: number };

export type SampleAction = Action | "open" | "elapsed";

export function nextPhase(
  state: SamplePhase,
  action: SampleAction,
  options: SampleOptions,
  count: number,
): SamplePhase {
  if (state.kind === "skip" || state.kind === "complete") return state;
  if (action === "skip") return { kind: "skip" };
  switch (state.kind) {
    case "case":
      return action === "elapsed" ? { kind: "sealed", index: state.index } : state;
    case "sealed":
      return action === "next" ? { kind: "complete" } : state;
    case "lift":
      return action === "elapsed" ? { kind: "ready" } : state;
    case "ready":
      return action === "next" ? { kind: "remove" } : state;
    case "remove":
    case "flip":
      return nextStackCard(state, action, count);
    default:
      return nextCardPhase(state, action, options, count);
  }
}

function nextStackCard(
  state: Extract<SamplePhase, { kind: "remove" | "flip" }>,
  action: SampleAction,
  count: number,
): SamplePhase {
  if (action !== "elapsed") return state;
  const index = state.kind === "flip" ? state.index + 1 : 0;
  return { kind: index === count - 1 ? "shown" : "reveal", index };
}

function nextCardPhase(
  state: Phase,
  action: SampleAction,
  options: SampleOptions,
  count: number,
): SamplePhase {
  if (state.kind === "shown" && options.finish !== "none" && action === "next")
    return { kind: "case", index: state.index };
  if (
    options.delivery === "stack" &&
    state.kind === "cut" &&
    (action === "next" || action === "elapsed")
  ) {
    return afterStackCut(state, action, options.opening, count);
  }
  if (options.delivery === "stack" && state.kind === "reveal" && action === "next")
    return { kind: "flip", index: state.index };
  if (action === "elapsed") return state;
  if (action === "open") {
    if (options.opening !== "strip" || state.kind !== "pack" || !stripSegment) return state;
    return transition(state, stripSegment, count);
  }
  if (options.opening === "strip" && typeof action === "object") return state;
  return transition(state, action, count);
}

function afterStackCut(
  state: Extract<Phase, { kind: "cut" }>,
  action: SampleAction,
  opening: SampleOptions["opening"],
  count: number,
): SamplePhase {
  const narrow = state.cut.width < 1;
  if (action !== (narrow ? "next" : "elapsed")) return state;
  if (!count) return { kind: "complete" };
  if (narrow) return { kind: "remove" };
  return { kind: opening === "strip" ? "lift" : "ready" };
}

export const cutMs = 800;
export const revealMs = 720;

export function progress(value: number) {
  return Number.isNaN(value) ? 0 : Math.min(1, Math.max(0, value));
}

export function scrapProgress(t: number) {
  return progress((t * cutMs) / 640);
}

export function pose(t: number, normal: Point | undefined, reduced: boolean) {
  const eased = 1 - (1 - progress(t)) ** 3;
  const distance = 0.27 * Math.sin(eased * Math.PI);
  return {
    bag:
      !reduced && normal && eased < 1
        ? { x: -normal.x * 3 * eased, y: -normal.y * 3 * eased }
        : null,
    card: reduced
      ? { x: 0, y: 0, z: 0 }
      : normal
        ? { x: normal.x * distance, y: normal.y * distance, z: -0.3 }
        : { x: 0, y: (eased - 1) * 0.65, z: 0 },
    scale: reduced ? 1 : 0.86 + 0.14 * eased,
    fade: reduced ? eased : 1,
  };
}

export function bagTilt(pointer: Point | undefined, ms: number) {
  return pointer
    ? {
        x: -Math.max(-0.09, Math.min(0.09, pointer.y * 0.1)),
        y: Math.max(-0.13, Math.min(0.13, pointer.x * 0.22)),
      }
    : { x: -0.06 * Math.cos(ms / 1600), y: 0.09 * Math.sin(ms / 1250) };
}

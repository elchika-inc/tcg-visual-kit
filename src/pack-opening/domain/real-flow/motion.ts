import { MathUtils } from "three";
import { departing } from "../real-case/motion";
import type { Phase } from "../real-pack/motion";

export const order = ["sr", "n", "r", "sr", "ur"] as const;
export const orders = {
  5: order,
  11: ["n", "n", "r", "n", "n", "r", "n", "sr", "r", "sr", "ur"],
} as const;
export type Stack = "block" | "layers";
export type Settings = {
  after?: "case" | "list";
  count: keyof typeof orders;
  stack: Stack;
  frame: "none" | "detail";
};

export function departure(index: number, p: number, count: number) {
  if (count <= 1) return { ...departing(0, p), visible: false };
  if (count === 5) return departing(index, p);
  const half = (count - 1) / 2;
  const side = index < half ? -1 : 1;
  const lane = index % half;
  const t = Math.min(1, p / 0.88);
  return {
    x: side * (0.14 + (2.8 + lane * 0.34) * t),
    y: (lane - 2) * 0.94 * t,
    // ケースに向いて回転する最後のカードの左端より奥へ逃がす。
    z: -1.65 - index * 0.04 - 3.6 * t,
    scale: 1 - 0.42 * t,
    brightness: 1 - 0.55 * t,
    visible: p < 0.88,
  };
}

export type Flow = {
  phase:
    | Phase
    | "browsing"
    | "flipping"
    | "casing"
    | "cased"
    | "sending"
    | "reveal"
    | "shown"
    | "listing"
    | "listed"
    | "focus";
  seen: number;
  focus?: number;
};

export function pick(state: Flow, focus?: number): Flow {
  if (state.phase !== "listed") return state;
  return focus === undefined ? { phase: "listed", seen: state.seen } : { ...state, focus };
}

type Event = "tap" | "done" | "back";
function finishList(state: Flow, count: number): Flow {
  const { phase, seen } = state;
  if (phase === "out") return { phase: "browsing", seen };
  if (phase === "sending")
    return { phase: count - seen === 2 ? "reveal" : "browsing", seen: seen + 1 };
  if (phase === "reveal") return { phase: "shown", seen };
  if (phase === "listing") return { phase: "listed", seen };
  return state;
}
function tapList(state: Flow, event: Event, count: number): Flow {
  const { phase, seen, focus } = state;
  if (phase === "focus") return { ...state, phase: "listed" };
  if (event === "back") return phase === "listed" ? { phase: "sealed", seen: 0 } : state;
  if (phase === "browsing") return { phase: count - seen === 1 ? "reveal" : "sending", seen };
  if (phase === "shown") return { phase: "listing", seen };
  if (phase === "listed" && focus !== undefined) return { ...state, phase: "focus" };
  return state;
}
export function next(
  state: Flow,
  event: Event,
  count: number,
  after: Settings["after"] = "case",
): Flow {
  if (after === "list")
    return event === "done" ? finishList(state, count) : tapList(state, event, count);
  return nextCase(state, event, count);
}
function nextCase(state: Flow, event: Event, count: number): Flow {
  const { phase, seen } = state;
  if (event === "done") {
    if (phase === "out") return { phase: "browsing", seen };
    if (phase === "flipping") return { phase: "browsing", seen: seen + 1 };
    if (phase === "casing") return { phase: "cased", seen };
  }
  if (event === "tap") {
    if (phase === "browsing") return { phase: seen === count - 1 ? "casing" : "flipping", seen };
    if (phase === "cased") return { phase: "sealed", seen: 0 };
  }
  return state;
}

export const width = 0.8;
export const zoom = 1.24;
export const thickness = width * 0.015;
export function slot(i: number, stack: Stack) {
  return {
    x: width * (stack === "block" ? 0.006 : 0.012) * i,
    y: width * (stack === "block" ? 0.006 : 0.012) * i,
    z: 0.01 - i * (stack === "block" ? thickness + 0.001 : 0.005),
    roll: 0,
    yaw: 0,
    scale: 1,
    shadow: 0,
  };
}

// 袋の中では最前面と最後尾の裏の中点を袋の中心に合わせる。
export function packed(count: number, stack: Stack) {
  if (count === 5 && stack === "layers") return { offset: 0, clearance: 0 };
  const front = slot(0, stack).z;
  const back = slot(count - 1, stack).z - (stack === "block" ? thickness : 0);
  return { offset: -(front + back) / 2, clearance: (front - back) / 2 + 0.005 };
}

export function flip(index: number, p: number, count: number, reduced: boolean, stack: Stack) {
  const back = count - 1;
  if (reduced) return slot(p < 0.5 ? index : (index + back) % count, stack);
  if (index > 0) return slot(index - MathUtils.smoothstep(p, 0, 1), stack);
  if (p === 0 || p === 1) return slot(p * back, stack);
  const depth = MathUtils.smoothstep(p, 0.45, 0.55);
  const reach = p < 0.45 ? 1 - (1 - p / 0.45) ** 2 : 1 - MathUtils.smoothstep(p, 0.55, 1);
  const base = slot(back * depth, stack);
  // 往路では左辺が奥へ回る分だけ板を手前へ浮かせ、復路では右辺を奥へ逃がす。
  const lift = stack === "block" ? 1 - 2 * depth : -depth;
  return {
    ...base,
    x: base.x - width * 1.12 * reach,
    z: base.z + width * 0.14 * lift * reach,
    roll: MathUtils.degToRad(8) * reach,
    yaw: MathUtils.degToRad(-12) * reach,
    scale: 1 - 0.08 * reach,
    shadow: reach,
  };
}

// 束と左に出したカードの両方に、傾きと遠近の余白を残す。
// 狭い画面では移動距離の半分を右に戻して二枚を中央に寄せる。
export function fit(room: number, reach: number) {
  const size = Math.min(zoom, room / (width * (1.34 + 1.25 * reach)));
  const halfTravel = 0.56 * reach * width * size;
  const overhang = (0.64 + 1.12 * reach) * width * size - room / 2;
  return { size, shift: MathUtils.clamp(overhang, 0, halfTravel) };
}

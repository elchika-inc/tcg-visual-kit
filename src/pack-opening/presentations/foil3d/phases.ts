import type { Cut } from "./cut";

export type Phase =
  | { kind: "pack" }
  | { kind: "cut"; cut: Cut }
  | { kind: "reveal" | "shown"; index: number }
  | { kind: "complete" }
  | { kind: "skip" };

export type Action = { cut: Cut } | "next" | "skip";

export function transition(state: Phase, action: Action, count: number): Phase {
  if (state.kind === "complete" || state.kind === "skip") return state;
  if (action === "skip") return { kind: "skip" };
  if (typeof action === "object") {
    if (state.kind === "pack" || (state.kind === "cut" && state.cut.width < 1)) {
      return { kind: "cut", cut: action.cut };
    }
    return state;
  }
  if (state.kind === "pack") return state;
  if (state.kind === "shown" || count === 0) return { kind: "complete" };
  const index = state.kind === "cut" ? 0 : state.index + 1;
  return { kind: index === count - 1 ? "shown" : "reveal", index };
}

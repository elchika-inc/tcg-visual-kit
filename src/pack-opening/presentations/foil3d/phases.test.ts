import { expect, test } from "bun:test";
import { type Phase, transition } from "./phases";

const cut = { width: 0.6, normal: { x: 1, y: 0 }, direction: { x: 0, y: 1 }, offset: 0.4 };
const pack: Phase = { kind: "pack" };
const narrow = transition(pack, { cut }, 2);
test("切る前に次へ → 袋のまま", () => expect(transition(pack, "next", 2)).toEqual(pack));
test("狭い口 → 切り直せる、幅がカードと同じ → 再切断しない", () => {
  const wide = transition(narrow, { cut: { ...cut, width: 1 } }, 2);
  expect(wide).toEqual({ kind: "cut", cut: { ...cut, width: 1 } });
  expect(transition(wide, { cut }, 2)).toBe(wide);
});
test("狭いまま次へ → 順に表示し最後のカードのあとに完了", () => {
  const first = transition(narrow, "next", 2);
  expect(first).toEqual({ kind: "reveal", index: 0 });
  const last = transition(first, "next", 2);
  expect(last).toEqual({ kind: "shown", index: 1 });
  expect(transition(last, "next", 2)).toEqual({ kind: "complete" });
});
test("空・1枚 → 範囲外のカードを表示しない", () => {
  expect(transition(narrow, "next", 0)).toEqual({ kind: "complete" });
  expect(transition(narrow, "next", 1)).toEqual({ kind: "shown", index: 0 });
});
test("どの操作段階からもスキップ → 終了後は進まない", () => {
  for (const state of [
    pack,
    narrow,
    transition(narrow, "next", 2),
    transition(narrow, "next", 1),
  ]) {
    const skipped = transition(state, "skip", 2);
    expect(skipped).toEqual({ kind: "skip" });
    expect(transition(skipped, "next", 2)).toBe(skipped);
  }
});

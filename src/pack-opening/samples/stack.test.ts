import { expect, test } from "bun:test";
import { current, nextPhase, type SamplePhase } from "./sample-phases";
import { cardHeight, flipPose, liftHeight, removePose, stackSlot } from "./stack";

const wide = {
  cut: { normal: { x: 0, y: 1 }, direction: { x: 1, y: 0 }, offset: 0.7372, width: 1.18 },
};
for (const opening of ["slice", "strip"] as const) {
  for (const count of [0, 1, 4]) {
    test(`${opening}で束を${count}枚 → 動作中は連打を無視し、引いた順に最後まで進める`, () => {
      const options = { ...current, opening, delivery: "stack" } as const;
      let state: SamplePhase = { kind: "pack" };
      function step(action: Parameters<typeof nextPhase>[1], kind: SamplePhase["kind"]) {
        state = nextPhase(state, action, options, count);
        expect(state.kind).toBe(kind);
        if (kind === "complete") return;
        expect(nextPhase(state, "skip", options, count).kind).toBe("skip");
        expect(nextPhase(state, "open", options, count)).toBe(state);
        expect(nextPhase(state, wide, options, count)).toBe(state);
        if (["cut", "lift", "remove", "flip"].includes(kind))
          expect(nextPhase(state, "next", options, count)).toBe(state);
      }
      step(opening === "strip" ? "open" : wide, "cut");
      if (!count) return step("elapsed", "complete");
      if (opening === "strip") step("elapsed", "lift");
      step("elapsed", "ready");
      step("next", "remove");
      for (let index = 0; index < count; index++) {
        if (index) step("next", "flip");
        step("elapsed", index === count - 1 ? "shown" : "reveal");
        expect(state).toMatchObject({ index });
      }
      step("next", "complete");
    });
  }
}
test("束で狭い口 → 切り直すか袋を外せる", () => {
  const options = { ...current, delivery: "stack" } as const;
  const cut = nextPhase({ kind: "pack" }, { cut: { ...wide.cut, width: 0.3 } }, options, 4);
  expect(nextPhase(cut, "elapsed", options, 4)).toBe(cut);
  expect(nextPhase(cut, wide, options, 4)).toEqual({ kind: "cut", ...wide });
  expect(nextPhase(cut, "next", options, 4).kind).toBe("remove");
});
test("1〜4枚目 → 奥ほど右上へ両画面で2px以上ずれる", () => {
  expect(stackSlot(0)).toEqual({ x: 0, y: 0, z: -0.01 });
  for (let i = 1; i < 4; i++) {
    const a = stackSlot(i - 1),
      b = stackSlot(i);
    for (const scale of [390 / 1.55, 900 / 2.55]) {
      expect((b.x - a.x) * scale).toBeGreaterThanOrEqual(2);
      expect((b.y - a.y) * scale).toBeGreaterThanOrEqual(2);
    }
    expect(b.z).toBeLessThan(a.z);
  }
});
const at = (t: number) => ({
  ...flipPose(t, 2, 1.3),
  bag: removePose({ x: -0.6, y: 0.8 }, 0.7372, t, 2, 1.3),
  height: liftHeight(0.7372, t),
});
test("持ち上げ・袋外し・めくり → 始点から終点へ一方向で時刻から再現できる", () => {
  expect(at(0)).toMatchObject({ height: 0, fade: 1, angle: 0 });
  expect(at(1).height + cardHeight / 2).toBeCloseTo(0.7372 + cardHeight * 0.06);
  expect(at(0).bag.lift).toBe(at(1).height);
  expect(at(1).bag.lift).toBe(0);
  expect(at(1).fade).toBe(0);
  expect(at(1).x).toBeLessThan(-2.9);
  expect(at(1).y).toBeGreaterThan(2.2);
  expect(at(1).bag.y).toBeLessThan(-2.5);
  for (let i = 1; i <= 100; i++) {
    const a = at((i - 1) / 100),
      b = at(i / 100);
    expect(at(i / 100)).toEqual(b);
    expect(b.height > a.height && b.bag.lift < a.bag.lift).toBe(true);
    expect(b.bag.x > a.bag.x && b.bag.y < a.bag.y).toBe(true);
    expect(b.x < a.x && b.y > a.y && b.angle > a.angle && b.fade <= a.fade).toBe(true);
  }
});
test("範囲外の進み具合 → 始点か終点に収める", () => {
  for (const t of [NaN, -Infinity, -1, 2, Infinity]) expect(at(t)).toEqual(at(t > 1 ? 1 : 0));
});

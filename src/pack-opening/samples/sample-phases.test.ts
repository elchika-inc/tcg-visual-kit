import { expect, test } from "bun:test";
import type { SamplePhase as Phase } from "./sample-phases";
import { bagTilt, current, nextPhase, pose, scrapProgress } from "./sample-phases";

const normal = { x: 0, y: 1 };
const wide = { cut: { normal, direction: { x: 1, y: 0 }, offset: 0.75, width: 1.18 } };
const narrow = { cut: { ...wide.cut, width: 0.4 } };
const pack: Phase = { kind: "pack" };

for (const count of [0, 1, 4]) {
  test(`${count}枚で広く切る → 全カードを順に見せて完了する`, () => {
    let state = nextPhase(pack, wide, current, count);
    expect(state.kind).toBe("cut");
    for (let index = 0; index < count; index++) {
      state = nextPhase(state, "next", current, count);
      expect(state).toEqual({ kind: index === count - 1 ? "shown" : "reveal", index });
      expect(nextPhase(state, wide, current, count)).toBe(state);
      expect(nextPhase(state, "skip", current, count).kind).toBe("skip");
    }
    state = nextPhase(state, "next", current, count);
    expect(state.kind).toBe("complete");
    expect(nextPhase(state, "skip", current, count)).toBe(state);
  });
}

test("狭い口 → 切り直すかカードを出せる。広い口では再度切れない", () => {
  const cut = nextPhase(pack, narrow, current, 4);
  const recut = nextPhase(cut, wide, current, 4);
  expect(recut).toEqual({ kind: "cut", ...wide });
  expect(nextPhase(cut, "next", current, 4)).toEqual({ kind: "reveal", index: 0 });
  expect(nextPhase(recut, narrow, current, 4)).toBe(recut);
  expect(nextPhase(pack, "next", current, 4)).toBe(pack);
  for (const state of [pack, cut, recut]) {
    const skip = nextPhase(state, "skip", current, 4);
    expect(skip.kind).toBe("skip");
    expect(nextPhase(skip, "next", current, 4)).toBe(skip);
  }
});

test("切れ端と袋が去る → 一方向に進み、終点で消える", () => {
  expect(scrapProgress(0)).toBe(0);
  expect(scrapProgress(0.8)).toBe(1);
  expect(pose(0, normal, false).scale).toBe(0.86);
  expect(pose(1, normal, false).bag).toBeNull();
  expect(pose(1, normal, false).scale).toBe(1);
  expect(pose(0, undefined, false).card.y).toBe(-0.65);
  expect(pose(1, undefined, false).card.y).toBe(0);
  for (let i = 1; i <= 100; i++) {
    const t = i / 100,
      prev = (i - 1) / 100;
    expect(scrapProgress(t)).toBeGreaterThanOrEqual(scrapProgress(prev));
    expect(pose(t, normal, false).bag?.y ?? -3).toBeLessThanOrEqual(
      pose(prev, normal, false).bag?.y ?? -3,
    );
    expect(pose(t, normal, false)).toEqual(pose(t, normal, false));
  }
});

test("動きを減らす → 正面のまま透明度だけが変わる", () => {
  for (const t of [0, 0.5, 1]) {
    expect(pose(t, normal, true)).toEqual({
      card: { x: 0, y: 0, z: 0 },
      scale: 1,
      fade: 1 - (1 - t) ** 3,
      bag: null,
    });
  }
});

test("範囲外の進み具合 → 始点か終点になる", () => {
  for (const t of [NaN, -Infinity, -1, 2, Infinity]) {
    expect(pose(t, normal, false)).toEqual(pose(t > 1 ? 1 : 0, normal, false));
    expect(scrapProgress(t)).toBe(t > 1 ? 1 : 0);
  }
});

test("ポインタがある → 傾きは時刻によらず上限に収まる", () => {
  expect(bagTilt({ x: 1, y: 1 }, 0)).toEqual({ x: -0.09, y: 0.13 });
  expect(bagTilt(normal, 0)).toEqual(bagTilt(normal, 900));
});

for (const count of [0, 1, 4]) {
  test(`帯をちぎる・${count}枚 → なぞりと再押下を無視して順に完了できる`, () => {
    const options = { ...current, opening: "strip" } as const;
    const step = (state: Phase, action: Parameters<typeof nextPhase>[1]) =>
      nextPhase(state, action, options, count);
    expect(nextPhase(pack, "open", current, count)).toBe(pack);
    expect(step(pack, wide)).toBe(pack);
    let state = step(pack, "open");
    expect(state.kind).toBe("cut");
    for (let index = 0; index <= count; index++) {
      expect(step(state, "open")).toBe(state);
      expect(step(state, "skip").kind).toBe("skip");
      state = step(state, "next");
      if (index < count)
        expect(state).toEqual({ kind: index === count - 1 ? "shown" : "reveal", index });
    }
    expect(state.kind).toBe("complete");
  });
}
for (const opening of ["slice", "strip"] as const) {
  for (const delivery of ["single", "stack"] as const) {
    const stack = delivery === "stack";
    const revealAction = stack ? "elapsed" : "next";
    for (const finish of ["case", "resin", "none"] as const) {
      for (const count of [0, 1, 4]) {
        test(`${opening}・${delivery}・${finish}・${count}枚 → 最後の設定に従って進み、空ならそのまま完了する`, () => {
          const options = { opening, delivery, finish } as const;
          let state: Phase = pack;
          function step(action: Parameters<typeof nextPhase>[1], kind: Phase["kind"]) {
            expect(nextPhase(state, "skip", options, count).kind).toBe("skip");
            state = nextPhase(state, action, options, count);
            expect(state.kind).toBe(kind);
            expect(nextPhase(state, "open", options, count)).toBe(state);
            expect(nextPhase(state, wide, options, count)).toBe(state);
          }
          step(opening === "strip" ? "open" : wide, "cut");

          if (!count) return step(revealAction, "complete");
          if (stack) {
            if (opening === "strip") step("elapsed", "lift");
            step("elapsed", "ready");
            step("next", "remove");
          }
          for (let index = 0; index < count; index++) {
            if (stack && index) step("next", "flip");
            step(revealAction, index === count - 1 ? "shown" : "reveal");
            expect(state).toMatchObject({ index });
          }
          if (finish === "none") return step("next", "complete");
          step("next", "case");
          step("next", "case");
          step("elapsed", "sealed");
          expect(state).toMatchObject({ index: count - 1 });
          step("next", "complete");
        });
      }
    }
  }
}

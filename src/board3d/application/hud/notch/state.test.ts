import { expect, test } from "bun:test";
import { initial, resource, segments, tools, update } from "./state";

const dice = update(initial, "サイコロ");
const hand = update(dice, "先攻");
test("順を飛ばす → 判断と応答を経ない操作は効かない", () => {
  expect(update(initial, "先攻")).toBe(initial);
  expect(dice.scene).toBe("dice");
  expect(update(dice, "開始")).toBe(dice);
  expect(update(hand, "進む")).toBe(hand);
  expect(update(dice, "後攻").first).toBe(false);
  expect(update(update(hand, "減少"), "開始")).toMatchObject({ scene: "turn", deck: 35, life: 5 });
});
test("引き直し → 5枚が入れ替わり、2回目は状態を変えない", () => {
  const once = update(hand, "交換");
  expect(once.hand).toEqual([5, 4, 3, 2, 1]);
  expect(update(once, "交換")).toEqual(once);
  expect(update(once, "整列").hand).toEqual(initial.hand);
});
test("6段ずつ進む → 番が替わり資源は10で止まる", () => {
  let s = initial;
  for (let turn = 1; turn <= 12; turn++) {
    expect(resource(s.turn)).toBe(Math.min(turn, 10));
    for (let phase = 1; phase <= 6; phase++) {
      expect(s.phase).toBe(phase);
      s = update(s, "進む");
    }
    expect(s).toMatchObject({ turn: turn + 1, opponent: true });
    expect(update(s, "進む")).toBe(s);
    s = update(s, "戻る");
  }
});
test("ライフを減らす → 残った分だけ点灯し0で止まる", () => {
  let s = initial;
  for (let i = 5; i >= -1; i--) {
    expect(s.life).toBe(Math.max(0, i));
    expect(segments(s.life, 5).filter((x) => x.on)).toHaveLength(s.life);
    s = update(s, "減少");
  }
});
test("道具を押す → ホームと降参は読み出しだけ、ほかは反転", () => {
  for (const t of tools) {
    const s = update(initial, t);
    expect(s.last).toBe(t);
    expect(s.active.includes(t)).toBe(
      t !== "ホーム" && t !== "降参" && !initial.active.includes(t),
    );
    expect([...update(s, t).active].sort()).toEqual([...initial.active].sort());
  }
});
test("境界外と空の手札 → 上下限内で同じ結果を返す", () => {
  for (const n of [-9, 99]) {
    expect(resource(n)).toBe(n < 0 ? 0 : 10);
    expect(segments(n, 6).filter((x) => x.on)).toHaveLength(n < 0 ? 0 : 6);
    const s = { ...hand, hand: [], deck: n };
    expect(update(s, "交換")).toEqual(update(s, "交換"));
    expect(update(s, "交換")).toMatchObject({ hand: [], deck: n < 0 ? 0 : 40 });
  }
  expect(update(update(hand, "結果"), "初期化")).toEqual(initial);
});

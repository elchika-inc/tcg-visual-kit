import { expect, test } from "bun:test";
import { type Action, cost, initial, playable, update } from "./state";

const start = update(initial, "先攻");
const chosen = update(start, 0);
test("先攻と後攻 → 手札が1枚と2枚増えて山が減る", () => {
  expect(start.hand).toHaveLength(6);
  expect(start.deck).toBe(29);
  const second = update(initial, "後攻");
  expect(second.hand).toHaveLength(7);
  expect(second.deck).toBe(28);
  expect(second.logs[0]?.entries.map((e) => e.text)).toEqual(["あなたが後攻です。", "2 枚引く"]);
});
test("召喚とセット → 手札から選択札が消え召喚だけ消費", () => {
  for (const action of ["召喚", "セット"] as const) {
    const next = update(chosen, action);
    expect(next.hand).toEqual([1, 2, 3, 4, 5]);
    expect(next.energy).toBe(action === "召喚" ? 2 : 5);
    expect(next.logs[0]?.entries).toHaveLength(3);
  }
});
test("足りないとき → 召喚しても状態を変えない", () => {
  const poor = { ...chosen, energy: 2 };
  expect(update(poor, "召喚")).toEqual(poor);
  expect(playable(0, 2)).toBe(false);
  expect(playable(0, 3)).toBe(true);
  expect(playable(0, 4)).toBe(true);
});
test("相手の番を経る → 回復して1枚引き見出しは各ターン1件", () => {
  const other = update(update(chosen, "召喚"), "終了");
  expect(other.phase).toBe("other");
  expect(update(other, "終了")).toEqual(other);
  const next = update(other, "戻る");
  expect(next.phase).toBe("self");
  expect(next.turn).toBe(2);
  expect(next.logs.map((g) => g.turn)).toEqual([1, 2]);
  expect(next.energy).toBe(5);
  expect(next.hand).toHaveLength(6);
  expect(next.deck).toBe(28);
  expect(update(next, "戻る")).toEqual(next);
});
test("山も手札も空 → 引かずに戻る", () => {
  const next = update({ ...start, phase: "other", hand: [], deck: 0 }, "戻る");
  expect(next.hand).toEqual([]);
  expect(next.deck).toBe(0);
});
test("整理 → 同コストの順を維持して昇順", () => {
  expect(update(start, "整理").hand).toEqual([1, 5, 3, 0, 4, 2]);
});
test("ライフを減らす → 7回目以降は0", () => {
  let s = initial;
  for (const n of [17, 14, 11, 8, 5, 2, 0, 0]) {
    s = update(s, "減らす");
    expect(s.life).toBe(n);
  }
});
test("範囲外と同じ入力 → 上下限に収まり同じ結果", () => {
  expect(
    update({ ...start, deck: -4, energy: 12, life: -2, turn: -1, hand: [] }, "整理"),
  ).toMatchObject({ deck: 0, energy: 5, life: 0, turn: 1, hand: [] });
  expect(update({ ...initial, deck: 90, energy: -1, life: 60 }, "整理")).toMatchObject({
    deck: 30,
    energy: 0,
    life: 20,
  });
  expect(cost(-1)).toBe(cost(0));
  expect(cost(90)).toBe(cost(34));
  const actions: Action[] = [
    "先攻",
    "後攻",
    0,
    99,
    "召喚",
    "セット",
    "終了",
    "戻る",
    "整理",
    "音",
    "メニュー",
    "詳細",
    "閉じる",
    "減らす",
    "初期化",
  ];
  for (const a of actions) expect(update(chosen, a)).toEqual(update(chosen, a));
});
test("手札が上限で山に残数 → 重複を引かず35枚に収める", () => {
  const hand = Array.from({ length: 35 }, (_, i) => i);
  const s = update({ ...start, hand, deck: 1, phase: "other" }, "戻る");
  expect(s.hand).toEqual(hand);
  expect(s.deck).toBe(0);
});
test("先攻後に山の残数が上限を超える → 手札6枚なら山は29枚まで", () => {
  const s = update({ ...start, deck: 90 }, "整理");
  expect(s.hand).toHaveLength(6);
  expect(s.deck).toBe(29);
});

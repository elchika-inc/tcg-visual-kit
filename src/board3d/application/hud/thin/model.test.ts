import { expect, test } from "bun:test";
import { available, canConfirm, initial, lifeRatio, type State, segments, update } from "./model";

test("ドローから5回でエンド → 次はターンが 1 増えてドロー", () => {
  let s = initial;
  for (let i = 0; i < 5; i++) s = update(s, "next");
  expect(s.phase).toBe(5);
  expect(update(s, "next")).toMatchObject({ phase: 0, turn: 2 });
});
test("段の棒 → 現在まで強調し範囲外は端で止める", () => {
  expect(segments(2)).toEqual([true, true, true, false, false, false]);
  expect(segments(-1)).toEqual(segments(0));
  expect(segments(9)).toEqual(segments(5));
});
test("ライフを減らす → 7回目でゼロになり棒も止まる", () => {
  let s = initial;
  for (const life of [6800, 5600, 4400, 3200, 2000, 800, 0, 0]) {
    s = update(s, "damage");
    expect(s.life).toBe(life);
    expect(lifeRatio(s.life)).toBe(life / 8000);
  }
  expect(lifeRatio(-1)).toBe(0);
  expect(lifeRatio(9000)).toBe(1);
});
const empty: State = { ...initial, chain: [], occupied: [], log: [], flow: "置き場" };
const first = update(empty, { number: 4 });
const second = update({ ...first, flow: "置き場" }, { number: 1 });
test("空の記録から召喚 → 追加順に字下げした行が並ぶ", () => {
  expect(second.log.map((e) => [e.id, e.text, e.chain])).toEqual([
    [1, "枠 4 にサンプルカードを通常召喚", true],
    [2, "枠 1 にサンプルカードを通常召喚", true],
  ]);
});
test("チェーンを追加 → 1から増え最新が先頭で解決後に空", () => {
  expect(first.chain).toEqual([4]);
  expect(second.chain).toEqual([1, 4]);
  expect(update(second, "resolve").chain).toEqual([]);
});
test("埋まった枠や範囲外 → 選べず同じ入力は同じ結果", () => {
  for (const n of [-1, 0, 4, 6]) {
    expect(available(first, n)).toBe(false);
    expect(update({ ...first, flow: "置き場" }, { number: n })).toEqual({
      ...first,
      flow: "置き場",
    });
  }
  expect(update(empty, { number: 4 })).toEqual(first);
});
test("選択窓 → 1枚だけ選び直せて決定すると閉じる", () => {
  const window = update(first, { number: 1 });
  expect(canConfirm(window)).toBe(false);
  expect(update(window, "confirm")).toBe(window);
  const chosen = update(window, { number: 2 });
  expect(canConfirm(chosen)).toBe(true);
  const changed = update(chosen, { number: 5 });
  expect(changed.selected).toBe(5);
  expect(update(changed, "confirm")).toMatchObject({ flow: null, selected: null, chain: [] });
});
test("通常召喚からいいえ → 記録に残りリセットで初期化", () => {
  const done = update(update(update(initial, { number: 1 }), { number: 2 }), { number: 2 });
  expect(done.log.at(-1)?.text).toBe("効果を使わなかった");
  expect(update(done, "reset")).toEqual(initial);
});
test("段番号が負か上限超過 → 端の段に丸めてから進める", () => {
  expect(update({ ...initial, phase: -2 }, "next")).toMatchObject({ phase: 1, turn: 1 });
  expect(update({ ...initial, phase: 8 }, "next")).toMatchObject({ phase: 0, turn: 2 });
});
test("通知が消える → 表示を戻すと見本の文が出る", () => {
  const timed = update({ ...initial, flow: "選択", selected: 1 }, "confirm");
  const cleared = update(timed, "clear");
  expect(cleared.hidden).toContain("知らせ");
  const shown = update(cleared, { toggle: "知らせ" });
  expect(shown.hidden).not.toContain("知らせ");
  expect(shown.notice).toBe(initial.notice);
});

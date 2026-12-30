import { expect, test } from "bun:test";
import {
  advanceOpponent,
  discardCard,
  draw,
  flip,
  initialBoard,
  initialOpponent,
  play,
  turn,
} from "./board-state";

test("山札から引く → 末尾の1枚が手札に移り、空なら変わらない", () => {
  let state = initialBoard();
  while (state.deck.length) {
    const next = draw(state);
    expect(next.deck).toEqual(state.deck.slice(0, -1));
    expect(next.hand).toEqual([...state.hand, ...state.deck.slice(-1)]);
    state = next;
  }
  expect(draw(state)).toBe(state);
});

test("手札から空き枠へ出す → 手札から消えて表向きで起きる", () => {
  const next = play(initialBoard(), 4, 1);
  expect(next.hand).toEqual([5, 6, 7, 8]);
  expect(next.field[1]).toEqual({ id: 4, sideways: false, back: false });
});

test("使用中・範囲外・手札にないカード → 出せない", () => {
  const s = initialBoard();
  for (const index of [0, -1, 5]) expect(play(s, 4, index)).toBe(s);
  expect(play(s, 0, 1)).toBe(s);
});

test("場で寝かせて起こす → 同じ向きの指定と場の外は変わらない", () => {
  const s = initialBoard();
  const next = turn(s, 0, true);
  expect(next.field[0]?.sideways).toBe(true);
  expect(turn(next, 0, true)).toBe(next);
  expect(turn(next, 0, false)).toEqual(s);
  expect(turn(s, 4, true)).toBe(s);
});

test("寝たカードをめくる → 向きを保ち2回で元に戻る", () => {
  const s = initialBoard();
  const next = flip(s, 2);
  expect(next.field[2]).toEqual({ id: 2, sideways: true, back: true });
  expect(flip(next, 2)).toEqual(s);
  expect(flip(s, 4)).toBe(s);
});

test("場から捨てる → 捨て札の上に重なり場の外なら変わらない", () => {
  const s = discardCard(initialBoard(), 0);
  expect(s.field[0]).toBeNull();
  expect(s.discard).toEqual([1, 0]);
  expect(discardCard(s, 0)).toBe(s);
  expect(discardCard(s, 4)).toBe(s);
});

test("各操作が成立する → 元の状態を変更せず新しい状態を返す", () => {
  const s = initialBoard();
  for (const next of [
    draw(s),
    play(s, 4, 1),
    turn(s, 0, true),
    turn(s, 2, false),
    flip(s, 0),
    discardCard(s, 0),
  ])
    expect(next).not.toBe(s);
  expect(s).toEqual(initialBoard());
});

test("両側の全カード → 山札を含めて番号が重ならない", () => {
  const ids = [initialBoard(), initialOpponent()].flatMap((s) => [
    ...s.deck,
    ...s.hand,
    ...s.discard,
    ...s.field.flatMap((c) => (c ? [c.id] : [])),
  ]);
  expect(new Set(ids).size).toBe(ids.length);
});

test("相手を8回動かす → 左から順に出し、寝かせ、捨て、自分と入力は変わらない", () => {
  const table = { self: initialBoard(), opponent: initialOpponent() };
  let step: Parameters<typeof advanceOpponent>[1] = "draw";
  for (const [deck, hand, field, discard, sound] of [
    [31, 6, [41, null, -42, 43, null], [44, 45], "whoosh"],
    [31, 5, [41, 46, -42, 43, null], [44, 45], "pop"],
    [31, 5, [-41, 46, -42, 43, null], [44, 45], undefined],
    [31, 5, [null, 46, -42, 43, null], [44, 45, 41], "pop"],
    [30, 6, [null, 46, -42, 43, null], [44, 45, 41], "whoosh"],
    [30, 5, [47, 46, -42, 43, null], [44, 45, 41], "pop"],
    [30, 5, [-47, 46, -42, 43, null], [44, 45, 41], undefined],
    [30, 5, [null, 46, -42, 43, null], [44, 45, 41, 47], "pop"],
  ] as const) {
    const before = structuredClone(table);
    const result = advanceOpponent(table.opponent, step);
    expect(table).toEqual(before);
    step = result.step;
    table.opponent = result.state;
    expect(result.sound).toBe(sound);
    expect(result.state.deck).toHaveLength(deck);
    expect(result.state.hand).toHaveLength(hand);
    expect(result.state.field.map((c) => (c ? c.id * (c.sideways ? -1 : 1) : null))).toEqual([
      ...field,
    ]);
    expect(result.state.field[3]?.back).toBe(true);
    expect(result.state.discard).toEqual([...discard]);
    expect(table.self).toEqual(initialBoard());
  }
});

test("山札・手札・空き枠・起きたカード・場のカードがない → できる手へ進む", () => {
  const s = initialOpponent();
  const asleep = turn(turn(s, 41, true), 43, true);
  expect(advanceOpponent({ ...s, deck: [] }, "draw").step).toBe("turn");
  expect(advanceOpponent({ ...s, hand: [] }, "play").step).toBe("discard");
  expect(advanceOpponent(play(play(s, 46, 1), 47, 4), "play").step).toBe("discard");
  expect(advanceOpponent(asleep, "turn").state.discard).toEqual([44, 45, 41]);
  expect(advanceOpponent(turn(s, 41, true), "turn").state.field[3]?.sideways).toBe(true);
  expect(advanceOpponent({ ...s, field: s.field.map(() => null) }, "discard").step).toBe("play");
});

test("4手ともできない → 状態も次の手も変わらず無音", () => {
  const s = { ...initialOpponent(), deck: [], hand: [], field: Array(5).fill(null) };
  const result = advanceOpponent(s, "turn");
  expect(result.state).toBe(s);
  expect(result.step).toBe("turn");
  expect(result.sound).toBeUndefined();
});

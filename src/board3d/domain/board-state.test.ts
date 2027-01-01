import { expect, test } from "bun:test";
import { boardLayout as testLayout } from "./board-layout";
import {
  advanceOpponent,
  cardsAt,
  discardCard,
  draw,
  flip,
  play,
  primary,
  sampleSetup,
  slotCards,
  slots,
  turn,
} from "./board-state";

const layout = testLayout(1),
  def = layout.def,
  zones = layout.zones,
  otherZones = layout.opponent.zones;
const initialBoard = () => sampleSetup(def, "self");
const initialOpponent = () => sampleSetup(def, "opponent");
const vacant = Object.fromEntries(slots(zones).map((z) => [z.id, null]));

test("山札から引く → 末尾の1枚が手札に移り、空なら変わらない", () => {
  let state = initialBoard();
  while (cardsAt(state, primary(zones, "stack").id).length) {
    const next = draw(state, zones);
    expect(cardsAt(next, primary(zones, "stack").id)).toEqual(
      cardsAt(state, primary(zones, "stack").id).slice(0, -1),
    );
    expect(next.hand).toEqual([
      ...state.hand,
      ...cardsAt(state, primary(zones, "stack").id).slice(-1),
    ]);
    state = next;
  }
  expect(draw(state, zones)).toBe(state);
});

test("手札から空き枠へ出す → 手札から消えて表向きで起きる", () => {
  const next = play(initialBoard(), zones, 4, "field1");
  expect(next.hand).toEqual([5, 6, 7, 8]);
  expect(slotCards(next, zones)[1]).toEqual({ id: 4, sideways: false, back: false });
});

test("使用中・範囲外・手札にないカード → 出せない", () => {
  const s = initialBoard();
  for (const index of [0, -1, 5]) expect(play(s, zones, 4, `field${index}`)).toBe(s);
  expect(play(s, zones, 0, "field1")).toBe(s);
});

test("場で寝かせて起こす → 同じ向きの指定と場の外は変わらない", () => {
  const s = initialBoard();
  const next = turn(s, zones, 0, true);
  expect(slotCards(next, zones)[0]?.sideways).toBe(true);
  expect(turn(next, zones, 0, true)).toBe(next);
  expect(turn(next, zones, 0, false)).toEqual(s);
  expect(turn(s, zones, 4, true)).toBe(s);
});

test("寝たカードをめくる → 向きを保ち2回で元に戻る", () => {
  const s = initialBoard();
  const next = flip(s, zones, 2);
  expect(slotCards(next, zones)[2]).toEqual({ id: 2, sideways: true, back: true });
  expect(flip(next, zones, 2)).toEqual(s);
  expect(flip(s, zones, 4)).toBe(s);
});

test("場から捨てる → 捨て札の上に重なり場の外なら変わらない", () => {
  const s = discardCard(initialBoard(), zones, 0);
  expect(slotCards(s, zones)[0]).toBeNull();
  expect(cardsAt(s, primary(zones, "pile").id)).toEqual([1, 0]);
  expect(discardCard(s, zones, 0)).toBe(s);
  expect(discardCard(s, zones, 4)).toBe(s);
});

test("各操作が成立する → 元の状態を変更せず新しい状態を返す", () => {
  const s = initialBoard();
  for (const next of [
    draw(s, zones),
    play(s, zones, 4, "field1"),
    turn(s, zones, 0, true),
    turn(s, zones, 2, false),
    flip(s, zones, 0),
    discardCard(s, zones, 0),
  ])
    expect(next).not.toBe(s);
  expect(s).toEqual(initialBoard());
});

test("両側の全カード → 山札を含めて番号が重ならない", () => {
  const ids = [initialBoard(), initialOpponent()].flatMap((s) => [
    ...cardsAt(s, primary(zones, "stack").id),
    ...s.hand,
    ...cardsAt(s, primary(zones, "pile").id),
    ...slotCards(s, zones).flatMap((c) => (c ? [c.id] : [])),
  ]);
  expect(new Set(ids).size).toBe(ids.length);
});

test("相手を8回動かす → 左から順に出し、寝かせ、捨て、自分と入力は変わらない", () => {
  const table = { self: initialBoard(), opponent: initialOpponent() };
  let step: Parameters<typeof advanceOpponent>[2] = "draw";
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
    const result = advanceOpponent(table.opponent, otherZones, step);
    expect(table).toEqual(before);
    step = result.step;
    table.opponent = result.state;
    expect(result.sound).toBe(sound);
    expect(cardsAt(result.state, primary(otherZones, "stack").id)).toHaveLength(deck);
    expect(result.state.hand).toHaveLength(hand);
    expect(
      slotCards(result.state, otherZones).map((c) => (c ? c.id * (c.sideways ? -1 : 1) : null)),
    ).toEqual([...field]);
    expect(slotCards(result.state, otherZones)[3]?.back).toBe(true);
    expect(cardsAt(result.state, primary(otherZones, "pile").id)).toEqual([...discard]);
    expect(table.self).toEqual(initialBoard());
  }
});

test("山札・手札・空き枠・起きたカード・場のカードがない → できる手へ進む", () => {
  const s = initialOpponent();
  const asleep = turn(turn(s, otherZones, 41, true), otherZones, 43, true);
  expect(
    advanceOpponent(
      { ...s, zones: { ...s.zones, [primary(otherZones, "stack").id]: [] } },
      otherZones,
      "draw",
    ).step,
  ).toBe("turn");
  expect(advanceOpponent({ ...s, hand: [] }, otherZones, "play").step).toBe("discard");
  expect(
    advanceOpponent(
      play(play(s, otherZones, 46, "field3"), otherZones, 47, "field0"),
      otherZones,
      "play",
    ).step,
  ).toBe("discard");
  expect(
    advanceOpponent(asleep, otherZones, "turn").state.zones[primary(otherZones, "pile").id],
  ).toEqual([44, 45, 41]);
  expect(
    slotCards(
      advanceOpponent(turn(s, otherZones, 41, true), otherZones, "turn").state,
      otherZones,
    )[3]?.sideways,
  ).toBe(true);
  expect(
    advanceOpponent({ ...s, zones: { ...s.zones, ...vacant } }, otherZones, "discard").step,
  ).toBe("play");
});

test("4手ともできない → 状態も次の手も変わらず無音", () => {
  const s = {
    hand: [],
    zones: { ...initialOpponent().zones, ...vacant, [primary(otherZones, "stack").id]: [] },
  };
  const result = advanceOpponent(s, otherZones, "turn");
  expect(result.state).toBe(s);
  expect(result.step).toBe("turn");
  expect(result.sound).toBeUndefined();
});

test("既定の両席の並びと3枠の時に置けないカード", () => {
  for (const seat of ["self", "opponent"] as const) {
    const other = seat === "opponent";
    const list = other ? otherZones : zones;
    const state = sampleSetup(def, seat);
    expect(state.hand).toEqual(other ? [46, 47, 48, 49, 50] : [4, 5, 6, 7, 8]);
    expect(slotCards(state, list)).toEqual([
      { id: other ? 41 : 0, sideways: false, back: false },
      null,
      { id: other ? 42 : 2, sideways: true, back: false },
      { id: other ? 43 : 3, sideways: false, back: other },
      null,
    ]);
    expect(cardsAt(state, primary(list, "pile").id)).toEqual(other ? [44, 45] : [1]);
    const ids = Array.from({ length: 32 }, (_, i) => i + (other ? 51 : 9));
    expect(cardsAt(state, primary(list, "stack").id)).toEqual(ids);
    const small = { ...def, self: def.self.filter((_, i) => i !== 3 && i !== 4) };
    expect(cardsAt(sampleSetup(small, seat), primary(list, "stack").id)).toEqual([
      ...ids,
      other ? 43 : 3,
    ]);
  }
});

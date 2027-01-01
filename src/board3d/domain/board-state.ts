import { type BoardDef, type Seat, type ZoneDef, zonesOf } from "./board-def";

type Zones = readonly ZoneDef[];
type FieldCard = Readonly<{ id: number; sideways: boolean; back: boolean }>;
export interface BoardState {
  readonly hand: readonly number[];
  readonly zones: Readonly<Record<string, FieldCard | null | readonly number[]>>;
}
export type BoardSetup = (def: BoardDef, seat: Seat) => BoardState;

export function slots<T extends ZoneDef>(zones: readonly T[]) {
  return zones.filter((z) => z.kind === "slot");
}
export function primary<T extends ZoneDef>(zones: readonly T[], kind: "stack" | "pile") {
  const zone = zones.find((z) => z.kind === kind);
  if (!zone) throw new Error("束がありません");
  return zone;
}
function isBundle(value: BoardState["zones"][string] | undefined): value is readonly number[] {
  return Array.isArray(value);
}
export function cardsAt(state: BoardState, id: string) {
  const value = state.zones[id];
  return isBundle(value) ? value : [];
}
export function slotCards(state: BoardState, zones: Zones) {
  return slots(zones).map(({ id }) => {
    const card = state.zones[id];
    return card && !isBundle(card) ? card : null;
  });
}
export const sampleSetup: BoardSetup = (def, seat) => {
  const other = seat === "opponent";
  const zones = zonesOf(def, seat);
  const state = {
    hand: other ? [46, 47, 48, 49, 50] : [4, 5, 6, 7, 8],
    zones: Object.fromEntries<BoardState["zones"][string]>(
      zones.map((z) => [z.id, z.kind === "slot" ? null : []]),
    ),
  };
  state.zones[primary(zones, "pile").id] = other ? [44, 45] : [1];
  const stack = Array.from({ length: 32 }, (_, i) => i + (other ? 51 : 9));
  const field = slots(zones);
  for (const [index, id] of [
    [0, other ? 41 : 0],
    [2, other ? 42 : 2],
    [3, other ? 43 : 3],
  ] as const) {
    const slot = field[index];
    if (slot) state.zones[slot.id] = { id, sideways: index === 2, back: other && index === 3 };
    else stack.push(id);
  }
  state.zones[primary(zones, "stack").id] = stack;
  return state;
};
function bundle(state: BoardState, zones: Zones, kind: "stack" | "pile", id?: string) {
  const zone = zones.find((z) => z.kind === kind && (id === undefined || z.id === id));
  if (!zone || !Object.hasOwn(state.zones, zone.id)) return;
  const cards = state.zones[zone.id];
  if (isBundle(cards)) return { key: zone.id, cards };
}
export function draw(state: BoardState, zones: Zones, stackId?: string): BoardState {
  const stack = bundle(state, zones, "stack", stackId);
  const id = stack?.cards.at(-1);
  if (!stack || id === undefined) return state;
  return {
    zones: { ...state.zones, [stack.key]: stack.cards.slice(0, -1) },
    hand: [...state.hand, id],
  };
}
export function play(state: BoardState, zones: Zones, id: number, slotId: string): BoardState {
  if (
    !zones.some((z) => z.kind === "slot" && z.id === slotId) ||
    state.zones[slotId] !== null ||
    !state.hand.includes(id)
  )
    return state;
  return {
    hand: state.hand.filter((c) => c !== id),
    zones: { ...state.zones, [slotId]: { id, sideways: false, back: false } },
  };
}
export function playBack(state: BoardState, zones: Zones, id: number, slotId: string) {
  const next = play(state, zones, id, slotId);
  return next === state ? state : flip(next, zones, id);
}
function updateField(
  state: BoardState,
  zones: Zones,
  id: number,
  change: (card: FieldCard) => FieldCard | null,
): BoardState {
  for (const slot of slots(zones)) {
    const card = state.zones[slot.id];
    if (!card || isBundle(card) || card.id !== id) continue;
    const next = change(card);
    return next === card ? state : { ...state, zones: { ...state.zones, [slot.id]: next } };
  }
  return state;
}
export function turn(state: BoardState, zones: Zones, id: number, sideways: boolean) {
  return updateField(state, zones, id, (card) =>
    card.sideways === sideways ? card : { ...card, sideways },
  );
}

export function flip(state: BoardState, zones: Zones, id: number) {
  return updateField(state, zones, id, (card) => ({ ...card, back: !card.back }));
}

function moveTo(
  state: BoardState,
  zones: Zones,
  id: number,
  kind: "stack" | "pile",
  target?: string,
) {
  const dest = bundle(state, zones, kind, target);
  if (!dest) return state;
  const next = updateField(state, zones, id, () => null);
  return next === state
    ? state
    : { ...next, zones: { ...next.zones, [dest.key]: [...dest.cards, id] } };
}
export function restock(state: BoardState, zones: Zones, id: number, stackId?: string) {
  return moveTo(state, zones, id, "stack", stackId);
}
export function discardCard(state: BoardState, zones: Zones, id: number, pileId?: string) {
  return moveTo(state, zones, id, "pile", pileId);
}
export function recall(state: BoardState, zones: Zones, id: number) {
  const next = updateField(state, zones, id, () => null);
  return next === state ? state : { ...next, hand: [...state.hand, id] };
}
type Step = "draw" | "play" | "turn" | "discard";

function attempt(state: BoardState, zones: Zones, step: Step): BoardState {
  switch (step) {
    case "draw":
      return draw(state, zones);
    case "play": {
      const id = state.hand[0];
      const slot = slots(zones).find((z) => state.zones[z.id] === null);
      return id === undefined || !slot ? state : play(state, zones, id, slot.id);
    }
    case "turn": {
      const card = slotCards(state, zones).find((item) => item && !item.sideways);
      return card ? turn(state, zones, card.id, true) : state;
    }
    case "discard": {
      const card = slotCards(state, zones).find((item) => item !== null);
      return card ? discardCard(state, zones, card.id) : state;
    }
  }
}

const following = { draw: "play", play: "turn", turn: "discard", discard: "draw" } as const;
const sounds = { draw: "whoosh", play: "pop", turn: undefined, discard: "pop" } as const;

export function advanceOpponent(state: BoardState, zones: Zones, step: Step) {
  let current = step;
  do {
    const next = attempt(state, zones, current);
    if (next !== state) return { state: next, step: following[current], sound: sounds[current] };
    current = following[current];
  } while (current !== step);
  return { state, step, sound: undefined };
}

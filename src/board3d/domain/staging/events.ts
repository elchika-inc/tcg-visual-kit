import { type BoardDef, zonesOf } from "../board-def";
import {
  type BoardState,
  cardsAt,
  discardCard,
  draw,
  flip,
  play,
  playBack,
  recall,
  restock,
  slotCards,
  slots,
  turn,
} from "../board-state";
export type Action =
  | "draw"
  | "play"
  | "back"
  | "flip"
  | "turn"
  | "wake"
  | "recall"
  | "effect"
  | "target"
  | "attack"
  | "restock"
  | "shuffle"
  | "deal"
  | "discard";
export function eventFor(before: BoardState, after: BoardState, def: BoardDef, other = false) {
  const zones = zonesOf(def, other ? "opponent" : "self");
  const previous = slotCards(before, zones);
  const current = slotCards(after, zones);
  const move = bundleEvent(before, after, zones, previous, other);
  if (move) return move;
  const returned = after.hand.at(-1);
  if (
    returned !== undefined &&
    after.hand.length > before.hand.length &&
    previous.some((c) => c?.id === returned)
  )
    return { id: returned, action: "recall" as const, other };
  const slot = current.find((c) => c && before.hand.includes(c.id));
  if (slot?.back) return { id: slot.id, action: "back" as const, other };
  if (slot) return { id: slot.id, action: "play" as const, other };
  return fieldEvent(previous, current, other);
}
type Field = ReturnType<typeof slotCards>;
function bundleEvent(
  before: BoardState,
  after: BoardState,
  zones: BoardDef["self"],
  previous: Field,
  other: boolean,
) {
  for (const zone of zones) {
    if (zone.kind === "slot") continue;
    const from = cardsAt(before, zone.id),
      to = cardsAt(after, zone.id);
    const id = from.at(-1);
    if (
      zone.kind === "stack" &&
      id !== undefined &&
      to.length < from.length &&
      after.hand.at(-1) === id
    )
      return { id, action: "draw" as const, other };
    const top = to.at(-1);
    if (top !== undefined && to.length > from.length && previous.some((c) => c?.id === top))
      return {
        id: top,
        action: zone.kind === "stack" ? ("restock" as const) : ("discard" as const),
        other,
      };
  }
}
function fieldEvent(previous: Field, current: Field, other: boolean) {
  for (const [index, card] of current.entries()) {
    const prev = previous[index];
    if (!card || !prev || prev.id !== card.id) continue;
    if (prev.sideways !== card.sideways)
      return { id: card.id, action: card.sideways ? ("turn" as const) : ("wake" as const), other };
    if (prev.back !== card.back) return { id: card.id, action: "flip" as const, other };
  }
}
export function sample(state: BoardState, action: Action, def: BoardDef) {
  const zones = def.self;
  const field = slotCards(state, zones);
  const empty = slots(zones).find((z) => state.zones[z.id] === null);
  switch (action) {
    case "turn":
    case "wake":
      return turn(
        state,
        zones,
        field.find((c) => c?.sideways === (action === "wake"))?.id ?? -1,
        action === "turn",
      );
    case "attack":
    case "deal":
    case "shuffle":
    case "target":
    case "effect":
      return state;
    case "restock":
      return restock(state, zones, field.find((c) => c)?.id ?? -1);
    case "recall":
      return recall(state, zones, field.find((c) => c)?.id ?? -1);
    case "discard":
      return discardCard(state, zones, field.find((c) => c)?.id ?? -1);
    case "flip":
      return flip(state, zones, field.find((c) => c)?.id ?? -1);
    case "draw":
      return draw(state, zones);
    case "back":
      return empty ? playBack(state, zones, state.hand[0] ?? -1, empty.id) : state;
    case "play":
      return empty ? play(state, zones, state.hand[0] ?? -1, empty.id) : state;
  }
}

import {
  type BoardState,
  discardCard,
  draw,
  flip,
  play,
  playBack,
  recall,
  restock,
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
export function eventFor(before: BoardState, after: BoardState, other = false) {
  const id = before.deck.at(-1);
  if (id !== undefined && after.deck.length < before.deck.length && after.hand.at(-1) === id)
    return { id, action: "draw" as const, other };
  const top = after.deck.at(-1);
  if (
    top !== undefined &&
    after.deck.length > before.deck.length &&
    before.field.some((c) => c?.id === top)
  )
    return { id: top, action: "restock" as const, other };
  const returned = after.hand.at(-1);
  if (
    returned !== undefined &&
    after.hand.length > before.hand.length &&
    before.field.some((c) => c?.id === returned)
  )
    return { id: returned, action: "recall" as const, other };
  const discarded = after.discard.at(-1);
  if (
    discarded !== undefined &&
    after.discard.length > before.discard.length &&
    before.field.some((c) => c?.id === discarded)
  )
    return { id: discarded, action: "discard" as const, other };
  const slot = after.field.find((c) => c && before.hand.includes(c.id));
  if (slot?.back) return { id: slot.id, action: "back" as const, other };
  if (slot) return { id: slot.id, action: "play" as const, other };
  return fieldEvent(before, after, other);
}
function fieldEvent(before: BoardState, after: BoardState, other: boolean) {
  for (const [index, card] of after.field.entries()) {
    const prev = before.field[index];
    if (!card || !prev || prev.id !== card.id) continue;
    if (prev.sideways !== card.sideways)
      return { id: card.id, action: card.sideways ? ("turn" as const) : ("wake" as const), other };
    if (prev.back !== card.back) return { id: card.id, action: "flip" as const, other };
  }
}
export function sample(state: BoardState, action: Action) {
  switch (action) {
    case "turn":
    case "wake":
      return turn(
        state,
        state.field.find((c) => c?.sideways === (action === "wake"))?.id ?? -1,
        action === "turn",
      );
    case "attack":
    case "deal":
    case "shuffle":
    case "target":
    case "effect":
      return state;
    case "restock":
      return restock(state, state.field.find((c) => c)?.id ?? -1);
    case "recall":
      return recall(state, state.field.find((c) => c)?.id ?? -1);
    case "discard":
      return discardCard(state, state.field.find((c) => c)?.id ?? -1);
    case "flip":
      return flip(state, state.field.find((c) => c)?.id ?? -1);
    case "draw":
      return draw(state);
    case "back":
      return playBack(state, state.hand[0] ?? -1, state.field.indexOf(null));
    case "play":
      return play(state, state.hand[0] ?? -1, state.field.indexOf(null));
  }
}

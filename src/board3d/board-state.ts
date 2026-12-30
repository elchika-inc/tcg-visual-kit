import { fieldCount } from "./board-layout";

type FieldCard = { id: number; sideways: boolean; back: boolean };
export interface BoardState {
  deck: readonly number[];
  hand: readonly number[];
  field: readonly (FieldCard | null)[];
  discard: readonly number[];
}

export function initialBoard(): BoardState {
  return {
    deck: Array.from({ length: 32 }, (_, i) => 9 + i),
    hand: [4, 5, 6, 7, 8],
    field: Array.from({ length: fieldCount }, (_, i) =>
      i === 0 || i === 2 || i === 3 ? { id: i, sideways: i === 2, back: false } : null,
    ),
    discard: [1],
  };
}

export function draw(state: BoardState): BoardState {
  const id = state.deck.at(-1);
  if (id === undefined) return state;
  return { ...state, deck: state.deck.slice(0, -1), hand: [...state.hand, id] };
}

export function play(state: BoardState, id: number, index: number): BoardState {
  if (state.field[index] !== null || !state.hand.includes(id)) return state;
  const slots = state.field.slice();
  slots[index] = { id, sideways: false, back: false };
  return { ...state, hand: state.hand.filter((card) => card !== id), field: slots };
}

export function playBack(state: BoardState, id: number, index: number) {
  const next = play(state, id, index);
  return next === state ? state : flip(next, id);
}
function updateField(
  state: BoardState,
  id: number,
  change: (card: FieldCard) => FieldCard | null,
): BoardState {
  const index = state.field.findIndex((card) => card?.id === id);
  const card = state.field[index];
  if (!card) return state;
  const next = change(card);
  if (next === card) return state;
  const slots = state.field.slice();
  slots[index] = next;
  return { ...state, field: slots };
}

export function turn(state: BoardState, id: number, sideways: boolean) {
  return updateField(state, id, (card) =>
    card.sideways === sideways ? card : { ...card, sideways },
  );
}

export function flip(state: BoardState, id: number) {
  return updateField(state, id, (card) => ({ ...card, back: !card.back }));
}

export function restock(state: BoardState, id: number): BoardState {
  const next = updateField(state, id, () => null);
  return next === state ? state : { ...next, deck: [...state.deck, id] };
}
export function recall(state: BoardState, id: number): BoardState {
  const next = updateField(state, id, () => null);
  return next === state ? state : { ...next, hand: [...state.hand, id] };
}

export function discardCard(state: BoardState, id: number): BoardState {
  const next = updateField(state, id, () => null);
  return next === state ? state : { ...next, discard: [...state.discard, id] };
}

export function initialOpponent(): BoardState {
  return {
    deck: Array.from({ length: 32 }, (_, i) => 51 + i),
    hand: [46, 47, 48, 49, 50],
    field: [
      { id: 41, sideways: false, back: false },
      null,
      { id: 42, sideways: true, back: false },
      { id: 43, sideways: false, back: true },
      null,
    ],
    discard: [44, 45],
  };
}

type Step = "draw" | "play" | "turn" | "discard";

function attempt(state: BoardState, step: Step): BoardState {
  switch (step) {
    case "draw":
      return draw(state);
    case "play": {
      const id = state.hand[0];
      return id === undefined ? state : play(state, id, state.field.indexOf(null));
    }
    case "turn": {
      const card = state.field.find((item) => item && !item.sideways);
      return card ? turn(state, card.id, true) : state;
    }
    case "discard": {
      const card = state.field.find((item) => item !== null);
      return card ? discardCard(state, card.id) : state;
    }
  }
}

const following = { draw: "play", play: "turn", turn: "discard", discard: "draw" } as const;
const sounds = { draw: "whoosh", play: "pop", turn: undefined, discard: "pop" } as const;

export function advanceOpponent(state: BoardState, step: Step) {
  let current = step;
  do {
    const next = attempt(state, current);
    if (next !== state) return { state: next, step: following[current], sound: sounds[current] };
    current = following[current];
  } while (current !== step);
  return { state, step, sound: undefined };
}

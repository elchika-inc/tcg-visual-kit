import { cardName } from "../../../../shared/domain/card-face";

const costs = [3, 1, 5, 2, 4, 1, 2];
export type Entry = { id?: number; text: string; other?: boolean; note?: boolean };
export type State = {
  phase: "choice" | "self" | "other";
  turn: number;
  life: number;
  energy: number;
  deck: number;
  hand: number[];
  selected: number | null;
  menu: boolean;
  sound: boolean;
  expanded: boolean;
  logs: { turn: number; entries: Entry[] }[];
};
export const initial: State = {
  phase: "choice",
  turn: 1,
  life: 20,
  energy: 5,
  deck: 30,
  hand: [0, 1, 2, 3, 4],
  selected: null,
  menu: false,
  sound: true,
  expanded: false,
  logs: [],
};
export type Action =
  | "先攻"
  | "後攻"
  | "召喚"
  | "セット"
  | "終了"
  | "戻る"
  | "整理"
  | "音"
  | "メニュー"
  | "詳細"
  | "閉じる"
  | "減らす"
  | "初期化"
  | number;
function clamp(n: number, max: number) {
  return Math.min(max, Math.max(0, Math.floor(n) || 0));
}
export function cost(id: number) {
  return costs[clamp(id, 34) % costs.length] ?? 1;
}
export function playable(id: number, energy: number) {
  return cost(id) <= clamp(energy, 5);
}
function draw(s: State, count: number, message: string): State {
  const n = Math.min(count, s.deck);
  const cards = Array.from({ length: n }, (_, i) => 35 - s.deck + i);
  const entries: Entry[] = [
    { text: message },
    { text: n ? `${n} 枚引く` : "山が空です。", note: true },
  ];
  return {
    ...s,
    phase: "self",
    deck: s.deck - n,
    hand: s.hand.concat(cards),
    logs: [...s.logs, { turn: s.turn, entries }],
  };
}
function log(s: State, entry: Entry) {
  return s.logs.map((group) =>
    group.turn === s.turn ? { ...group, entries: [...group.entries, entry] } : group,
  );
}
export function update(input: State, action: Action): State {
  const s = {
    ...input,
    life: clamp(input.life, 20),
    energy: clamp(input.energy, 5),
    deck: clamp(input.deck, 30),
    turn: Math.max(1, clamp(input.turn, Number.MAX_SAFE_INTEGER)),
    hand: [...new Set(input.hand.slice(0, 35).map((id) => clamp(id, 34)))],
  };
  s.deck = Math.min(s.deck, 35 - Math.max(-1, ...s.hand) - 1);
  if (!s.hand.includes(s.selected ?? -1)) s.selected = null;
  switch (action) {
    case "初期化":
      return initial;
    case "減らす":
      return { ...s, life: Math.max(0, s.life - 3) };
    case "先攻":
    case "後攻":
      return s.phase === "choice"
        ? draw(s, action === "先攻" ? 1 : 2, `あなたが${action}です。`)
        : s;
    case "戻る":
      return s.phase === "other"
        ? draw(
            { ...s, turn: Math.min(Number.MAX_SAFE_INTEGER, s.turn + 1), energy: 5 },
            1,
            "あなたのターンです。",
          )
        : s;
    case "音":
      return { ...s, sound: !s.sound };
    case "メニュー":
      return { ...s, menu: !s.menu };
    case "閉じる":
      return { ...s, selected: null, expanded: false };
    case "整理":
      return { ...s, hand: s.hand.toSorted((a, b) => cost(a) - cost(b)) };
  }
  return play(s, action);
}
function play(s: State, action: number | "終了" | "詳細" | "召喚" | "セット"): State {
  if (s.phase !== "self") return s;
  if (typeof action === "number")
    return s.hand.includes(action)
      ? { ...s, selected: s.selected === action ? null : action, expanded: false }
      : s;
  if (action === "終了")
    return {
      ...s,
      phase: "other",
      selected: null,
      expanded: false,
      logs: log(s, { text: "相手のターンです。", other: true }),
    };
  const id = s.selected;
  if (id === null) return s;
  if (action === "詳細") return { ...s, expanded: !s.expanded };
  if (action === "召喚" && !playable(id, s.energy)) return s;
  return {
    ...s,
    selected: null,
    expanded: false,
    energy: s.energy - (action === "召喚" ? cost(id) : 0),
    hand: s.hand.filter((card) => card !== id),
    logs: log(s, { id, text: `${cardName}を${action}。` }),
  };
}

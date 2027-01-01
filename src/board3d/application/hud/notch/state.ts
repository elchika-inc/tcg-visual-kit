export const tools = [
  "記録",
  "ヘルプ",
  "全画面",
  "音",
  "設定",
  "不具合の報告",
  "ホーム",
  "降参",
] as const;
export const parts = [
  "相手の札",
  "あなたの札",
  "ターン",
  "判断",
  "応答",
  "引き直し",
  "道具",
  "並べ替え",
  "結果",
] as const;
export type Part = (typeof parts)[number];
type Tool = (typeof tools)[number];
export const initial = {
  scene: "turn" as "turn" | "dice" | "hand",
  first: true,
  life: 5,
  deck: 40,
  phase: 1,
  turn: 1,
  opponent: false,
  hand: [1, 2, 3, 4, 5],
  active: ["ヘルプ", "音"] as Tool[],
  last: "",
  hidden: [] as Part[],
};
type State = typeof initial;
type Action =
  | "初期化"
  | "サイコロ"
  | "先攻"
  | "後攻"
  | "開始"
  | "交換"
  | "進む"
  | "戻る"
  | "減少"
  | "整列"
  | Tool
  | Part;
const clamp = (n: number, max: number) => Math.max(0, Math.min(max, Math.trunc(n)));
export const resource = (turn: number) => clamp(turn, 10);
export const segments = (n: number, total: 5 | 6) =>
  Array.from({ length: total }, (_, i) => ({ id: i + 1, on: i < clamp(n, total) }));
function toggle<T>(items: T[], item: T) {
  return items.includes(item) ? items.filter((x) => x !== item) : [...items, item];
}
function controls(s: State, a: Action) {
  const part = parts.find((x) => x === a);
  if (part) return { ...s, hidden: toggle(s.hidden, part) };
  const tool = tools.find((x) => x === a);
  if (!tool) return s;
  return {
    ...s,
    last: tool,
    active: tool === "降参" || tool === "ホーム" ? s.active : toggle(s.active, tool),
  };
}
function advance(s: State) {
  if (s.scene !== "turn" || s.opponent) return s;
  return s.phase >= 6
    ? { ...s, turn: s.turn + 1, phase: 1, opponent: true }
    : { ...s, phase: Math.max(1, s.phase + 1) };
}
export function update(s: State, a: Action): State {
  switch (a) {
    case "初期化":
      return initial;
    case "サイコロ":
      return s.scene === "turn" && !s.opponent
        ? { ...initial, scene: "dice", active: s.active, hidden: s.hidden }
        : s;
    case "先攻":
    case "後攻":
      return s.scene === "dice" ? { ...s, scene: "hand", first: a === "先攻" } : s;
    case "交換":
    case "開始":
      if (s.scene !== "hand") return s;
      return {
        ...s,
        scene: "turn",
        life: 5,
        deck: clamp(s.deck - 5, 40),
        hand: a === "交換" ? [...s.hand].reverse() : s.hand,
      };
    case "減少":
      return { ...s, life: clamp(s.life - 1, 5) };
    case "整列":
      return { ...s, hand: [...s.hand].sort((x, y) => x - y) };
    case "進む":
      return advance(s);
    case "戻る":
      return s.opponent ? { ...s, opponent: false } : s;
    default:
      return controls(s, a);
  }
}

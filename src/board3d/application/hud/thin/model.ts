import { cardName } from "../../../../shared/domain/card-face";
export const phases = ["ドロー", "スタンバイ", "メイン 1", "バトル", "メイン 2", "エンド"];
export const slots = [1, 2, 3, 4, 5];
export const flows = ["操作", "置き場", "応答", "選択"] as const;
export type Flow = (typeof flows)[number];
export const parts = [
  "ターン",
  "ライフ",
  "チェーン",
  "詳細",
  "記録",
  ...flows,
  "中央",
  "山",
  "数値",
  "番号",
  "知らせ",
  "再生",
  "終了",
  "シャッフル",
] as const;
export type Part = (typeof parts)[number];
type Entry = { id: number; text: string; chain?: boolean; cancelled?: boolean };
export type State = {
  turn: number;
  phase: number;
  life: number;
  flow: Flow | null;
  selected: number | null;
  chain: number[];
  occupied: number[];
  log: Entry[];
  notice: string;
  noticeId: number;
  paused: boolean;
  speed: number;
  manual: boolean;
  pinned: boolean;
  fold: boolean;
  mini: boolean;
  guide: boolean;
  hidden: Part[];
};
export const initial: State = {
  turn: 1,
  phase: 0,
  life: 8000,
  flow: "操作",
  selected: null,
  chain: [3],
  occupied: [3],
  log: [
    { id: 1, text: `${cardName}の効果`, chain: true },
    { id: 2, text: "相手の応答を打ち消した", cancelled: true },
  ],
  noticeId: 0,
  notice: `相手がこちらのドローに対して行動中: ${cardName}`,
  paused: false,
  speed: 1,
  manual: false,
  pinned: false,
  fold: false,
  mini: false,
  guide: false,
  hidden: [],
};
export function lifeRatio(value: number) {
  return Math.max(0, Math.min(1, value / 8000));
}
export function segments(phase: number) {
  return phases.map((_, i) => i <= Math.max(0, phase));
}
export function available(s: State, n: number) {
  return slots.includes(n) && !s.occupied.includes(n);
}
export function canConfirm(s: State) {
  return s.flow === "選択" && s.selected !== null && slots.includes(s.selected);
}
export type Action =
  | "next"
  | "damage"
  | "reset"
  | "confirm"
  | "clear"
  | "resolve"
  | "shuffle"
  | "paused"
  | "manual"
  | "pinned"
  | "fold"
  | "mini"
  | "guide"
  | { number: number }
  | { speed: number }
  | { toggle: Part };
function record(s: State, text: string, chain = false) {
  return [...s.log, { id: s.log.length + 1, text, chain }];
}
function choose(s: State, n: number): State {
  if (!slots.includes(n)) return s;
  switch (s.flow) {
    case "操作":
      if (s.mini || n > 2) return s;
      return n === 1
        ? { ...s, flow: "置き場" }
        : { ...s, flow: null, log: record(s, "裏側でセット") };
    case "置き場":
      if (!available(s, n)) return s;
      return {
        ...s,
        flow: "応答",
        occupied: [...s.occupied, n],
        chain: [n, ...s.chain],
        log: record(s, `枠 ${n} に${cardName}を通常召喚`, true),
      };
    case "応答":
      if (n > 2) return s;
      return n === 1
        ? { ...s, flow: "選択", selected: null }
        : { ...s, flow: null, chain: [], log: record(s, "効果を使わなかった") };
    case "選択":
      return { ...s, selected: n };
    default:
      return s;
  }
}
function change(s: State, a: Exclude<Action, string>): State {
  if ("number" in a) return choose(s, a.number);
  if ("speed" in a) return [1, 2, 4].includes(a.speed) ? { ...s, speed: a.speed } : s;
  const part = a.toggle;
  const flow = flows.find((f) => f === part);
  if (flow) return { ...s, flow: s.flow === flow ? null : flow, selected: null, mini: false };
  return {
    ...s,
    hidden: s.hidden.includes(part) ? s.hidden.filter((p) => p !== part) : [...s.hidden, part],
  };
}
export function update(s: State, a: Action): State {
  if (typeof a === "object") return change(s, a);
  switch (a) {
    case "reset":
      return initial;
    case "damage":
      return { ...s, life: Math.max(0, s.life - 1200) };
    case "next": {
      const current = Math.max(0, Math.min(phases.length - 1, Math.trunc(s.phase)));
      const phase = (current + 1) % phases.length;
      const turn = s.turn + (phase === 0 ? 1 : 0);
      return { ...s, phase, turn, log: record(s, `ターン ${turn}　${phases[phase]}`) };
    }
    case "resolve":
      return { ...s, chain: [] };
    case "confirm":
      return canConfirm(s)
        ? {
            ...s,
            selected: null,
            flow: null,
            chain: [],
            log: record(s, `${cardName}（${s.selected}）を手札に加えた`),
            hidden: s.hidden.filter((p) => p !== "知らせ"),
            noticeId: s.log.length + 1,
            notice: "相手の応答を待っています",
          }
        : s;
    case "clear":
      return {
        ...s,
        noticeId: 0,
        notice: initial.notice,
        hidden: s.hidden.includes("知らせ") ? s.hidden : [...s.hidden, "知らせ"],
      };
    case "shuffle":
      return { ...s, log: record(s, "山をシャッフルした") };
    default:
      return { ...s, [a]: !s[a] };
  }
}

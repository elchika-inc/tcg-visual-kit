export const phases = [
  { name: "開始", message: "番の始まりです。寝ているカードを起こします。" },
  { name: "引く", message: "山札からカードを 1 枚引きます。" },
  { name: "主", message: "手札からカードを出せます。効果も使えます。" },
  { name: "戦闘", message: "場のカードで攻められます。" },
  { name: "終了", message: "番を終えます。相手の番になります。" },
] as const;
export const phaseDuration = 0.15;
export const historyLimit = 8;

export function nextPhase(index: number) {
  return (index + 1) % phases.length;
}

// 連打したときは、直前に描いた位置から移る。
export function highlightAt(from: number, to: number, elapsed: number) {
  if (!Number.isFinite(elapsed) || elapsed <= 0) return from;
  if (elapsed >= phaseDuration) return to;
  return from + (to - from) * (elapsed / phaseDuration);
}

export function appendHistory(
  rows: readonly string[],
  other: boolean,
  accepted: string | undefined,
) {
  if (!accepted) return rows;
  return [...rows.slice(1 - historyLimit), `${other ? "相手" : "あなた"}: ${accepted}`];
}

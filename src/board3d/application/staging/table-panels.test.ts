import { expect, test } from "bun:test";
import { appendHistory, highlightAt, nextPhase, phases } from "./table-panels";

test("開始から5回進める → 段と文が順に現れて開始に戻る", () => {
  let index = 0;
  const seen = [];
  for (let i = 0; i < 5; i++) {
    seen.push(phases[index]);
    index = nextPhase(index);
  }
  expect(seen).toEqual([
    { name: "開始", message: "番の始まりです。寝ているカードを起こします。" },
    { name: "引く", message: "山札からカードを 1 枚引きます。" },
    { name: "主", message: "手札からカードを出せます。効果も使えます。" },
    { name: "戦闘", message: "場のカードで攻められます。" },
    { name: "終了", message: "番を終えます。相手の番になります。" },
  ]);
  expect(index).toBe(0);
});

test("強調が途中から移る → 0.15秒で着き、終了から開始へも一方向に戻る", () => {
  const times = [NaN, -1, 0, 0.075, 0.15, 1];
  expect(times.map((t) => highlightAt(0.5, 2, t))).toEqual([0.5, 0.5, 0.5, 1.25, 2, 2]);
  expect(times.map((t) => highlightAt(4, 0, t))).toEqual([4, 4, 4, 2, 0, 0]);
});

test("あなたと相手が交互に動く → 新しい8行だけを受け付けた順に残す", () => {
  let rows: readonly string[] = [];
  for (let n = 1; n <= 10; n++) rows = appendHistory(rows, n % 2 === 0, String(n));
  expect(rows).toEqual([
    "あなた: 3",
    "相手: 4",
    "あなた: 5",
    "相手: 6",
    "あなた: 7",
    "相手: 8",
    "あなた: 9",
    "相手: 10",
  ]);
});

test("配るを1回受け付け、その後に動作の受け付けがない → 1行のまま", () => {
  const rows = appendHistory([], false, "配る");
  expect(appendHistory(rows, false, undefined)).toEqual(["あなた: 配る"]);
});

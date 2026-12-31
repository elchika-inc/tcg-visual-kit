# 盤面の場（位置・枚数・種類）を、定義で差し替えられるようにする ｜ 設計

- Issue: #26
- 起案日: 2026-12-31
- ステータス: 承認待ち
- 実装計画: [26-board-zones-plan.md](26-board-zones-plan.md)

## 1. 目的

盤面の部品を、いろいろな形の盤面で使えるようにする。場・山札・捨て札の位置と大きさ、場の枚数と並び、場の種類（新しい場を足すこと）を、盤面の「定義」1 つで決め、`Board3d` の引数で差し替えられる作りに変える。

利用者の言葉（2026-12-31）: 「これVisualKitなのでいろんな盤面に対応できる作りにしておきたい」。

## 2. 現状（2026-12-31 に main の abe28c5 で実測）

- 座標の出どころは `src/board3d/board-layout.ts` の `boardLayout(aspect)` だけ。戻り値は `{ width, depth, centerZ, slotWidth, slotHeight, field[5], deck, discard, opponent: { field[5], deck, discard } }`。
- 配置を外から渡せない。`BoardOptions`（`board-stage.ts`）に配置の項目が無く、`boardLayout(aspect)` を `board-stage.ts` の中で直接呼ぶ。
- 枠の大きさは、全部の場で 1 組（`slotWidth`・`slotHeight`）。
- マットの文字の位置は、文字の中身（`mat.ts` の `label === "場"`）で分かれる。
- 場の枚数は定数（`fieldCount = 5`）。並びの式は 5 枚前提（`(i - 2) * gap`）。
- 場の種類が、名前で埋まっている所:

| ファイル | 埋まり方 |
|---|---|
| `board-layout.ts` | `field`・`deck`・`discard` を名前で持つ |
| `board-state.ts` | `BoardState { deck; hand; field; discard }`。操作（`draw`・`play`・`discardCard`・`restock` など）が名前を直に読む |
| `mat.ts` | 描く枠を、名前で並べる |
| `board-stage.ts` | `place(side, {field, deck, discard}, …)`、当たりの値 `"deck" \| "discard"`、`pile`（自分の山札）に固定の `deckPose`・`returnToDeck`・`dealBatch`・`shuffleBatch`、山札の枚数札 2 つ。`state.field` を読む所が多い |
| `board-input.ts` | `Target = number \| "deck" \| "discard" \| …`。落とした先を `layout().field.findIndex` と `hitsDiscard` で見る |
| `staging/events.ts` | `eventFor(before, after)` が、4 つの場の差分を 1 つずつ見る |
| `staging/card-overlay.ts`・`card-overlay-layer.ts` | 点線の枠が `fieldCount` 個、`state.field[i]` を読む |
| `staging/screen-overlay.ts` | `side.field` を読む |
| `staging/strike-effects-layer.ts` | 当たった先の `discard` の座標を受け取る |
| `staging/camera-rig.ts` | `width`・`depth`・`centerZ` と `opponentHand`（奥の位置が定数 `fanZ = -7.65`）を読む |
| `board3d.tsx` | `data-deck`・`data-hand`・`data-field`・`data-discard`・`data-opponent-*` を書く |
| `motions.stories.tsx` | `board.dataset` の `deck`・`hand`・`field`・`opponentField` を読む |

- `hud/` の `state.ts` と `pack-opening/samples/sample-stage.ts` に出る `deck`・`discard` は、それぞれが自分で持つ別の状態。盤面の配置を読まない（この変更の外）。
- テストは `board-layout.test.ts`（9 件。位置・重なり・画角）と `board-state.test.ts`（11 件。操作）が、いまの形を直に読む。
- CI（`.github/workflows/ci.yml`）は、型検査とビルドだけを流す。

## 3. 決定

### K1. 盤面を「定義」で表す

```ts
type ZoneKind = "slot" | "stack" | "pile";

interface ZoneDef {
  id: string;        // 席の中で重ならない名前
  kind: ZoneKind;
  label: string;     // マットに書く文字。空なら書かない
  x: number;         // 卓の上の位置（自分の席から見た向き）
  z: number;
  width?: number;    // 枠の大きさ。無ければ、定義の既定
  height?: number;
  labelAt?: "inside" | "edge";   // 文字を、枠の中に書くか、枠の縁に書くか
}

interface BoardDef {
  slotWidth: number;   // 枠の大きさの既定
  slotHeight: number;
  self: ZoneDef[];
  opponent: ZoneDef[] | "mirror";   // "mirror" は、自分の側を向かいに写す
  bounds?: { width: number; depth: number; centerZ: number };   // 無ければ、枠の外接から計算する
}

type BoardSource = BoardDef | ((aspect: number) => BoardDef);
```

- 種類は 3 つ。
  - `slot`: 1 枚を置く場。表・裏、起きる・寝る、を持つ（いまの「場」の 1 枠）。
  - `stack`: 裏向きに積む束（いまの「山札」）。
  - `pile`: 表向きに重ねる束（いまの「捨て札」）。
- 場の「列」は、`slot` を並べて作る。並びを作る関数 `row(count, { z, gap, label, idPrefix })` を用意し、定義を書く手間を減らす。
- 画面の縦横比で形を変えたい時は、関数（`aspect` → 定義）で渡す。いまの「縦長なら幅と間隔を詰める」は、既定の定義の関数に入れる。
- 定義は、作る時に確かめる（`id` の重なり、大きさが正の数、`stack` が席に 1 つ以上）。間違いは、黙って直さず、例外で知らせる。

### K2. `Board3d` の引数で渡す

`BoardOptions` に `board?: BoardSource` を足す。渡さなければ、既定の定義（いまと同じ位置）を使う。既定の定義は `defaultBoard` として書き出し、利用者が、これを写して書き換えられるようにする。

### K3. 状態を、場の `id` ごとに持つ

```ts
interface BoardState {
  hand: number[];
  zones: Record<string, FieldCard | null | number[]>;   // slot は 1 枚か空、stack と pile は番号の列
}
```

- 操作は、場の `id` を受け取る: `draw(state, stackId)`、`play(state, cardId, slotId)`、`discardCard(state, slotId, pileId)`、`restock(state, slotId, stackId)`、`recall(state, slotId)`、`turn`・`flip`（`slotId`）。
- `initialBoard(def, seat)` が、定義から最初の状態を作る。カードは、席の最初の `stack` に入れる。
- 相手の自動の手（`advanceOpponent`）は、定義の順で最初の `stack`・最初の `pile`・`slot` の列を使う。

### K4. 動きは、「出どころと行き先の種類」で見分ける

`eventFor(before, after, def)` は、カードが動いた前後の場の種類で、動きを決める。

| 出どころ | 行き先 | 動き |
|---|---|---|
| `stack` | 手札 | `draw` |
| 手札 | `slot` | `play`（裏なら `back`） |
| `slot` | `pile` | `discard` |
| `slot` | `stack` | `restock` |
| `slot` | 手札 | `recall` |
| 同じ `slot` | — | `turn`・`wake`・`flip`（いまと同じ見分け） |

動きの名前（`Action` の 14 種）と、動きの式・長さ・見た目は、変えない。動きが使う座標（出どころと行き先の位置）は、場の `id` から引く。

### K5. 入力の当たりは、場の `id` で返す

`Target` の `"deck" | "discard" | number` を `{ zone: string }` に変える。

- `stack` をタップ → その束から引く。
- 手札を `slot` へ落とす → 出す。手札や `slot` のカードを `pile` へ落とす → 捨てる。`slot` のカードを `stack` へ落とす → 束へ戻す。
- 当たりの大きさは、その場の枠の大きさ。

### K6. 束が 2 つ以上ある時の「主」の決め方

配る・混ぜる（`deal`・`shuffle`）、当たって壊れたカードの行き先、相手の自動の手は、束を 1 つ選ぶ必要がある。定義の順で最初の `stack`・最初の `pile` を「主」とする。枚数の札は、全部の `stack` に付ける。

### K7. マット・点線の枠・カメラは、定義を回す

- マット（`mat.ts`）は、両方の席の場の全部に、枠と文字を描く。文字の位置は `labelAt` で決める（文字の中身で分けない）。
- 点線の枠（手札を引きずる間に出る）は、空いている `slot` の全部に出す。
- カメラの収まりは、`bounds`（無ければ、両方の席の枠の外接に、いまと同じ余白を足した物）で決める。相手の手札の奥の位置は、`bounds` の奥の端から決める（いまの定数 `-7.65` は、既定の定義で同じ値になる）。

### K8. 外へ出す印（`data-*`）

`board3d.tsx` は、いまの `data-deck`・`data-hand`・`data-field`・`data-discard`・`data-opponent-*` を、主の束と `slot` の列の値として、そのまま書く（見本とテストが読むため）。加えて、場ごとの中身を `data-zones`（JSON）に書く。

### K9. 見本

- 「盤面/動きの見本帳」に、盤面の形を切り替える操作を足す。形は 3 つ以上:
  1. 既定（1 列 5 枚・山札・捨て札）。
  2. 2 列（前の列と後ろの列で、枚数が違う）。
  3. 束を足した形（1 列 3 枚・山札 2 つ・捨て札・表向きの束をもう 1 つ）。
- 場の名前は、一般の語だけを使う（場・前列・後列・山札・捨て札・控え）。実在の商品の盤面の割り付け・固有の用語を写さない。形は、枚数と列の数を変えただけの物にする。

### K10. 文書

`src/board3d/README.md`（無ければ作る）に、定義の書き方（型・種類・`row`・既定の定義の写し方・束が 2 つ以上の時の決まり）を書く。`design/spec.md` の決定の表に D7 を足す。

## 4. 却下した案

- **座標だけを外から渡せるようにし、種類は固定のままにする案。** 捨てた理由: 利用者の問いは「新規に場を追加できるか」を含む。場を足すたびに 7 つのファイルを直す作りが残る。
- **場の種類を、利用者が関数で足せるようにする案（種類ごとに、置き方・当たり・動きを差し込む）。** 捨てた理由: 差し込みの口が、動きの式と結び付き、広くなりすぎる。3 つの種類で表せない盤面が実際に出てから、足す。
- **並べる種類（`row`: 1 つの場に何枚でも並ぶ）を、最初から入れる案。** 捨てた理由: 枚数で間隔が変わる置き方と、並びの中の位置を決める入力が、新しく要る。`slot` を並べる形で、列は作れる。要る時に足す（§6）。
- **状態の `deck`・`field`・`discard` を残し、足した場だけを別の入れ物に持つ案。** 捨てた理由: 動きの見分け・入力・配置が、2 つの道を持ち続ける。
- **3 人以上の席を入れる案。** 捨てた理由: 手札の扇・カメラ・相手の自動の手が、2 席を前提にしている。この Issue の外。

## 5. 裁定

- 2026-12-31: 利用者が、盤面をいろいろな形に対応できる作りにする、と決めた（上の言葉）。
- 対応する範囲（種類を 3 つで始める・席は 2 つのまま・3 段に分ける）は、この設計の承認で決まる。

## 6. 既知の限界

- 1 つの場に何枚でも並べる置き方（枚数で間隔が詰まる列）は、持たない。
- `slot` から別の `slot` へ動かす動きは、持たない（いまも無い）。
- 席は 2 つ。相手の側を別の形にする時は、`opponent` に場の列を書く（自動では写らない）。
- 手札の置き方（画面の下の扇、相手は卓の奥の扇）は、変えられない。
- 置けるか・出せるかを、ゲームの決まりで決める口は、持たない。空いている `slot` には、どれにも置ける。
- `BoardState` の形が変わる。このリポの外で `BoardState` を読むコードは、まだ無い（private で、配る物が無い）。

## 7. 検証

確かめ方は、実装計画の §6 に書く。要点:

- 既定の定義は、いまの `boardLayout()` と同じ座標を返す（縦横比 4 つで、数値を比べるテスト）。
- 既定の盤面は、変更の前と後の写真で、差が無い。
- 定義に場を 1 つ足すだけで、枠・文字・配置・当たり・動きが付く（定義だけを変えたテストと、見本の写真）。

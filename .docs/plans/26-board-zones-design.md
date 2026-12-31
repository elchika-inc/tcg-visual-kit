# 盤面の場（位置・枚数・種類）を、定義で差し替えられるようにする ｜ 設計

- Issue: #26
- 起案日: 2026-12-31
- ステータス: 承認済み（2026-12-31）
- 実装計画: [26-board-zones-plan.md](26-board-zones-plan.md)

## 1. 目的

盤面の部品を、いろいろな形の盤面で使えるようにする。場・山札・捨て札の位置と大きさ、場の枚数と並び、場の種類（新しい場を足すこと）を、盤面の「定義」1 つで決め、`Board3d` の引数で差し替えられる作りに変える。

利用者の言葉（2026-12-31）: 「これVisualKitなのでいろんな盤面に対応できる作りにしておきたい」。

## 2. 現状（2026-12-31 に main の abe28c5 で実測）

- 座標の出どころは `src/board3d/board-layout.ts` の `boardLayout(aspect)` だけ。戻り値は `{ width, depth, centerZ, slotWidth, slotHeight, field[5], deck, discard, opponent: { field[5], deck, discard } }`。
- 相手の側は、山札と捨て札が、自分の側を点 `(0, centerZ)` のまわりに半回転した位置にある。場の 5 枠は、左右が対称なので、位置は同じだが、並びの順は、自分と同じ「画面の左から右」。
- 配置を外から渡せない。`BoardOptions`（`board-stage.ts`）に配置の項目が無い。`Board3d`（`board3d.tsx`）は、引数を 1 つずつ取り出して `createBoardStage` へ渡し直し、Effect の依存の列にも 1 つずつ書いている。
- 枠の大きさは、全部の場で 1 組（`slotWidth`・`slotHeight`）。
- マットの文字の位置は、文字の中身（`mat.ts` の `label === "場"`）で分かれる。「場」は、枠の外の、卓の中心線の側（上下）。それ以外は、枠の外の、卓の左右の端の側。
- マットは、卓の幅が変わった時だけ作り直す（`board-stage.ts` の `resize`）。卓は、いつも `x = 0` を中心に置く。
- 場の枚数は定数（`fieldCount = 5`）。並びの式は 5 枚前提（`(i - 2) * gap`）。
- 最初の状態（`board-state.ts` の `initialBoard`・`initialOpponent`）は、両方の席とも、手札 5 枚・場 3 枚（表裏と向きが決まっている）・捨て札 1〜2 枚・山札 32 枚。カードの番号は、席のあいだで重ならない。
- 状態の操作は、カードの番号を受け取る（`turn(state, id)`・`discardCard(state, id)` など）。枠の番号を受け取るのは、出す先（`play(state, id, index)`）だけ。
- 入力（`board-input.ts`）の当たりの `number` は、カードの番号。いまある操作は、山札をタップして引く・手札を場の枠へ落として出す・場のカードを捨て札へ落として捨てる・横へ払って寝かせる（起こす）・2 度押しでめくる。捨て札への落としは、枠の中に加えて、束の一番上のカードへの当たりも見る（斜めから見ると、束の上が枠からはみ出すため）。手札から捨てる・場から山札へ戻す、の入力は無い（山札へ戻す動きは、見本帳の再生だけが使う）。
- 山札の束の厚みは、最初の枚数で作り、いまの枚数を最初の枚数で割って縮める（`board-card.ts` の `createDeck`、`board-stage.ts` の `place`）。
- 場の種類が、名前で埋まっている所:

| ファイル | 埋まり方 |
|---|---|
| `board-layout.ts` | `field`・`deck`・`discard` を名前で持つ |
| `board-state.ts` | `BoardState { deck; hand; field; discard }`。操作が名前を直に読む |
| `mat.ts` | 描く枠を、名前で並べる |
| `board-stage.ts` | `place(side, {field, deck, discard}, …)`、当たりの値 `"deck" \| "discard"`、自分の山札に固定の `deckPose`・`returnToDeck`・`dealBatch`・`shuffleBatch`、山札の枚数札 2 つ。`state.field` を読む所が多い |
| `board-input.ts` | `Target = number \| "deck" \| "discard" \| …`。落とした先を `layout().field.findIndex` と `hitsDiscard` で見る |
| `staging/events.ts` | `eventFor` が 4 つの場の差分を 1 つずつ見る。`sample`（見本の再生が呼ぶ）も、名前を直に読む |
| `staging/card-overlay.ts`・`card-overlay-layer.ts` | 点線の枠が `fieldCount` 個、`state.field[i]` を読む |
| `staging/screen-overlay.ts` | `side.field` を読む |
| `staging/strike-effects-layer.ts` | 当たった先の `discard` の座標を受け取る |
| `staging/camera-rig.ts` | `width`・`depth`・`centerZ` と `opponentHand`（奥の位置が定数）を読む |
| `board3d.tsx` | `data-deck`・`data-hand`・`data-field`・`data-discard`・`data-opponent-*` を書く |
| `motions.stories.tsx` | `board.dataset` の `deck`・`hand`・`field`・`opponentField` を読む |

- いまの形を直に読むテスト: `board-layout.test.ts`・`board-state.test.ts`・`staging/card-overlay.test.ts`・`staging/motion.test.ts`・`staging/screen-overlay.test.ts`・`staging/streaks.test.ts`・`staging/camera-rig.test.ts`・`staging/camera-pose.test.ts`。
- `hud/` の `state.ts` と `pack-opening/samples/sample-stage.ts` に出る `deck`・`discard` は、それぞれが自分で持つ別の状態。盤面の配置を読まない（この変更の外）。
- CI（`.github/workflows/ci.yml`）は、型検査とビルドだけを流す。

## 3. 決定

### K1. 盤面を「定義」で表す

```ts
type ZoneKind = "slot" | "stack" | "pile";
type Seat = "self" | "opponent";

interface ZoneDef {
  id: string;        // 席の中で重ならない名前
  kind: ZoneKind;
  label: string;     // マットに書く文字。空なら書かない
  x: number;         // 卓の上の位置（自分の席から見た向き）
  z: number;
  width?: number;    // 枠の大きさ。無ければ、定義の既定
  height?: number;
  labelAt?: "toward-center" | "beside";
}

interface BoardDef {
  slotWidth: number;   // 枠の大きさの既定
  slotHeight: number;
  centerZ: number;     // 卓の中心線。相手の側を写す時の軸にもなる
  self: ZoneDef[];
  opponent: ZoneDef[] | "mirror";
  width?: number;      // 卓の幅と奥行き。無ければ、枠から計算する
  depth?: number;
}

type BoardSource = BoardDef | ((aspect: number) => BoardDef);
```

- 種類は 3 つ。
  - `slot`: 1 枚を置く場。表・裏、起きる・寝る、を持つ（いまの「場」の 1 枠）。
  - `stack`: 裏向きに積む束（いまの「山札」）。
  - `pile`: 表向きに重ねる束（いまの「捨て札」）。
- 場の「列」は、`slot` を並べて作る。並びを作る関数 `row(count, { z, gap, label, idPrefix })` を用意する。
- `labelAt` は、いまの 2 つの置き方に、名前を付けた物。`"toward-center"` は、枠の外の、卓の中心線の側（いまの「場」）。`"beside"` は、枠の横の、卓の中央（x=0）の側。`x` が 0 の時は、右の側。無ければ、`slot` は `"toward-center"`、束は `"beside"`。離す幅の数値は、いまと同じ。
- `"mirror"` は、自分の側の場を、点 `(0, centerZ)` のまわりに半回転して写す。写したあとの `slot` は、`x` の小さい順（同じ `x` なら、中心線に近い順）に並べ直す。これで、相手の場の順は、いまと同じ「画面の左から右」になる。
- 卓の幅（無い時）は、両方の席の枠の端のうち、`x = 0` からいちばん遠い端までの距離の 2 倍に、いまと同じ余白を足した物。卓は、いつも `x = 0` を中心に置くので、片側に寄った形でも、枠が卓と画面の外へ出ない。奥行きは、枠の `z` の外接に、いまと同じ余白を足した物。
- 画面の縦横比で形を変えたい時は、関数（`aspect` → 定義）で渡す。**関数は、どの縦横比でも、同じ `id` と種類の列を返す。** 変えてよいのは、位置・大きさ・文字だけ。
- 定義は、作る時と、縦横比が変わった時に確かめる（`validateBoard`）: `id` が席の中で重ならない・大きさが正の数・どの席にも `stack` と `pile` が 1 つ以上・`slot` が 1 つ以上・前の定義と `id` と種類の列が同じ。間違いは、黙って直さず、例外で知らせる。

### K2. `Board3d` の引数で渡す

- `BoardOptions` に `board?: BoardSource` と `setup?: BoardSetup`（K3）を足す。渡さなければ、既定の定義（いまと同じ位置）と、既定の最初の並びを使う。
- `Board3d`（`board3d.tsx`）は、引数の取り出し・`createBoardStage` への渡し・Effect の依存の列に、この 2 つを足す。`board` と `setup` の入れ物が変わると、盤面を作り直す。使う側は、定義を、部品の外で作るか、作り置きする（文書に書く）。
- 既定の定義は `defaultBoard` として書き出す。

### K3. 状態を、場の `id` ごとに持つ

```ts
interface BoardState {
  hand: number[];
  zones: Record<string, FieldCard | null | number[]>;   // slot は 1 枚か空、stack と pile は番号の列
}

type BoardSetup = (def: BoardDef, seat: Seat) => BoardState;
```

- 操作は、第 2 引数に席の場の列 `zones: readonly ZoneDef[]`（`zonesOf(def, seat)` の戻り値）を受け取る。カードは、いまと同じく番号で指定する。`draw(state, zones, stackId?)`、`play(state, zones, cardId, slotId)`、`playBack(state, zones, cardId, slotId)`、`discardCard(state, zones, cardId, pileId?)`、`restock(state, zones, cardId, stackId?)`、`recall(state, zones, cardId)`、`turn(state, zones, cardId, sideways: boolean)`、`flip(state, zones, cardId)`、`advanceOpponent(state, zones, step)`。場の種類と、場の `id` を省いた時に使う主の束（K6）は、渡された場の列だけから決める。場の `id` が列か状態に無い時、種類が合わない時は、元の状態を同じ参照で返す。
- 最初の並びは、`BoardSetup` が作る。既定の `sampleSetup` は、いまの並びを、定義の順で当てはめる:
  - 手札は 5 枚。主の `pile` に、いまと同じ枚数。
  - `slot` は、定義の順で 1・3・4 番目（自分）、1・3・4 番目（相手）に、いまと同じ表裏と向きで置く。その番目の `slot` が無い時は、そのカードを主の `stack` へ入れる。
  - 残りは、主の `stack`。カードの番号は、いまと同じ（席のあいだで重ならない）。
  - 既定の定義では、いまの `initialBoard()`・`initialOpponent()` と、同じ中身になる。
- 相手の自動の手（`advanceOpponent`）は、主の `stack`・主の `pile` と、定義の順の `slot` を使う。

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

- 動きの名前（`Action` の 14 種）と、動きの式・長さ・見た目は、変えない。動きが使う座標（出どころと行き先の位置）は、動いた場の `id` から引く。
- 見本の再生が使う `sample(state, action, def)` も、種類で選ぶ形にする（最初にカードがある `slot`・最初の空の `slot`・主の束）。

### K5. 入力は、いまある操作だけを、場の `id` で回す

```ts
type Target = number | { seat: Seat; zone: string } | "close" | "blocked";
```

- `number` は、いまと同じ、カードの番号（長押し・引きずり・大きく見る、が使う）。
- `stack` をタップ → その束から引く（自分の席のどの `stack` でも）。
- 手札を、空いている `slot` へ落とす → その `slot` へ出す。
- `slot` のカードを `pile` へ落とす → その `pile` へ捨てる。当たりは、枠の中に加えて、その `pile` の一番上のカードへの当たりも見る（いまと同じ。どの `pile` にも付ける）。
- 当たりの大きさは、その場の枠の大きさ。
- 入力の種類は、足さない。手札から捨てる・`slot` から `stack` へ戻す、の入力は、いまも無く、この変更でも入れない。

### K6. 束が 2 つ以上ある時の「主」

配る・混ぜる（`deal`・`shuffle`）、山札へ戻す見本、当たって壊れたカードの行き先、相手の自動の手、場の `id` を省いた操作は、束を 1 つ選ぶ必要がある。定義の順で最初の `stack`・最初の `pile` を「主」とする。枚数の札は、全部の `stack` に付ける。

### K7. マット・束・点線の枠・カメラは、定義を回す

- マット（`mat.ts`）は、両方の席の場の全部に、枠と文字を描く。文字の位置は `labelAt` で決める。マットは、定義の中身（幅・枠の位置・大きさ・文字）のどれかが変わったら、作り直す。
- 束（`stack`）の厚みは、「1 枚の厚み × いまの枚数」で決め、最初の枚数で割らない。0 枚の束は、形を出さず、当たりも持たない。枚数の札は 0 を出す。0 枚の束に 1 枚を戻すと、形と当たりが出る。
- 点線の枠（手札を引きずる間に出る）は、自分の席の、空いている `slot` の全部に出す。
- カメラの収まりは、卓の幅・奥行き・`centerZ` で決める。相手の手札の奥の位置は、卓の奥の端から決める（既定の定義で、いまの定数と同じ値になる）。

### K8. 外へ出す印（`data-*`）

`board3d.tsx` は、いまの `data-deck`・`data-hand`・`data-field`・`data-discard`・`data-opponent-*` を、主の束と、定義の順の `slot` の値として、そのまま書く（見本とテストが読むため）。加えて、席ごと・場ごとの中身を `data-zones`（JSON）に書く。

### K9. 見本

- 「盤面/動きの見本帳」に、盤面の形を切り替える操作を足す。形は 3 つ以上:
  1. 既定（1 列 5 枚・山札・捨て札）。
  2. 2 列（前の列と後ろの列で、枚数が違う）。
  3. 束を足した形（1 列 3 枚・山札 2 つ・捨て札・表向きの束をもう 1 つ）。
- 場の名前は、一般の語だけを使う（場・前列・後列・山札・捨て札・控え）。実在の商品の盤面の割り付け・固有の用語を写さない。形は、枚数と列の数を変えただけの物にする。

### K10. 文書

`src/board3d/README.md`（無ければ作る）に、定義の書き方（型・種類・`row`・既定の定義の写し方・主の束・関数で渡す時の決まり・定義を作り置きすること）を書く。`design/spec.md` の決定の表に D7 を足す。

## 4. 却下した案

- **座標だけを外から渡せるようにし、種類は固定のままにする案。** 捨てた理由: 利用者の問いは「新規に場を追加できるか」を含む。場を足すたびに、多くのファイルを直す作りが残る。
- **場の種類を、利用者が関数で足せるようにする案（種類ごとに、置き方・当たり・動きを差し込む）。** 捨てた理由: 差し込みの口が、動きの式と結び付き、広くなりすぎる。3 つの種類で表せない盤面が実際に出てから、足す。
- **並べる種類（1 つの場に何枚でも並ぶ）を、最初から入れる案。** 捨てた理由: 枚数で間隔が変わる置き方と、並びの中の位置を決める入力が、新しく要る。`slot` を並べる形で、列は作れる。
- **状態の `deck`・`field`・`discard` を残し、足した場だけを別の入れ物に持つ案。** 捨てた理由: 動きの見分け・入力・配置が、2 つの道を持ち続ける。
- **入力の種類を足す案（手札から捨てる・場から山札へ戻す）。** 捨てた理由: いま無い操作で、状態の移り方・動きの見分け・卓からカードを外す処理（いまは見本帳の再生の中にある）を、新しく作ることになる。場を定義で回す、という目的の外。
- **3 人以上の席を入れる案。** 捨てた理由: 手札の扇・カメラ・相手の自動の手が、2 席を前提にしている。

## 5. 裁定

- 2026-12-31: 利用者が、盤面をいろいろな形に対応できる作りにする、と決めた（上の言葉）。
- 対応する範囲（種類を 3 つで始める・席は 2 つのまま・入力の種類は足さない・3 段に分ける）は、この設計の承認で決まる。

## 6. 既知の限界

- 1 つの場に何枚でも並べる置き方（枚数で間隔が詰まる列）は、持たない。
- `slot` から別の `slot` へ動かす・手札から捨てる・`slot` から `stack` へ戻す、の入力は、持たない。
- 席は 2 つ。相手の側を別の形にする時は、`opponent` に場の列を書く。
- 手札の置き方（画面の下の扇、相手は卓の奥の扇）は、変えられない。
- 卓は、いつも `x = 0` を中心に置く。片側に寄った形は、反対の側に空きができる。
- 置けるか・出せるかを、ゲームの決まりで決める口は、持たない。空いている `slot` には、どれにも置ける。
- 縦横比で、場の数や種類を変えることは、できない（位置・大きさ・文字だけ）。
- `BoardState` の形が変わる。このリポの外で `BoardState` を読むコードは、まだ無い（private で、配る物が無い）。

## 7. 検証

確かめ方は、実装計画の §6 に書く。要点:

- 既定の定義は、いまの `boardLayout()` と同じ座標を、既定の並びは、いまの最初の状態と同じ中身を返す。
- 既定の盤面は、変更の前と後の写真で、差が無い。動きは、再生の印（`data-motion`・`data-pose`）で比べる。
- 定義に場を足すだけで、枠・文字・配置・当たり・動きが付く（足した場を、実際に操作して確かめる）。

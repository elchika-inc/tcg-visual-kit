# 盤面の形と最初の並び

## 既定の 5 枚の列を 3 枚にする

`defaultBoard(横幅 / 高さ)` の戻り値を写し、山札と捨て札を残して列を入れ替える。次の例は横長の寸法で固定する。

```ts
import { type BoardDef, defaultBoard, row, validateBoard } from "./domain/board-def";

const def = defaultBoard(1.6);
const board: BoardDef = {
  ...def,
  self: [
    ...row(3, { z: -0.84, gap: 1.62, label: "場", idPrefix: "field" }),
    ...def.self.filter((zone) => zone.kind !== "slot"),
  ],
};
validateBoard(board);
```

`row(count, { z, gap, label, idPrefix })` は、中心を x = 0 に合わせ、左から中心間隔 `gap` で並べた `slot` の配列を返す。上の例の ID は `field0`、`field1`、`field2`。列を増やすときは列ごとに接頭辞と z を変える。

## 場と席

`ZoneDef` は場 1 つの定義。席の中で一意の `id`、種類 `kind`、表示名 `label`（空なら非表示）、中心位置 `x`（右が正）と `z`（手前が正）を書く。`width` と `height` で枠の大きさを上書きできる。`labelAt` は卓の中央側なら `"toward-center"`、横なら `"beside"`。

| kind | 置けるカード | 状態 |
| --- | --- | --- |
| slot | 1 枚 | 空なら null、あれば { id, sideways, back } |
| stack | 裏向きの束（山札） | カード ID の配列。末尾が上 |
| pile | 表向きの束（捨て札や控え） | カード ID の配列。末尾が上 |

`BoardDef` に枠の既定値 `slotWidth` と `slotHeight`、中心線 `centerZ`、自分の場の配列 `self`、相手の場 `opponent` を書く。相手には配列か、自分の配置を卓の中心で半回転する `"mirror"` を指定する。卓の `width` と `depth` を省くと両席の枠から計算する。

`BoardSource` は `BoardDef` または `(aspect: number) => BoardDef`。縦横比に応じて座標や寸法を変える場合も、両席で ID と種類の並びを保つ。定義や関数はコンポーネントの外で作り置きし、描画のたびに作り直さない。形を切り替えるときは `Board3d` の `key` も変える。

## 初期状態と操作

`setup` を省くと `sampleSetup` が両席の手札と場を用意する。次の例は自分だけ最初に 1 枚多く引く。

```tsx
import { cardFront } from "../shared/domain/card-face";
import { zonesOf } from "./domain/board-def";
import { type BoardSetup, draw, sampleSetup } from "./domain/board-state";
import { Board3d } from "./presentation/board3d";

const setup: BoardSetup = (def, seat) => {
  const state = sampleSetup(def, seat);
  return seat === "self" ? draw(state, zonesOf(def, seat)) : state;
};

<Board3d board={board} setup={setup} cards shadows foil imageUrl={(rarity) => cardFront(rarity)} />;
```

操作の第 1 引数はその席の状態、第 2 引数は `zonesOf(def, seat)` が返す場の列。束を省略すると定義順で最初の `stack` と最初の `pile` がそれぞれ主の束になる。別の束を使うときは `draw(state, zones, stackId)` や `discardCard(state, zones, cardId, pileId)` のように指定する。

## 検査

`validateBoard(def, previous?)` は次の場合に例外を投げる。

- どちらかの席に 3 種類のうち 1 つでも欠けている、または席内で ID が重なる。
- 中心線や場の座標が有限値でない。
- 枠の既定寸法、各枠の寸法、卓の幅や奥行きが正の有限値でない。
- 前の定義を渡したときに、どちらかの席で場の数、ID、種類の並びが変わった。

枠のはみ出しや文字の重なりは別に確認する。

# パック開封を 1 本の流れに絞り、束の姿を 2 通りから選べるようにする ｜ 実装計画

- Issue: #25（パック開封を「袋からケースまで」の 1 本に絞り、束の姿を 2 通りから選べるようにする）
- 起案日: 2026-12-31
- ステータス: 承認待ち

## 1. 目的

パック開封の見本を、「袋からケースまで」の流れ 1 本に絞る。開けたあとの束の姿を 2 通りから選べるようにし、レアのカードの演出は残す。

利用者の言葉（2026-12-31）: 「パック開封を厳選したい／流れは 袋からケースまで のみでOK／開封後のカードのまとまりは（画像 2 枚）この2パターンを選べるようにしてくれ／箱から一覧までのレアの演出も残したい」。

## 2. 現状（2026-12-31 に main の `abe28c5` で実測）

### 2.1 見本

| Storybook の題 | ファイル | 中身 |
|---|---|---|
| パック開封/シミュレーター | `src/pack-opening/simulator.stories.tsx` | 「流れ」の欄で、下の 3 つの流れを切り替える |
| パック開封/型を選んで試す | `src/pack-opening/samples/samples.stories.tsx` | 口の開け方・カードの出し方・最後を選ぶ流れ |
| パック開封/袋からケースまで | `src/pack-opening/real-flow/real-flow.stories.tsx` | 袋を開け、束をめくり、ケースへ入れる流れ。「開けたあと」を替えると、1 枚ずつ送って一覧へ並べる |
| パック開封/箱から一覧まで | `src/pack-opening/box-flow/box-flow.stories.tsx` | 箱からパックを選び、1 枚ずつ送って一覧へ並べる流れ。抽選・記録・封入率の画面を持つ |
| パック開封/部品/袋・ケース・音 | `real-pack/`・`real-case/`・`sound/` | 部品だけの見本 |

### 2.2 利用者の画像 2 枚と、いまの見本

Storybook の画面を開いて、画像と見比べた。

| 画像 | 当たる見本 | 作り |
|---|---|---|
| 1 枚目（白い背景の厚い束。側面に色の縞） | 「袋からケースまで」の、厚み「あり」・枠「なし」・11 枚 | カードが厚みのある板（`real-flow/card.ts` の `plate()`）。側面の色がレア度ごとに違う。背景は白（`real-pack/studio.ts` の `scene.background`） |
| 2 枚目（紺の背景に、ずらして重ねた薄い束。縁が虹色に光る） | 「型を選んで試す」の、カードの出し方「束で残す」 | カードは平面。1 枚ごとに、外周の内側へ細い帯を重ねる（`samples/stack-mesh.ts` の `rim()`。色は、カードの番号と位置から決める虹色）。1 枚ごとに、幅の 0.012 ずつ右上へずらす（`samples/stack.ts` の `stackSlot()`）。背景は紺 `0x101327`（`samples/sample-stage.ts`） |

### 2.3 レアの演出

「箱から一覧まで」の、1 枚ずつ送る時の演出（溜め・光の輪・粒・背景を暗くする・音）は、「袋からケースまで」の「開けたあと = 1 枚ずつ送って一覧へ」が、すでに同じ物を出している。

- `real-flow/list.ts` が、`box-flow/motion.ts` の `clamp`・`duration`・`follow`・`grid`・`lights`・`ratio`・`toss` を読む。
- `real-flow/stage.ts` が、`box-flow/visuals.ts` の `glow`（光の輪）・`particles`（粒）を読む。
- `box-flow/visuals.ts` は、`box-flow/motion.ts` の `burst`・`clamp`・`duration`・`lights`（型）・`random`・`ratio`・`spark`・`strength`・`Tier`（型）を読む。
- 段は、N = 0・R = 1・SR = 2・UR = 3（`real-flow/list.ts` の `tiers`）。段 4 は、「袋からケースまで」では出ない。

「箱から一覧まで」だけが持つ物: 箱・パックを選ぶ画面・抽選・残りのパック数・記録・封入率・「途中にもレア」の設定・段 4。

### 2.4 読み込みのつながり

- 2 つの見本（「型を選んで試す」「箱から一覧まで」）を消し、「シミュレーター」が「袋からケースまで」だけを読むようにすると、どの見本からも届かなくなるファイルが、テストを除いて 16 個・2,904 行ある。
- 消す範囲の中にあって、ほかから使われている物は、次の 3 つ。
  - `box-flow/motion.ts`・`box-flow/visuals.ts`（2.3 のとおり、「袋からケースまで」が読む）
  - `samples/slab.ts` の `slabLabel()`（`real-case/label.ts` が読む。3 行の関数）
  - `presentations/foil3d/card-mesh.ts` の `createCardFace()`（`src/board3d/board-card.ts` が読む）
- `src/pack-opening/real-pack/stack.ts`（袋の部品の見本の束）は、今回の対象ではない。

## 3. 決定の表

| 番号 | 決めたこと | 理由 |
|---|---|---|
| S1 | 見本「型を選んで試す」と「箱から一覧まで」を消す | 利用者が、流れは「袋からケースまで」だけでよいと言った |
| S2 | 「シミュレーター」から「流れ」の欄を消し、「袋からケースまで」の設定だけを並べる | 切り替える先が 1 つになるため |
| S3 | 設定の「厚み」（`depth`: `none`・`solid`）を、「束」（`stack`: `block`・`layers`）に替える。表示は、`block` が「厚い束」、`layers` が「重ねた束」 | 利用者が選びたいのは、束の姿の 2 通り。いまの「厚み: なし」（白い背景の平面の束）は、どちらの画像でもないので、無くす |
| S4 | 「厚い束」は、いまの「厚み: あり」と同じ姿にする。式・材質・背景を変えない | 画像の 1 枚目が、いまの姿そのものだった |
| S5 | 「重ねた束」は、平面のカードに、虹色の縁の帯を重ね、1 枚ごとに幅の 0.012 ずつ右上へずらす。縁の帯の式は、`samples/stack-mesh.ts` の `outline()` と `rim()` を `real-flow/card.ts` へ移して使う | 画像の 2 枚目の作りを、そのまま持ってくる |
| S6 | 「重ねた束」を選ぶと、舞台の背景を、最初から最後まで紺 `0x101327` にする。舞台の上の文字（操作の案内・「止めて見る」「動きを減らす」・読み上げの行）は、明るい色 `#eef2ff` にする | 画像の 2 枚目の背景が紺。束が出た時にだけ背景を替えると、流れの途中で画面の色が切り替わる |
| S7 | 縁の帯は、カードが束の中にある間だけ見せる。束から出るカード（ケースへ入る 1 枚、送られる 1 枚）は、出る動きに合わせて帯を消す。ケースの中と一覧では、帯を出さない | ケースと一覧の見た目を、束の姿によって変えないため |
| S8 | レアの演出は、「開けたあと = 1 枚ずつ送って一覧へ」（`after: "list"`）で残す。式と数値を変えない | 2.3 のとおり、「箱から一覧まで」と同じ式・同じ光と粒を、すでに使っている |
| S9 | 背景を暗くする式を、白が前提の `setScalar(1 - 0.97 * dark)` から、「元の背景の色 ×（1 − 0.97 × dark）」に替える | 紺の背景でも、同じ割合で暗くするため。白の背景では、いまと同じ値になる |
| S10 | `box-flow/motion.ts` と `box-flow/visuals.ts` のうち、「袋からケースまで」が使う物を、`real-flow/rare.ts`（式）と `real-flow/rare-visuals.ts`（光の輪と粒）へ移す。残りの `box-flow/` は、消す | 箱の流れのフォルダを残さずに、演出だけを残すため |
| S11 | `samples/` を、消す。`slabLabel()` は、`real-case/label.ts` の中へ移す | 使うのがそこだけのため |
| S12 | `presentations/foil3d/card-mesh.ts` を、`src/board3d/card-mesh.ts` へ移す。`presentations/` は、消す | 使うのが盤面だけになるため |
| S13 | 「袋からケースまで」の見本を 4 つにする（5 節の表）。いまある 3 つの id は、変えない | 束の姿 2 通りを、見本の一覧からすぐ開けるようにするため |
| S14 | canvas の印 `data-depth` を、`data-stack`（`block`・`layers`）に替える。手前のカードの縁の帯の濃さを、`data-rim`（小数 2 桁）で出す | 画面の検査で、束の姿と帯の出方を読めるようにするため |
| S15 | `design/spec.md` の決定の表に、D7 を足す | 仕様の正本に、見本の流れを 1 本にしたことを残すため |

## 4. 実施内容

コミットは、次の 4 つに分ける。どのコミットも、型検査・lint・テストが通る状態にする。

### 4.1 コミット 1: 2 つの見本を消し、シミュレーターを 1 本にする

1. `src/pack-opening/samples/samples.stories.tsx` と `src/pack-opening/box-flow/box-flow.stories.tsx` を消す。
2. `src/pack-opening/simulator.stories.tsx` から、「流れ」の欄、`BoxStage`・`Demo`・`rows`・`current` の読み込み、流れごとの分岐を消す。「袋からケースまで」の欄（枚数・厚み・枠・開けたあと・止めて見る）と、共通の欄（動きを減らす・最初からやり直す）は、残す。根の `data-flow` は、値を `real-flow` に固定して残す（`simulator.css` の `[data-flow]` の規則が効き続けるようにする）。
3. `src/pack-opening/simulator.css` から、`.box-flow` を含む規則を消す。
4. `.storybook/preview.ts` の見本の並びから、「箱から一覧まで」と「型を選んで試す」を消す。

### 4.2 コミット 2: 使われなくなったコードを消し、残す部品を移す

1. `src/pack-opening/real-flow/rare.ts` を作り、`box-flow/motion.ts` から、次の物を、式と数値を変えずに移す: `Tier`・`strength`・`duration`・`ratio`・`time`・`clamp`・`follow`・`lights`・`burst`・`random`・`spark`・`toss`・`grid`。これらが中で使っている、輸出していない物も移す。移した物のうち、移したあとにどこからも使われない物は、消す。
2. `src/pack-opening/real-flow/rare-visuals.ts` を作り、`box-flow/visuals.ts` から、`glow` と `particles` と、この 2 つが中で使う物を、式と数値を変えずに移す。`deck`・`labels`・`colors` は、移したあとにどこからも使われなければ、移さない。
3. `box-flow/motion.test.ts` のうち、1 で移した物を試すテストを、`real-flow/rare.test.ts` へ移す。期待の値は、変えない。
4. `real-flow/list.ts`・`real-flow/list.test.ts`・`real-flow/stage.ts` の読み込み先を、`./rare`・`./rare-visuals` に替える。
5. `samples/slab.ts` の `slabLabel()` を、`real-case/label.ts` の中へ移し（輸出しない）、`../samples/slab` の読み込みを消す。`samples/slab.test.ts` の `slabLabel` のテスト 1 件は、名前を「サンプルカード」に替えて、`real-case/label.test.ts` へ移す。このために、`slabLabel` を輸出する必要があれば、輸出する。
6. `presentations/foil3d/card-mesh.ts` を、`src/board3d/card-mesh.ts` へ移す。中の読み込みの相対パスと、`src/board3d/board-card.ts` の読み込み先を直す。`createCard()` は、移したあとにどこからも使われなければ、消す。
7. `src/pack-opening/box-flow/`・`src/pack-opening/samples/`・`src/pack-opening/presentations/` を、フォルダごと消す。

### 4.3 コミット 3: 束の姿を 2 通りにする

1. `real-flow/motion.ts`
   - `Settings` の `depth: "none" | "solid"` を、`stack: "block" | "layers"` に替える。型 `Stack = "block" | "layers"` を輸出する。
   - `slot`・`packed`・`flip` の、真偽値の引数 `solid` を、`stack: Stack` に替える（既定値を持たせない）。`block` の時の値は、いまの `solid = true` の時と同じ。`layers` の時は、`x` と `y` を `width * 0.012 * i`、`z` を `0.01 - i * 0.005`（いまの `solid = false` と同じ）にする。
2. `real-flow/card.ts`
   - `card()` の引数 `solid` を、`stack: Stack` に替える。`block` は、いまの `solid = true` と同じ（`plate()`）。`layers` は、いまの `solid = false` と同じ平面に、縁の帯を足す。
   - 縁の帯は、`samples/stack-mesh.ts` の `outline()` と `rim()` を、消す前にここへ移して作る。元は、カードの幅が 1 の単位。ここでは、カードの幅が `width` なので、帯の形の全部の長さに `width` を掛ける（帯の幅は `0.012 * width`、角の丸みは `(3 / 63) * width`）。色の式（色相 = `index * 0.17 + (x + y) * 0.28`。`x`・`y` は、幅が 1 の単位に直した値）と、彩度 0.94・明るさ 0.68 は、変えない。帯は、カードの面より `0.001` 手前に置く。
   - `card()` の返す物に、帯の濃さを変える関数 `setRim(value: number)`（0〜1。範囲の外は、0 と 1 に切る）を足す。`block` の時は、何もしない関数にする。
3. `real-flow/stage.ts`
   - `depth` を `stack` に替える。`const solid = depth === "solid"` と、`solid` を渡している所を、`stack` を渡す形に替える。
   - `stack === "layers"` の時、舞台を作った直後に、`scene.background` を `0x101327` にする。
   - 背景を暗くする行（いまの 384 行目）を、S9 の式に替える。元の背景の色は、舞台を作った時に 1 回だけ覚える。
   - 縁の帯の濃さ（S7）: 束の中にあるカードは 1。ケースへ入る 1 枚は、`casing` の進み `p` に対して `1 - p`。送られる 1 枚は、`sending` の進み `p` に対して `1 - p`。ケースに入ったあと・表を見せている間・一覧に並んだあとは 0。左右へ飛んで消えるカードは、1 のまま（カードごと見えなくなる）。
   - canvas の `data-depth` を `data-stack` に替え、`data-rim` に、いちばん手前のカードの帯の濃さを、小数 2 桁で出す（`block` の時は `0.00`）。
4. `real-flow/real-flow.tsx`
   - 文字の色 `#172947` を、`stack === "layers"` の時だけ `#eef2ff` にする。
   - `simulator.css` の `.case-hint` の背景（`#fffffff2`）が、紺の背景の上で文字を読めなくしないことを、画面で確かめる。読めなければ、`layers` の時の背景を `#101327f2` にする。
5. `real-flow/real-flow.stories.tsx`・`simulator.stories.tsx`
   - 欄「厚み」を、「束」（「厚い束」「重ねた束」）に替える。
   - 見本を、5 節の表のとおりにする。
6. テスト
   - `real-flow/full.test.ts` の「厚みを切り替える」のテストを、`block` と `layers` の 2 通りに書き直す。`block` の期待の値は、いまの `solid = true` の値のまま。`layers` は、`x`・`y` が `width * 0.012 * i` であることを足す。
   - `slot`・`packed`・`flip` を呼んでいる、ほかのテストの引数を、`stack` に替える。期待の値は、変えない。

### 4.4 コミット 4: 文書

1. `design/spec.md` の決定の表に、次の行を足す。

   `| D7 | 2026-12-31 | パック開封の見本の流れは、「袋からケースまで」の 1 本。開けたあとの束の姿は、「厚い束」と「重ねた束」の 2 通りから選ぶ。レアの演出は、1 枚ずつ送って一覧へ並べる時に出す | 利用者が、流れを 1 本に絞ると決めた |`

2. この計画書のステータスを、「実装済み」にする。実装の中で計画と違えた所があれば、「8. 実装の記録」の節を足して書く。

## 5. 見本（「パック開封/袋からケースまで」）

| id | 名前 | 枚数 | 束 | 枠 | 開けたあと |
|---|---|---|---|---|---|
| `packopening-realflow--flow` | Flow（いまのまま） | 5 | 厚い束 | なし | ケースへ |
| `packopening-realflow--full` | Full（いまのまま） | 11 | 厚い束 | あり | ケースへ |
| `packopening-realflow--layers` | 重ねた束（新しい） | 11 | 重ねた束 | なし | ケースへ |
| `packopening-realflow--list` | 一覧まで（いまのまま） | 11 | 厚い束 | あり | 一覧へ |

「シミュレーター」の初めの値は、11 枚・厚い束・枠あり・一覧へ（束のほかは、いまのまま）。

## 6. スコープ外

- 袋・ケース・音の部品の見た目と式を変えること。
- カードの表と裏、光り方、枠の式を変えること。
- 盤面とカードの見本を変えること（`board-card.ts` の読み込み先の付け替えは、除く）。
- レアの演出の式・数値・音を変えること。
- ケースへ入れる流れの最後の 1 枚に、レアの演出を足すこと（7 節の 1）。
- 画像・フォント・音のファイルを足すこと。
- `.docs/plans/` の、前の計画書を書き直すこと（消したファイルの名前が残るが、過去の記録として残す）。

## 7. 既知の限界と、選ばなかった案

1. **レアの演出が出るのは、「一覧へ」の流れだけ。** 束をめくってケースへ入れる流れでは、最後の 1 枚（UR）にも演出は出ない。利用者の「箱から一覧までのレアの演出も残したい」を、「いまある演出を消さない」と読んだ。「ケースへ入れる流れにも演出を付ける」と読むなら、別の Issue にする（めくる動きと溜めの動きを、つなぐ設計が要る）。
2. **「箱から一覧まで」だけが持つ物は、消える。** 箱・パックを選ぶ画面・抽選・残りのパック数・記録・封入率・「途中にもレア」の設定・段 4 の演出。
3. **いまの「厚み: なし」の姿（白い背景の平面の束）は、無くなる。** 選べるのは、2 通りだけになる。
4. **「重ねた束」では、袋を開ける所から、背景が紺になる。** 選ばなかった案: 束が出た時にだけ紺へ替える（流れの途中で、画面の色が切り替わる）。白い背景のまま、縁の帯だけを足す（白の上では、虹色の帯が薄く見え、画像の姿にならない）。
5. **「重ねた束」の、床の影は、ほとんど見えない。** 影の色が濃い青で、紺の背景と近いため。影の式は、変えない。
6. **縁の帯は、カードの表の側からだけ見える。** めくる途中で裏が見える間は、帯が見えない。元の見本と同じ。

## 8. 検証

### 8.1 コマンド（実装者が、コミットごとに流す）

```
bun run typecheck
bun run check
bun run test
bun run build
```

- 期待: どれも exit 0。`bun run test` は、失敗 0。変更の前の件数は、699 件（2026-12-31 に、Mac で実測）。消したテストの分だけ、件数は減る。
- 実装を Windows の機械で流す時は、変更の前から 1 件が落ちる（`src/pack-opening/real-pack/motion.test.ts:19`。小数の最後の 1 桁の差）。落ちるのがこの 1 件だけなら、進めてよい。

### 8.2 消えたことの検査（最後のコミットのあとに流す）

```
git grep -n -E "box-flow|pack-opening/samples|/samples/|presentations|foil3d" -- src .storybook
```

- 期待: 出力 0 行、exit 1。
- この検査が当たることの確かめ: 変更の前の main で流すと、`src/board3d/board-card.ts:2` などが出る（2026-12-31 に実測）。

```
git grep -n -E "depth: \"(none|solid)\"|data-depth|dataset\.depth" -- src
```

- 期待: 出力 0 行、exit 1。
- この検査が当たることの確かめ: 変更の前の main で流すと、`src/pack-opening/real-flow/real-flow.stories.tsx:12` などが出る。

### 8.3 画面（司令塔が、完了ゲートで確かめる）

`bun run build` の出力（`storybook-static`）を開いて、次を確かめ、写真を撮る。写真は、PR からたどれる所に置く。

| 見本と操作 | 確かめること |
|---|---|
| `packopening-realflow--full`。束が出る所（`data-phase="browsing"`）まで進める | `data-stack="block"`。背景が白。変更の前の写真と、束の姿が同じ |
| `packopening-realflow--layers`。同じ所まで進める | `data-stack="layers"`・`data-rim="1.00"`。背景が紺。カードがずれて重なり、縁が虹色。利用者の画像の 2 枚目と見比べる |
| `packopening-realflow--layers`。最後（`data-phase="cased"`）まで進める | 流れが最後まで進む。`data-rim="0.00"`。ケースの見た目が、`--full` の最後と同じ |
| `packopening-realflow--list`。最後の 1 枚（UR）を送る | 溜め・光の輪・粒・背景が暗くなる（`data-dark` が 0 より大きくなる）。変更の前の写真と同じ |
| `packopening-realflow--list` に、引数 `stack:layers` を付ける。最後（`data-phase="listed"`）まで進める | 流れが最後まで進む。紺の背景で、演出が出る。一覧のカードに、縁の帯が無い |
| `packopening-simulator--preview` | 「流れ」の欄が無い。「束」の欄で、2 通りを切り替えられる |
| 盤面の見本（`board3d` のどれか 1 つ） | カードの表が、変更の前と同じに出る |
| Storybook の見本の一覧 | 「型を選んで試す」「箱から一覧まで」が無い |

## 9. レビューの記録

（PR を作る前のレビューのあとに書く）

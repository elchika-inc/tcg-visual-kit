# パック開封を 1 本の流れに絞り、束の姿を 2 通りから選べるようにする ｜ 実装計画

- Issue: #25（パック開封を「袋からケースまで」の 1 本に絞り、束の姿を 2 通りから選べるようにする）
- 起案日: 2026-12-31
- ステータス: 実装済み（2026-12-31。利用者の答え「承認してマージ」。「最後の 1 枚」を選ぶ欄は、足さない）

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

- 演出が出るのは、最後の 1 枚だけ（`real-flow/stage.ts` の `level` は、最後の 1 枚の段）。5 枚でも 11 枚でも、最後の 1 枚は UR（`real-flow/motion.ts` の `orders`）。つまり、「袋からケースまで」で見られる演出は、いまも UR の 1 通りだけ。

「箱から一覧まで」だけが持つ物: 箱・パックを選ぶ画面・抽選・残りのパック数・記録・封入率・演出の段を選ぶ欄（抽選・0〜4）・「途中にもレア」の設定・段 4。

### 2.4 読み込みのつながり

- 2 つの見本（「型を選んで試す」「箱から一覧まで」）を消し、「シミュレーター」が「袋からケースまで」だけを読むようにすると、消す 3 つのフォルダ（`box-flow/`・`samples/`・`presentations/`）の、テストを除いたファイルは 28 個・4,277 行（`wc -l`）。このうち、下の 3 つだけを移して残す。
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
| S5 | 「重ねた束」は、平面のカードに、虹色の縁の帯を重ね、1 枚ごとに幅の 0.012 ずつ右上へずらす。縁の帯の式は、`samples/stack-mesh.ts` の `outline()` と `rim()` を `real-flow/card.ts` へ移して使う。帯の材質には `toneMapped: false` を足す（移す先の舞台はトーンマッピングを掛け、元の舞台は掛けないため。カードの面も `toneMapped: false`） | 画像の 2 枚目の作りを、そのまま持ってくる |
| S6 | 「重ねた束」を選ぶと、舞台の背景を、最初から最後まで紺 `0x101327` にする。舞台の上の文字（操作の案内・「止めて見る」「動きを減らす」・読み上げの行）は、明るい色 `#eef2ff` にする。縦長の画面で操作の案内に敷く背景は、`#101327f2` にする | 画像の 2 枚目の背景が紺。束が出た時にだけ背景を替えると、流れの途中で画面の色が切り替わる |
| S7 | 縁の帯は、カードが束の中にある間だけ見せる。束から出るカード（ケースへ入る 1 枚、送られる 1 枚、表を見せる最後の 1 枚）は、出る動きに合わせて帯を消す。ケースの中と一覧では、帯を出さない。濃さは、毎フレーム、流れの段から決める（4.3 の 3 の表） | ケースと一覧の見た目を、束の姿によって変えないため |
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
2. `src/pack-opening/simulator.stories.tsx` から、「流れ」の欄、`BoxStage`・`Controls`・`Demo`・`rows`・`current` の読み込み、流れごとの分岐、状態 `flow`・`sample`・`stopped`・`box`・`target`（`mount`）、`ref={mount}` の `div` とその上のコメントを消す。`RealStage` は、条件なしで描く。「動きを減らす」は、独立の状態 `const [reduced, setReduced] = useState(preferred)` に載せ替える（いまは、`box-flow` の型 `Controls` を持つ状態 `box` の中にある）。「袋からケースまで」の欄（枚数・厚み・枠・開けたあと・止めて見る）と、共通の欄（動きを減らす・最初からやり直す）は、残す。根の `data-flow` は、値を `real-flow` に固定して残す（`simulator.css` の `[data-flow]` の規則が効き続けるようにする）。
3. `src/pack-opening/simulator.css` から、`.box-flow` を含む規則を消す。
4. `.storybook/preview.ts` の見本の並びから、「箱から一覧まで」と「型を選んで試す」を消す。

### 4.2 コミット 2: 使われなくなったコードを消し、残す部品を移す

1. `src/pack-opening/real-flow/rare.ts` を作り、`box-flow/motion.ts` から、次の物を、式と数値を変えずに移す: `Tier`・`strength`・`duration`・`ratio`・`time`・`clamp`・`follow`・`lights`・`burst`・`random`・`spark`・`toss`・`grid`。`lights` が中で使う `charge`・`hit`（輸出されている）と、これらが中で使っている、輸出していない物も移す。移した物のうち、移したあとにどこからも使われない物は、消す。
2. `src/pack-opening/real-flow/rare-visuals.ts` を作り、`box-flow/visuals.ts` から、`glow` と `particles` と、この 2 つが中で使う物を、式と数値を変えずに移す。`colors` は、`glow` と `particles` が使うので移す。`deck`・`labels` は、移さない。
3. `box-flow/motion.test.ts` のうち、1 で移した物（`charge`・`hit` を含む）を試すテストを、`real-flow/rare.test.ts` へ移す。期待の値は、変えない。
4. `real-flow/list.ts`・`real-flow/list.test.ts`・`real-flow/stage.ts` の読み込み先を、`./rare`・`./rare-visuals` に替える。
5. `samples/slab.ts` の `slabLabel()` を、`real-case/label.ts` の中へ移して輸出し、`../samples/slab` の読み込みを消す。`samples/slab.test.ts` の `slabLabel` のテスト 1 件は、名前を「サンプルカード」に替えて、`real-case/label.test.ts` へ移す（`cardName` は `src/shared/card-face.ts` の値）。
6. `presentations/foil3d/card-mesh.ts` を、`src/board3d/card-mesh.ts` へ移す。中の読み込みの相対パスと、`src/board3d/board-card.ts` の読み込み先を直す。`createCard()` は、使うのが `samples/` だけなので消し、それで余る読み込み（`DrawnCard`・`FoilLight`・`STATIC_LIGHT` など）も消す（lint が、使わない読み込みをエラーにする）。
7. `src/pack-opening/box-flow/`・`src/pack-opening/samples/`・`src/pack-opening/presentations/` を、フォルダごと消す。

### 4.3 コミット 3: 束の姿を 2 通りにする

1. `real-flow/motion.ts`
   - `Settings` の `depth: "none" | "solid"` を、`stack: "block" | "layers"` に替える。型 `Stack = "block" | "layers"` を輸出する。
   - `slot`・`packed`・`flip` の、真偽値の引数 `solid` を、`stack: Stack` に替える（既定値を持たせない）。`block` の時の値は、いまの `solid = true` の時と同じ。`layers` の時は、`slot` の `x` と `y` を `width * 0.012 * i` にし、ほかの分岐（`slot` の `z`、`packed` の `count === 5 && !solid` と `thickness` の引き算、`flip` の `lift`）は、全部いまの `solid = false` と同じにする。
   - `real-flow/list.ts` の `inStack(index, solid, half, elapsed)` の引数 `solid` も、`stack: Stack` に替える。`list.ts` の、引数なしの `slot(0)` 2 か所（`lastCard`・`inGrid`）は、`slot(0, "block")` と書く（0 番目は、どちらの束でも同じ値）。
2. `real-flow/card.ts`
   - `card()` の引数 `solid` を、`stack: Stack` に替える。`block` は、いまの `solid = true` と同じ（`plate()`）。`layers` は、いまの `solid = false` と同じ平面に、縁の帯を足す。
   - 縁の帯は、`samples/stack-mesh.ts` の `outline()` と `rim()` を、消す前にここへ移して作る。元は、カードの幅が 1 の単位。ここでは、カードの幅が `width` なので、帯の形の全部の長さに `width` を掛ける（帯の幅は `0.012 * width`、角の丸みは `(3 / 63) * width`）。色の式（色相 = `index * 0.17 + (x + y) * 0.28`。`x`・`y` は、幅が 1 の単位に直した値）と、彩度 0.94・明るさ 0.68、`setHSL` の第 4 引数 `SRGBColorSpace` は、変えない。材質は、元の `MeshBasicMaterial({ vertexColors: true, transparent: true })` に `toneMapped: false` を足す（S5）。帯は、カードの面より `0.001` 手前に置く。`card()` の `dispose()` で、帯の形と材質も捨てる。
   - `card()` の返す物に、帯の濃さを変える関数 `setRim(value: number)`（0〜1。範囲の外は、0 と 1 に切る）を足す。`block` の時は、何もしない関数にする。
3. `real-flow/stage.ts`
   - `depth` を `stack` に替える。引数の既定値は、`stack = "block"`。`const solid = depth === "solid"` と、`solid` を渡している所（`list.inStack` を含む）を、`stack` を渡す形に替える。
   - `stack === "layers"` の時、舞台を作った直後に、`scene.background` を `0x101327` にする。
   - 背景を暗くする行（いまの 384 行目）を、S9 の式に替える。元の背景の色は、舞台を作った時に 1 回だけ覚える（`layers` の時は、紺に替えたあとの色を覚える）。
   - 縁の帯の濃さ（S7）は、毎フレーム、カードごとに、流れの段から決めて `setRim()` へ渡す（状態として覚えない。袋へ戻った時も、段が変われば 1 に戻る）。下の表で、`clamp` は 0〜1 に切る関数。

     | 段 | 対象のカード | 濃さ |
     |---|---|---|
     | `casing` | ケースへ入る最後の 1 枚 | `1 - p`（`p` は `advanceCase` が進める値） |
     | `cased` | 同じ 1 枚 | 0 |
     | `sending` | 送られる 1 枚（`flow.seen` 番目） | `1 - clamp(elapsed / list.lengthOf("sending", level, options.reduced))` |
     | `reveal` | 最後の 1 枚 | `options.reduced` なら 0。そうでなければ `1 - clamp(reveal / 0.2)`（`reveal` は、この段に入ってからの秒数。最後の 1 枚は「送る」段を通らず、じかにこの段へ入るため、ここで 0.2 秒かけて消す） |
     | `shown`・`listing`・`listed`・`focus` | 全部 | 0 |
     | 上のどれでもない | 全部（袋の中、束の中、めくっている途中、左右へ飛んで消える途中） | 1 |
   - canvas の `data-depth` を `data-stack` に替え、`data-rim` に、いちばん手前のカードの帯の濃さを、小数 2 桁で出す（`block` の時は `0.00`）。いちばん手前は、`topIndex()` の返すカード。
4. `real-flow/real-flow.tsx`
   - 引数 `depth` を `stack` に替える。
   - 根の `div` に、属性 `data-backdrop`（`block` は `white`、`layers` は `navy`）を足す。文字の色 `#172947` を、`layers` の時だけ `#eef2ff` にする。
   - `simulator.css` の、縦長の画面の規則に、`[data-flow] [data-backdrop=navy] .case-hint {background:#101327f2}` を、いまの `.case-hint` の規則のあとに足す（いまの背景 `#fffffff2` のままだと、明るい文字が白の上に乗って読めない）。
5. `real-flow/real-flow.stories.tsx`・`simulator.stories.tsx`
   - 欄「厚み」を、「束」（「厚い束」「重ねた束」）に替える。
   - 見本を、5 節の表のとおりにする。
6. テスト
   - `real-flow/full.test.ts` の「厚みを切り替える」のテストを、`block` と `layers` の 2 通りに書き直す。`block` の期待の値は、いまの `solid = true` の値のまま。`layers` は、`x`・`y` が `width * 0.012 * i` であることを足す。
   - `slot`・`packed`・`flip`・`inStack` を呼んでいる、ほかのテストの引数を、`stack` に替える。`true` は `"block"`、`false` と引数なし（`real-flow/motion.test.ts` の全部）は `"layers"` にする。期待の値は、変えない（`motion.test.ts` の期待は、`slot` との比較と大小の比較なので、`x`・`y` のずれが 0.012 になっても通る見込み。通らないテストがあれば、期待の値を書き換えずに、ask で止まる）。

### 4.4 コミット 4: 文書

1. `design/spec.md` の決定の表に、次の行を足す。

   `| D7 | 2026-12-31 | パック開封の見本の流れは、「袋からケースまで」の 1 本。開けたあとの束の姿は、「厚い束」と「重ねた束」の 2 通りから選ぶ。レアの演出は、1 枚ずつ送って一覧へ並べる時に出す | 利用者が、流れを 1 本に絞ると決めた |`

2. この計画書のステータスを、「実装済み」にする。実装の中で計画と違えた所があれば、末尾に「10. 実装の記録」の節を足して書く。

## 5. 見本（「パック開封/袋からケースまで」）

| id | 名前 | 枚数 | 束 | 枠 | 開けたあと |
|---|---|---|---|---|---|
| `packopening-realflow--flow` | Flow（id はいまのまま。束は、いまの平面から厚い束に変わる） | 5 | 厚い束 | なし | ケースへ |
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
2. **「箱から一覧まで」だけが持つ物は、消える。** 箱・パックを選ぶ画面・抽選・残りのパック数・記録・封入率・演出の段を選ぶ欄・「途中にもレア」の設定・段 4 の演出。
   - **見本で出せる演出は、UR の 1 通りだけになる。** R と SR の演出は、式とテストは残るが、最後の 1 枚がいつも UR なので、どの見本からも出せなくなる（いまは、「箱から一覧まで」の欄で段を選べる）。選ばなかった案: 「袋からケースまで」に「最後の 1 枚」の欄（N・R・SR・UR）を足す。利用者の依頼に無い欄なので、計画には入れず、承認の時に利用者へ聞く。足すと決まれば、この計画の 4.3 に項目を足す。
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

下の 2 本は、bash の書き方。司令塔が、完了ゲートで、PR の head に対して流す（実装者の機械のシェルが違う時は、実装者は流さなくてよい）。

```
git grep -n -E "box-flow|pack-opening/samples|/samples/|presentations|foil3d" -- src .storybook
```

- 期待: 出力 0 行、exit 1。
- この検査が当たることの確かめ: 変更の前の `abe28c5` で流すと、24 ファイルに当たる。残すファイルの当たり（`src/board3d/board-card.ts`、`real-case/label.ts`、`real-flow/list.ts`・`list.test.ts`・`stage.ts`、`simulator.css`、`simulator.stories.tsx`）は、全部、この計画が直す行（2026-12-31 に実測）。

```
git grep -n -E "depth: \"(none|solid)\"|depth === \"solid\"|Settings\[\"depth\"\]|depth = \"none\"|\{ count, depth, frame" -- src
```

- 期待: 出力 0 行、exit 1。
- この検査が当たることの確かめ: 変更の前の `abe28c5` で流すと、9 行が出る（`real-flow/motion.ts:13`、`real-flow/real-flow.stories.tsx:12`・`:30`・`:34`、`real-flow/real-flow.tsx:32`、`real-flow/stage.ts:37`・`:40`、`simulator.stories.tsx:24`・`:82`。2026-12-31 に実測）。
- この検査は、canvas の印の名前までは見ない（印は `Object.assign(canvas.dataset, { … })` で書かれ、`data-depth` という文字はコードに無い）。印は、8.3 の画面で見る。

### 8.3 画面（司令塔が、完了ゲートで確かめる）

`bun run build` の出力（`storybook-static`）を開いて、次を確かめ、写真を撮る。写真は、PR からたどれる所に置く。

| 見本と操作 | 確かめること |
|---|---|
| `packopening-realflow--full`。束が出る所（`data-phase="browsing"`）まで進める | `data-stack="block"`。canvas に `data-depth` が無い。背景が白。変更の前の写真と、束の姿が同じ |
| `packopening-realflow--flow`。同じ所まで進める | 5 枚の厚い束が出る。袋の中で、束が袋からはみ出さない |
| `packopening-realflow--layers`。同じ所まで進める | `data-stack="layers"`・`data-rim="1.00"`。背景が紺。カードがずれて重なり、縁が虹色。袋を開ける前に、束が袋からはみ出さない。利用者の画像の 2 枚目と見比べる |
| `packopening-realflow--layers`。最後（`data-phase="cased"`）まで進める | 流れが最後まで進む。`data-rim="0.00"`。ケースの見た目が、`--full` の最後と同じ |
| `packopening-realflow--list`。最後の 1 枚（UR）を送る | 溜め・光の輪・粒・背景が暗くなる（canvas の `data-dark` が 0 より大きくなる）。変更の前の写真と同じ |
| `packopening-realflow--list` に、引数 `stack:layers` を付ける。最後（`data-phase="listed"`）まで進める | 流れが最後まで進む。紺の背景で、演出が出る。一覧のカードに、縁の帯が無い（`data-rim="0.00"`）。縦長の画面（幅 390）で、操作の案内が読める |
| `packopening-simulator--preview` | 「流れ」の欄が無い。「束」の欄で、2 通りを切り替えられる |
| 盤面の見本（`board3d` のどれか 1 つ） | カードの表が、変更の前と同じに出る |
| Storybook の見本の一覧 | 「型を選んで試す」「箱から一覧まで」が無い |

## 9. レビューの記録

- 実行者・機能: Claude Code の Agent ツールで起こした、別の文脈のレビュアー 1 名（読み取りだけ。計画を書いたセッションの文脈は渡していない）
- 起動: Agent ツール（名前 `plan25-review`）。計画書の全文と、リポの `AGENTS.md`「重要な設計原則」を観点として渡し、計画の記述を実物のコードと突き合わせるよう頼んだ
- モデル・版: 指定なし（製品の既定）。版の値は取得できない
- 対象: base `abe28c5` / head `a13b01b`（計画書 1 ファイル）
- 完了の根拠: レビュアーが、計画の挙げたファイルを開いて行番号つきで指摘を返した。`bun test` を同じコミットで流し、699 pass・0 fail・exit 0 を報告した
- 切り替え: なし
- 費用: 取得できない
- 直したあとの再レビュー: していない（1 回だけ）
- flag: 8 件。全部、この計画書の修正で閉じた（F8 は、承認の時に利用者へ聞く論点として残す）

  | 番号 | 場所 | 内容 | 対応 |
  |---|---|---|---|
  | F1 | 4.3 | `real-flow/list.ts` の `inStack` と、引数なしの `slot(0)`、テストの引数の替え方が無い | 修正。4.3 の 1 と 6 に書いた |
  | F2 | 4.3 の 3 | `stage()` の引数の既定値 `depth = "none"` の替え先が無い | 修正。`stack = "block"` と書いた |
  | F3 | S7・4.3 の 3 | 「`sending` の進み `p`」は実在しない。一覧の流れは `elapsed` で進む。最後の 1 枚は送られない | 修正。段ごとの濃さの表に替えた |
  | F4 | S5・4.3 の 2 | 移す先の舞台はトーンマッピングを掛けるので、帯の色が元と変わる | 修正。帯の材質に `toneMapped: false` を足すと書いた |
  | F5 | 4.1 の 2 | 「動きを減らす」が、消す型 `Controls` の状態に載っている。替え方が無い | 修正。独立の状態に載せ替えると書いた |
  | F6 | 4.3 の 4 | 操作の案内の背景を「画面で確かめて」と実装者に任せた。白の上の明るい文字になると決まっている | 修正。色と、CSS で選ぶ印（`data-backdrop`）を決めて書いた |
  | F7 | 8.2 | 2 本目の検査のうち 2 語は、変更の前から 0 行で、当たらない | 修正。変更の前に 9 行が出る検査に替え、印は画面で見ると書いた |
  | F8 | 7 の 2 | 見本で出せるレアの演出が、UR の 1 通りだけになることを書いていない | 修正（7 の 2 と 2.3 に書いた）。欄を足すかは、利用者に聞く |

- optional: 8 件。全部、反映した（`Flow` の束が変わること、`charge`・`hit` と `colors` を移すこと、`slabLabel` の輸出、`createCard` と余る読み込みを消すこと、`dispose` と `layers` の分岐、節の番号、消すファイルの数え方）

## 10. 実装の記録

縁の色相の式に必要な束の中の順番を渡すため、`card()` の末尾に `index: number` を追加した。`orders[count].map()` の第 2 引数を渡し、`rim(index)` で使う。

レビューを受け、濃さが 0 の縁を描画対象から外した。濃さが正に戻ると再表示する。

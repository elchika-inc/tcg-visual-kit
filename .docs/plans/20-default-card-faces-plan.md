# 見本のカードの表と裏を、既定の姿に作り直す ｜ 実装計画

- Issue: #20（見本のカードの表と裏を、既定の姿に作り直して、全部でそろえる）
- 起案日: 2026-12-31
- ステータス: 承認済み（2026-12-31。アーチの枠は、試作だったので消す、と利用者が決めた）

## 1. 目的

盤面・カード・パック開封の見本が使うカードの表と裏を、ひと目で「カード」と分かる既定の姿に作り直す。表は、名前の帯・コスト・絵の窓・説明文の箱・数値を持つ割り付けにする。裏は、内枠・地模様・中央の紋を持つ 1 つの絵にして、裏が画面に出る所の全部で同じ物を使う。

利用者の答え（2026-12-31）: 表は「よくあるカードの割り付け」、裏は「枠＋中央の紋」。

## 2. 現状（2026-12-31 に main の 7d0309f で実測）

最初は 246566b で測り、枠の実装の変更（PR #19）が入ったあとの 7d0309f で、全部を測り直した。

### 表

- 表の絵は `src/pack-opening/presentations/foil3d/story-art.ts` の `artwork(label, colors, height)` が作る。幅 630 の SVG を data URL で返す。中身は、全面の風景、上に題名（`cardTitle`。いまは「天の稜線」）、下にラベル、細い線の枠。
- 色は同じファイルの `palette`（`n`・`r`・`sr`・`ur` に 3 色ずつ。`as const` は付いていない）。
- `artwork()` の呼び出しは 11（10 ファイル）:
  - カードの表（高さ 880）が 10（9 ファイル）: `src/card-effects/simulator.stories.tsx`、`src/pack-opening/real-flow/card.ts`、`src/pack-opening/real-case/model.ts`、`src/pack-opening/box-flow/visuals.ts`、`src/pack-opening/samples/samples.tsx` の `imageUrl`、`src/pack-opening/real-pack/stack.ts`、`src/board3d/board3d.stories.tsx`、`src/board3d/hud/slant/slant.stories.tsx`、`src/board3d/hud/notch/notch.stories.tsx`（2 つ。片方はラベルに「題名 + 番号」を渡す）。
  - 袋の絵（高さ 1040）が 1: `src/pack-opening/samples/samples.tsx` の `packUrl`。
- `box-flow/visuals.ts` は 5 枚目に、`palette` に無い色（`["#341c16", "#ce771c", "#fff999"]`、ラベル `EX`）を渡す。
- `cardTitle` を読むファイルは 7: `src/card-effects/simulator-case.ts`、`src/pack-opening/real-case/label.ts`、`src/board3d/staging/screen-overlay.ts` と `screen-overlay.test.ts`、`src/board3d/hud/thin/thin.stories.tsx`、`slant.stories.tsx`、`notch.stories.tsx`。
- カードの名前を、文字で直に書いている所（「天の稜線」）:
  - カードの名前として: `src/pack-opening/samples/samples.tsx`（ケースの札に出る `name`）、`src/board3d/hud/thin/model.ts`（4 か所。HUD の記録と案内）、`src/board3d/hud/thin/thin.stories.tsx`（2 か所）、`src/board3d/hud/slant/state.ts`（1 か所）、`src/pack-opening/real-case/real-case.stories.tsx`（`aria-label`）。`thin/model.ts` の文は、`thin/model.test.ts` の期待値（2 行）に入っている。
  - 箱・袋の名前として: `src/pack-opening/box-flow/box.ts`・`box.test.ts`・`box-flow.tsx`（箱の種類）、`src/pack-opening/real-pack/print.ts`・`real-pack.stories.tsx`（袋）、`src/pack-opening/real-flow/real-flow.tsx`（袋から始まる流れの `aria-label`）。
  - テストが自分で渡す値として: `src/pack-opening/samples/slab.test.ts`。
- `palette` の型（`keyof typeof palette`）を使う所: `src/board3d/board-stage.ts`（型だけの読み込み）、`src/pack-opening/real-flow/card.ts`、`src/pack-opening/real-case/model.ts`、`src/pack-opening/samples/samples.tsx`。`src/shared/card.ts` には、同じ中身の型 `CardRarity` が、既にある。
- `src/board3d/` と `src/card-effects/` で `story-art.ts` を読み込むファイルは 9（テストでない物は 8）。
- 奥行きのカード（`src/card-effects/parallax-card.ts` など）は、自分の絵を自分で描く。`artwork()` を使わない。

### 表の上に重なる枠（mm。カードは 63 × 88 mm、絵は 1 mm が 10 画素）

| 枠 | 覆う範囲 |
|---|---|
| 形の 6 つ（`src/card-effects/frame-detail.ts` の `windowDistance`） | 端から 1.9・2.3・2.6・3.2・3.7・1.28 mm（6 つ目は、二重の細線）。3 つ目と 4 つ目は、隅を斜めに覆う（端からの距離の和が 8.2 mm・12.4 mm より小さい所）。4 つ目と 5 つ目は、上下の中央に札（端から 4.8 mm・5.3 mm まで）。5 つ目は、隅に半径 5 mm の円（中心は、端から 3.7 mm ずつ）と、左右の中央に半径 6 mm の円 |
| 木・大理石・唐草・ネオン（`src/card-effects/extra-frames.ts` の `extraFrames`） | 端から 4.5 mm（隅は半径 6 mm の丸み） |
| アーチ（同じファイルの `archFrame`） | カードの中央の 12 mm 上を中心にした、半径 27 mm の円の外。上の両隅を大きく覆う。左右は端から 4.5 mm、下も端から 4.5 mm |

アーチの枠が出てくる所（`src` を `arch` と「アーチ」で検索した全部）:

- `src/card-effects/materials.ts`: 枠の一覧 `frames` の最後の「アーチ」、`frameWeights()` の `arch`。
- `src/card-effects/extra-frames.ts`: `uniform float archWeight;`、関数 `archFrame`、`extraFrames` の中の `if(archWeight>0.) …` の 1 行。
- `src/card-effects/material-card.ts`: uniform の `archWeight`、`updateFrames()` の中の `+ m.arch` と `uniforms.archWeight.value = m.arch;`。
- `src/card-effects/materials.test.ts`: 補間の元の値の `arch: 0`、枠の一覧の期待値の「アーチ」、重みの期待値の `[1, …, 11]`、テスト「アーチから唐草へ半分切り替える → 両方の重みが半分になる」。
- シミュレーターの「枠の一覧」は、`frames.slice(1)` を並べる（いまは 11 枚）。選ぶ欄も `frames` から作る。

### 裏

裏の絵は、いま 3 つある。

| 場所 | いまの裏 | 画面に出るか |
|---|---|---|
| 盤面（`src/board3d/board-card.ts` の `createBack()`） | canvas に、紺の地・紫の枠線・回した四角 24 個を描く。`MeshPhysicalMaterial` の `map` にする | 出る。山札の上の面、相手の手札、伏せたカード |
| パック開封の、箱の流れ（`src/pack-opening/box-flow/visuals.ts`） | シェーダーの中の式（`if(!gl_FrontFacing){…}`）。紺の地に、同心円の縞・波の輪・金の線 | 出る。大きく見る場面（`focus`）で、横へドラッグすると、半回転して裏で止まる（`controller.ts` の `rotate`、`motion.ts` の `spin`） |
| パック開封の、1 枚ずつ送る流れ（`src/pack-opening/real-flow/card.ts` の `plate()`） | 単色（`MeshBasicMaterial({ color: 0x152137 })`）。厚みありの板の、裏の面 | 出ない。めくる時の回転は 12 度まで、大きく見る時のドラッグは 1.2 rad（69 度）まで（`motion.ts`・`list.ts`）。厚みなし（`depth: "none"`）は、片面の平面で、裏の面が無い |

- 盤面の裏の素材（`back`）は、`board-stage.ts` で 1 つ作って使い回す。`back.map` は、ほかに 2 か所が読む: 破片・はがれる効果の `map`（`effectTexture`）と、導入の場面の絵（`leadingImage` の `back.map?.image`。絵が無い間は、ボタンが無効）。`ready()` は、表の面の読み込みだけを見る。
- 盤面の裏の面は、形の頂点から UV を作り、`rotation.y = Math.PI` で裏返している。
- 箱の流れのカードは、1 枚の面を両面で描く（`side: T.DoubleSide`）。裏は、同じ UV を裏から見るので、絵が左右に返る。このシェーダーは、色空間の変換を持たない（表も裏も、同じ扱い）。
- ほかのカード（`real-pack/stack.ts`・`real-case/model.ts`・`samples/`・`foil3d/card-mesh.ts`）は、表の面だけを持つ。

### テストの基準

- main（7d0309f）で `bun run test`: 688 件（49 ファイル）が通る。失敗 0。

## 3. 決定の表

| ID | 決定 | 理由 |
|---|---|---|
| K1 | 表と裏の絵を、新しい `src/shared/card-face.ts` に置く。`palette` と、カードの名前の定数も、ここへ移す | 盤面・カード・パック開封の 3 つが使う物なので、どれか 1 つの中に置かない。いまは、パック開封の中にあり、盤面とカードが、パック開封を読み込んでいる |
| K2 | 絵は、いまと同じく、コードで描く SVG の文字列にする。画像・フォントのファイルを足さない | 仕様（`design/spec.md`）のとおり。文字列を返す関数は、DOM なしでテストできる |
| K3 | `src/shared/card-face.ts` の中身は、付録 A のコードを、そのまま使う。出す物: `cardName`、`palette`、`CardFigure`、`CardFrontOptions`、`cardFrontSvg(rarity, options?)`・`cardBackSvg()`（SVG の文字列）、`cardFront(rarity, options?)`・`cardBack()`（data URL）。レア度の型は、既にある `CardRarity`（`src/shared/card.ts`）を使う | 呼ぶ側は、いまも URL を受け取っている。文字列の版は、テストのため。型を二重に持たない |
| K4 | 表の割り付け（630 × 880。上から）: 名前の帯（y 56〜120。左に名前、右の円にコスト）、絵の窓（y 132〜500）、種別とレア度の行（y 512〜560）、説明文の箱（y 572〜748）、数値の札 2 つ（y 764〜822。左「攻」・右「守」）と、その間に番号。箱の左右は x 56〜574 | 利用者が選んだ割り付け。実在の商品の、固有の枠・記号・用語を使わない |
| K5 | 文字は、残る枠（アーチを除く、§2 の全部）の、どれの下にも入らない所に置く。箱の隅は、枠の隅の飾りに入ってよい。座標は付録 A のとおりで、付録 B の計算で「隠れる組が 0 件」と確かめた（2026-12-31）。直す前の座標（名前 x 72、コスト x 544）は、同じ計算で、5 つ目の形に当たった | 端からの距離だけでは、足りない。形の隅の飾り（斜め・円）が、端から 8.7 mm まで入る |
| K6 | アーチの枠を消す。§2 の「アーチの枠が出てくる所」の全部を消し、`archFrame` だけが使う補助の関数があれば、それも消す。テスト「アーチから唐草へ…」は、「木から唐草へ半分切り替える → 両方の重みが半分になる」に替える（`m.wood` と `m.vine` が 0.5）。ほかの枠の式・見た目は、変えない | 利用者の指示（2026-12-31。アーチは試作だったので、消す）。アーチは、上の両隅を大きく覆い、名前とコストを隠す（付録 B で、6.36 mm・6.58 mm）。消せば、成功基準「枠のどの形を重ねても、隠れない」が、例外なしで成り立つ。補間のテストは、追加の枠どうしの切り替えを見ているので、残る枠で続ける |
| K7 | 絵の窓は、縦のグラデーションの地に、中立の図形を 1 つ置く。図形は 5 つ（`circle`・`triangle`・`diamond`・`star`・`hexagon`）。レア度ごとの既定は、n が円、r が三角、sr がひし形、ur が星。六角形は、箱の流れの 5 枚目が `figure` で指定する | 絵の中身を、差し替え前提の仮の物に見せる。レア度を、色だけでなく、形でも分ける |
| K8 | 文言は仮の物にする。名前「サンプルカード」、コスト「3」、種別の行「種別」、説明文「ここに効果の文が入る。」と、文の代わりの薄い横線 3 本、数値「攻 3」「守 3」、番号「No. 000」。レア度の行の右に、ラベル（既定は、レア度の大文字） | 利用者が選んだ（文言はダミー）。数値は、全部のカードで同じ。カードごとの数値を持たせる機能は、足さない |
| K9 | 色は、いまの `palette` の 3 色（暗い色・中の色・明るい色）を、そのまま使う。`palette` は、いまの書き方のまま（`as const` を付けない）で移す | レア度ごとの色分けを、いまと同じにする。袋の絵の `artwork()` が、`string[]` で受け取っている |
| K10 | 文字は `font-family="system-ui, sans-serif"`。名前とラベルは、SVG に入れる前に、`&`・`<`・`>`・`"` を置き換える | フォントのファイルを持たない。呼ぶ側が、好きな名前を渡せる |
| K11 | 裏: 濃い紺の地（`#18233f`）、端から 36 画素の太い線と 52 画素の細い線の、二重の内枠（色は `#c9b37a`）、内枠の中に、ひし形の格子の地模様（色は `#2f4170`）、四隅に小さいひし形、中央に、輪（半径 128 と 108）と、中を抜いたひし形の紋、紋の左右に点 | 利用者が選んだ（枠＋中央の紋）。文字・記号・ロゴを入れない |
| K12 | 裏は、左右に返しても、上下に返しても、同じ絵にする。地模様の格子は、幅 40 画素で、x 315 がひし形の中心、y 440 がタイルの境になる位置から始める | 箱の流れでは、絵が左右に返って出る（§2）。相手の手札は、上下が逆に見える |
| K13 | 盤面: `createBack()` は、canvas に描くのをやめ、`new THREE.TextureLoader().load(cardBack())` のテクスチャを `map` にする。`map.colorSpace = THREE.SRGBColorSpace` は残す。素材の設定（`clearcoat` など）は変えない。`board-stage.ts` の `ready()` は、表の面に加えて、裏の絵（`back.map?.image`）が読み込まれるまで `false` を返す。`effectTexture` と `leadingImage` の行は、変えない（同じテクスチャの物を読むので、読み込みのあとは、いままでと同じに動く）。片付け（`back.map?.dispose()`）も、いまのまま | 裏を 1 つにする。絵を読み込む前に、写真の合図や、導入の場面が進まないようにする |
| K14 | 1 枚ずつ送る流れ: 板の裏の面は、絵を貼らず、色だけを、裏の地の色（`0x18233f`）に替える | 裏は、画面に出ない（§2）。出ない面のために、絵の読み込みと片付けを足さない。色だけは、裏の地とそろえる |
| K15 | 箱の流れ: シェーダーの裏の式（`if(!gl_FrontFacing){…}` の中の 5 行）を、`ink=texture2D(back,face).rgb;` の 1 行に替える。`uniform sampler2D back;` を足す。テクスチャは、`loader.load(cardBack())` を 1 つ作り、`colorSpace = T.SRGBColorSpace` を付け（表の絵と同じ扱い）、6 枚の `uniforms` に、同じ物を `back: { value: … }` で渡す。`deck()` の `dispose()` で、1 回 `dispose()` する。角の丸みで切る行と、最後の `white`・`brightness` を掛ける行は、変えない。裏では、その前の行（光・縁の線）で作った `ink` を、いままでどおり上書きする | 裏を 1 つにする。光り方の式を変えない |
| K16 | 表: §2 の「カードの表」の 10 の呼び出しを、`cardFront()` に替える。箱の流れの 5 枚目は `cardFront("ur", { label: "EX", colors: […いまの 3 色…], figure: "hexagon" })`。`notch.stories.tsx` の「題名 + 番号」は、`name` に渡す | 表を 1 つにする |
| K17 | カードの名前を、`cardName`（「サンプルカード」）の 1 つにする。`cardTitle` を読む 7 ファイルと、§2 の「カードの名前として」の直書きを、`cardName` を読む形に替える。`thin/model.test.ts` の期待値の 2 行は、文字を新しい名前に替える。`screen-overlay.test.ts` は、読み込む先だけを替える | 絵の名前と、記録・札・読み上げの名前が、同じ画面で食い違わないため |
| K18 | 箱・袋の名前（§2 の「箱・袋の名前として」）と、`slab.test.ts` は、変えない。袋の絵（`samples.tsx` の `packUrl`）は、いまの風景の絵のまま。`story-art.ts` には、袋のための `artwork()` だけを残す。`palette` は、外へ出さず、`packUrl` の呼び出しが `src/shared/card-face.ts` から読み込んで渡す。`cardTitle` は、外へ出さない、ファイルの中の定数にする | Issue の「やらないこと」（袋・箱・ケースの絵柄を変えない）。袋の見た目を、1 画素も変えない |
| K19 | コミットを 2 つに分ける。1 つ目は、アーチの枠を消すだけ（K6）。2 つ目からが、表と裏。1 つ目のあとに、残る枠の見た目が変わっていないことを、写真で確かめる（§6） | 表の絵を替えたあとでは、枠の見た目が変わっていないことを、写真で比べられない |
| K20 | 仕様（`design/spec.md`）の決定の表に、1 行を足す（見本のカードの表と裏は、`src/shared/card-face.ts` の 1 組。表は仮の割り付け、裏は 1 つ。アーチの枠は、消した。枠の下の辺のひし形の印は、消した）。仕様に、アーチの枠や、枠の数を書いた所があれば、合わせて直す | 仕様を、上書きで育てる決まり（`AGENTS.md`） |
| K21 | 枠の下の辺に並ぶ、レア度の数のひし形の印（`frame-detail.ts` の `marks`）を消す。3 つ目の形の、印の下の黒い板も消す。形の名前と数は変えない | 利用者の指示（2026-12-31。計画の承認のあと） |

## 4. 実施内容

0. アーチの枠を消して、コミットする（K6・K19）。写真（§6 の「残る枠が、変わらない」）を撮ってから、次へ進む。
1. `src/shared/card-face.ts` を足す（K1〜K12）。付録 A のコードを、そのまま入れる。変えるのは、先頭の型の 1 行を、`import type { CardRarity } from "./card";` に替える所だけ。
2. `story-art.ts` から、`palette` を消し、`cardTitle` の `export` を外す（K18）。`palette` の型（`keyof typeof palette`）を使う 4 か所（§2）は、`CardRarity`（`src/shared/card.ts`）に替える。`board-stage.ts` は、自分で定義している同じ名前の型を消して、読み込む。
3. 表を替える（K16）。
4. 名前を替える（K17）。
5. 裏を替える（K13・K14・K15）。
6. テストを足す（新しい `src/shared/card-face.test.ts`。題は、いまのテストと同じ書き方「条件 → 結果」）:
   - 「レア度を指定 → 名前・コスト・数値・番号と、レア度の大文字のラベルが入る」。
   - 「4 つのレア度 → 4 つの絵は、どれも違う」。
   - 「名前とラベルを指定 → 指定した文字が入り、既定の名前は入らない」。
   - 「名前に `<`・`&`・`"` → 置き換えて入り、`<` の数が、既定の名前の時と同じ」。
   - 「色と図形を指定 → 指定した 3 色と、六角形の `path` が入る」。
   - 「表の箱 → 地の 2 枚を除く `<rect>` が、x 56〜574・y 56〜824 に収まる」（地の 2 枚は、全面の `rect` と、端から 40 画素の `rect`）。
   - 「表の文字 → `<text>` の `x` が 78〜552、`y` が 99〜804 に収まる」。
   - 「裏の四角 → `x` を持つ `<rect>` は、どれも中心が (315, 440)」。
   - 「裏の四隅 → 4 つの位置は、左右・上下に返した位置（630 − x、880 − y）も、4 つの中にある」。
   - 「裏 → `<text>` を持たない」。
   - 「`cardFront()`・`cardBack()` → `data:image/svg+xml` で始まる」。
7. いまあるテストは、消さない・期待値を変えない。例外は、K17 の 2 つ（`thin/model.test.ts` の 2 行、`screen-overlay.test.ts` の読み込む先）と、K6 の `materials.test.ts`（`arch: 0` の行、一覧の期待値の「アーチ」、重みの期待値の `11`、テスト 1 つの差し替え）だけ。ほかに変える必要が出たら、止まって報告する。
8. `design/spec.md` の決定の表に、1 行を足す（K20）。
9. 最初のコミットの前に止まり、司令塔の名前の点検を待つ（`AGENTS.md` の「重要な設計原則」のため）。
10. PR の本文に、`Refs #20` を書く。

## 5. スコープ外

- 光り方・枠・石の式を変えること（アーチの枠を消すことと、ひし形の印を消すことを除く）。
- 奥行きのカードの絵を変えること。
- 袋・箱・ケースの絵柄と、箱・袋の名前を変えること。
- カードごとに違う名前・コスト・数値・説明文を持たせること（カードの型 `DrawnCard` を変えること）。
- 表の面だけを持つカード（§2）と、1 枚ずつ送る流れの、厚みなしの平面に、裏の面を足すこと。1 枚ずつ送る流れの、回る角度を変えること。
- 画像・フォントのファイルを足すこと。写真を撮る道具を、リポの依存に足すこと。付録 B の計算を、リポに入れること（枠の式の写しを、2 か所に持つことになる）。
- ファイル・class・定数の名前の整理（足す物と、K17・K18 を除く）。

## 6. 検証

### 写真の撮り方

- 道具は、実装者の環境にあるブラウザの道具を使う（リポの依存には足さない）。使えなければ、止めずに理由を報告し、司令塔が撮る。
- 変更の前の写真は、作業コピーの土台（編集の前）で撮る。
- 画面の幅は 1200px。画面の「動きを減らす」を入れる。
- 表も裏も、絵を読み込んでから出る。盤面は、盤面の根の要素の `data-ready` が立ってから撮る（K13 で、裏の読み込みも待つ）。

### 表

| 何を | どう確かめるか |
|---|---|
| 型検査・lint・テスト・ビルド | `bun run typecheck`・`bun run check`・`bun run test`・`bun run build` が exit 0。テストは失敗 0。件数は、変更の前（§2 では 688。土台で測り直す）より、足した数だけ増える（K6 のテストは、差し替えなので、数は変わらない）。3 つの数を PR に書く |
| 表が、割り付けを持つ | シミュレーター（`cardeffects-simulator--card`）で、4 つのレア度の写真を撮る。名前の帯・コスト・絵の窓・説明文の箱・数値が見える。4 枚の色と図形が違う |
| アーチの枠が、無い | `src` を `arch` と「アーチ」で検索して、0 行（`search` を含む行は除く。検索の前に、変更の前の作業コピーで、13 行当たることを確かめる）。「枠の一覧」（`cardeffects-simulator--frame-details`）が 10 枚で、選ぶ欄にアーチが無い |
| 残る枠が、変わらない | 1 つ目のコミット（アーチを消すだけ）の前と後で、「枠の一覧」を撮る。残る 10 枚の範囲の、違う画素が 0。0 にならない時は、どの枠で、どのくらいかを書いて、止まって報告する |
| ひし形の印が、無い | `git grep -n "marks" -- src/card-effects/frame-detail.ts` が 2 つ目のコミットの前は 2 行、後は 0 行（exit 1）。前後で「枠の一覧」と「形と素材の一覧」を撮る。後にはひし形と黒い板が無く、違う画素は各カードの下辺中央（幅 2 割以内、下から 1 割以内）だけ。ほかに違いがあれば枠と画素数を報告して止まる |
| 枠を重ねても、文字が隠れない | 「枠の一覧」と「形と素材の一覧」（`cardeffects-simulator--shape-samples`。形を 1 つずつ切り替える）の写真で、どのカードでも、名前・コスト・「攻」「守」の数値が、枠の下に入っていない。目で見る。入っている物があれば、どの枠かを書いて、止まって報告する |
| 裏が、1 つ | 盤面の見本（`board3d-table--table`）で、山札・相手の手札の裏を撮る。箱の流れ（`packopening-boxflow--preview`）で、袋を開けてカードを 1 枚選び、大きく見る場面で、横へ大きくドラッグして、裏で止まった所を撮る。2 つの写真の裏が、同じ絵（内枠・格子・中央の紋）に見える。箱の流れの裏は、盤面より暗く見えてよい（§7） |
| 1 枚ずつ送る流れの、裏の色 | `src/pack-opening/real-flow/card.ts` に `0x18233f` が 1 行あり、`0x152137` が 0 行 |
| 裏が、返しても同じ | `cardBackSvg()` を、630 × 880 の canvas に描き、左右に返した物・上下に返した物と、画素ごとに比べる。差が 16（0〜255）を超える画素が、0。0 にならない時は、数と場所を書く |
| 盤面の、裏を読む 2 か所 | 盤面の「動きの見本帳」（`board3d-motions--gallery-story`）で、導入の場面のボタンが押せて、場面が始まる。破片・はがれる効果を、伏せたカードに掛けて、裏の絵で出る。どちらも、変更の前と同じに動く |
| 袋の絵が、変わらない | パック開封の「いまの型」（`packopening-samples--current`）の、袋が出ている所を、前と後で撮って比べる。袋の面の、違う画素が 0。0 にならない時は、量と理由を書く |
| 光り方と、残る枠の式を、変えていない | `src/card-effects/` の中で、差分があるファイルが、`simulator.stories.tsx`・`simulator-case.ts` と、K6 の 4 つ（`materials.ts`・`materials.test.ts`・`extra-frames.ts`・`material-card.ts`）と、`frame-detail.ts`（差分は、`marks` の定義と、呼ぶ 1 行だけ）だけ（`git diff --stat` で見る）。K6 の 4 つの差分は、アーチの行だけ。`src/pack-opening/real-flow/card.ts` の差分は、読み込みの行・型の行・表の絵の呼び出し・裏の色の行だけ。`src/pack-opening/box-flow/visuals.ts` の差分は、読み込みの行・表の絵の呼び出し・K15 の行だけ |
| 前の表と裏が、残っていない | `src` を検索する。`story-art` を読み込む行が、`samples.tsx` の 1 行だけ。`cardTitle` が、`story-art.ts` の中だけ。`createBack` の中の `getContext` が 0 行。`box-flow/visuals.ts` の `crest` が 0 行。「天の稜線」が、K18 のファイル（`box-flow/box.ts`・`box.test.ts`・`box-flow.tsx`、`real-pack/print.ts`・`real-pack.stories.tsx`、`real-flow/real-flow.tsx`、`story-art.ts`、`samples/slab.test.ts`）だけ。検索の前に、変更の前の作業コピーで、同じ検索が、語ごとに 1 行以上、多く当たることを確かめる |
| 読み込む向き | `src/board3d/` と `src/card-effects/` で、`story-art` を読み込む行が 0（前は、9 ファイル） |
| 片付け | 盤面の「10 回開閉」（`board3d-table--cleanup`）と、カードのシミュレーターの「10 回開閉」（`cardeffects-simulator--cleanup`）の表示が、変更の前と同じ。箱の流れを、最後まで通したあと、見本を切り替えて戻しても、コンソールに、エラーと警告が増えない |
| 流れが変わらない | 1 枚ずつ送る流れ（`packopening-realflow--flow`・`--full`・`--list`）を、キーボードで最後まで通せて、`data-phase` の移り方が、前と同じ。箱の流れを、キーボードで最後まで通せて、`data-cards` と `data-total` の移り方が、前と同じ |
| 小さい表示 | 盤面の HUD の見本（`board3d-hud-切り欠き--demo`・`board3d-hud-斜め--slant`・`board3d-hud-細線--sample`）で、小さい絵の写真を撮る。帯・絵の窓・箱の区切りが、つぶれずに見える。文字が読めないのは、落とさない（§7）。HUD の記録と案内の名前が、「サンプルカード」になっている |
| 見本の一覧 | ビルドが出す見本の一覧で、id の数と名前が、前と同じ |
| 実在の商品に、寄っていない | 司令塔が、表と裏の写真を見て、固有の枠・記号・用語・ロゴに当たる物が無いことを確かめる |
| 名前 | 司令塔が、作業ツリー（最初のコミットの前）・コミットの文言・PR の本文を読み、手本にした物の名前と、private の物の名前が無いことを確かめる |
| 前と後の写真 | 盤面・シミュレーター・パック開封（1 枚ずつ送る流れ・箱の流れ・いまの型）の、前と後の写真を、PR に載せる（載せられなければ、司令塔が完了ゲートで載せる） |
| CI | PR の check が通る |

## 7. 既知の限界

- アーチの枠が、選べなくなる。前にアーチを選んでいた見本の URL は、枠なしで開く（`findFrame()` が、無い名前を「なし」にする）。
- 箱の隅は、形の隅の飾り（斜め・円）の下に、少し入る。文字は入らない。
- 文字の位置の計算（付録 B）は、字の幅を見積もっている（全角を 1 字、半角を 0.62 字）。見る機械のフォントで、幅は変わる。テストは、文字の基準の点と、箱の範囲だけを見る。枠との重なりは、写真で見る。
- 表の文字は、小さい表示（盤面のカード、HUD の小さい絵）では読めない。帯と箱の形で、カードに見える所までを目指す。
- 名前が長いと、コストの円に重なる（名前の帯に入るのは、全角で 12 文字ほど）。長さで縮める処理は、足さない。
- 全部のカードが、同じ名前・コスト・数値になる。違いは、色・図形・ラベルだけ。
- 光り方は、絵の明るさで見え方が変わる。表の、明るい色の面（名前の帯・説明文の箱）が増えるので、光の帯や粒の見え方は、いまと変わる。式は変えない。利用者が見てから、色を調整する。
- 盤面は、裏の絵を読み込むまでの短い間、`data-ready` が立たず、導入の場面のボタンが押せない（いままでは、裏は、すぐ出ていた）。
- 箱の流れの裏は、盤面の裏より、暗く見える（このシェーダーは、色空間の変換を持たない。表の絵も、同じ扱い）。式は変えない。
- 箱の流れの裏は、いままでの、式で描いた線より、拡大した時に、ぼやける（絵が 630 × 880 のため）。
- 裏の地模様は、小さい表示では、細かい縞に見える所がありうる（モアレ）。目で見て、目立つ時は、報告する。
- 1 枚ずつ送る流れの裏は、絵を持たない（画面に出ないため）。回る角度を広げる時は、絵を貼る。

## 8. 却下した案

- 表を、灰色のワイヤーフレーム（対角線入りの窓と、仮の文字だけ）にする案。却下の理由: 利用者が、よくあるカードの割り付けを選んだ。光り方の見本として、色が要る。
- いまの全面の絵の作りを残し、絵だけを地味にする案。却下の理由: 利用者が選ばなかった。
- 裏を、単色と細い枠だけにする案、模様だけにする案。却下の理由: 利用者が、枠＋中央の紋を選んだ。
- 表と裏を、canvas に描く案。却下の理由: DOM が要り、いまのテスト（DOM なし）で確かめられない。いまの表は SVG。
- 裏を、シェーダーの式で描く案（箱の流れの、いまの作り）。却下の理由: 盤面と、箱の流れに、同じ絵を 2 つの書き方で持つことになる。
- `palette` に、5 つ目の色（`EX`）を足す案。却下の理由: `palette` の鍵を、レア度として使う所（シミュレーターの一覧など）に、5 つ目が出てしまう。
- アーチの枠を残して、名前とコストが隠れるのを例外にする案（レビューのあとの、最初の案）。却下の理由: 利用者が、アーチは試作だったので消す、と決めた。
- アーチの下でも隠れないように、名前を上の中央、コストを下に置く案。却下の理由: 利用者が選んだ割り付け（上に、名前の帯とコスト）でなくなる。
- 文字と箱を、一律に、端から何 mm と決める案（最初の案は 5 mm）。却下の理由: 形の隅の飾りは、端から 8.7 mm まで入る。一律にすると、帯が細くなる。文字だけを、計算で確かめた位置に置く。
- 1 枚ずつ送る流れの裏にも、絵を貼る案。却下の理由: 画面に出ない面のために、読み込みと片付けが増え、画面で確かめる手段も無い。
- 名前を、前のまま（`cardName` の値を「天の稜線」に）する案。却下の理由: 箱・袋の名前と同じになり、仮のカードに見えない。
- 付録 B の計算を、テストにして、リポに入れる案。却下の理由: 枠の式の写しを、シェーダーと TypeScript の 2 か所に持つことになり、片方だけ変わっても、気づけない。

## 9. レビューの記録

- 実行者・機能: Claude Code の Agent ツール（general-purpose。計画を書いたセッションとは別の文脈）。読み取り専用で頼んだ。
- 対象: base `246566b`（origin/main）/ head `85db6f0`（直す前の計画）。
- 完了の根拠: 対象の head の SHA、読んだファイルの一覧（文書 6、コード約 40）、観点 6 つごとの結果を返した。レビューの前後で、作業ツリーと HEAD は変わっていない。
- flag 7 件。どれも、司令塔がコードの実物で再現してから閉じた。

| 番号 | 内容 | 再現 | 対応 |
|---|---|---|---|
| F1 | 枠は、3.7 mm より内側まで覆う。アーチは、名前とコストを隠す | `extra-frames.ts` の `archFrame`・`extraFrames` と、`frame-detail.ts` の `windowDistance` を読んだ。付録 B の計算で、直す前の座標が、5 つ目の形とアーチに当たった | 修正。§2 に枠の表を足し、K4・K5 で座標を直した（アーチ以外は 0 件）。アーチは、利用者の指示で消す（K6） |
| F2 | 1 枚ずつ送る流れでは、裏が画面に出ない | `motion.ts`（12 度）と `list.ts`（1.2 rad）、見本の `depth: "none"` を読んだ | 修正。K14 を、色だけ替える形にした。画面の確かめは、盤面と箱の流れに絞った（§6） |
| F3 | 箱の流れに `data-phase` は無い | `box-flow.tsx` の属性を読んだ（`data-cards`・`data-total` など） | 修正。§6 を、実在の属性に替えた |
| F4 | 付録の `as const` で、袋の絵の型検査が落ちる | `artwork(…, colors: string[], …)` を読んだ | 修正。`palette` を、いまの書き方のまま移す（K9・付録 A） |
| F5 | 盤面は、裏のテクスチャを、ほかに 2 か所で読む。`ready()` は裏を待たない | `board-stage.ts` の `effectTexture`・`leadingImage`・`ready()` を読んだ | 修正。K13 に、`colorSpace`・`ready()`・2 か所の扱いを書き、§6 に行を足した |
| F6 | 流れの裏のテクスチャの作り方が、決まっていない | `box-flow/visuals.ts` の `deck()` を読んだ | 修正。K15 に、宣言・色空間・渡し方・片付けを書いた。K14 は、テクスチャを持たない形にした。明るさの違いは §7 |
| F7 | 名前の直書きが残り、名前が 1 つにならない | `src` で「天の稜線」を検索した（23 行） | 修正。K17 で、カードの名前の直書きを対象に入れた。箱・袋の名前は K18 で残す。`thin/model.test.ts` の 2 行を、§4 の 7 の例外にした |

- optional 10 件。すべて入れた: 呼び出しの数（§2）、既にある型 `CardRarity` を使う（K3・§4 の 2）、関数と図形の名前を付録とそろえ、六角形の座標を決めた（付録 A）、範囲のテストの書き方と限界（§4 の 6・§7）、裏の対称のテストを座標で書く（§4 の 6）、検索の語（§6）、片付けの確かめ先（§6）、流れの 2 ファイルの差分の範囲（§6）、見本の id（§6）、枠の実装の変更が入ったあとの読み直し（§2 を 7d0309f で測り直した）。
- 直したあとの、2 回目のレビューは、していない（決まりのとおり）。
- レビューのあとに、利用者の指示で足した物: アーチの枠を消すこと（K6・K19、§4 の 0、§6 の 2 行）と、ひし形の印と黒い板を消すこと（K21）。この部分は、レビュアーが読んでいない。前提（アーチが出てくる所）は、司令塔が 7d0309f で検索して確かめた。実装のあとのレビューで読まれる。

## 付録 A. `src/shared/card-face.ts` に入れるコード

司令塔が、リポの外で書いて、動かして確かめた物（文字の置き換え、六角形、data URL、付録 B の計算）。画像にして見たのは、表 4 枚と裏 1 枚。

```ts
// 見本のカードの表と裏。絵はすべて SVG の文字列で描く（幅 630・高さ 880。1 mm が 10 画素）。
// リポに入れる時は、下の 1 行を `import type { CardRarity } from "./card";` に替える。
type CardRarity = "n" | "r" | "sr" | "ur";

// 暗い色・中の色・明るい色。
export const palette = {
  n: ["#162941", "#71bdba", "#f3edca"],
  r: ["#28103d", "#e34763", "#ffcb85"],
  sr: ["#13144c", "#7255ef", "#88ffff"],
  ur: ["#381531", "#fb772c", "#fffac2"],
};

export const cardName = "サンプルカード";

// 絵の窓に置く、中立の図形。中心は (315, 316)。
const figures = {
  circle: `<circle cx="315" cy="316" r="96"/>`,
  triangle: `<path d="M315 206L426 398H204Z"/>`,
  diamond: `<path d="M315 196L411 316L315 436L219 316Z"/>`,
  star: `<path d="M315 191L346 285L440 316L346 347L315 441L284 347L190 316L284 285Z"/>`,
  hexagon: `<path d="M315 206L410 261V371L315 426L220 371V261Z"/>`,
};

export type CardFigure = keyof typeof figures;

const defaults: Record<CardRarity, CardFigure> = { n: "circle", r: "triangle", sr: "diamond", ur: "star" };

export interface CardFrontOptions {
  name?: string;
  label?: string;
  colors?: string[];
  figure?: CardFigure;
}

const font = `font-family="system-ui, sans-serif"`;

const marks: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const plain = (text: string) => text.replace(/[&<>"]/g, (c) => marks[c] ?? c);

const url = (svg: string) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

// 文字は、枠の下に入らない所に置く。箱の隅は、枠の隅の飾りに入ってよい。
export function cardFrontSvg(rarity: CardRarity, options: CardFrontOptions = {}) {
  const [night, dawn, sun] = options.colors ?? palette[rarity];
  const name = plain(options.name ?? cardName);
  const label = plain(options.label ?? rarity.toUpperCase());
  const figure = figures[options.figure ?? defaults[rarity]];
  const lines = [0, 1, 2]
    .map((i) => `<rect x="78" y="${646 + i * 32}" width="${i === 2 ? 300 : 474}" height="12" rx="6"/>`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="630" height="880" viewBox="0 0 630 880">
 <defs><linearGradient id="art" x2="0" y2="1">
  <stop stop-color="${night}"/><stop offset="1" stop-color="${dawn}"/>
 </linearGradient></defs>
 <rect width="630" height="880" fill="${night}"/>
 <rect x="40" y="40" width="550" height="800" rx="16" fill="${dawn}" opacity=".28"/>
 <rect x="56" y="56" width="518" height="64" rx="10" fill="${sun}"/>
 <text x="92" y="100" font-size="32" font-weight="700" fill="${night}" ${font}>${name}</text>
 <circle cx="532" cy="88" r="26" fill="${night}"/>
 <text x="532" y="99" font-size="32" font-weight="700" text-anchor="middle" fill="${sun}" ${font}>3</text>
 <rect x="56" y="132" width="518" height="368" rx="6" fill="url(#art)" stroke="${sun}" stroke-width="3"/>
 <g fill="${sun}" opacity=".9">${figure}</g>
 <rect x="56" y="512" width="518" height="48" rx="8" fill="${night}" stroke="${sun}" stroke-width="2"/>
 <text x="78" y="545" font-size="24" fill="${sun}" ${font}>種別</text>
 <text x="552" y="546" font-size="26" font-weight="700" letter-spacing="4" text-anchor="end" fill="${sun}" ${font}>${label}</text>
 <rect x="56" y="572" width="518" height="176" rx="6" fill="${sun}"/>
 <text x="78" y="620" font-size="24" fill="${night}" ${font}>ここに効果の文が入る。</text>
 <g fill="${night}" opacity=".3">${lines}</g>
 <g font-size="30" font-weight="700" ${font}>
  <rect x="56" y="764" width="144" height="58" rx="10" fill="${sun}"/>
  <text x="128" y="804" text-anchor="middle" fill="${night}">攻 3</text>
  <rect x="430" y="764" width="144" height="58" rx="10" fill="${sun}"/>
  <text x="502" y="804" text-anchor="middle" fill="${night}">守 3</text>
 </g>
 <text x="315" y="802" font-size="20" text-anchor="middle" fill="${sun}" opacity=".75" ${font}>No. 000</text>
</svg>`;
}

const ground = "#18233f";
const line = "#c9b37a";
const weave = "#2f4170";

// 左右に返しても、上下に返しても、同じ絵になる（x は 315、y は 440 が軸）。
export function cardBackSvg() {
  const corners = [
    [78, 78],
    [552, 78],
    [78, 802],
    [552, 802],
  ]
    .map(([x, y]) => `<path transform="translate(${x} ${y})" d="M0 -14L14 0L0 14L-14 0Z"/>`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="630" height="880" viewBox="0 0 630 880">
 <defs><pattern id="weave" width="40" height="40" patternUnits="userSpaceOnUse" patternTransform="translate(15 0)">
  <path d="M20 0L40 20L20 40L0 20Z" fill="none" stroke="${weave}" stroke-width="2"/>
  <circle cx="20" cy="20" r="3" fill="${weave}"/>
 </pattern></defs>
 <rect width="630" height="880" fill="${ground}"/>
 <rect x="52" y="52" width="526" height="776" rx="10" fill="url(#weave)"/>
 <g fill="none" stroke="${line}">
  <rect x="36" y="36" width="558" height="808" rx="18" stroke-width="6"/>
  <rect x="52" y="52" width="526" height="776" rx="10" stroke-width="2"/>
 </g>
 <g fill="${line}">${corners}</g>
 <g transform="translate(315 440)">
  <circle r="128" fill="${ground}" stroke="${line}" stroke-width="6"/>
  <circle r="108" fill="none" stroke="${line}" stroke-width="2"/>
  <path d="M0 -88L58 0L0 88L-58 0Z" fill="${line}"/>
  <path d="M0 -44L29 0L0 44L-29 0Z" fill="${ground}"/>
  <g fill="${line}"><circle cx="-84" r="7"/><circle cx="84" r="7"/></g>
 </g>
</svg>`;
}

export const cardFront = (rarity: CardRarity, options?: CardFrontOptions) => url(cardFrontSvg(rarity, options));
export const cardBack = () => url(cardBackSvg());
```

## 付録 B. 文字が、枠の下に入るかの計算

司令塔が、リポの外で流したスクリプト（リポには入れない。§5）。枠の式を TypeScript に写し、表の `<text>` の、見積もりの範囲を 2 画素おきに調べる。付録 A のコードを `card-face.ts`、下を `safe.ts` として、同じフォルダに置き、`bun safe.ts` で流す。枠の式は、7d0309f の物（形は 6 つ）。

- 結果（2026-12-31）: 文字 8 個・枠 7 種（素材の枠と、形の 6 つ）。隠れる組は 0 件。
- 当たることの確かめ（`bun safe.ts --old`。直す前の座標）: 2 件（名前が 0.39 mm、コストが 0.09 mm、5 つ目の形に入る）。
- 消す前のアーチも入れた時（`bun safe.ts --arch`）: 2 件（名前 ← アーチに 6.36 mm、コスト ← アーチに 6.58 mm）。

```ts
// 枠の式（mm。原点はカード中央）から、表の文字が枠の下に入るかを数える。
// 使い方: bun safe.ts            → いまの案を調べる
//         bun safe.ts --old      → 直す前の座標を調べる（当たることの確かめ）
//         bun safe.ts --arch     → 消す前のアーチの枠も調べる
import { cardFrontSvg } from "./card-face";

const half = { x: 31.5, y: 44 };

const roundedBox = (qx: number, qy: number, r: number) => {
  qx += r;
  qy += r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
};

// 0 より大きければ、枠の下。
const frames: Record<string, (px: number, py: number) => number> = {
  "素材の枠(4.5)": (px, py) => 4.5 + roundedBox(Math.abs(px) - half.x, Math.abs(py) - half.y, 6),
  ...Object.fromEntries(
    [1.9, 2.3, 2.6, 3.2, 3.7, 1.28].map((width, tier) => [
      `形${tier}(${width})`,
      (px: number, py: number) => {
        const cx = Math.abs(px) - half.x + width;
        const cy = Math.abs(py) - half.y + width;
        if (tier === 5) return roundedBox(cx, cy, 1.72);
        if (tier < 2) return roundedBox(cx, cy, tier === 0 ? 1.3 : 0.8);
        let w = Math.max(cx, cy);
        if (tier < 4) w = Math.max(w, (cx + cy + (tier === 2 ? 3 : 6)) * 0.707107);
        if (tier >= 3) w = Math.max(w, Math.min(cy + 1.6, (cy + 18.9 - Math.abs(px)) * 0.707107));
        if (tier === 4) {
          w = Math.max(w, 5 - Math.hypot(cx, cy));
          w = Math.max(w, 6 - Math.hypot(cx - 4.5, py));
        }
        return w;
      },
    ]),
  ),
  ...(process.argv.includes("--arch") ? { 消す前のアーチ: (px: number, py: number) => Math.max(Math.hypot(px, Math.max(py - 12, 0)) - 27, -py - 39.5) } : {}),
};

type Box = { name: string; x0: number; y0: number; x1: number; y1: number };

// 字の幅は、全角を 1 字、半角を 0.62 字で見積もる。
const widthOf = (text: string, size: number, spacing: number) =>
  [...text].reduce((sum, c) => sum + (c.charCodeAt(0) > 255 ? size : size * 0.62) + spacing, 0);

function texts(svg: string): Box[] {
  const group = /<g font-size="(\d+)"/.exec(svg)?.[1];
  return [...svg.matchAll(/<text ([^>]*)>([^<]*)<\/text>/g)].map(([, attrs, text]) => {
    const get = (key: string) => new RegExp(`${key}="([^"]+)"`).exec(attrs)?.[1];
    const size = Number(get("font-size") ?? group);
    const x = Number(get("x"));
    const y = Number(get("y"));
    const w = widthOf(text, size, Number(get("letter-spacing") ?? 0));
    const anchor = get("text-anchor");
    const x0 = anchor === "middle" ? x - w / 2 : anchor === "end" ? x - w : x;
    return { name: text, x0, y0: y - size * 0.88, x1: x0 + w, y1: y + size * 0.14 };
  });
}

const old = process.argv.includes("--old");
const svg = old
  ? `<text x="72" y="97" font-size="34">サンプルカード</text><text x="544" y="96" font-size="34" text-anchor="middle">3</text>`
  : cardFrontSvg("ur");

let hits = 0;
for (const box of texts(svg)) {
  for (const [frame, covered] of Object.entries(frames)) {
    let worst = Number.NEGATIVE_INFINITY;
    for (let x = box.x0; x <= box.x1; x += 2)
      for (let y = box.y0; y <= box.y1; y += 2)
        worst = Math.max(worst, covered(x / 10 - half.x, half.y - y / 10));
    if (worst > 0) {
      hits++;
      console.log(`隠れる: 「${box.name}」 ← ${frame}（${worst.toFixed(2)} mm 入る）`);
    }
  }
}
console.log(`文字 ${texts(svg).length} 個・枠 ${Object.keys(frames).length} 種。隠れる組は ${hits} 件`);
```

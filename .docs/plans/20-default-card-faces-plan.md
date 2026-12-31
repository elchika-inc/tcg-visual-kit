# 見本のカードの表と裏を、既定の姿に作り直す ｜ 実装計画

- Issue: #20（見本のカードの表と裏を、既定の姿に作り直して、全部でそろえる）
- 起案日: 2026-12-31
- ステータス: 承認待ち

## 1. 目的

盤面・カード・パック開封の見本が使うカードの表と裏を、ひと目で「カード」と分かる既定の姿に作り直す。表は、名前の帯・コスト・絵の窓・説明文の箱・数値を持つ割り付けにする。裏は、内枠・地模様・中央の紋を持つ 1 つの絵にして、裏が見える所の全部で同じ物を使う。

利用者の答え（2026-12-31）: 表は「よくあるカードの割り付け」、裏は「枠＋中央の紋」。

## 2. 現状（2026-12-31 に main で実測）

### 表

- 表の絵は `src/pack-opening/presentations/foil3d/story-art.ts` の `artwork(label, colors, height)` が作る。幅 630 の SVG を data URL で返す。中身は、全面の風景（空のグラデーション・円・山の 2 つの面）、上に題名（`cardTitle`。いまは「天の稜線」）、下にラベル、細い線の枠。
- 色は同じファイルの `palette`（`n`・`r`・`sr`・`ur` に 3 色ずつ）。
- `artwork()` を呼ぶ所は 10 か所:
  - カードの表（高さ 880）: `src/card-effects/simulator.stories.tsx`、`src/pack-opening/real-flow/card.ts`、`src/pack-opening/real-case/model.ts`、`src/pack-opening/box-flow/visuals.ts`、`src/pack-opening/samples/samples.tsx` の `imageUrl`、`src/pack-opening/real-pack/stack.ts`、`src/board3d/board3d.stories.tsx`、`src/board3d/hud/slant/slant.stories.tsx`、`src/board3d/hud/notch/notch.stories.tsx`（2 か所。片方はラベルに「題名 + 番号」を渡す）。
  - 袋の絵（高さ 1040）: `src/pack-opening/samples/samples.tsx` の `packUrl`。
- `box-flow/visuals.ts` は 5 枚目に、`palette` に無い色（`["#341c16", "#ce771c", "#fff999"]`、ラベル `EX`）を渡す。
- `cardTitle` を読む所: `src/card-effects/simulator-case.ts`、`src/pack-opening/real-case/label.ts`、`src/board3d/staging/screen-overlay.ts` と `screen-overlay.test.ts`、`src/board3d/hud/thin/thin.stories.tsx`、`slant.stories.tsx`、`notch.stories.tsx`。
- 表の絵の上に、シェーダーが枠を重ねる。枠の幅は、素材ごとに 1.9・2.3・2.6・3.2・3.7 mm（`src/card-effects/frame-detail.ts` の `widths`）。カードは 63 × 88 mm で、絵は 1 mm が 10 画素。
- `src/board3d/board-stage.ts` は、`story-art.ts` から、型だけを読み込む。
- 奥行きのカード（`src/card-effects/parallax-card.ts` など）は、自分の絵を自分で描く。`artwork()` を使わない。

### 裏

裏の絵は、いま 3 つある。

| 場所 | いまの裏 |
|---|---|
| 盤面（`src/board3d/board-card.ts` の `createBack()`） | canvas に、紺の地・紫の枠線・回した四角 24 個を描く。`MeshPhysicalMaterial` の `map` にする。山札の上の面（`createDeck`）と、カードの裏の面（`createBoardCard` の `reverse`）が使う |
| パック開封の、1 枚ずつ送る流れ（`src/pack-opening/real-flow/card.ts` の `plate()`） | 単色（`MeshBasicMaterial({ color: 0x152137 })`）。カードの板の裏の面 |
| パック開封の、箱の流れ（`src/pack-opening/box-flow/visuals.ts`） | シェーダーの中の式（`if(!gl_FrontFacing){…}`）。紺の地に、同心円の縞・波の輪・金の線 |

- 盤面の裏の面は、形の頂点から UV を作り、`rotation.y = Math.PI` で裏返している。
- `real-flow/card.ts` の板は、表と裏の頂点が同じ UV（`x/width+0.5, y/height+0.5`）を持つ。裏の面は、裏から見るので、絵が左右に返る。
- `box-flow/visuals.ts` のカードは、1 枚の面を両面で描く（`side: T.DoubleSide`）。裏は、同じ UV を裏から見る。
- ほかのカード（`real-pack/stack.ts`・`real-case/model.ts`・`samples/`・`foil3d/card-mesh.ts`）は、表の面だけを持つ。裏の面は無い。

### 進行中の変更との重なり

- PR #19（Issue #17 の実装）が開いている。`src/pack-opening/real-flow/card.ts` と `src/card-effects/simulator.stories.tsx` を変える。この計画も、同じ 2 つのファイルを変える。

## 3. 決定の表

| ID | 決定 | 理由 |
|---|---|---|
| K1 | 表と裏の絵を、新しい `src/shared/card-face.ts` に置く。`palette` と、カードの名前の定数も、ここへ移す | 盤面・カード・パック開封の 3 つが使う物なので、どれか 1 つの中に置かない。いまは、パック開封の中にあり、盤面とカードが、パック開封を読み込んでいる |
| K2 | 絵は、いまと同じく、コードで描く SVG の文字列にする。画像・フォントのファイルを足さない | 仕様（`design/spec.md`）のとおり。文字列を返す関数は、DOM なしでテストできる |
| K3 | 出す物: `cardName`（「サンプルカード」）、`palette`、`cardFrontSvg(rarity, options?)`・`cardBackSvg()`（SVG の文字列）、`cardFront(rarity, options?)`・`cardBack()`（data URL）。`options` は `{ name?, label?, colors?, figure? }` | 呼ぶ側は、いまも URL を受け取っている。文字列の版は、テストのため |
| K4 | 表の割り付け（630 × 880。上から）: 名前の帯（y 50〜118。左に名前、右の円にコスト）、絵の窓（y 130〜500）、種別とレア度の行（y 512〜560）、説明文の箱（y 572〜748）、数値の札 2 つ（y 762〜820。左「攻」・右「守」）と、その間に番号。左右は x 50〜580 | 利用者が選んだ割り付け。実在の商品の、固有の枠・記号・用語を使わない |
| K5 | 文字と箱は、カードの端から 50 画素（5 mm）より内側に置く | 枠のいちばん太い形が 3.7 mm。どの枠を重ねても、名前・コスト・数値が隠れない |
| K6 | 絵の窓は、縦のグラデーションの地に、中立の図形を 1 つ置く。図形は 5 つ（円・三角・ひし形・四つの角の星・六角形）。レア度ごとの既定は、n が円、r が三角、sr がひし形、ur が星。六角形は、箱の流れの 5 枚目が `figure` で指定する | 絵の中身を、差し替え前提の仮の物に見せる。レア度を、色だけでなく、形でも分ける |
| K7 | 文言は仮の物にする。名前「サンプルカード」、コスト「3」、種別の行「種別」、説明文「ここに効果の文が入る。」と、文の代わりの薄い横線 3 本、数値「攻 3」「守 3」、番号「No. 000」。レア度の行の右に、ラベル（既定は、レア度の大文字） | 利用者が選んだ（文言はダミー）。数値は、全部のカードで同じ。カードごとの数値を持たせる機能は、足さない |
| K8 | 色は、いまの `palette` の 3 色（暗い色・中の色・明るい色）を、そのまま使う。地は暗い色、帯・箱・図形は明るい色、絵の窓は暗い色から中の色へのグラデーション | レア度ごとの色分けを、いまと同じにする。光り方の見え方を、大きく変えない |
| K9 | 文字は `font-family="system-ui, sans-serif"` | いまの絵と同じ（フォントのファイルを持たない）。見る機械で字形が変わるのも、いまと同じ |
| K10 | 名前とラベルは、SVG に入れる前に、`&`・`<`・`>`・`"` を置き換える | 呼ぶ側が、好きな名前を渡せるため。いまの `artwork()` は、置き換えていない |
| K11 | 裏: 濃い紺の地（`#18233f`）、端から 36 画素の太い線と 52 画素の細い線の、二重の内枠（色は `#c9b37a`）、内枠の中に、ひし形の格子の地模様（色は `#2f4170`）、四隅に小さいひし形、中央に、輪（半径 128 と 108）と、中を抜いたひし形の紋、紋の左右に点 | 利用者が選んだ（枠＋中央の紋）。文字・記号・ロゴを入れない |
| K12 | 裏は、左右に返しても、上下に返しても、同じ絵になるようにする。地模様の格子は、幅 40 画素で、中心（x 315・y 440）に対して対称な位置から始める | 裏の面は、絵が左右に返って貼られる所がある（§2）。相手の手札は、上下が逆に見える |
| K13 | 盤面: `createBack()` は、canvas に描くのをやめ、`cardBack()` を読み込んだテクスチャを `map` にする。素材の設定（`clearcoat` など）は変えない | 裏を 1 つにする |
| K14 | 1 枚ずつ送る流れ: 板の裏の素材を、`cardBack()` のテクスチャを貼った `MeshBasicMaterial` にする。テクスチャは、カードごとに作らず、流れの中で 1 つを使い回し、流れを片付ける時に `dispose()` する | 裏を 1 つにする。カードの枚数ぶん、同じ絵を読み込まない |
| K15 | 箱の流れ: シェーダーの裏の式（同心円の縞・波の輪・金の線）を消し、`cardBack()` のテクスチャを、uniform `back` で渡して `texture2D(back,face)` で描く。角の丸みで切る行と、`white`・`brightness` を掛ける行は、変えない | 裏を 1 つにする |
| K16 | 表: §2 の「カードの表」の 9 か所を、`cardFront()` に替える。箱の流れの 5 枚目は `cardFront("ur", { label: "EX", colors: […いまの 3 色…], figure: "hexagon" })`。`notch.stories.tsx` の「題名 + 番号」は、`name` に渡す | 表を 1 つにする |
| K17 | `cardTitle` を読む所を、すべて `cardName` に替える。`screen-overlay.test.ts` は、読み込む先だけを替える（期待値は、定数のまま） | 名前を 1 つにする |
| K18 | 袋の絵（`samples.tsx` の `packUrl`）は、いまの風景の絵のまま。`story-art.ts` には、袋のための `artwork()` だけを残す。`palette` は、`src/shared/card-face.ts` から読み込む。`cardTitle` は、外へ出さない、ファイルの中の定数にする | Issue の「やらないこと」（袋・箱・ケースの絵柄を変えない）。袋の見た目を、1 画素も変えない |
| K19 | 実装は、PR #19 がマージされたあとの main を土台にして始める | 同じ 2 つのファイルを変えるため（§2）。先に始めると、あとで手で合わせる所が出る |
| K20 | 仕様（`design/spec.md`）の決定の表に、1 行を足す（見本のカードの表と裏は、`src/shared/card-face.ts` の 1 組。表は仮の割り付け、裏は 1 つ） | 仕様を、上書きで育てる決まり（`AGENTS.md`） |

絵の案（表 4 枚と裏 1 枚）の SVG は、付録 A にある。座標・色・図形は、これを、そのまま実装の出発点にする（§4 の 1）。

## 4. 実施内容

1. `src/shared/card-face.ts` を足す（K1〜K12）。SVG の中身は、付録 A を出発点にする。変えるのは、K6 の六角形と `options`、K10 の置き換えを足す分だけ。
2. `story-art.ts` から、`palette` と `cardTitle` の `export` を外す（K18）。`palette` は、`src/shared/card-face.ts` から読み込む。`board-stage.ts` が読み込む型は、`src/shared/` から読み込めるようにする（型の中身は変えない）。
3. 表を替える（K16）。§2 の 9 か所。
4. 名前を替える（K17）。§2 の 7 ファイル。
5. 裏を替える（K13・K14・K15）。
6. テストを足す（新しい `src/shared/card-face.test.ts`。題は、いまのテストと同じ書き方「条件 → 結果」）:
   - 「レア度を指定 → 名前・コスト・数値・番号と、レア度の大文字のラベルが入る」。
   - 「4 つのレア度 → 4 つの絵は、どれも違う」。
   - 「名前とラベルを指定 → 指定した文字が入り、既定の名前は入らない」。
   - 「名前に `<` と `&` → 置き換えて入り、SVG の要素が増えない」。
   - 「色と図形を指定 → 指定した色と、六角形の図形が入る」。
   - 「表の、文字と箱 → `x`・`y`・`width`・`height` から出した範囲が、端から 50 画素より内側にある」（`<text>` と、地の 2 枚を除く `<rect>` の属性を、正規表現で読む。地の 2 枚は、全面の `rect` と、端から 40 画素の `rect`）。
   - 「裏を 2 回 → 同じ文字列」。「裏 → `<text>` を持たない」。
   - 「`cardFront()`・`cardBack()` → `data:image/svg+xml` で始まる」。
7. いまあるテストは、消さない・期待値を変えない。例外は、K17 の読み込む先の差し替えだけ。変える必要が出たら、止まって報告する。
8. `design/spec.md` の決定の表に、1 行を足す（K20）。
9. 最初のコミットの前に止まり、司令塔の名前の点検を待つ（`AGENTS.md` の「重要な設計原則」のため）。
10. PR の本文に、`Refs #20` を書く。

## 5. スコープ外

- 光り方・枠・石の式を変えること。
- 奥行きのカードの絵を変えること。
- 袋・箱・ケースの絵柄を変えること。
- カードごとに違う名前・コスト・数値・説明文を持たせること（カードの型 `DrawnCard` を変えること）。
- 表の面だけを持つカード（§2）に、裏の面を足すこと。
- 画像・フォントのファイルを足すこと。写真を撮る道具を、リポの依存に足すこと。
- ファイル・class・定数の名前の整理（足す物と、K17・K18 を除く）。

## 6. 検証

### 写真の撮り方

- 道具は、実装者の環境にあるブラウザの道具を使う（リポの依存には足さない）。使えなければ、止めずに理由を報告し、司令塔が撮る。
- 変更の前の写真は、作業コピーの土台（編集の前）で撮る。
- 画面の幅は 1200px。画面の「動きを減らす」を入れる。
- 表も裏も、絵を読み込んでから出る。写真は、カードの面に絵が出たあとに撮る（盤面の裏は、いままでは、読み込みを待たずに出ていた。変更のあとは、待つ）。

### 表

| 何を | どう確かめるか |
|---|---|
| 型検査・lint・テスト・ビルド | `bun run typecheck`・`bun run check`・`bun run test`・`bun run build` が exit 0。テストは失敗 0。件数（変更の前・足した数・変更の後）を PR に書く |
| 表が、割り付けを持つ | シミュレーターで、4 つのレア度の写真を撮る。名前の帯・コスト・絵の窓・説明文の箱・数値が見える。4 枚の色と図形が違う |
| 枠を重ねても、隠れない | シミュレーターの「枠の一覧」と「形と素材の一覧」の写真で、どのカードでも、名前・コスト・「攻」「守」の数値が、枠の下に入っていない。目で見る。入っている物があれば、どの枠かを書いて、止まって報告する |
| 裏が、1 つ | 盤面の見本（`board3d-table--table`）で、山札・相手の手札の裏を撮る。1 枚ずつ送る流れ（`packopening-realflow--flow`）で、カードが返る途中（`data-flip` が 0.3〜0.7 の所）を撮る。箱の流れで、カードの裏が見える所を撮る。3 つの写真の裏が、同じ絵（内枠・格子・中央の紋）に見える |
| 裏が、返しても同じ | `cardBackSvg()` を、630 × 880 の canvas に描き、左右に返した物・上下に返した物と、画素ごとに比べる。差が 16（0〜255）を超える画素が、0。0 にならない時は、数と場所を書く |
| 袋の絵が、変わらない | パック開封の「いまの型」（`packopening-samples--current`）の、袋が出ている所を、前と後で撮って比べる。袋の面の、違う画素が 0。0 にならない時は、量と理由を書く |
| 光り方・枠の式を、変えていない | `src/card-effects/` の中で、差分があるファイルが、`simulator.stories.tsx` と `simulator-case.ts` だけ（`git diff --stat` で見る） |
| 前の表と裏が、残っていない | `src` を検索する。`cardTitle` が、`story-art.ts` の中だけ。`artwork(` を呼ぶ所が、`samples.tsx` の `packUrl` の 1 か所だけ（盤面の、別の関数 `artwork(id)` は数えない）。`0x152137` と、`createBack` の中の `getContext` が 0 行。`box-flow/visuals.ts` の `crest` が 0 行。検索の前に、変更の前の作業コピーで、同じ検索が、語ごとに 1 行以上当たることを確かめる |
| 読み込む向き | `src/board3d/` と `src/card-effects/` の、テストでないファイルで、`story-art` を読み込む行が 0（前は、8 ファイルが読み込んでいる） |
| 片付け | カードのシミュレーターの「10 回開閉」が「10 回 / 生存 0」。1 枚ずつ送る流れを、最後まで通したあと、見本を切り替えて戻しても、コンソールに、エラーと警告が増えない |
| 流れが変わらない | 1 枚ずつ送る流れと、箱の流れを、キーボードで最後まで通せる。`data-phase` の移り方が、前と同じ |
| 小さい表示 | 盤面の HUD の見本（`notch`・`slant`・`thin`）で、小さい絵（幅 45px ほど）の写真を撮る。帯・絵の窓・箱の区切りが、つぶれずに見える。文字が読めないのは、落とさない（§7） |
| 見本の一覧 | ビルドが出す見本の一覧で、id の数と名前が、前と同じ |
| 実在の商品に、寄っていない | 司令塔が、表と裏の写真を見て、固有の枠・記号・用語・ロゴに当たる物が無いことを確かめる |
| 名前 | 司令塔が、リポの外の一覧で、作業ツリー（最初のコミットの前）・コミットの文言・PR の本文を検索して 0 件 |
| 前と後の写真 | 盤面・シミュレーター・パック開封（1 枚ずつ送る流れ・箱の流れ・いまの型）の、前と後の写真を、PR に載せる（載せられなければ、司令塔が完了ゲートで載せる） |
| CI | PR の check が通る |

## 7. 既知の限界

- 表の文字は、小さい表示（盤面のカード、HUD の小さい絵）では読めない。帯と箱の形で、カードに見える所までを目指す。
- 文字の字形と幅は、見る機械のフォントで変わる。名前が長いと、コストの円に重なる（名前の帯に入るのは、全角で 12 文字ほど）。長さで縮める処理は、足さない。
- 全部のカードが、同じ名前・コスト・数値になる。違いは、色・図形・ラベルだけ。
- 光り方は、絵の明るさで見え方が変わる。表の、明るい色の面（名前の帯・説明文の箱）が増えるので、光の帯や粒の見え方は、いまと変わる。式は変えない。利用者が見てから、色を調整する。
- 盤面の裏は、絵を読み込むまでの短い間、絵が出ない（いままでは、すぐ出ていた）。
- 裏の地模様は、小さい表示では、細かい縞に見える所がありうる（モアレ）。目で見て、目立つ時は、報告する。
- 箱の流れの裏は、いままでの、式で描いた線より、拡大した時に、ぼやける（絵が 630 × 880 のため）。

## 8. 却下した案

- 表を、灰色のワイヤーフレーム（対角線入りの窓と、仮の文字だけ）にする案。却下の理由: 利用者が、よくあるカードの割り付けを選んだ。光り方の見本として、色が要る。
- いまの全面の絵の作りを残し、絵だけを地味にする案。却下の理由: 利用者が選ばなかった。
- 裏を、単色と細い枠だけにする案、模様だけにする案。却下の理由: 利用者が、枠＋中央の紋を選んだ。
- 表と裏を、canvas に描く案。却下の理由: DOM が要り、いまのテスト（DOM なし）で確かめられない。いまの表は SVG。
- 裏を、シェーダーの式で描く案（箱の流れの、いまの作り）。却下の理由: 盤面と、1 枚ずつ送る流れに、同じ式を 3 回持つことになる。
- `palette` に、5 つ目の色（`EX`）を足す案。却下の理由: `palette` の鍵を、レア度として使う所（シミュレーターの一覧など）に、5 つ目が出てしまう。

## 9. レビューの記録

（レビューのあとに書く）

## 付録 A. 絵の案（出発点にするコード）

司令塔が、リポの外で書いて、画像にして見た物。六角形・`options`・文字の置き換え（K6・K10）と、data URL を返す関数は、まだ入っていない。

```ts
// 見本のカードの表と裏（案）。絵はすべて SVG の文字列で描く。
export const palette = {
  n: ["#162941", "#71bdba", "#f3edca"],
  r: ["#28103d", "#e34763", "#ffcb85"],
  sr: ["#13144c", "#7255ef", "#88ffff"],
  ur: ["#381531", "#fb772c", "#fffac2"],
} as const;

export type Rarity = keyof typeof palette;

export const cardName = "サンプルカード";

// 絵の窓に置く、中立の図形。中心は (315, 315)。
const figures: Record<Rarity, string> = {
  n: `<circle cx="315" cy="315" r="96"/>`,
  r: `<path d="M315 205L426 397H204Z"/>`,
  sr: `<path d="M315 195L411 315L315 435L219 315Z"/>`,
  ur: `<path d="M315 190L346 284L440 315L346 346L315 440L284 346L190 315L284 284Z"/>`,
};

const font = `font-family="system-ui, sans-serif"`;

export function frontSvg(rarity: Rarity, label: string = rarity.toUpperCase(), name = cardName) {
  const [night, dawn, sun] = palette[rarity];
  const lines = [0, 1, 2]
    .map((i) => `<rect x="72" y="${646 + i * 32}" width="${i === 2 ? 300 : 486}" height="12" rx="6"/>`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="630" height="880" viewBox="0 0 630 880">
 <defs><linearGradient id="art" x2="0" y2="1">
  <stop stop-color="${night}"/><stop offset="1" stop-color="${dawn}"/>
 </linearGradient></defs>
 <rect width="630" height="880" fill="${night}"/>
 <rect x="40" y="40" width="550" height="800" rx="16" fill="${dawn}" opacity=".28"/>
 <rect x="50" y="50" width="530" height="68" rx="10" fill="${sun}"/>
 <text x="72" y="97" font-size="34" font-weight="700" fill="${night}" ${font}>${name}</text>
 <circle cx="544" cy="84" r="27" fill="${night}"/>
 <text x="544" y="96" font-size="34" font-weight="700" text-anchor="middle" fill="${sun}" ${font}>3</text>
 <rect x="50" y="130" width="530" height="370" rx="6" fill="url(#art)" stroke="${sun}" stroke-width="3"/>
 <g fill="${sun}" opacity=".9">${figures[rarity]}</g>
 <rect x="50" y="512" width="530" height="48" rx="8" fill="${night}" stroke="${sun}" stroke-width="2"/>
 <text x="72" y="545" font-size="24" fill="${sun}" ${font}>種別</text>
 <text x="558" y="546" font-size="26" font-weight="700" letter-spacing="4" text-anchor="end" fill="${sun}" ${font}>${label}</text>
 <rect x="50" y="572" width="530" height="176" rx="6" fill="${sun}"/>
 <text x="72" y="620" font-size="24" fill="${night}" ${font}>ここに効果の文が入る。</text>
 <g fill="${night}" opacity=".3">${lines}</g>
 <g font-size="30" font-weight="700" ${font}>
  <rect x="50" y="762" width="150" height="58" rx="10" fill="${sun}"/>
  <text x="125" y="802" text-anchor="middle" fill="${night}">攻 3</text>
  <rect x="430" y="762" width="150" height="58" rx="10" fill="${sun}"/>
  <text x="505" y="802" text-anchor="middle" fill="${night}">守 3</text>
 </g>
 <text x="315" y="800" font-size="20" text-anchor="middle" fill="${sun}" opacity=".75" ${font}>No. 000</text>
</svg>`;
}

const ground = "#18233f";
const line = "#c9b37a";
const weave = "#2f4170";

// 上下・左右のどちらに返しても同じに見える。
export function backSvg() {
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
```

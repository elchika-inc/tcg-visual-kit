# src の下を DDD の 4 層で整理し直す（実装計画）

- Issue: #41
- 起案日: 2027-01-01
- ステータス: 実装済み（2027-01-01）

## 1. 目的

`src` の下を、領域ごとに 4 つの層（domain・application・infrastructure・presentation）へ分ける。部品を自分のゲームへ移す時に、「計算だけの物」「進行を持つ物」「描く物」「見本の画面」を、置き場で見分けられるようにする。層の向きは、テストで検査して崩れないようにする。

利用者の言葉（2027-01-01）: 「プロジェクトディレクトリの整理をしたい」「DDDで整理し直してくれ」。

利用者が選んだ形（2027-01-01）:

- 領域（盤面・カード・パック開封・共有）はいまのまま残し、それぞれの中を 4 層に分ける。
- 層の向きは、import を読むテストを 1 本足して検査する。依存は足さない。

振る舞いは変えない。動くのはファイルの置き場と import の行だけ（例外は 4.3 の 1 件）。

## 2. 現状（2027-01-01 に main で測った）

- `src` は 172 ファイル。TypeScript が 158（テスト 47、見本 14、それ以外 97）、CSS が 13、README が 1。相対 import は 421 本。
- 領域は `board3d`・`card-effects`・`pack-opening`・`shared` の 4 つ。計算のファイル・描くファイル・見本が、同じフォルダに並んでいる。
- 見本 14 ファイルは、どれも `title:` を書いている。だから、ファイルを移しても見本の題名と id は変わらない。
- `tsconfig.json` に `paths` は無い。import はすべて相対。`.storybook/main.ts` の見本の glob は `../src/**/*.stories.@(ts|tsx)` で、置き場を深くしても拾う。
- CI（`.github/workflows/ci.yml` の「Typecheck & build」）は `bun install --frozen-lockfile`・`bun run typecheck`・`bun run build` だけを流す。`bun run test` は流していない。
- 層を 5 節の表のとおりに割り当てて import をたどると、向きに反する import は 0 件になる（4.3 の分割をした前提）。分割をしない場合は 3 件（`sound-port.ts` が React の文脈と同居しているため）。
- `three` を使うファイルは 45（テストと見本を除く）。そのうち、計算の名前（`Vector3`・`MathUtils` など）か型だけを使う物が 17、描く部品（`Mesh`・`WebGLRenderer` など）を作る物が 28。
- `src` のパスを書いている文書: `AGENTS.md` の Architecture の表、`README.md` の「共通の型と光の計算は `src/shared/`」、`design/spec.md` の決定 D6、`src/board3d/README.md` の import の例。

## 3. 決定の表

| 番号 | 決めたこと | 理由 |
|---|---|---|
| P1 | 形は `src/<領域>/<層>/<いまの下のフォルダ>/<ファイル>`。領域の名前と、領域の下のフォルダ（`staging`・`hud/notch`・`real-pack` など）は変えない | 利用者が選んだ。領域ごとにまとめて持ち出せる。下のフォルダを残すと、同じ部品の計算と描画が、層をまたいで同じ名前で並ぶ |
| P2 | 層の意味は 4.1 のとおり。内側から domain → application → infrastructure → presentation | DDD の層の並び。このリポは保存も通信も持たないので、infrastructure は「three・DOM・音で描く、鳴らす」を指す |
| P3 | 向きの決まり: ファイルは、自分より外側の層を import しない。領域をまたぐ import にも同じ決まりを当てる | 内側の層だけを持ち出しても動くようにする |
| P4 | domain と application は、React・CSS・DOM の名前を使わない。`three` からは、計算の名前（4.2 の一覧）と、型だけの import（`import type`・`type X`）だけを使う | 計算に `Vector3` や `MathUtils` を使うファイルが 17 ある。`three` を丸ごと禁じると、これらを書き直すことになり、振る舞いを変えない整理の範囲を超える。描く部品を「作る」のは infrastructure、カメラなどを「受け取って計算する」のは内側でもよい、と分ける |
| P5 | テストは、試す対象と同じ層の同じフォルダに置く。対象のファイルが無いテスト（`board-zones.test.ts`・`full.test.ts`）は、import する物のうち最も外側の層に置く。向きの検査は、テストのファイルには当てない | 対象の隣に置くいまの形を保つ。テストは、描く層の部品を借りて計算を試すことがある（`board-def.test.ts` など） |
| P6 | CSS は、それを import するファイルと同じ層に置く。複数の層から import されていれば、内側の層 | 描く側のファイルが自分の CSS を持つ（`card-overlay.css` など 3 つは infrastructure、残り 10 は presentation） |
| P7 | `pack-opening/sound/sound-port.ts` を 2 つに分ける。型と何も鳴らさない口は `application/sound/sound-port.ts`、React の文脈は `presentation/sound/sound-context.ts`（新規） | 音の口の型を、描く層（`sound-engine.ts`・`real-pack/stage.ts`）と進行（`real-pack/opening.ts`）が使う。React の文脈と同じファイルのままだと、内側から外側への import が 3 件残る |
| P8 | 向きの検査は `src/architecture.test.ts` の 1 本。依存は足さない。CI に `bun run test` の段を足す | 利用者が選んだ（「テストで検査する」「bun run test と CI で落とす」）。いまの CI はテストを流していないので、足さないと CI では落ちない |
| P9 | PR は 1 本。ファイルの移動・import の直し・分割 1 件・検査のテスト・CI・文書を、まとめて入れる | 領域どうしが互いを import しているので、領域ごとに分けると、途中の main で import が半分だけ新しい形になる。差分は「名前の変更＋import の行」で、機械的に確かめられる（8 節） |
| P10 | 関数・型の名前、中身、ファイルの名前は変えない。大きいファイルも割らない | 整理と中身の変更を混ぜると、振る舞いが変わっていないことを確かめられない |

## 4. 実施内容

### 4.1 層の意味

| 層 | 置く物 | 例 |
|---|---|---|
| domain | 型と、入力から値を返すだけの計算。描かない。時間や操作の進行を持たない | `board-state.ts`（場の状態と操作）、`materials.ts`（光り方の一覧）、`motion.ts`（動きの姿勢の計算） |
| application | 進行と状態の切り替え。操作や時間を受けて、次の状態や「何を鳴らす・描くか」を決める。自分では描かない | `player.ts`（再生の進行）、HUD の `state.ts`、`opening.ts`（袋を開ける進行）、`sound-port.ts`（音の口の型） |
| infrastructure | three・DOM・canvas・Web Audio で、描く、鳴らす、入力を受ける | `board-stage.ts`、`material-card.ts`、`sound-engine.ts`、`*-layer.ts` |
| presentation | React の部品、React のフック、見本（`*.stories.tsx`）と、その CSS | `board3d.tsx`、`real-flow.tsx`、`motions.stories.tsx` |

どの層に置くかは 5 節の表が正本。上の文で決めきれない物（たとえば、受け取ったカメラを動かす `camera-rig.ts` は domain に置いた）は、表に従う。

### 4.2 向きの決まり（検査する内容）

層の順位は domain 0・application 1・infrastructure 2・presentation 3。

- **R1 置き場**: `src` の下のファイルは、`src/<領域>/<層>/…` にある。例外は `src/architecture.test.ts` と、`src/<領域>/README.md`。領域は `board3d`・`card-effects`・`pack-opening`・`shared`、層は `domain`・`application`・`infrastructure`・`presentation`。
- **R2 向き**: ファイルが相対 import する先（`.ts`・`.tsx`・`.css`）の層の順位は、自分の層の順位以下。領域をまたぐ import も同じ。
- **R3 パッケージと CSS**: domain と application が import できるパッケージは `three` だけ（R4 の範囲で）。`react`・`react-dom` を含め、ほかのパッケージは import しない。`.css` も import しない。
- **R4 three**: domain と application が `three` から import できるのは、次の名前と、型だけの import。`* as` の import と、`three/…` の下からの import はしない。
  - 計算の名前: `Vector2`・`Vector3`・`Vector4`・`Quaternion`・`Euler`・`Matrix3`・`Matrix4`・`MathUtils`・`CubicBezierCurve`・`Path`・`Shape`
- **R5 DOM**: domain と application は、次の名前を使わない（コメントと文字列の中は数えない）。
  - `window`・`document`・`navigator`・`AudioContext`・`requestAnimationFrame`・`cancelAnimationFrame`・`matchMedia`・`localStorage`・`CanvasRenderingContext2D`・`OffscreenCanvas`・`PointerEvent`・`KeyboardEvent`・`ResizeObserver`・`performance`・`devicePixelRatio`・`Image`・`ImageData`・`DOMRect`
  - `HTML` で始まり `Element` で終わる名前（`HTMLElement`・`HTMLCanvasElement`・`HTMLImageElement` など）

R2〜R5 は、テスト（`*.test.ts`）には当てない（P5）。見本は presentation にあるので、R2〜R5 に掛からない。

R4 の一覧は、いま domain と application に置くファイルが実際に使っている名前（`Vector2`・`Vector3`・`Quaternion`・`MathUtils`・`CubicBezierCurve`・`Path`・`Shape`）に、同じ種類の `Euler`・`Vector4`・`Matrix3`・`Matrix4` を足した物。型だけで import している名前は `PerspectiveCamera`（`camera-rig.ts`・`effects.ts`・`motion.ts`）と `Vector3`（`strike.ts`）。

### 4.3 ファイルの分割（1 件だけ）

`src/pack-opening/sound/sound-port.ts` を、次の 2 つにする。書いてある物は、そのまま移す。

- `src/pack-opening/application/sound/sound-port.ts`: `SoundName`・`SoundPort`・`NOOP_SOUND`。`react` の import を消す。
- `src/pack-opening/presentation/sound/sound-context.ts`（新規）: `SoundContext`・`useSound`。`createContext`・`useContext` を `react` から、`NOOP_SOUND`・`SoundPort` を `sound-port` から import する。

import を直す先:

- `SoundContext` を使う `board3d.stories.tsx`・`motions.stories.tsx`、`useSound` を使う `board3d.tsx` は、`sound-context` から import する。`board3d.stories.tsx` の `NOOP_SOUND` は `sound-port` から。
- `SoundName`・`SoundPort`・`NOOP_SOUND` を使う `motion.test.ts`・`opening.ts`・`real-pack/stage.ts`・`sound-engine.stories.tsx`・`sound-engine.ts`・`use-sound-engine.ts` は、`sound-port` の新しい置き場から import する。

### 4.4 ファイルの移動

5 節の表のとおりに、172 ファイルを `git mv` で移す（`src/board3d/README.md` は動かさない。実際に動くのは 171）。移したあと、相対 import の行き先を新しい置き場に合わせて直す（`.css` の import を含む）。そのあと `bunx biome check --write src` を流し、import の並び順と折り返しを整える（パスが長くなるので、import の文が 100 桁を超えて複数行に折り返される。レビューの試しでは 46 ファイルが直り、14 ファイルで行数が変わった）。import の文（`import`・`export … from` の、始まりから `;` まで）のほかは、変えない（4.3 を除く）。

移動と import の直しは、表を読むスクリプトで機械的に行ってよい。スクリプトはリポに入れない。スクリプトがファイルを書く時は、UTF-8・BOM なし・改行は元のファイルのまま（LF）で書く。

### 4.5 向きを検査するテスト

`src/architecture.test.ts` を足す。`bun:test` と `node:fs`・`node:path` だけを使う。

- 検査の本体は、`ファイルのパス → 中身` の対応を受けて、違反の一覧（決まりの番号・ファイル・相手）を返す関数にする。
- **本物に当てる**: `src` の下の `.ts`・`.tsx`・`.css`・`.md` を読み（ほかの拡張子は見ない。手元の `.DS_Store` などで落ちないようにする）、違反が 0 件であることを確かめる。空振りを防ぐために、読んだ `.ts`・`.tsx` が 150 以上、読み取れた相対 import が 400 本以上であることも確かめる。行き先のファイルが見つからない相対 import は、違反に数える。
- **違反で落ちることを確かめる（決まりごとに 1 つ以上）**: 作り物の入力で、次のそれぞれが 1 件の違反になることを確かめる。
  - R1: `src/board3d/foo.ts`（層のフォルダが無い）、`src/board3d/misc/foo.ts`（層でない名前）
  - R2: domain のファイルが、同じ領域の infrastructure を import する。application のファイルが、別の領域の presentation を import する
  - R3: domain のファイルが `react` を import する。domain のファイルが、ほかのパッケージ（作り物の名前）を import する。application のファイルが `.css` を import する
  - R4: domain のファイルが `three` から `Mesh` を import する。`import * as THREE from "three"` を書く
  - R5: domain のファイルが `document` を使う。domain のファイルが `HTMLDivElement` を使う
- **通ることを確かめる**: `import { type PerspectiveCamera, Vector3 } from "three"` を書いた domain のファイル、コメントの中に `document` と書いた domain のファイル、infrastructure を import する domain のテスト（`*.test.ts`）が、違反にならない。
- 複数行に分かれた import（`import {` から `} from "…"` まで）と、`export … from "…"` も読む。

### 4.6 CI

`.github/workflows/ci.yml` の `bun run typecheck` の段の次に、`- run: bun run test` を足す。ジョブの名前とほかの段は変えない。

### 4.7 文書

- `AGENTS.md` の Architecture の表: `src/board3d/`・`src/card-effects/`・`src/pack-opening/`・`src/shared/` の 4 行は残し、表の下に「それぞれの中は `domain`・`application`・`infrastructure`・`presentation` の 4 層。層の意味と向きの決まりは `design/spec.md` の決定 D9、検査は `src/architecture.test.ts`」と 1 行足す。`src/shared/` の行の中身を「カードの型、見本のカードの表と裏、光の計算、動きを減らす設定」にする。
- `AGENTS.md` の「重要な設計原則」に 1 行足す: 「**層の向きを崩さない。** `src/<領域>/` の中は domain・application・infrastructure・presentation の 4 層。内側の層から外側の層を import しない（`bun run test` が検査する）。」
- `README.md`: 「共通の型と光の計算は `src/shared/`」の文を、「共通の型と光の計算は `src/shared/domain/`」にする。同じ段落の「たとえば…使います。」の文の後ろに、「各領域の中は、計算だけの `domain`、進行の `application`、描く `infrastructure`、React と見本の `presentation` に分かれています。」を足す。
- `design/spec.md`: 決定 D6 の `src/shared/card-face.ts` を `src/shared/domain/card-face.ts` にする。決定の表に D9 を足す: 「`src` の各領域の中は、domain・application・infrastructure・presentation の 4 層。内側の層は外側の層を import しない。domain と application は、React・CSS・DOM を使わず、three は計算の名前と型だけを使う。`src/architecture.test.ts` が検査する」。理由は「部品を移す時に、計算・進行・描画・見本を置き場で見分けるため。利用者が、領域の中を 4 層に分けると決めた」。
- `src/board3d/README.md`: import の例の 4 行を、新しい置き場に合わせる（`../shared/domain/card-face`・`./domain/board-def`・`./domain/board-state`・`./presentation/board3d`）。
- この計画書の 10 節に、実装の記録を書く。
- 過去の計画書（`.docs/plans/` のほかのファイル）は直さない。

## 5. 移動の対応表（正本）

左が `src/` からのいまの置き場、右が層。新しい置き場は `src/<領域>/<層>/<いまの、領域より下のパス>`。たとえば `board3d/staging/motion.ts` は `src/board3d/domain/staging/motion.ts`、`board3d/board3d.tsx` は `src/board3d/presentation/board3d.tsx`。

### board3d

| いまの置き場 | 層 |
|---|---|
| `board3d/README.md` | （動かさない） |
| `board3d/board-card.ts` | infrastructure |
| `board3d/board-def.test.ts` | domain |
| `board3d/board-def.ts` | domain |
| `board3d/board-input.ts` | infrastructure |
| `board3d/board-layout.test.ts` | domain |
| `board3d/board-layout.ts` | domain |
| `board3d/board-presets.test.ts` | domain |
| `board3d/board-presets.ts` | domain |
| `board3d/board-stage.ts` | infrastructure |
| `board3d/board-state.test.ts` | domain |
| `board3d/board-state.ts` | domain |
| `board3d/board-zones.test.ts` | infrastructure |
| `board3d/board3d.css` | presentation |
| `board3d/board3d.stories.tsx` | presentation |
| `board3d/board3d.tsx` | presentation |
| `board3d/card-mesh.ts` | infrastructure |
| `board3d/card-overlay.css` | infrastructure |
| `board3d/hud/notch/notch.css` | presentation |
| `board3d/hud/notch/notch.stories.tsx` | presentation |
| `board3d/hud/notch/state.test.ts` | application |
| `board3d/hud/notch/state.ts` | application |
| `board3d/hud/slant/slant.css` | presentation |
| `board3d/hud/slant/slant.stories.tsx` | presentation |
| `board3d/hud/slant/state.test.ts` | application |
| `board3d/hud/slant/state.ts` | application |
| `board3d/hud/thin/model.test.ts` | application |
| `board3d/hud/thin/model.ts` | application |
| `board3d/hud/thin/thin.css` | presentation |
| `board3d/hud/thin/thin.stories.tsx` | presentation |
| `board3d/mat.ts` | infrastructure |
| `board3d/motions.css` | presentation |
| `board3d/motions.stories.tsx` | presentation |
| `board3d/overlay.css` | presentation |
| `board3d/screen-overlay.css` | presentation |
| `board3d/staging/camera-pose.test.ts` | domain |
| `board3d/staging/camera-pose.ts` | domain |
| `board3d/staging/camera-rig.test.ts` | domain |
| `board3d/staging/camera-rig.ts` | domain |
| `board3d/staging/card-overlay-layer.ts` | infrastructure |
| `board3d/staging/card-overlay.test.ts` | domain |
| `board3d/staging/card-overlay.ts` | domain |
| `board3d/staging/contact-layer.ts` | infrastructure |
| `board3d/staging/contact.test.ts` | domain |
| `board3d/staging/contact.ts` | domain |
| `board3d/staging/dice-layer.ts` | infrastructure |
| `board3d/staging/dice.test.ts` | domain |
| `board3d/staging/dice.ts` | domain |
| `board3d/staging/effect-layer.ts` | infrastructure |
| `board3d/staging/effects.test.ts` | domain |
| `board3d/staging/effects.ts` | domain |
| `board3d/staging/events.ts` | domain |
| `board3d/staging/flow-arrow.test.ts` | domain |
| `board3d/staging/flow-arrow.ts` | domain |
| `board3d/staging/flow-draw.ts` | infrastructure |
| `board3d/staging/motion.test.ts` | domain |
| `board3d/staging/motion.ts` | domain |
| `board3d/staging/overlay-layer.ts` | infrastructure |
| `board3d/staging/overlay.test.ts` | domain |
| `board3d/staging/overlay.ts` | domain |
| `board3d/staging/playback.ts` | domain |
| `board3d/staging/player.test.ts` | application |
| `board3d/staging/player.ts` | application |
| `board3d/staging/screen-overlay-layer.ts` | infrastructure |
| `board3d/staging/screen-overlay.test.ts` | domain |
| `board3d/staging/screen-overlay.ts` | domain |
| `board3d/staging/segmented-motions.ts` | domain |
| `board3d/staging/segments.test.ts` | domain |
| `board3d/staging/segments.ts` | domain |
| `board3d/staging/slash-layer.ts` | infrastructure |
| `board3d/staging/soft-light.test.ts` | domain |
| `board3d/staging/soft-light.ts` | domain |
| `board3d/staging/soft-textures.ts` | infrastructure |
| `board3d/staging/streak-layer.ts` | infrastructure |
| `board3d/staging/streaks.test.ts` | domain |
| `board3d/staging/streaks.ts` | domain |
| `board3d/staging/strike-effects-layer.ts` | infrastructure |
| `board3d/staging/strike-effects.test.ts` | domain |
| `board3d/staging/strike-effects.ts` | domain |
| `board3d/staging/strike-layer.ts` | infrastructure |
| `board3d/staging/strike.test.ts` | domain |
| `board3d/staging/strike.ts` | domain |
| `board3d/staging/table-panels-layer.ts` | infrastructure |
| `board3d/staging/table-panels.test.ts` | application |
| `board3d/staging/table-panels.ts` | application |
| `board3d/staging/table-scenes-layer.ts` | infrastructure |
| `board3d/staging/table-scenes.test.ts` | domain |
| `board3d/staging/table-scenes.ts` | domain |
| `board3d/table-panels.css` | infrastructure |
| `board3d/table-scenes.css` | infrastructure |

### card-effects

| いまの置き場 | 層 |
|---|---|
| `card-effects/card-image.test.ts` | infrastructure |
| `card-effects/card-image.ts` | infrastructure |
| `card-effects/card-stage.ts` | infrastructure |
| `card-effects/extra-frames.ts` | infrastructure |
| `card-effects/floater-motion.test.ts` | domain |
| `card-effects/floater-motion.ts` | domain |
| `card-effects/floaters.ts` | infrastructure |
| `card-effects/frame-detail.test.ts` | domain |
| `card-effects/frame-detail.ts` | domain |
| `card-effects/layer-canvas.ts` | infrastructure |
| `card-effects/layer-maker.css` | presentation |
| `card-effects/layer-maker.stories.tsx` | presentation |
| `card-effects/layer-maker.test.ts` | domain |
| `card-effects/layer-maker.ts` | domain |
| `card-effects/material-card.stories.tsx` | presentation |
| `card-effects/material-card.ts` | infrastructure |
| `card-effects/materials.test.ts` | domain |
| `card-effects/materials.ts` | domain |
| `card-effects/parallax-art.ts` | domain |
| `card-effects/parallax-card.stories.tsx` | presentation |
| `card-effects/parallax-card.ts` | infrastructure |
| `card-effects/rarity-shine.test.ts` | domain |
| `card-effects/rarity-shine.ts` | domain |
| `card-effects/ring-light.test.ts` | domain |
| `card-effects/ring-light.ts` | domain |
| `card-effects/simulator-case.test.ts` | infrastructure |
| `card-effects/simulator-case.ts` | infrastructure |
| `card-effects/simulator-state.test.ts` | application |
| `card-effects/simulator-state.ts` | application |
| `card-effects/simulator.css` | presentation |
| `card-effects/simulator.stories.tsx` | presentation |
| `card-effects/tilt.test.ts` | domain |
| `card-effects/tilt.ts` | domain |

### pack-opening

| いまの置き場 | 層 |
|---|---|
| `pack-opening/choices.tsx` | presentation |
| `pack-opening/real-case/label.test.ts` | infrastructure |
| `pack-opening/real-case/label.ts` | infrastructure |
| `pack-opening/real-case/model.ts` | infrastructure |
| `pack-opening/real-case/motion.test.ts` | domain |
| `pack-opening/real-case/motion.ts` | domain |
| `pack-opening/real-case/real-case.stories.tsx` | presentation |
| `pack-opening/real-case/stage.ts` | infrastructure |
| `pack-opening/real-flow/card.ts` | infrastructure |
| `pack-opening/real-flow/controls.ts` | infrastructure |
| `pack-opening/real-flow/full.test.ts` | domain |
| `pack-opening/real-flow/list.test.ts` | domain |
| `pack-opening/real-flow/list.ts` | domain |
| `pack-opening/real-flow/motion.test.ts` | domain |
| `pack-opening/real-flow/motion.ts` | domain |
| `pack-opening/real-flow/rare-visuals.ts` | infrastructure |
| `pack-opening/real-flow/rare.test.ts` | domain |
| `pack-opening/real-flow/rare.ts` | domain |
| `pack-opening/real-flow/real-flow.stories.tsx` | presentation |
| `pack-opening/real-flow/real-flow.tsx` | presentation |
| `pack-opening/real-flow/stage.ts` | infrastructure |
| `pack-opening/real-pack/crest.ts` | infrastructure |
| `pack-opening/real-pack/model.ts` | infrastructure |
| `pack-opening/real-pack/motion.test.ts` | domain |
| `pack-opening/real-pack/motion.ts` | domain |
| `pack-opening/real-pack/normals.ts` | domain |
| `pack-opening/real-pack/opening.ts` | application |
| `pack-opening/real-pack/print.ts` | infrastructure |
| `pack-opening/real-pack/real-pack.stories.tsx` | presentation |
| `pack-opening/real-pack/shape.test.ts` | domain |
| `pack-opening/real-pack/shape.ts` | domain |
| `pack-opening/real-pack/stack.ts` | infrastructure |
| `pack-opening/real-pack/stage.ts` | infrastructure |
| `pack-opening/real-pack/strip.ts` | domain |
| `pack-opening/real-pack/studio.ts` | infrastructure |
| `pack-opening/simulator.css` | presentation |
| `pack-opening/simulator.stories.tsx` | presentation |
| `pack-opening/sound/sound-engine.stories.tsx` | presentation |
| `pack-opening/sound/sound-engine.ts` | infrastructure |
| `pack-opening/sound/sound-port.ts` | application（4.3 で分ける） |
| `pack-opening/sound/synth.test.ts` | domain |
| `pack-opening/sound/synth.ts` | domain |
| `pack-opening/sound/use-sound-engine.ts` | presentation |
| （新規）`sound/sound-context.ts` | presentation |

### shared

| いまの置き場 | 層 |
|---|---|
| `shared/card-face.test.ts` | domain |
| `shared/card-face.ts` | domain |
| `shared/card.ts` | domain |
| `shared/light.test.ts` | domain |
| `shared/light.ts` | domain |
| `shared/use-prefers-reduced-motion.ts` | presentation |

層ごとの数（移す 171 ファイル。新規の 2 つは含まない）:

| 領域 | domain | application | infrastructure | presentation |
|---|---|---|---|---|
| board3d | 43 | 10 | 23 | 13 |
| card-effects | 15 | 2 | 10 | 6 |
| pack-opening | 17 | 2 | 15 | 9 |
| shared | 5 | 0 | 0 | 1 |

## 6. スコープ外

- 関数・型・ファイルの名前を変えること、中身を書き直すこと（4.3 を除く）。
- 大きいファイル（`board-stage.ts`・`motions.stories.tsx`・`motion.ts`・`material-card.ts` など）を割ること。
- 領域どうしの import の向きを直すこと（カードの `simulator-case.ts` がパック開封のケースを使い、パック開封の `card.ts` がカードの光り方を使う。どちらも残す）。
- import の別名（`tsconfig.json` の `paths`）を足すこと。依存を足すこと。
- 見本の題名・並び・操作を変えること。
- `bun run check`（lint）を CI に足すこと。
- 過去の計画書のパスを書き換えること。

## 7. 既知の限界と、選ばなかった案

- **domain に three の計算が残る。** 純粋な TypeScript だけの domain にはならない。three を使わない計算に書き直すのは、振る舞いを変える恐れがあるので、今回は入れない（P4）。
- **受け取ったカメラを動かす `camera-rig.ts` が domain にある。** R4 の決まり（型だけの import は可）では通る。描く部品を作らないが、渡されたカメラの位置を書き換える。分けるにはファイルを割る必要があるので、今回はそのまま置く。
- **application が薄い。** このリポは見た目の部品で、業務の手順にあたる物が少ない。application は 14 ファイル（テストを含む）。
- **R5 は名前で探す。** 同じ名前の自前の変数（たとえば `performance` という引数）も違反に数える。いまの domain と application には、その名前を使うファイルは無い。一覧に無い DOM の名前（`setTimeout` など）は、拾えない。
- **domain と application の境目は、表で決める。** タップを受けて次の状態を返す関数を持つ `pack-opening/real-flow/motion.ts` や、`board3d/staging/table-scenes.ts` は domain に置いた。同じ性質の HUD の `state.ts` は application にある。どちらに置いても向きの決まりは通るので、今回は動かさない。
- **領域をまたぐ import は、層の順位だけを見る。** どの領域がどの領域を使ってよいかは、決めない。
- 選ばなかった案: 層を先に置き、その下に領域を並べる形（1 つの領域の物が 4 か所に散る）。領域の中を 2 層だけに分ける形（DDD の層として粗い）。どちらも、利用者が選ばなかった。
- 選ばなかった案: lint の道具や依存関係の検査の道具を足す形。依存を足さずにテスト 1 本で足りる。

## 8. 検証

コマンドは PowerShell でも bash でも同じ形で流せる物だけを書く。1 行ずつ流し、終了コードを見る。

### 8.1 始める前に測る（移す前の head で）

- `bun run typecheck` と `bun run check` の終了コード（移す前から落ちていないかを切り分けるため。落ちていたら、進めずに報告する）。
- `bun run test` の pass の数と fail の数（2027-01-01 の手元では、PR 40 の head で 641 pass・0 fail）。
- `bun run build` のあと、`storybook-static/index.json` の `entries` から、`type` が `story` の物の `id`・`title`・`name` を取り、並べ替えて、作業場所の外のファイルに残す（手元では 25 件）。

### 8.2 移したあとに測る

1. `bun run typecheck`・`bun run check`・`bun run test`・`bun run build` が、どれも終了コード 0。
2. テスト: fail が 0。pass の数が、8.1 の数に `src/architecture.test.ts` のテストの数を足した数と同じ。
3. 見本: 8.1 と同じ取り方で取った `id`・`title`・`name` の一覧が、8.1 の一覧と 1 行も違わない。
4. 置き場: `git ls-files src` の結果が、5 節の表の新しい置き場 171、`src/board3d/README.md`、`src/architecture.test.ts`、`src/pack-opening/presentation/sound/sound-context.ts` の 174 と同じ。
5. 中身: 移した 171 ファイルのうち `sound-port.ts` を除く 170 について、移す前と後の中身を比べる。どちらも、相対パスを持つ import の文（`import`・`export … from` の、始まりから `;` まで。複数行に折り返された文は、丸ごと）を除き、残りが同じであること。行ではなく文で除く（整形で import の文が折り返されるので、行で除くと不一致になる）。比べる前に、わざと中身を 1 行変えたファイルが不一致として出ることを確かめる。
6. 分割: `sound-port.ts` と `sound-context.ts` の中身を合わせた物が、元の `sound-port.ts` の `SoundName`・`SoundPort`・`NOOP_SOUND`・`SoundContext`・`useSound` の定義と同じ。
7. 検査が落ちること: domain のファイル 1 つ（たとえば `src/shared/domain/light.ts`）の先頭に、infrastructure を import する 1 行を一時的に足し、`bun test src/architecture.test.ts` が、そのファイルの名前を出して落ちることを確かめる。確かめたら、足した行を消し、`git status --short` が空であることを確かめる。
8. 文書: `AGENTS.md`・`README.md`・`design/spec.md`・`src/board3d/README.md` に、4.7 の文が入っている。`design/spec.md` に `src/shared/card-face.ts` が残っていない。
9. 変えたファイルの範囲: `git diff --name-status -M origin/main...HEAD` が、名前の変更 171、追加 2（`src/architecture.test.ts`・`sound-context.ts`）、変更（`.github/workflows/ci.yml`・`AGENTS.md`・`README.md`・`design/spec.md`・`src/board3d/README.md`・この計画書）だけ。`sound-port.ts` と `board3d/card-mesh.ts`（8 行のうち 3 行が import で、名前の変更と見なされる境目にある）は、名前の変更か、削除と追加のどちらで出てもよい。
10. PR を作ったあと: CI の「Typecheck & build」が通り、その記録に `bun run test` の段が出ている。

### 8.3 司令塔が別に確かめること

- 8.2 の 1〜5・7・9 を、PR の head で流し直す。
- Storybook を起動し、「盤面/動きの見本帳」「カード/シミュレーター」「パック開封/袋からケースまで」を開いて、絵が出ること、console にエラーが無いことを確かめる。

## 9. レビューの記録

- 実行者・機能: Claude Code の Agent ツール（general-purpose の subagent。計画を書いたセッションとは別の文脈、読み取り専用）
- 起動: Agent ツールで、計画書・作業コピー・Issue 41 を渡し、主張を実物で確かめるよう頼んだ（2027-01-01、1 回）
- モデル・版: セッションの既定（指定なし）
- 対象: コミット 96ba369（この計画書を足した直後。`src` は main と同じ）
- 完了の根拠: レビュアーが import を読むスクリプトで表と向きを数え、作業コピーを別の場所へ clone して表のとおりに実際に移し、`bun run typecheck` 終了コード 0・`bun test` 639 pass・0 fail・`bun run build` 終了コード 0・見本 25 件・名前の変更 171 を測った
- 切り替え: なし
- 費用: 取得できない
- flag: 1 件
  - F1（4.4・8.2 の 5）: 移すと import のパスが長くなり `bun run check` が落ちる（54 errors）。`biome check --write` で直すと import の文 14 本が折り返され、「行」で除く比べ方では 170 件中 14 件が不一致になる。→ 修正。4.4 に整形の手順を足し、8.2 の 5 を「文で除く」に変えた
- optional: 7 件
  - O1（`Euler` は domain・application で使われていない）→ 修正。4.2 の文を直した
  - O2（`card-mesh.ts` は名前の変更の境目）→ 修正。8.2 の 9 に足した
  - O3（R5 の一覧が狭い・パッケージを `three` だけに）→ 修正。R3 と R5 を広げた
  - O4（未追跡ファイルでの誤検出・import の読み取りの空振り）→ 修正。4.5 に足した
  - O5（domain と application の境目が揃わないファイル）→ 受け入れ。向きの決まりは通り、表が正本。7 節に書いた
  - O6（README に足す文の位置）→ 修正
  - O7（Windows での書き出しと、移す前の check）→ 修正。4.4 と 8.1 に足した
- 合っていた項目: 表の 172 行に漏れ・重なりなし、層ごとの数、R2〜R5 の違反 0 件（分割をした前提）、テスト 45 本と CSS 13 個の置き場、分割の import 先 9 ファイル、文書の 4 か所、PR 40 が表と向きに影響しないこと

## 10. 実装の記録

4.7 の盤面の README の import 例は、行き先が 4 種類で、`./board-def` を使う例が 2 行あったため、全 5 行を更新した。

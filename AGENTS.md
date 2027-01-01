# tcg-visual-kit

## Project Overview

カードゲームの見た目の部品（盤面の動き・効果・カメラ・HUD、カードの光り方・枠・ケース、パック開封の流れ）のテンプレ。利用者本人が、次にカードゲームを作る時の出発点にする。仕様は `design/spec.md`。

いまは private。public にするのは、点検（`design/spec.md` の §5）を終え、人が指示した時だけ。

## Tech Stack

- スタック: TypeScript・three.js・React・Storybook・Vite・Bun・Biome
- standards_version: 2026-12-29 (rev.160)
- standards_domains: core, software
- branch_policy: `unprotected`（作ったばかりで CI が無い。部品を入れる PR で CI を足したら見直す）
- merge_policy: `human`（CI が無いため。elchika-inc の既定の `auto-on-green` と違う）
- deploy_branch: `N/A（デプロイ先なし）`（配る物が無い）

## プロジェクトドキュメント

- **作るものの仕様は `design/spec.md`。** 仕様の正本を、着想の置き場やこのリポの外に置かない。
- **設計ドキュメント・実装計画は `.docs/plans/`（`-design.md` / `-plan.md`）に置く。** ツール既定の `docs/<tool>/specs` `docs/<tool>/plans` は使わない。
- **PR は Issue を参照する（`Refs #N`）。** chore / docs でも Issue を切る。
- 受け入れたリスクは `.docs/risk-registry.md` に書く（最初の受け入れの時に作る）。

## Key Commands

- dev: `bun run dev`
- typecheck: `bun run typecheck`
- check: `bun run check`
- test: `bun run test`
- build: `bun run build`
- deploy: N/A（デプロイ先なし）

## Architecture

| 場所 | 中身 |
|---|---|
| src/board3d/ | 盤面の動き、カメラ、HUD |
| src/card-effects/ | カードの光り方、枠、奥行き |
| src/pack-opening/ | パック開封の流れと効果音 |
| src/shared/ | カードの型、見本のカードの表と裏、光の計算、動きを減らす設定 |
| .storybook/ | 見本の並びと共通の CSS |
| `design/spec.md` | 仕様。上書きで育てる。決定の表を持つ |
| `.docs/plans/` | 設計と実装計画 |

それぞれの中は `domain`・`application`・`infrastructure`・`presentation` の 4 層。層の意味と向きの決まりは `design/spec.md` の決定 D9、検査は `src/architecture.test.ts`

## 重要な設計原則（What NOT to Do）

このリポは public にする前提で書く。private のあいだも、次を守る。

- **層の向きを崩さない。** `src/<領域>/` の中は domain・application・infrastructure・presentation の 4 層。内側の層から外側の層を import しない（`bun run test` が検査する）。
- **ほかの人の物を入れない。** ほかのサイト・ゲーム・商品のコード・シェーダー・画像・音・図柄・文言・配色を写さない。技法だけを言葉にして、自分のコードで作る。
- **手本にした物の名前を書かない。** サイト・ゲーム・商品・作品・その作者の名前を、コード・コメント・文書・コミットの文言・Issue・PR に書かない。実在の商品に見える見た目（ロゴ・固有の枠・固有の用語）を作らない。
- **private の物の名前と中身を書かない。** 元のリポを含む private のリポの名前・Issue や PR の番号・製品の事情（認証・課金・運用）・勤務先の情報を、コード・文書・コミットの文言・Issue・PR に書かない。元のリポは「元のリポ」と呼ぶ。
- **製品の機能を入れない。** ログイン・課金・コレクションの保存・API の呼び出しを持たない。部品は、通信なしで Storybook の上で動く。
- **秘密を入れない。** トークン・鍵・`.env` をコミットしない。
- 画像・フォント・音のファイルを足す時は、自分で作った物か、ライセンスを確かめた物だけにし、出どころを文書に書く。

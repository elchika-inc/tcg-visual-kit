# tcg-visual-kit

カードゲームの見た目や動きを、PC の WebGL 対応ブラウザで試せます。見本の絵はコードで描き、効果音はブラウザで合成します。

## 見本を開く

Bun（手元で確認した版は 1.5.0）と Node.js（20 系の 20.19.0 以降、または 22.12.0 以上）を用意し、リポの直下で次の順に実行します。

```sh
bun install --frozen-lockfile
bun run dev
```

Storybook（http://localhost:6006）で、左の棚から見本を選びます。

- 「カード」→「シミュレーター」で、光り方や枠を試せます。
- 「パック開封」→「シミュレーター」で、袋を開ける流れを試せます。
- 「盤面」→「シミュレーター」で、カードの動きを見比べられます。

部品を自分のゲームに移すときは、各ファイルの相対 import をたどってください。たとえば盤面からもパック開封の描画部品を使います。各領域の中は、計算だけの `domain`、進行の `application`、描く `infrastructure`、React と見本の `presentation` に分かれています。共通の型と光の計算は `src/shared/domain/`、表示の土台は `.storybook/base.css` にあります。

## 手元で確かめる

| コマンド | 内容 |
|---|---|
| `bun run typecheck` | TypeScript の型検査 |
| `bun run check` | Biome による lint と整形の確認 |
| `bun run test` | ユニットテスト |
| `bun run build` | Storybook を `storybook-static/` に出力 |

## 層の向き

層は内側から `domain`・`application`・`infrastructure`・`presentation` の順です。内側の層から外側の層を import しません。`bun run test` が `src/architecture.test.ts` で検査します。

## ライセンス

ライセンスは設定していません。

import { expect, test } from "bun:test";
import { cardBack, cardBackSvg, cardFront, cardFrontSvg } from "./card-face";

const rarities = ["n", "r", "sr", "ur"] as const;
const front = cardFrontSvg("n");
const back = cardBackSvg();

test("レア度を指定 → 名前・コスト・数値・番号と、大文字のラベルが入る", () => {
  for (const r of rarities) {
    const svg = cardFrontSvg(r);
    for (const value of ["サンプルカード", "3", "攻 3", "守 3", "No. 000", r.toUpperCase()])
      expect(svg).toContain(`>${value}</text>`);
  }
});

test("4 つのレア度 → 4 つの絵は、どれも違う", () => {
  expect(new Set(rarities.map((r) => cardFrontSvg(r))).size).toBe(4);
});

test("名前とラベルを指定 → 指定した文字が入り、既定の名前は入らない", () => {
  const svg = cardFrontSvg("r", { name: "仮の名前", label: "EX" });
  expect(svg).toContain(">仮の名前</text>");
  expect(svg).toContain(">EX</text>");
  expect(svg).not.toContain("サンプルカード");
});

test("名前に特殊文字 → 置き換えて入り、開始記号の数が変わらない", () => {
  const svg = cardFrontSvg("n", { name: '<&">', label: "&" });
  expect(svg).toContain(">&lt;&amp;&quot;&gt;</text>");
  expect(svg).toContain(">&amp;</text>");
  expect(svg.split("<").length).toBe(front.split("<").length);
});

test("色と図形を指定 → 指定した 3 色と、六角形の path が入る", () => {
  const colors = ["#341c16", "#ce771c", "#fff999"];
  const svg = cardFrontSvg("ur", { colors, figure: "hexagon" });
  for (const c of colors) expect(svg).toContain(c);
  expect(svg).toContain('<path d="M315 206L410 261V371L315 426L220 371V261Z"/>');
});

function boxes(svg: string) {
  return Array.from(
    svg.matchAll(/<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)"/g),
    ([, x, y, w, h]) => ({ x: Number(x), y: Number(y), w: Number(w), h: Number(h) }),
  );
}

test("表の箱 → 地を除く四角が指定範囲に収まる", () => {
  const rects = boxes(front).slice(1);
  expect(rects).toHaveLength(9);
  for (const { x, y, w, h } of rects) {
    expect(x).toBeGreaterThanOrEqual(56);
    expect(y).toBeGreaterThanOrEqual(56);
    expect(x + w).toBeLessThanOrEqual(574);
    expect(y + h).toBeLessThanOrEqual(824);
  }
});

test("表の文字 → 基準点が指定範囲に収まる", () => {
  const texts = [...front.matchAll(/<text x="(\d+)" y="(\d+)"/g)];
  expect(texts).toHaveLength(8);
  for (const [, x, y] of texts) {
    expect(Number(x)).toBeGreaterThanOrEqual(78);
    expect(Number(x)).toBeLessThanOrEqual(552);
    expect(Number(y)).toBeGreaterThanOrEqual(99);
    expect(Number(y)).toBeLessThanOrEqual(804);
  }
});

test("裏の四角 → 中心が (315, 440) にそろう", () => {
  const rects = boxes(back);
  expect(rects).toHaveLength(3);
  for (const { x, y, w, h } of rects) expect([x + w / 2, y + h / 2]).toEqual([315, 440]);
});

test("裏の四隅 → 左右・上下に返した位置にも印がある", () => {
  const corners = Array.from(
    back.matchAll(/<path transform="translate\((\d+) (\d+)\)"/g),
    ([, x, y]) => [Number(x), Number(y)] as const,
  );
  expect(corners).toHaveLength(4);
  for (const [x, y] of corners) {
    expect(corners).toContainEqual([630 - x, y]);
    expect(corners).toContainEqual([x, 880 - y]);
  }
});

test("裏 → 文字を持たない", () => {
  expect(back).not.toContain("<text");
});

test("cardFront()・cardBack() → SVG の data URL を返す", () => {
  for (const url of [cardFront("n"), cardBack()])
    expect(url.startsWith("data:image/svg+xml")).toBe(true);
});

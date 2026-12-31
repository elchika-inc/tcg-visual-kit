// 見本のカードの表と裏。絵はすべて SVG の文字列で描く（幅 630・高さ 880。1 mm が 10 画素）。
import type { CardRarity } from "./card";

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

const defaults: Record<CardRarity, CardFigure> = {
  n: "circle",
  r: "triangle",
  sr: "diamond",
  ur: "star",
};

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
    .map(
      (i) => `<rect x="78" y="${646 + i * 32}" width="${i === 2 ? 300 : 474}" height="12" rx="6"/>`,
    )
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

export const cardFront = (rarity: CardRarity, options?: CardFrontOptions) =>
  url(cardFrontSvg(rarity, options));
export const cardBack = () => url(cardBackSvg());

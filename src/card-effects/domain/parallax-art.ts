import { MARGIN } from "./tilt";

const palettes = {
  dusk: ["#14153f", "#8d498f", "#ff965e", "#fff4ad", "#673777", "#1a1645", "#ff8175"],
  aurora: ["#061438", "#135a91", "#45f2c3", "#faffce", "#19618a", "#071d42", "#62e7ee"],
} as const;
export type Palette = keyof typeof palettes;

function repeat(count: number, draw: (i: number) => string) {
  return Array.from({ length: count }, (_, i) => draw(i)).join("");
}

function svg(body: string) {
  const scale = 1 + 2 * MARGIN;
  const source = `<svg xmlns="http://www.w3.org/2000/svg" width="1512" height="2112"
    viewBox="${-630 * MARGIN} ${-880 * MARGIN} ${630 * scale} ${880 * scale}">${body}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;
}

const star = "M0 -18 Q2 -2 13 0 Q2 2 0 18 Q-2 2 -13 0 Q-2 -2 0 -18";

function sky([night, twilight, horizon, gold]: (typeof palettes)[Palette]) {
  return svg(`<linearGradient id="sky" x2="0" y2="1">
    <stop stop-color="${night}"/><stop offset=".34" stop-color="${twilight}"/>
    <stop offset=".59" stop-color="${horizon}"/><stop offset="1" stop-color="${night}"/></linearGradient>
    <rect x="-63" y="-88" width="756" height="1056" fill="url(#sky)"/>
    <g fill="${gold}">
      ${repeat(165, (i) => `<circle cx="${((i * 233) % 751) - 60}" cy="${((i * i * 79) % 510) - 80}" r="${0.6 + (i % 4) * 0.45}"/>`)}
      ${repeat(20, (i) => `<path transform="translate(${((i * 223) % 700) - 30} ${(i * i * 113) % 375}) scale(${0.24 + (i % 4) * 0.14})" d="${star}"/>`)}
      <path transform="translate(215 190) scale(1.55)" d="${star}"/>
      <path d="M92 309l108 -85 -103 86z M377 151l119 -80 -112 80z"/>
    </g>`);
}

function distant([night, , horizon, gold, rock]: (typeof palettes)[Palette]) {
  return svg(`<radialGradient id="halo"><stop stop-color="${gold}"/><stop offset="1" stop-color="${horizon}" stop-opacity="0"/></radialGradient>
    <circle cx="354" cy="350" r="267" fill="url(#halo)"/>
    <g transform="translate(354 350)" stroke="${gold}" fill="none">
      <circle r="100" fill="${gold}"/><circle r="115" stroke-width="2"/>
      <circle r="152"/><circle r="181" stroke-dasharray="2 6"/>
      ${repeat(72, (i) => `<path transform="rotate(${i * 5})" d="M0 -121V-${i % 6 === 0 ? 208 : 130 + (i % 3) * 6}"/>`)}
    </g>
    <path fill="${rock}" d="M-63 430L60 362 168 460 248 395 346 471 487 315 592 440 693 321V968H-63Z"/>
    <path fill="${horizon}" d="M487 315l-141 156 71 -46 7 9 42 -55 -8 49 34 -71 39 19z M248 395l-80 65 48 -22 19 -17 19 14 9 -12 52 25z"/>
    <path fill="${night}" opacity=".56" d="M-63 457L46 411 195 539 276 470 345 515 507 404 557 454 693 393V968H-63Z"/>`);
}

function nearby([night, , , gold, , ink, accent]: (typeof palettes)[Palette]) {
  return svg(`<linearGradient id="slope" x2=".35" y2=".9">
    <stop stop-color="${ink}"/><stop offset="1" stop-color="${night}"/></linearGradient>
    <path fill="url(#slope)" d="M-63 282L75 390 140 360 291 529 359 562 493 504 583 384 693 337V968H-63Z"/>
    <path fill="${accent}" d="M140 360L291 529 209 471 170 415 185 452 153 421 159 398 102 457Z M583 384L493 504 521 490 508 533 560 445 552 474 626 371Z"/>
    <g fill="${ink}">${repeat(76, (i) => {
      const x = i * 10 - 60;
      const y = 568 - Math.abs(x - 350) * 0.41 + Math.sin(i * 0.7) * 13;
      return `<path transform="translate(${x} ${y}) scale(${0.26 + ((i * 17) % 11) * 0.058})" d="M0 -85L-13 -40H-8L-19 -19H-13L-25 8H25L13 -19H19L8 -40H13Z"/>`;
    })}</g>
    <path fill="${accent}" d="M358 561Q230 581 365 609T265 717H120Q493 644 324 613T358 561"/>
    <path fill="${gold}" d="M358 561Q254 581 365 609T228 717H199Q511 638 349 609T358 561"/>
    <g stroke="${gold}" fill="none" transform="translate(315 438)">
      <path stroke-width="3" d="M0 -71L38 0 0 71 -38 0Z"/>
      <path fill="${ink}" d="M0 -51L27 0 0 51 -27 0Z"/>
      <path fill="${gold}" d="${star}"/>
    </g>`);
}

function frame(gold: string) {
  return svg(`<path fill="#10112b" fill-rule="evenodd" d="M0 0H630V880H0Z M34 98L86 46H544L596 98V637L544 689H86L34 637Z"/>
    <g stroke="${gold}" fill="none">
      <rect x="17" y="17" width="596" height="846" rx="19" stroke-width="2"/>
      <path stroke-width="4" d="M34 98L86 46H544L596 98V637L544 689H86L34 637Z"/>
      <path d="M27 130L117 37H513L603 130V605L508 699H122L27 605Z"/>
      <path d="M58 792H572M95 818H205M425 818H535"/>
    </g>
    <g fill="${gold}" text-anchor="middle" font-family="serif">
      ${[48, 582].map((x) => [53, 683].map((y) => `<path transform="translate(${x} ${y})" d="${star}"/>`).join("")).join("")}
      <text x="322" y="769" font-size="52" letter-spacing="14">星渡りの峠</text>
      <text x="318" y="828" font-size="24" letter-spacing="6">天 穹 ｜ 零 壱</text>
    </g>`);
}

export function layers(palette: Palette) {
  const colors = palettes[palette];
  return [sky(colors), distant(colors), nearby(colors), frame(colors[3])];
}

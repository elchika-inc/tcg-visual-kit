import { cut, height } from "../../domain/real-pack/shape";
import { crest } from "./crest";
export const width = 1024,
  h = Math.round(width * height);
const top = Math.round((1 - cut) * h),
  bottom = Math.round(0.93 * h);
const ink = "#071635",
  ice = "#50d2f2";
type Brush = CanvasRenderingContext2D;

function circle(c: Brush, r: number) {
  c.beginPath();
  c.arc(0, 0, r, 0, 2 * Math.PI);
}

function mountain(c: Brush, x: number, y: number, w: number, shade: string, light: string) {
  c.save();
  c.translate(x, y);
  c.scale(w, w);
  const ridge = new Path2D(
    "M-1 .71 L-.72 .45 -.61 .43 -.46 .25 -.39 .28 -.21 .12 -.17 .13 0 0 .09 .1 .14 .09 .34 .29 .41 .3 .68 .51 1 .65 1 2 -1 2Z",
  );
  c.fillStyle = shade;
  c.fill(ridge);
  c.clip(ridge);
  c.fillStyle = light;
  c.fill(
    new Path2D(
      "M-1 0 H1 V.5 L.41 .34 .54 .48 .17 .18 .22 .3 0 0 -.1 .2 -.06 .18 -.38 .55 -.24 .29 -.55 .56 -.39 .33 -.9 .75Z",
    ),
  );
  for (let i = 1; i < 95; i++) {
    const t = i / 95;
    c.globalAlpha = 0.08 + 0.12 * Math.sin(i) ** 2;
    c.fill(new Path2D(`M${-t} ${t * 0.63} l-.3 .39 .32 -.39Z`));
  }
  c.restore();
}

function landscape(c: Brush, foil: CanvasGradient) {
  const sky = c.createLinearGradient(0, top, 0, 1080);
  [ink, "#134388", "#42bae2", "#ffdeb5"].forEach((s, i) => {
    sky.addColorStop(i / 3, s);
  });
  c.fillStyle = sky;
  c.fillRect(0, top, width, bottom - top);
  c.save();
  c.translate(512, 820);
  for (let i = 0; i < 180; i++) {
    c.rotate(Math.PI / 90);
    c.fillStyle = i % 5 ? "#fffbd044" : "#fffde994";
    c.fillRect(-1, 207, 2, i % 5 ? 90 : 218);
  }
  c.fillStyle = "#fff2d3";
  circle(c, 190);
  c.fill();
  c.strokeStyle = foil;
  c.lineWidth = 4;
  circle(c, 202);
  c.stroke();
  c.restore();
  c.fillStyle = foil;
  for (let i = 1; i <= 88; i++) {
    const x = 512 + 425 * Math.sin(112 * i),
      y = 225 + 405 * Math.cos(37 * i) ** 2;
    const r = i % 7 === 0 ? 6 : 2;
    c.fillRect(x - r, y, 2 * r, 2);
    c.fillRect(x, y - r, 2, r * 2);
  }
  mountain(c, 230, 838, 800, "#427fae", "#b7eafa");
  mountain(c, 820, 785, 820, "#2467a2", "#a8e5ff");
  mountain(c, 482, 746, 1050, "#12376b", "#dfF7ff");
  mountain(c, 129, 988, 930, "#0b234b", "#408cc2");
  mountain(c, 930, 936, 900, ink, "#296696");
  const dusk = c.createLinearGradient(0, 1080, 0, bottom);
  dusk.addColorStop(0, "#05112c00");
  dusk.addColorStop(1, "#030b24");
  c.fillStyle = dusk;
  c.fillRect(0, 1080, width, bottom - 1080);
  c.textAlign = "center";
  c.font = 'bold 154px "Hiragino Mincho ProN",serif';
  c.shadowColor = ink;
  c.shadowBlur = 14;
  c.fillStyle = foil;
  c.fillText("天の稜線", 512, 493, 730);
  c.shadowBlur = 0;
}

function borders(c: Brush, foil: CanvasGradient) {
  for (const side of [1, -1]) {
    c.save();
    if (side < 0) {
      c.translate(width, 0);
      c.scale(-1, 1);
    }
    const edge = c.createLinearGradient(0, 0, 137, 0);
    edge.addColorStop(0, "#020819ee");
    edge.addColorStop(1, "#02081900");
    c.fillStyle = edge;
    c.fillRect(0, top, 137, bottom - top);
    c.fillStyle = foil;
    c.fillRect(51, top, 6, bottom - top);
    c.fillRect(66, top, 2, bottom - top);
    for (let i = 0; i <= 30; i++) c.fillRect(67, 1470 - i * 12, i % 5 ? 12 : 31, 3);
    c.fillRect(98, 1364, 414, 3);
    c.fillRect(143, 1374, 369, 2);
    c.restore();
  }
  crest(c, foil, 512, 1370, ink);
}

export function print(c: Brush) {
  const foil = c.createLinearGradient(0, 290, width, 1060);
  ["#a2efff", "#fff0c5", "#e1faff", "#ffe4cf", "#bafcff", "#fff4d2", "#adccff"].forEach((s, i) => {
    foil.addColorStop(i / 6, s);
  });
  c.fillStyle = ink;
  c.fillRect(0, 0, width, h);
  c.save();
  c.beginPath();
  c.rect(0, top, width, bottom - top);
  c.clip();
  landscape(c, foil);
  c.restore();
  borders(c, foil);
  for (const [start, end] of [
    [0, top],
    [bottom, h],
  ] as const) {
    c.fillStyle = ice;
    c.fillRect(0, start + 29, width, 14);
    c.fillRect(0, end - 33, width, 11);
    c.fillStyle = foil;
    for (const y of [start + 18, start + 50, end - 42, end - 15]) c.fillRect(0, y, width, 4);
    if (!start) {
      for (let x = 0; x < width; x += 32) c.fillRect(x, 94, 23, 10);
      c.fillStyle = "#ffffff14";
      for (let x = 0; x < width; x += 5) c.fillRect(x, 0, 1, top);
    }
    for (let y = start; y < end - 3; y += 10) {
      c.fillStyle = "#ffffff55";
      c.fillRect(0, y, width, 2);
      c.fillStyle = "#00000088";
      c.fillRect(0, y + 2, width, 2);
    }
  }
}

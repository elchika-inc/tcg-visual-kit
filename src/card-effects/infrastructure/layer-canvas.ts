import {
  type DepthMap,
  depthAt,
  layerOpacity,
  layerSize,
  paintedDepth,
} from "../domain/layer-maker";
import { MARGIN } from "../domain/tilt";

function surface(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("絵を描く領域を作れませんでした。");
  return context;
}

export function sunset() {
  const ctx = surface(735, 1024);
  const sky = ctx.createLinearGradient(0, 0, 0, 1024);
  for (const [i, color] of ["#282352", "#a55088", "#ff9974", "#ffd992", "#975680"].entries()) {
    sky.addColorStop(i / 4, color);
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 735, 1024);
  function shape(path: string, color: string) {
    ctx.fillStyle = color;
    ctx.fill(new Path2D(path));
  }
  ctx.fillStyle = "#fff3bd";
  ctx.beginPath();
  ctx.arc(295, 413, 145, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 1; i < 70; i++) {
    const x = (i * 137) % 735;
    const y = (i * 73) % 265;
    ctx.fillRect(x, y, 1 + (i % 3), 1 + (i % 3));
  }
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.translate(310 + i * 43, 335 - i * 17 + Math.sin(i * 2) * 28);
    shape("M-22 -6 Q-6 -6 0 2 Q8 -9 23 -9 Q10 -6 0 8 Q-10 -3 -22 -6", "#502e5b");
    ctx.restore();
  }
  shape("M0 430 L95 477 L210 495 L360 555 H0", "#a45477");
  shape("M735 406 L580 484 L490 490 L340 565 H735", "#85436b");
  ctx.fillStyle = "#544578";
  ctx.fillRect(0, 545, 735, 479);
  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = i % 3 ? "#f69385" : "#ffe5a6";
    const y = (i * 47) % 332;
    ctx.fillRect(295 + Math.sin(i * 5) * (110 + y / 2), 545 + y, 12 + (i % 6) * 9, 2 + y / 80);
  }
  const ink = "#251d49";
  shape("M491 654 L513 424 H561 L588 654", "#ffe6b5");
  shape("M538 424 H561 L588 654 H542", "#de646e");
  shape("M500 424 V415 H508 V378 H566 V415 H575 V424 Z M492 378 L537 345 L582 378", ink);
  shape("M517 389 H557 V414 H517", "#ffcd62");
  shape("M525 475 H536 V500 H525 Z M521 550 H533 V575 H521", ink);
  shape("M735 546 L630 576 L590 620 L483 612 L396 678 L329 698 L281 745 H735", ink);
  shape("M0 657 L96 699 L190 806 L365 830 L534 767 L735 690 V1024 H0", "#161638");
  for (let i = 0; i < 38; i++) {
    ctx.save();
    ctx.translate(i * 20, 1024);
    ctx.scale(1, 1 + Math.cos(i * 0.37) * 0.44);
    shape("M0 0 Q-12 -108 -50 -200 Q-3 -154 6 -80 Q17 -163 43 -172 L12 0", "#42305c");
    shape("M-50 -200 q-30 -38 -15 -48 q23 9 15 48", i % 2 ? "#ff946e" : "#d84e77");
    ctx.restore();
  }
  return ctx.canvas;
}

// 縮小してから戻す。透明な層でも色と透明度を一緒に補間できる。
function soften(source: HTMLCanvasElement) {
  const small = surface(Math.ceil(source.width / 32), Math.ceil(source.height / 32));
  small.imageSmoothingQuality = "high";
  small.drawImage(source, 0, 0, small.canvas.width, small.canvas.height);
  const full = surface(source.width, source.height);
  full.drawImage(small.canvas, 0, 0, source.width, source.height);
  return full;
}

// 端の 1 画素を四辺と四隅にも延ばす。
function extend(image: HTMLCanvasElement) {
  const { width, height } = image;
  const x = Math.round(width * MARGIN);
  const y = Math.round(height * MARGIN);
  const out = surface(width + 2 * x, height + 2 * y);
  out.imageSmoothingEnabled = false;
  out.drawImage(image, x, y);
  out.drawImage(image, 0, 0, 1, height, 0, y, x, height);
  out.drawImage(image, width - 1, 0, 1, height, x + width, y, x, height);
  const w = out.canvas.width;
  out.drawImage(out.canvas, 0, y, w, 1, 0, 0, w, y);
  out.drawImage(out.canvas, 0, y + height - 1, w, 1, 0, y + height, w, y);
  return out.canvas;
}

function blend(color = 0, blurred = 0, opacity: number) {
  return color + (blurred - color) * opacity;
}

function mapPixels(
  map: DepthMap | HTMLCanvasElement,
  depth: CanvasRenderingContext2D,
  pixels: Uint8ClampedArray,
) {
  if (typeof map === "string") return { kind: map, colors: pixels };
  // 絵と同じ切り抜き済みの地図を、四隅が一致するように伸縮する。
  const { width, height } = depth.canvas;
  depth.drawImage(map, 0, 0, width, height);
  return { kind: "bright" as const, colors: depth.getImageData(0, 0, width, height).data };
}

export async function makeLayers(
  image: HTMLCanvasElement,
  map: DepthMap | HTMLCanvasElement,
  back: number,
  front: number,
  blur: number,
  signal: AbortSignal,
  paint: HTMLCanvasElement,
) {
  const { width, height } = layerSize(image.width, image.height);
  const depth = surface(width, height);
  const source = surface(width, height);
  source.fillStyle = "#161638";
  source.fillRect(0, 0, width, height);
  source.drawImage(image, 0, 0, width, height);
  const pixels = source.getImageData(0, 0, width, height).data;
  const { kind, colors } = mapPixels(map, depth, pixels);
  const strokes = surface(width, height);
  strokes.drawImage(paint, 0, 0, width, height);
  const ink = strokes.getImageData(0, 0, width, height).data;
  const original = depth.createImageData(width, height);
  const gray = depth.createImageData(width, height);
  const middle = surface(width, height);
  const near = surface(width, height);
  const midPixels = new ImageData(pixels.slice(), width, height);
  const nearPixels = new ImageData(pixels.slice(), width, height);
  const far = soften(source.canvas).getImageData(0, 0, width, height);
  const opacity = layerOpacity(back, front, blur);
  for (let y = 0; y < height; y++) {
    if (y % 256 === 0) {
      await new Promise((resume) => setTimeout(resume, 0));
      if (signal.aborted) return;
    }
    for (let x = 0; x < width; x++) {
      const i = 4 * (y * width + x);
      const base = depthAt(
        kind,
        x / Math.max(1, width - 1),
        y / Math.max(1, height - 1),
        colors[i] ?? 0,
        colors[i + 1] ?? 0,
        colors[i + 2] ?? 0,
      );
      const d = paintedDepth(base, ink[i], ink[i + 3]);
      const alpha = opacity(d);
      for (let k = i; k < i + 3; k++) {
        original.data[k] = base * 255;
        gray.data[k] = d * 255;
        far.data[k] = blend(pixels[k], far.data[k], alpha.aboveBack);
      }
      original.data[i + 3] = 255;
      gray.data[i + 3] = 255;
      midPixels.data[i + 3] = alpha.middle * 255;
      nearPixels.data[i + 3] = alpha.near * 255;
    }
  }
  strokes.putImageData(original, 0, 0);
  depth.putImageData(gray, 0, 0);
  source.putImageData(far, 0, 0);
  middle.putImageData(midPixels, 0, 0);
  near.putImageData(nearPixels, 0, 0);
  // 手前の輪郭の下にだけ、周囲の中層の色を補う。
  const fill = soften(middle.canvas);
  fill.globalCompositeOperation = "destination-in";
  fill.drawImage(near.canvas, 0, 0);
  middle.globalCompositeOperation = "destination-over";
  middle.drawImage(fill.canvas, 0, 0);
  return {
    base: strokes.canvas,
    map: depth.canvas,
    back: extend(source.canvas),
    middle: extend(middle.canvas),
    front: extend(near.canvas),
  };
}

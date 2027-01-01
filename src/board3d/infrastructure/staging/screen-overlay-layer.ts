import {
  type Banner,
  bannerAt,
  type CutMode,
  cropFor,
  cutAt,
} from "../../domain/staging/screen-overlay";
import { createStreakLayer } from "./streak-layer";

// null は退場、undefined は絵の読み込み待ち。
export type Artwork = (id: number) => HTMLImageElement | null | undefined;
type VisibleCard = (id: number) => { image: HTMLImageElement; title: string } | null | undefined;
export function createScreenLayer(append: <T extends Element>(element: T) => T) {
  let banner: (Banner & { age: number }) | undefined;
  let strip: HTMLDivElement | undefined;
  function drawBanner(frame: DOMRect, labels: unknown[]) {
    const box = banner && bannerAt(banner.mode, banner.age, frame);
    if (!banner || !box) {
      banner = undefined;
      if (strip) strip.hidden = true;
      return;
    }
    const { mode, text } = banner;
    labels.push({ name: "帯", mode, t: box.t, text });
    if (!strip) {
      strip = append(document.createElement("div"));
      strip.className = "board-banner";
    }
    if (strip.textContent !== text) strip.textContent = text;
    strip.hidden = false;
    strip.style.fontSize = `${Math.max(14, Math.min(42, frame.height * 0.055, frame.width / 8))}px`;
    strip.style.width = `${box.width}px`;
    strip.style.height = `${box.height}px`;
    strip.style.opacity = String(box.opacity);
    strip.style.transform = `translate(${box.x}px,${box.y}px) translate(-50%,-50%)`;
  }
  let cut: { mode: CutMode; id: number; age: number; visibleCard: VisibleCard } | undefined;
  let panel: HTMLDivElement | undefined;
  let art: HTMLCanvasElement | undefined;
  let painted: HTMLImageElement | undefined;
  // 箱の比に合わせて canvas の形を変え、絵の中央を切り出して描く（引き伸ばさない）。
  function paint(art: HTMLCanvasElement, image: HTMLImageElement | undefined, ratio: number) {
    if (!(ratio > 0 && Number.isFinite(ratio))) return;
    const width = ratio > 1 ? 1260 : 630;
    const height = Math.round(width / ratio);
    if (painted === image && art.width === width && art.height === height) return;
    art.width = width;
    art.height = height;
    const ctx = art.getContext("2d");
    ctx?.clearRect(0, 0, width, height);
    const crop = image && cropFor(image.naturalWidth, image.naturalHeight, ratio);
    if (image && crop)
      ctx?.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, width, height);
    painted = image;
  }
  let rays: SVGSVGElement | undefined;
  let title: HTMLDivElement | undefined;
  function drawRays(panel: HTMLDivElement, rotation: number, text: string, height: number) {
    if (!rays || !title) {
      const ns = "http://www.w3.org/2000/svg";
      rays = document.createElementNS(ns, "svg");
      rays.setAttribute("viewBox", "-50 -50 100 100");
      for (let i = 0; i < 24; i++) {
        const line = document.createElementNS(ns, "polygon");
        line.setAttribute("points", `0,${i % 2 ? 36 : 31} -1,49 1,49`);
        rays.append(line);
      }
      title = document.createElement("div");
      title.className = "board-cut-title";
      // SVG の子も資源の集計に入れてから幕の内側に移す。
      panel.append(append(rays), append(title));
    }
    for (const [i, line] of Array.from(rays.children).entries()) {
      line.setAttribute("transform", `rotate(${i * 15 + rotation})`);
    }
    if (title.textContent !== text) title.textContent = text;
    title.style.top = `calc(50% + ${height / 2 + 8}px)`;
    title.style.fontSize = `${Math.max(14, Math.min(28, height * 0.08))}px`;
  }
  let streakLayer: ReturnType<typeof createStreakLayer> | undefined;
  function hideCut() {
    if (panel) panel.hidden = true;
  }
  function drawCut(frame: DOMRect, labels: unknown[], artwork: Artwork) {
    if (!cut) return hideCut();
    const { mode, id, age } = cut;
    const box = cutAt(mode, age, frame);
    const image = artwork(id);
    const needsCard = mode === "集中線" || mode === "走る線";
    const card = needsCard ? cut.visibleCard(id) : undefined;
    if (!box || image === null || card === null) {
      cut = undefined;
      return hideCut();
    }
    // 読み込み待ちの間も時計を進め、残り時間があれば次のコマで描く。
    if (needsCard && card === undefined) return hideCut();
    renderCut(labels, mode, box, card?.image ?? image, card?.title);
  }
  function renderCut(
    labels: unknown[],
    mode: CutMode,
    box: NonNullable<ReturnType<typeof cutAt>>,
    image: HTMLImageElement | undefined,
    text = "",
  ) {
    if (!panel || !art) {
      panel = document.createElement("div");
      art = document.createElement("canvas");
      art.width = 630;
      art.height = 880;
      panel.append(art);
      append(panel);
    }
    paint(art, image, box.width / box.height);
    panel.hidden = false;
    const label = { name: "カットイン", mode, t: box.t };
    if ("lines" in box && box.lines) {
      const { shade, card, circle, title, lines } = box;
      labels.push({ ...label, shade, card, circle, title, first: lines[0], last: lines[8] });
      streakLayer ??= createStreakLayer(panel, box, append);
      streakLayer(box, art, text);
      return;
    }
    labels.push(label);
    panel.className = mode === "全面" ? "board-cut full" : "board-cut";
    art.style.opacity = "";
    if ("rotation" in box && box.rotation !== undefined) {
      panel.className = "board-cut radial";
      drawRays(panel, box.rotation, text, box.height);
    }
    panel.style.opacity = String(box.opacity);
    art.style.width = `${box.width}px`;
    art.style.height = `${box.height}px`;
    art.style.transform = `translate(${box.x}px,${box.y}px) translate(-50%,-50%) rotate(${box.angle}deg)`;
  }
  return {
    cut(id: number, mode: CutMode, age: number, visibleCard: VisibleCard) {
      cut = { id, mode, age, visibleCard };
    },
    banner(value: Banner, age = 0) {
      banner = { ...value, age };
    },
    begin(dt: number, clear: boolean) {
      if (clear) cut = undefined;
      else if (cut) cut.age += dt;
      if (clear) banner = undefined;
      else if (banner) banner.age += dt;
    },
    draw(frame: DOMRect, labels: unknown[], artwork: Artwork) {
      drawBanner(frame, labels);
      drawCut(frame, labels, artwork);
    },
    get active() {
      return !!banner || !!cut;
    },
  };
}

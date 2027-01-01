import { flowArrow, flowPath, flowTiming } from "../../domain/staging/flow-arrow";
import type { Pose } from "../../domain/staging/motion";
import {
  arrowAngle,
  arrowScale,
  type Bounds,
  fitCenter,
  type LineMode,
  leadingLineAt,
  lineAt,
  linePoints,
  type NumberMode,
  numberAt,
  numberDuration,
  type Point,
  resultAt,
  resultCenter,
  resultDuration,
  resultText,
  rubberWidth,
  type Size,
  targetCenter,
  targetText,
} from "../../domain/staging/overlay";
import type { observeStage } from "./effect-layer";
import { paintFlow } from "./flow-draw";

import { type Artwork, createScreenLayer } from "./screen-overlay-layer";

function pool<T extends { age: number }, E extends Element & ElementCSSInlineStyle>(
  limit: number,
  make: () => E,
) {
  const slots: { element: E; item?: T }[] = [];
  return {
    start(item: T, expired?: (current: T) => boolean) {
      const free = slots.findIndex((slot) => !slot.item || expired?.(slot.item));
      const slot =
        free >= 0 ? slots.splice(free, 1)[0] : slots.length === limit ? slots.shift() : undefined;
      slots.push({ element: slot?.element ?? make(), item });
    },
    advance(dt: number, clear: boolean) {
      for (const slot of slots) {
        if (clear) slot.item = undefined;
        else if (slot.item) slot.item.age += dt;
      }
    },
    draw(apply: (item: T, element: E) => boolean) {
      for (const slot of slots) {
        if (slot.item && apply(slot.item, slot.element)) continue;
        slot.item = undefined;
        slot.element.style.display = "none";
      }
    },
  };
}

type Line = {
  origin?: Pose["position"];
  targetLabel?: boolean;
  leadTime?: () => number;
  initialDistance?: number;
  mode: LineMode;
  from: number;
  to: number;
  age: number;
  duration: number;
};
type FloatingNumber = { mode: NumberMode; id: number; age: number; text: string };
type Project = (id: number, frame: Size, origin?: Pose["position"]) => Point | undefined;
const ns = "http://www.w3.org/2000/svg";

function lineWidth(item: Line, from: Point, to: Point, t: number) {
  if (item.mode !== "ゴム") return "";
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  // 溜め中に視点が変わっても、届いたコマの距離を基準にする。
  if (item.leadTime && t === 0) item.initialDistance = distance;
  item.initialDistance ??= distance;
  return String(rubberWidth(item.initialDistance, distance));
}

export function createOverlayLayer(
  canvas: HTMLCanvasElement,
  stats: ReturnType<typeof observeStage>,
) {
  let root: HTMLDivElement | undefined;
  function append<T extends Element>(element: T) {
    if (!root) {
      root = document.createElement("div");
      root.className = "board-overlay";
      root.setAttribute("aria-hidden", "true");
      canvas.after(root);
      if (stats) stats.created.elements++;
    }
    root.append(element);
    if (stats) stats.created.elements += 1 + element.childElementCount;
    return element;
  }
  const lines = pool<Line, SVGSVGElement>(2, () => {
    const svg = document.createElementNS(ns, "svg");
    svg.append(document.createElementNS(ns, "path"), document.createElementNS(ns, "polygon"));
    return append(svg);
  });
  const numbers = pool<FloatingNumber, HTMLSpanElement>(4, () =>
    append(document.createElement("span")),
  );
  const targets = pool<{ age: number; point: Point; opacity: number }, HTMLDivElement>(2, () => {
    const tag = document.createElement("div");
    tag.className = "target-label";
    tag.textContent = targetText;
    return append(tag);
  });
  function showTarget(item: Line, tip: number, end: Point, opacity: number) {
    if (item.targetLabel && tip === 1) targets.start({ age: 0, point: end, opacity });
  }
  const results = pool<{ age: number; id: number }, HTMLDivElement>(2, () => {
    const tag = document.createElement("div");
    tag.className = "result-label";
    for (const text of resultText) {
      const part = document.createElement("b");
      part.textContent = text;
      tag.append(part);
    }
    return append(tag);
  });
  const screen = createScreenLayer(append);
  let enabled = true;
  return {
    screen,
    begin(dt: number, freeze: boolean, visible: boolean) {
      enabled = visible;
      screen.begin(dt, freeze || !visible);
      lines.advance(dt, freeze || !visible);
      numbers.advance(dt, freeze || !visible);
      targets.advance(0, true);
      results.advance(dt, freeze || !visible);
    },
    line(item: Line) {
      if (item.age >= item.duration) return;
      // 次の描画を待たずに、打ち切った線の枠を先に使う。
      lines.start(item, (line) => !!line.leadTime && line.leadTime() >= line.duration);
    },
    result(item: { age: number; id: number }) {
      if (enabled && item.age < resultDuration) results.start(item);
    },
    number(item: FloatingNumber) {
      if (enabled && item.age < numberDuration) numbers.start(item);
    },
    update(
      project: Project,
      artwork: Artwork,
      corners: (id: number) => [number, number][] | undefined,
    ) {
      if (!root && !screen.active) return "";
      const frame = canvas.getBoundingClientRect();
      const labels: unknown[] = [];
      screen.draw(frame, labels, artwork);
      if (!root) return "";
      root.style.height = `${frame.height}px`;

      function drawFlow(
        item: Line,
        svg: SVGSVGElement,
        from: Point,
        to: Point,
        ageNow: number,
        tip: number,
        t: number,
        opacity: number,
      ) {
        const { duration, mode } = item;
        const target = corners(item.to);
        const path = flowPath(from, to, target);
        const time = flowTiming(ageNow, duration, !!item.leadTime);
        const arrow = path && flowArrow(path, time);
        svg.style.display = "none";
        if (!arrow) return !!opacity;
        const { curve, lock, tail, angle, size } = arrow;
        const end = curve.v3;
        labels.push({
          mode,
          t,
          from,
          to,
          end,
          opacity: opacity ? 1 : 0,
          lock,
          tail: opacity ? tail : 1,
          angle,
          size,
        });
        if (!opacity) return false;
        const surface = flowSurface(svg, stats);
        svg.style.display = "block";
        svg.style.opacity = "1";
        paintFlow(surface, frame, arrow, target);
        showTarget(item, tip, end, opacity);
        return true;
      }
      lines.draw((item, svg) => {
        const { mode, age, duration } = item;
        const ageNow = item.leadTime?.() ?? age;
        const { t, tip, opacity } = item.leadTime
          ? leadingLineAt(ageNow, duration)
          : lineAt(mode, age, duration);
        const from = project(item.from, frame, item.origin);
        const to = project(item.to, frame);
        if (!from || !to) return false;
        svg.classList.toggle("flow-arrow", mode === "流れる矢印");
        if (mode === "流れる矢印") {
          return drawFlow(item, svg, from, to, ageNow, tip, t, opacity);
        }
        if (!opacity) return false;
        const { first, control, end } = linePoints(mode, from, to, tip, t);
        svg.style.strokeWidth = lineWidth(item, from, to, t);
        showTarget(item, tip, end, opacity);
        labels.push({ mode, t, from, to, end, opacity });
        drawLine(svg, from, first, control, end, opacity, stats, mode);
        return true;
      });
      const boxes: Bounds[] = [];
      numbers.draw(({ id, mode, text, age }, span) => {
        const point = project(id, frame);
        const state = numberAt(mode, age);
        const { t, offset, opacity, scale, angle, rise } = state;
        if (!point || !opacity) return false;
        labels.push({ mode, t, point, opacity, scale, offset, angle, rise });
        boxes.push(drawNumber(span, text, frame, point, state));
        return true;
      });
      targets.draw(({ point, opacity }, tag) => {
        tag.style.display = "block";
        const center = targetCenter(
          point,
          boxes,
          { width: tag.offsetWidth, height: tag.offsetHeight },
          frame,
        );
        positionLabel(tag, center, 1, opacity);
        labels.push({ mode: "対象の札", text: targetText, center, opacity });
        return true;
      });
      results.draw(({ id, age }, tag) => {
        const state = resultAt(age);
        if (!state || !project(id, frame)) return false;
        const points = corners(id);
        if (!points) return false;
        const xs = points.map(([x]) => x),
          ys = points.map(([, y]) => y);
        const card = {
          left: Math.min(...xs),
          right: Math.max(...xs),
          top: Math.min(...ys),
          bottom: Math.max(...ys),
        };
        tag.style.display = "grid";
        const center = resultCenter(
          card,
          boxes,
          { width: tag.offsetWidth, height: tag.offsetHeight },
          frame,
        );
        if (!center) return false;
        positionLabel(tag, center, state.scale, state.opacity);
        labels.push({ mode: "結果の札", text: resultText, center, ...state });
        return true;
      });
      return labels.length ? JSON.stringify(labels) : "";
    },
    dispose() {
      if (!root) return;
      root.remove();
      if (stats) stats.disposed.elements += 1 + root.querySelectorAll("*").length;
    },
  };
}

function flowSurface(svg: SVGSVGElement, stats: ReturnType<typeof observeStage>) {
  let surface = svg.querySelector("canvas");
  if (!surface) {
    const layer = document.createElementNS(ns, "foreignObject");
    layer.setAttribute("width", "100%");
    layer.setAttribute("height", "100%");
    surface = document.createElement("canvas");
    layer.append(surface);
    svg.append(layer);
    if (stats) stats.created.elements += 2;
  }
  return surface;
}

function drawLine(
  svg: SVGSVGElement,
  from: Point,
  first: Point,
  control: Point,
  end: Point,
  opacity: number,
  stats: ReturnType<typeof observeStage>,
  mode: LineMode,
) {
  svg.style.display = "block";
  svg.style.opacity = String(opacity);
  svg.firstElementChild?.setAttribute(
    "d",
    `M${from.x} ${from.y} C${first.x} ${first.y} ${control.x} ${control.y} ${end.x} ${end.y}`,
  );
  const head = svg.querySelector("polygon");
  if (!head) return;
  svg.classList.toggle("thick-arrow", mode === "太い矢印");
  if (mode === "太い矢印") {
    const path = svg.querySelector("path");
    if (!path) return;
    const length = path.getTotalLength();
    const scale = arrowScale(length);
    const angle = (arrowAngle(from, first, control, end, 30 * scale) * 180) / Math.PI;
    const transform = `translate(${end.x} ${end.y}) rotate(${angle}) scale(${scale})`;
    let inner = svg.querySelector("path.inner");
    let inset = svg.querySelector("polygon.inner");
    if (!inner || !inset) {
      inner = document.createElementNS(ns, "path");
      inset = document.createElementNS(ns, "polygon");
      inner.classList.add("inner");
      inset.classList.add("inner");
      inset.setAttribute("points", "-4,0 -28,-13.6 -28,13.6");
      // 外形を先に描き、帯の中身を付け根の縁に重ねる。
      svg.append(inner, inset);
      if (stats) stats.created.elements += 2;
    }
    inner.setAttribute("d", path.getAttribute("d") ?? "");
    svg.style.setProperty("--shaft", String(length - 26 * scale));
    head.setAttribute("points", "0,0 -30,-17 -30,17");
    head.setAttribute("transform", transform);
    inset.setAttribute("transform", transform);
    return;
  }
  const angle = (Math.atan2(end.y - control.y, end.x - control.x) * 180) / Math.PI;
  const size = Math.min(1, Math.hypot(end.x - from.x, end.y - from.y) / 18);
  head.setAttribute("points", "0,0 -18,-8 -14,0 -18,8");
  head.setAttribute("transform", `translate(${end.x} ${end.y}) rotate(${angle}) scale(${size})`);
}

function drawNumber(
  span: HTMLSpanElement,
  text: string,
  frame: Size,
  point: Point,
  { offset, scale, opacity, angle = 0, rise = 0 }: ReturnType<typeof numberAt>,
) {
  if (span.textContent !== text) span.textContent = text;
  span.style.display = "block";
  const center = { x: point.x, y: point.y + offset - span.offsetHeight * rise };
  const width = (span.offsetWidth + 2) * scale;
  const height = (span.offsetHeight + 2) * scale;
  const radians = (Math.abs(angle) * Math.PI) / 180;
  const box = {
    width: width * Math.cos(radians) + height * Math.sin(radians),
    height: height * Math.cos(radians) + width * Math.sin(radians),
  };
  const rotation = angle ? ` rotate(${angle}deg)` : "";
  const { x, y } = fitCenter(center, box, frame);
  span.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${scale})${rotation}`;
  span.style.opacity = String(opacity);
  return {
    left: x - box.width / 2,
    right: x + box.width / 2,
    top: y - box.height / 2,
    bottom: y + box.height / 2,
  };
}

function positionLabel(tag: HTMLElement, point: Point, scale: number, opacity: number) {
  tag.style.transform = `translate(${point.x}px, ${point.y}px) translate(-50%, -50%) scale(${scale})`;
  tag.style.opacity = String(opacity);
}

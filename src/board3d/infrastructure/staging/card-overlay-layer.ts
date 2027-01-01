import * as THREE from "three";
import type { Layout } from "../../domain/board-layout";
import { type BoardState, slotCards, slots } from "../../domain/board-state";
import {
  type CardOptions,
  description,
  labelPoint,
  opacityAt,
  slotCorners,
  zoomBox,
} from "../../domain/staging/card-overlay";
import type { observeStage } from "./effect-layer";
import "../card-overlay.css";

export function createCardLayer(
  canvas: HTMLCanvasElement,
  layout: Layout,
  stats: ReturnType<typeof observeStage>,
) {
  const root = document.createElement("div");
  root.className = "card-overlay";
  root.setAttribute("aria-hidden", "true");
  canvas.after(root);
  const label = document.createElement("span");
  label.textContent = "行動済み";
  root.append(label);
  if (stats) stats.created.elements += 2;
  let marked: number | undefined;
  let shade: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | undefined;
  function darken(group: THREE.Group, camera: THREE.Camera) {
    // 状態は反転の開始時に更新されるので、今見えている面はカメラ位置から求める。
    const back = group.worldToLocal(camera.getWorldPosition(new THREE.Vector3())).z < 0;
    // 裏面の角丸の形を借りる。形の破棄はカード側に任せる。
    const reverse = group.children.find(
      (child) => child instanceof THREE.Mesh && child.geometry instanceof THREE.ShapeGeometry,
    );
    if (!(reverse instanceof THREE.Mesh)) return;
    if (!shade) {
      shade = new THREE.Mesh(
        reverse.geometry,
        new THREE.MeshBasicMaterial({
          color: 0,
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
        }),
      );
      if (stats) stats.created.materials++;
    }
    shade.geometry = reverse.geometry;
    shade.position.z = back ? -0.031 : 0.005;
    shade.rotation.y = back ? Math.PI : 0;
    shade.layers.mask = reverse.layers.mask;
    if (shade.parent !== group) group.add(shade);
  }
  function showLabel(corners: [number, number][] | undefined) {
    const point = labelPoint(corners ?? []);
    if (!point) return;
    label.hidden = false;
    label.style.transform = `translate(${point.x}px,${point.y}px) translate(-50%,-100%)`;
  }
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  root.append(svg);
  const frames = slots(layout.zones).map(({ id }, i) => {
    const polygon = document.createElementNS(ns, "polygon");
    polygon.dataset.slot = String(i);
    svg.append(polygon);
    return { polygon, id };
  });
  if (stats) stats.created.elements += 1 + frames.length;
  function drawSlots(state: BoardState, layout: Layout, camera: THREE.Camera, dragging: boolean) {
    const active: number[] = [];
    frames.forEach(({ polygon, id }, i) => {
      if (!dragging || state.zones[id] !== null) {
        polygon.removeAttribute("points");
        return;
      }
      const points = slotCorners(layout, i).map(({ x, z }) => {
        const v = new THREE.Vector3(x, 0, z).project(camera);
        return `${((1 + v.x) * canvas.clientWidth) / 2},${((1 - v.y) * canvas.clientHeight) / 2}`;
      });
      polygon.setAttribute("points", points.join(" "));
      active.push(i);
    });
    return active.length ? `点線の枠:${active.join(",")}` : "";
  }
  function drawMark(
    options: CardOptions,
    camera: THREE.Camera,
    state: BoardState,
    groupFor: (id: number) => THREE.Group | undefined,
    corners: (id: number) => [number, number][] | undefined,
  ) {
    root.style.height = `${canvas.getBoundingClientRect().height}px`;
    const slot = slotCards(state, layout.zones).find((c) => c?.id === marked);
    if (!slot) marked = undefined;
    const group = slot ? groupFor(slot.id) : undefined;
    label.hidden = true;
    if (options.mark !== "暗くする" || !group) shade?.removeFromParent();
    if (!slot || !group || options.mark === "なし") return "";
    if (options.mark === "暗くする") darken(group, camera);
    else showLabel(corners(slot.id));
    return `${options.mark}:${slot.id}`;
  }
  const drawZoom = createZoom(root, canvas, stats);
  return {
    toggle(state: BoardState) {
      const id = slotCards(state, layout.zones).find((c) => c)?.id;
      marked = marked === id ? undefined : id;
    },
    drawMark,
    drawSlots,
    drawZoom,
    dispose() {
      if (stats) {
        stats.disposed.elements += 1 + root.querySelectorAll("*").length;
        if (shade) stats.disposed.materials++;
      }
      shade?.removeFromParent();
      shade?.material.dispose();
      root.remove();
    },
  };
}

type VisibleCard = (id: number) => { image: HTMLImageElement; title: string } | null | undefined;
function createZoom(
  root: HTMLElement,
  canvas: HTMLCanvasElement,
  stats: ReturnType<typeof observeStage>,
) {
  const panel = document.createElement("div");
  panel.className = "card-zoom";
  panel.hidden = true;
  const art = document.createElement("img");
  art.alt = "";
  const title = document.createElement("strong");
  panel.append(
    art,
    title,
    ...description.map((text) => {
      const line = document.createElement("div");
      line.textContent = text;
      return line;
    }),
  );
  root.append(panel);
  if (stats) stats.created.elements += 1 + panel.childElementCount;
  let current: number | undefined;
  let opacity = 0;
  let showing = false;
  function clear() {
    panel.hidden = true;
    if (current !== undefined) {
      art.removeAttribute("src");
      title.textContent = "";
    }
    current = undefined;
    showing = false;
    opacity = 0;
    return "";
  }
  function setArt(id: number, card: NonNullable<ReturnType<VisibleCard>>) {
    if (current !== id) {
      current = id;
      art.src = card.image.src;
      title.textContent = card.title;
    }
  }
  // null は非公開・入力中など即時に隠す場合。空白への移動だけ余韻を残す。
  return function drawZoom(
    target: number | null | undefined,
    visible: VisibleCard,
    dt: number,
    reduced: boolean,
  ) {
    if (target === null) return clear();
    const id = target ?? current;
    if (id === undefined) return "";
    const card = visible(id);
    const box = zoomBox(canvas.clientWidth, canvas.clientHeight);
    if (!card || !box) return clear();
    const show = target !== undefined;
    if (reduced) opacity = Number(show);
    else if (show === showing) opacity = opacityAt(opacity, show, dt);
    showing = show;
    if (!show && opacity === 0) return clear();
    setArt(id, card);
    panel.hidden = false;
    panel.style.width = `${box.width}px`;
    panel.style.fontSize = `${Math.min(box.font, box.width / 16)}px`;
    art.style.height = `${box.art}px`;
    panel.style.opacity = String(opacity);
    return `拡大:${id}`;
  };
}

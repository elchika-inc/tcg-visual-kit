import * as THREE from "three";
import type { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { Seat } from "../domain/board-def";
import type { Layout } from "../domain/board-layout";
import {
  type BoardState,
  cardsAt,
  discardCard,
  draw,
  flip,
  play,
  slotCards,
  turn,
} from "../domain/board-state";

export type Target = number | { seat: Seat; zone: string } | "close" | "blocked";
type Press = {
  id: Target;
  pointer: number;
  x: number;
  y: number;
  orbit: boolean;
  consumed: boolean;
  dragging: boolean;
};
type InputOptions = {
  cancelable?: boolean;
  layout: () => Layout;
  opponent: (id: number) => boolean;
  state: () => BoardState;
  discardTop: (id: string) => THREE.Group | undefined;
  hitObjects: () => Map<THREE.Object3D, Target>;
  commit: (next: BoardState, sound?: "pop" | "flip" | "whoosh") => void;
  start: () => void;
  inspect: (id: number | undefined) => void;
};

export function inside(point: THREE.Vector3, zone: Layout["zones"][number]) {
  return (
    Math.abs(point.x - zone.x) <= zone.width / 2 && Math.abs(point.z - zone.z) <= zone.height / 2
  );
}

export function bindInput(
  canvas: HTMLCanvasElement,
  camera: THREE.Camera,
  controls: OrbitControls,
  options: InputOptions,
) {
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  let inspected: number | undefined;
  let timer: number | undefined;
  function inspect(id: number | undefined) {
    inspected = id;
    controls.enabled = !press && id === undefined;
    options.inspect(id);
  }
  function hold() {
    if (!press || press.dragging) return;
    if (press.orbit && (typeof press.id !== "number" || !options.opponent(press.id))) return;
    press.consumed = true;
    tap = undefined;
    if (typeof press.id === "number") inspect(press.id);
  }
  function onEscape(e: KeyboardEvent) {
    if (e.key !== "Escape" || inspected === undefined) return;
    if (press) press.consumed = true;
    inspect(undefined);
  }
  function suppress(e: Event) {
    e.preventDefault();
  }
  let press: Press | undefined;
  let tap: { id: number; time: number } | undefined;
  let hoverPoint: { x: number; y: number } | undefined;
  let hover: number | undefined;
  let drag: { id: number; point: THREE.Vector3; tilt: THREE.Vector2 } | undefined;

  function aim(e: PointerEvent) {
    const box = canvas.getBoundingClientRect();
    pointer.set(
      (2 * (e.clientX - box.left)) / box.width - 1,
      1 - (2 * (e.clientY - box.top)) / box.height,
    );
    ray.setFromCamera(pointer, camera);
  }
  function hit() {
    const targets = options.hitObjects();
    if (!targets.size) return;
    // 手札は深度を消して最後に描くので、距離にかかわらず優先する。
    for (const layer of [1, 0]) {
      ray.layers.set(layer);
      const first = ray.intersectObjects([...targets.keys()])[0];
      if (first)
        return (
          targets.get(first.object) ??
          (first.object.parent ? targets.get(first.object.parent) : undefined)
        );
    }
    const point = ray.ray.intersectPlane(plane, new THREE.Vector3());
    if (point) return hitStack(options.layout().zones, options.state(), point);
  }
  function down(e: PointerEvent) {
    if (press?.orbit) clearTimeout(timer);
    if (press || !e.isPrimary || e.button !== 0) return;
    hoverPoint = undefined;
    aim(e);
    const id = inspected !== undefined ? "close" : hit();
    if (id === undefined || id === "blocked") {
      tap = undefined;
      return;
    }
    const orbit = typeof id === "number" && options.opponent(id);
    if (!orbit) {
      controls.enabled = false;
      canvas.setPointerCapture(e.pointerId);
    }
    press = {
      id,
      orbit,
      pointer: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      dragging: false,
      consumed: false,
    };
    if (id !== "close") timer = window.setTimeout(hold, 400);
    hover = undefined;
    options.start();
  }
  function rememberPoint(e: PointerEvent) {
    hoverPoint =
      e.buttons === 0 && e.pointerType !== "touch" ? { x: e.clientX, y: e.clientY } : undefined;
  }
  function hoverCard(e: PointerEvent) {
    rememberPoint(e);
    const id = hoverPoint ? hit() : undefined;
    return typeof id === "number" ? id : undefined;
  }
  function move(e: PointerEvent) {
    if (!e.isPrimary) return;
    aim(e);
    if (!press) {
      hover = inspected === undefined ? hoverCard(e) : undefined;
      return;
    }
    if (press.pointer !== e.pointerId || press.consumed) return;
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > 6) {
      press.dragging = true;
      clearTimeout(timer);
    }
    if (press.orbit || !press.dragging || typeof press.id !== "number") return;
    moveCard(e, press.id);
  }
  function moveCard(e: PointerEvent, id: number) {
    const point = ray.ray.intersectPlane(plane, new THREE.Vector3());
    if (!point) return;
    const tilt = new THREE.Vector2(e.movementX, e.movementY)
      .clampLength(0, 25)
      .multiplyScalar(0.006);
    drag = { id, point, tilt };
  }
  function onTap(id: Target, time: number, previous: typeof tap) {
    const state = options.state();
    if (id === "close") return inspect(undefined);
    if (id === "blocked") return;
    const zones = options.layout().zones;
    if (typeof id === "object") {
      if (id.seat === "self") options.commit(draw(state, zones, id.zone), "whoosh");
      return;
    }
    if (!slotCards(state, zones).some((card) => card?.id === id)) return;
    if (previous?.id === id && time - previous.time <= 350)
      options.commit(flip(state, zones, id), "flip");
    else tap = { id, time };
  }
  function up(e: PointerEvent) {
    if (e.type === "pointerup" && e.isPrimary) rememberPoint(e);
    if (!press || press.pointer !== e.pointerId) return;
    const { id, x, y, dragging, consumed, orbit } = press;
    cancel(e.pointerId);
    const previous = tap;
    tap = undefined;
    if (orbit || consumed || e.type !== "pointerup") return;
    const state = options.state();
    const dx = e.clientX - x,
      dy = e.clientY - y;
    if (!dragging && Math.hypot(dx, dy) <= 6) {
      onTap(id, e.timeStamp, previous);
      return;
    }
    if (typeof id !== "number") return;
    drop(state, id, e, dx, dy);
  }
  function drop(state: BoardState, id: number, e: PointerEvent, dx: number, dy: number) {
    aim(e);
    const point = ray.ray.intersectPlane(plane, new THREE.Vector3());
    const zones = options.layout().zones;
    if (state.hand.includes(id)) {
      const slot =
        point &&
        zones.find((z) => z.kind === "slot" && state.zones[z.id] === null && inside(point, z));
      if (slot) options.commit(play(state, zones, id, slot.id), "pop");
      return;
    }
    const pile = hitPile(zones, point, ray, options.discardTop);
    if (pile) options.commit(discardCard(state, zones, id, pile.id), "pop");
    else if (Math.abs(dx) >= 32 && Math.abs(dx) > Math.abs(dy))
      options.commit(turn(state, zones, id, dx > 0));
  }
  function cancel(pointerId: number) {
    if (press?.pointer !== pointerId) return;
    const orbit = press.orbit;
    press = undefined;
    drag = undefined;
    clearTimeout(timer);
    controls.enabled = inspected === undefined;
    if (!orbit && canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId);
  }
  function leave() {
    hoverPoint = undefined;
    hover = undefined;
  }
  const abort = new AbortController();
  const listener = { signal: abort.signal };
  window.addEventListener("keydown", onEscape, listener);
  canvas.addEventListener("contextmenu", suppress, listener);
  canvas.addEventListener("pointerdown", down, { ...listener, capture: true });
  canvas.addEventListener("pointermove", move, listener);
  canvas.addEventListener("pointerup", up, listener);
  canvas.addEventListener("pointercancel", up, listener);
  canvas.addEventListener("lostpointercapture", up, listener);
  canvas.addEventListener("pointerleave", leave, listener);
  // 空白からの操作は press を通らず、OrbitControls が独自に捕捉する。
  const orbitPointers = options.cancelable ? new Set<number>() : undefined;
  if (orbitPointers) {
    canvas.addEventListener(
      "pointerdown",
      (e) => {
        if (controls.enabled) orbitPointers.add(e.pointerId);
      },
      listener,
    );
    const forget = (e: PointerEvent) => orbitPointers.delete(e.pointerId);
    canvas.addEventListener("pointerup", forget, listener);
    canvas.addEventListener("pointercancel", forget, listener);
  }
  return {
    cancelDrag() {
      if (press) cancel(press.pointer);
      if (!orbitPointers?.size) return;
      for (const pointerId of orbitPointers) {
        canvas.dispatchEvent(new PointerEvent("pointercancel", { pointerId }));
        if (canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId);
      }
      // 残った慣性だけを消し、導入直前の視点を保つ。
      const position = camera.position.clone();
      const damping = controls.enableDamping;
      controls.enableDamping = false;
      controls.update();
      controls.enableDamping = damping;
      camera.position.copy(position);
      controls.update();
    },
    // 手札を持ち上げる hover は変えず、拡大用だけ静止ポインタの下を再判定する。
    zoomTarget() {
      if (press || inspected !== undefined) return null;
      if (!hoverPoint) return;
      const box = canvas.getBoundingClientRect();
      const x = (2 * (hoverPoint.x - box.left)) / box.width - 1;
      const y = 1 - (2 * (hoverPoint.y - box.top)) / box.height;
      if (Math.abs(x) > 1 || Math.abs(y) > 1) return;
      // 描画より前に、このコマで動いたカードとその面の行列を確定する。
      for (const object of options.hitObjects().keys()) object.updateWorldMatrix(true, true);
      ray.setFromCamera(new THREE.Vector2(x, y), camera);
      const id = hit();
      if (id === "blocked") return null;
      return typeof id === "number" ? id : undefined;
    },
    get hover() {
      return hover;
    },
    dragFor(id: number) {
      return drag?.id === id ? drag : undefined;
    },
    get active() {
      return !!press && !press.consumed;
    },
    get inspected() {
      return inspected;
    },
    pointer,
    dispose() {
      clearTimeout(timer);
      abort.abort();
    },
  };
}

// 斜めから見ると、束の上面が卓の区画からはみ出す。
export function hitPile(
  zones: Layout["zones"],
  point: THREE.Vector3 | null,
  ray: THREE.Raycaster,
  topFor: InputOptions["discardTop"],
) {
  ray.layers.set(0);
  const piles = zones.filter((z) => z.kind === "pile");
  let nearest: Layout["zones"][number] | undefined;
  let distance = Infinity;
  for (const zone of piles) {
    const top = topFor(zone.id);
    const hit = top && ray.intersectObject(top)[0];
    if (hit && hit.distance < distance) {
      distance = hit.distance;
      nearest = zone;
    }
  }
  return nearest ?? (point ? piles.find((zone) => inside(point, zone)) : undefined);
}

export function hitStack(
  zones: Layout["zones"],
  state: BoardState,
  point: THREE.Vector3,
): Target | undefined {
  const zone = zones.find(
    (z) => z.kind === "stack" && cardsAt(state, z.id).length > 0 && inside(point, z),
  );
  if (zone) return { seat: "self", zone: zone.id };
}

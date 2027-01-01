import * as T from "three";
import { opening } from "../../application/real-pack/opening";
import { hasSnapped, pose, snaps } from "../../domain/real-case/motion";
import * as list from "../../domain/real-flow/list";
import {
  departure,
  type Flow,
  fit,
  flip,
  next,
  orders,
  packed,
  pick,
  type Settings,
  slot,
  width,
  zoom,
} from "../../domain/real-flow/motion";
import { clamp } from "../../domain/real-flow/rare";
import { initial } from "../../domain/real-pack/motion";
import { disposeGroup, housing } from "../real-case/model";
import { model } from "../real-pack/model";
import { poseStack } from "../real-pack/stack";
import { studioScene } from "../real-pack/studio";
import { createSoundEngine } from "../sound/sound-engine";
import { card } from "./card";
import { controls } from "./controls";
import { glow, particles } from "./rare-visuals";

export const counts = { created: 0, disposed: 0 };
type Options = { still: boolean; reduced: boolean };
const unit = 3.66 / 8.95;
const { lerp, smoothstep, damp } = T.MathUtils;

export function stage(
  canvas: HTMLCanvasElement,
  options: Options,
  { count = 5, stack = "block", frame = "none", after = "case" }: Partial<Settings> = {},
  showHint?: (listed: boolean) => void,
) {
  Object.assign(canvas.dataset, { count: String(count), stack, frame });
  canvas.dataset.after = after;
  delete canvas.dataset.focus;
  delete canvas.dataset.dark;
  delete canvas.dataset.sparks;
  delete canvas.dataset.shake;
  delete canvas.dataset.slab;
  const seconds = { value: 0 },
    reducedMotion = { value: options.reduced };
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const camera = new T.PerspectiveCamera(30, 1, 0.1, 20);
  const studio = studioScene(renderer);
  const { scene, shadow } = studio;
  if (stack === "layers") scene.background = new T.Color(0x101327);
  const backdrop = scene.background instanceof T.Color ? scene.background.clone() : undefined;
  const second = shadow.clone();
  second.material = shadow.material.clone();
  const density = { value: 1 },
    extra = { value: 0 };
  shadow.material.uniforms.density = density;
  second.material.uniforms.density = extra;
  const sound = createSoundEngine();
  const inside = packed(count, stack);
  const state = initial(),
    action = opening(state, sound),
    pack = model(state, inside.clearance);
  const deck = new T.Group(),
    slab = housing(count);
  const cards = orders[count].map((rarity, index) =>
      card(rarity, stack, frame === "detail", seconds, reducedMotion, index),
    ),
    meshes = cards.map((c) => c.mesh);
  deck.add(...meshes, slab);
  const effects = new T.Scene();
  effects.visible = false;
  const light = after === "list" ? glow(effects) : undefined;
  const sparks = after === "list" ? particles(effects) : undefined;
  // update の戻り値は当たりの粒だけ。溜めの粒も含む描画範囲を読む。
  const points = effects.children.find((child): child is T.Points => child instanceof T.Points);
  if (after === "list") deck.add(effects);
  const level = list.tiers[orders[count][count - 1] ?? "n"];
  const enlargement = cards.map(() => 0);
  const ray = new T.Raycaster();
  let elapsed = 0,
    reveal = 0,
    clock = 0,
    frontWidth = 1;
  let listed = false;
  scene.add(pack.group, deck, second);
  // 初めてケースが現れるフレームで材質のコンパイルを待たせない。
  renderer.compile(scene, camera);
  const resize = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.position.z = 3.66 * Math.max(1, 0.72 / camera.aspect);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.setSize(w, h, false);
  });
  resize.observe(canvas);
  const scale = () => canvas.clientHeight / (2 * camera.position.z * Math.tan(Math.PI / 12));
  let flow: Flow = { phase: "sealed", seen: 0 };
  let starting = false;
  let p = 0,
    flash = 0,
    last = performance.now();
  // Case と同じく、着座後の補間中にもドラッグと再開を受け付ける。
  function interactive() {
    if (flow.phase === "casing" && (options.reduced || hasSnapped(p)))
      return next(flow, "done", cards.length);
    return flow;
  }
  function hit(point: T.Vector2) {
    ray.setFromCamera(point, camera);
    const visible = meshes.filter((m) => m.visible);
    const first = ray.intersectObjects<(typeof meshes)[number]>(visible, false)[0];
    if (first) return meshes.indexOf(first.object);
    // 一覧全体の外と、カード間のすき間を分ける。
    const bounds = new T.Box3();
    for (const mesh of visible) bounds.expandByObject(mesh);
    const projected = bounds.applyMatrix4(
      new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    if (
      point.x < projected.min.x ||
      point.x > projected.max.x ||
      point.y < projected.min.y ||
      point.y > projected.max.y
    )
      return "outside";
  }
  function hover(point?: T.Vector2) {
    const i = point && hit(point);
    flow = pick(flow, typeof i === "number" ? i : undefined);
  }
  function command(point?: T.Vector2, code?: string) {
    if (code === "Escape") return next(flow, "back", count, after);
    const arrow = code === "ArrowLeft" || code === "ArrowRight";
    if (flow.phase === "focus" && arrow) return flow;
    if (flow.phase === "listed") {
      return listedCommand(arrow, point, code);
    }
    return next(interactive(), "tap", count, after);
  }
  const input = controls(
    canvas,
    action,
    scale,
    () => interactive().phase,
    (point, code) => {
      const updated = command(point, code);
      if (updated === flow) return;
      flow = updated;
      elapsed = 0;
      if (flow.phase === "reveal") reveal = 0;
      starting = true;
      input.target.set(0, 0);
      p = flash = 0;
      sound.unlockFromGesture();
      if (flow.phase === "sending") sound.play("whoosh");
      if (flow.phase === "flipping" || flow.phase === "focus") sound.play("flip");
      if (flow.phase === "sealed") {
        resetPack();
      }
    },
    hover,
    () => frontWidth,
  );

  function resetPack() {
    if (after === "list") {
      resetEffects();
      shadow.visible = true;
      enlargement.fill(0);
      clock = reveal = 0;
    }
    delete canvas.dataset.slab;
    action.step();
    pack.group.rotation.set(0, 0, 0);
    for (const [i, c] of cards.entries()) {
      c.mesh.visible = true;
      c.mesh.position.copy(slot(i, stack));
      c.mesh.rotation.set(0, 0, 0);
      c.mesh.scale.setScalar(1);
      c.brightness.value = 1;
    }
  }
  function listedCommand(arrow: boolean, point?: T.Vector2, code?: string) {
    if (point) {
      const i = hit(point);
      if (i === "outside") return next(flow, "back", count, after);
      flow = pick(flow, i);
    } else if (arrow) {
      const step = code === "ArrowRight" ? 1 : -1;
      const i = flow.focus ?? Math.min(0, -step);
      flow = pick(flow, (i + count + step) % count);
      return flow;
    } else if (flow.focus === undefined) {
      flow = pick(flow, 0);
      return flow;
    }
    return next(flow, "tap", count, after);
  }
  function atIndex(index: number) {
    const c = cards[index];
    if (!c) throw new Error("束の範囲外です");
    return c;
  }
  function drawPack(now: number, dt: number) {
    input.lean(
      pack.group.rotation,
      now,
      dt,
      options.reduced,
      1 - smoothstep(state.extract, 0.28, 1),
    );
    const { band, visible, recoil } = action.tick(dt, now, options.reduced, scale());
    if (state.phase === "out") pack.group.rotation.set(0, 0, 0);
    pack.group.position.x = recoil;
    pack.updateBand(band, visible);
    pack.update();
    poseStack(deck, meshes, state, pack.group, camera.position.z);
    const align = smoothstep(state.extract, 0.72, 1);
    if (inside.clearance) {
      // 袋と束の回転中心が上下に離れても、袋の傾きに沿って引き出す。
      const rise = deck.position.y - pack.group.position.y;
      deck.position.z = rise * Math.tan(deck.rotation.x) * (1 - align);
    }
    for (const [i, mesh] of meshes.entries()) {
      const at = slot(i, stack);
      mesh.position.set(
        at.x * align,
        lerp(mesh.position.y, at.y, align),
        at.z + inside.offset * (1 - align),
      );
    }
    studio.moveShadow(smoothstep(state.extract, 0.38, 1));
    shadow.position.x = 0;
    flow = { phase: state.phase, seen: 0 };
    for (const key of ["tension", "tear", "gape", "extract"] as const)
      canvas.dataset[key] = state[key].toFixed(3);
    canvas.dataset.air = state.air.toFixed(2);
  }

  function browse(now: number, dt: number) {
    input.lean(deck.rotation, now, dt, options.reduced);
    const reach = flip(0, p, cards.length, options.reduced, stack).shadow;
    const { size, shift } = fit(canvas.clientWidth / scale(), reach);
    deck.scale.setScalar(size);
    deck.position.x = shift;
    for (const [i, mesh] of meshes.entries()) {
      const index = (i - flow.seen + cards.length) % cards.length;
      const at = flip(index, p, cards.length, options.reduced, stack);
      mesh.position.set(at.x, at.y, at.z);
      mesh.rotation.set(0, at.yaw, at.roll);
      mesh.scale.setScalar(at.scale);
    }
    shadow.position.set(shift, -0.034 - (0.749 * size) / zoom, -0.12);
    shadow.scale.set((0.88 * size) / zoom, (0.76 * size) / zoom, 1);
    second.visible = reach > 0;
    second.position.copy(shadow.position);
    second.position.x += atIndex(flow.seen).mesh.position.x * size;
    second.scale.copy(shadow.scale).multiplyScalar(0.94);
    extra.value = 0.68 * reach;
  }

  function casing(dt: number) {
    const { reduced } = options;
    const at = pose(p, camera.aspect < 0.72, reduced && p > 0);
    const join = smoothstep(at.p, 0, 0.55);
    const size = lerp(zoom, unit, join);
    deck.scale.setScalar(size * (1 + 0.03 * flash));
    deck.position.y = lerp(-0.034, 0, join);
    tiltCase(dt, reduced);
    slab.visible = true;
    slab.position.set(0, (at.y * unit) / size, (at.z * unit) / size);
    slab.rotation.y = at.yaw;
    slab.scale.setScalar((at.scale * unit) / size);
    const front = atIndex(flow.seen);
    front.mesh.position.set(
      (at.card.x * unit) / size,
      (at.card.y * unit) / size,
      lerp(0.01 * zoom, at.card.z * unit, join) / size,
    );
    front.mesh.rotation.y = at.card.yaw;
    front.mesh.scale.setScalar(
      lerp(width * zoom, 1.9 * at.card.scale * unit, join) / (width * size),
    );
    front.brightness.value = 1 + 2 * flash;
    for (const [i, c] of cards.entries()) {
      if (i === flow.seen) continue;
      const to = departure(i, at.p, cards.length),
        from = slot(i + 1, stack);
      c.mesh.visible = to.visible;
      for (const axis of ["x", "y", "z"] as const)
        c.mesh.position[axis] = lerp(from[axis] * zoom, to[axis] * unit, join) / size;
      c.mesh.scale.setScalar(lerp(width * zoom, 1.9 * to.scale * unit, join) / (width * size));
      c.brightness.value = to.brightness;
    }
    shadow.position.y = lerp(-0.783, (-1.52 - 0.54 * at.p) * unit, join);
    shadow.scale.set(
      lerp(0.88, (1.9 + 0.65 * at.p) * unit, join),
      lerp(0.76, 1.75 * unit, join),
      1,
    );
    density.value = lerp(0.68, 1 - at.p * 0.32, join);
    canvas.dataset.slab = p.toFixed(2);
  }

  function tiltCase(dt: number, reduced: boolean) {
    if (p === 0) return;
    for (const axis of ["x", "y"] as const) {
      deck.rotation[axis] = damp(deck.rotation[axis], reduced ? 0 : input.target[axis], 8, dt);
    }
  }
  function advanceList(dt: number) {
    if (!dt) return;
    elapsed += dt;
    if (["reveal", "shown", "listing"].includes(flow.phase)) reveal += dt;
    const length = list.lengthOf(flow.phase, level, options.reduced);
    if (elapsed < length) return;
    flow = next(flow, "done", count, after);
    elapsed = 0;
    if (flow.phase === "reveal") reveal = 0;
    if (flow.phase === "listed") resetEffects();
    if (flow.phase === "shown") {
      reveal = length;
      const name = ([undefined, "sting-r", "sting-sr", "sting-ur"] as const)[level];
      if (name) sound.play(name);
    }
  }
  function advance(dt: number) {
    if (starting) return;
    if (after === "list") return advanceList(dt);
    advanceFlip(dt);
  }
  function advanceFlip(dt: number) {
    flash = options.reduced ? 0 : Math.max(0, flash - dt / 0.19);
    if (flow.phase === "flipping") {
      p += dt / (options.reduced ? 0.12 : 0.6);
      if (p >= 1) {
        flow = next(flow, "done", cards.length);
        p = 0;
      }
      return;
    }
    if (flow.phase !== "casing") return;
    advanceCase(dt);
  }
  function advanceCase(dt: number) {
    const progress = damp(p, 1, 4.4, dt);
    if (snaps(p, progress)) {
      sound.play("pop");
      if (!options.reduced) flash = 1;
    }
    p = progress;
    if (p >= 0.995) {
      flow = next(flow, "done", cards.length);
      p = 1;
    }
  }

  function readCard(mesh: T.Object3D, z = 0) {
    const { clientWidth: w, clientHeight: h } = canvas;
    const project = (x: number) => {
      const v = new T.Vector3(x, 0, z);
      // 束は場面の直下にある。単位を測るときだけ傾きを除く。
      if (mesh === deck) return v.multiply(deck.scale).add(deck.position).project(camera);
      return mesh.localToWorld(v).project(camera);
    };
    const center = project(0),
      a = project(-width / 2),
      b = project(width / 2);
    const pixels = Math.hypot((a.x - b.x) * w, (a.y - b.y) * h) / 2;
    if (mesh !== deck)
      canvas.dataset.card = [((1 + center.x) * w) / 2, ((1 - center.y) * h) / 2, pixels]
        .map((n) => n.toFixed(1))
        .join("/");
    return pixels;
  }

  function setLighting(dark: number, shake: number, magnify: number, live: number) {
    if (backdrop && scene.background instanceof T.Color)
      scene.background.copy(backdrop).multiplyScalar(1 - 0.97 * dark);
    camera.zoom = 1 + magnify;
    camera.position.x = shake * Math.sin(141 * clock);
    camera.position.y = shake * Math.cos(178 * clock);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    canvas.dataset.dark = dark.toFixed(2);
    canvas.dataset.shake = shake.toFixed(3);
    canvas.dataset.sparks = String(live);
  }
  function resetEffects() {
    effects.visible = false;
    setLighting(0, 0, 0, 0);
  }
  if (after === "list") resetEffects();

  function drawEffects(listing?: number) {
    const l = list.lighting(level, reveal, options.reduced, listing);
    const at = list.lastCard(l, clock);
    const lastCard = atIndex(count - 1);
    if (listing === undefined) {
      lastCard.mesh.position.copy(at);
      lastCard.mesh.scale.setScalar(at.scale);
      lastCard.brightness.value = at.brightness;
    }
    effects.visible = l.gain > 0;
    effects.position.copy(at);
    effects.scale.set(width * l.scale, width * l.scale, width * 0.1);
    light?.update(l, clock, level);
    // 粒の側が溜めの長さを引き、当たりからの秒数に直す。
    sparks?.update(level, reveal, options.reduced, l.gain, false);
    const live = points?.geometry.drawRange.count ?? 0;
    setLighting(l.dark, 0.024 * l.shake, l.zoom, effects.visible ? live : 0);
  }

  function drawGrid(dt: number, listing?: number) {
    const { clientWidth: w, clientHeight: h } = canvas;
    const g = list.layout(w, h, readCard(deck), count);
    const u = readCard(deck, list.lift);
    const size = list.focusScale(w, h, u);
    frontWidth = size * u;
    for (const [i, c] of cards.entries()) {
      const selected = flow.focus === i;
      const focus = flow.phase === "focus" && selected;
      const at = list.inGrid(g, i, selected, options.reduced, listing);
      const k = damp(enlargement[i] ?? 0, focus ? 1 : 0, list.focusSpeed, dt);
      enlargement[i] = k;
      const m = c.mesh;
      m.visible = true;
      m.position.set(at.x * (1 - k), at.y * (1 - k), lerp(at.z, list.lift, k));
      m.scale.setScalar(lerp(at.scale, size, k));
      rotateFocus(m, focus, dt, listing);
      c.brightness.value = flow.phase === "focus" && !focus ? 0.22 : 1;
    }
  }
  function rotateFocus(m: T.Mesh, focus: boolean, dt: number, listing?: number) {
    if (dt === 0) return;
    if (focus && input.dragging()) m.rotation.set(input.target.x, input.target.y, 0);
    else
      for (const axis of ["x", "y", "z"] as const)
        m.rotation[axis] =
          listing !== undefined ? 0 : damp(m.rotation[axis], 0, list.returnSpeed, dt);
  }
  function drawList(dt: number) {
    const { phase } = flow;
    const { size } = fit(canvas.clientWidth / scale(), 0);
    deck.scale.setScalar(size);
    const browsing = phase === "browsing" || phase === "sending";
    shadow.visible = browsing;
    if (browsing) {
      drawStack(dt, size);
      return;
    }
    deck.rotation.set(0, 0, 0);
    if (phase === "reveal" || phase === "shown") {
      for (const [i, m] of meshes.entries()) m.visible = i === count - 1;
      drawEffects();
      return;
    }
    const listing = phase === "listing" ? elapsed : undefined;
    if (listing !== undefined) drawEffects(listing);

    drawGrid(dt, listing);
  }

  function drawStack(dt: number, size: number) {
    const { phase, seen } = flow;
    input.lean(deck.rotation, clock * 1000, dt, options.reduced);
    shadow.position.set(0, -0.034 - (0.749 * size) / zoom, -0.12);
    shadow.scale.set((0.88 * size) / zoom, (0.76 * size) / zoom, 1);
    const half = canvas.clientWidth / 2 / readCard(deck);
    for (const [i, m] of meshes.entries()) {
      m.visible = i >= seen;
      if (!m.visible) continue;
      const at = list.inStack(i - seen, stack, half, phase === "sending" ? elapsed : 0);
      m.position.copy(at);
      m.rotation.set(0, at.yaw, at.roll);
    }
  }
  function inListFlow() {
    return (
      after === "list" &&
      ["browsing", "sending", "reveal", "shown", "listing", "listed", "focus"].includes(flow.phase)
    );
  }
  function tick(now: number) {
    const dt = options.still ? 0 : Math.max(0, (now - last) / 1000);
    last = now;
    const step = Math.min(dt, 0.05);
    clock += step;
    advance(step);
    starting = false;
    second.visible = slab.visible = false;
    const entering = flow.phase === "out";
    if (entering) flow = next(flow, "done", cards.length);
    const inCase = flow.phase === "casing" || flow.phase === "cased";
    drawPhase(now, dt, step, entering, inCase);
    render(inCase, dt);
  }
  function drawPhase(now: number, dt: number, step: number, entering: boolean, inCase: boolean) {
    if (inListFlow()) drawList(entering ? 0 : step);
    else if (inCase) casing(dt);
    else if (flow.phase === "browsing" || flow.phase === "flipping") browse(now, entering ? 0 : dt);
    else drawPack(now, dt);
  }
  function revealRim() {
    return options.reduced ? 0 : 1 - clamp(reveal / 0.2);
  }
  function rimOpacity(index: number) {
    const { phase, seen } = flow;
    if (stack === "block" || ["shown", "listing", "listed", "focus"].includes(phase)) return 0;
    if (index !== seen) return 1;
    if (phase === "cased") return 0;
    if (phase === "reveal") return revealRim();
    if (phase === "casing") return 1 - p;

    if (phase === "sending")
      return 1 - clamp(elapsed / list.lengthOf("sending", level, options.reduced));
    return 1;
  }
  function topIndex() {
    if (flow.phase === "focus") return flow.focus ?? 0;
    if (flow.phase === "listed" || flow.phase === "listing") return 0;
    return flow.phase === "flipping" && p >= 0.5 ? flow.seen + 1 : flow.seen;
  }
  function render(inCase: boolean, dt: number) {
    reducedMotion.value = options.reduced;
    seconds.value = options.reduced ? 0 : (seconds.value + dt) % 60;
    if (after === "list") updateMarks();
    drawCards(inCase);
  }
  function updateMarks() {
    const inList = flow.phase === "listed" || flow.phase === "focus";
    if (inList !== listed) {
      listed = inList;
      showHint?.(listed);
    }
    if (flow.focus === undefined) delete canvas.dataset.focus;
    else canvas.dataset.focus = String(flow.focus);
  }
  function drawCards(inCase: boolean) {
    const top = topIndex();
    const pixels = readCard(atIndex(top).mesh);
    for (const [i, c] of cards.entries()) c.setRim(rimOpacity(i));
    canvas.dataset.rim = rimOpacity(top).toFixed(2);
    for (const c of cards)
      c.update(deck.rotation, inCase ? 1.86 : 1, pixels * renderer.getPixelRatio());
    canvas.dataset.phase = flow.phase;
    canvas.dataset.seen = String(flow.seen);
    canvas.dataset.top = String(top);
    canvas.dataset.flip = flow.phase === "flipping" ? p.toFixed(3) : "0";
    canvas.dataset.tilt = [deck.rotation.x, deck.rotation.y].map((n) => n.toFixed(2)).join("/");
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(tick);
  counts.created++;
  return () => {
    renderer.setAnimationLoop(null);
    input.dispose();
    resize.disconnect();
    light?.dispose();
    sparks?.dispose();
    sound.dispose();
    pack.dispose();
    for (const c of cards) c.dispose();
    disposeGroup(slab);
    second.material.dispose();
    studio.dispose();
    renderer.dispose();
    counts.disposed++;
  };
}

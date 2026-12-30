import * as T from "three";
import { disposeGroup, housing } from "../real-case/model";
import { hasSnapped, pose, snaps } from "../real-case/motion";
import { model } from "../real-pack/model";
import { initial } from "../real-pack/motion";
import { opening } from "../real-pack/opening";
import { poseStack } from "../real-pack/stack";
import { studioScene } from "../real-pack/studio";
import { createSoundEngine } from "../sound/sound-engine";
import { card } from "./card";
import { controls } from "./controls";
import {
  departure,
  type Flow,
  fit,
  flip,
  next,
  orders,
  packed,
  type Settings,
  slot,
  width,
  zoom,
} from "./motion";

export const counts = { created: 0, disposed: 0 };
type Options = { still: boolean; reduced: boolean };
const unit = 3.66 / 8.95;
const { lerp, smoothstep, damp } = T.MathUtils;

export function stage(
  canvas: HTMLCanvasElement,
  options: Options,
  { count = 5, depth = "none", frame = "none" }: Partial<Settings> = {},
) {
  const solid = depth === "solid";
  Object.assign(canvas.dataset, { count: String(count), depth, frame });
  delete canvas.dataset.slab;
  const seconds = { value: 0 },
    reducedMotion = { value: options.reduced };
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const camera = new T.PerspectiveCamera(30, 1, 0.1, 20);
  const studio = studioScene(renderer);
  const { scene, shadow } = studio;
  const second = shadow.clone();
  second.material = shadow.material.clone();
  const density = { value: 1 },
    extra = { value: 0 };
  shadow.material.uniforms.density = density;
  second.material.uniforms.density = extra;
  const sound = createSoundEngine();
  const inside = packed(count, solid);
  const state = initial(),
    action = opening(state, sound),
    pack = model(state, inside.clearance);
  const deck = new T.Group(),
    slab = housing(count);
  const cards = orders[count].map((rarity) =>
      card(rarity, solid, frame === "detail", seconds, reducedMotion),
    ),
    meshes = cards.map((c) => c.mesh);
  deck.add(...meshes, slab);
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
  const input = controls(
    canvas,
    action,
    scale,
    () => interactive().phase,
    () => {
      const updated = next(interactive(), "tap", cards.length);
      if (updated === flow) return;
      flow = updated;
      starting = true;
      input.target.set(0, 0);
      p = flash = 0;
      sound.unlockFromGesture();
      if (flow.phase === "flipping") sound.play("flip");
      if (flow.phase === "sealed") {
        delete canvas.dataset.slab;
        action.step();
        pack.group.rotation.set(0, 0, 0);
        for (const [i, c] of cards.entries()) {
          c.mesh.visible = true;
          c.mesh.position.copy(slot(i, solid));
          c.mesh.rotation.set(0, 0, 0);
          c.mesh.scale.setScalar(1);
          c.brightness.value = 1;
        }
      }
    },
  );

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
      const at = slot(i, solid);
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
    const reach = flip(0, p, cards.length, options.reduced, solid).shadow;
    const { size, shift } = fit(canvas.clientWidth / scale(), reach);
    deck.scale.setScalar(size);
    deck.position.x = shift;
    for (const [i, mesh] of meshes.entries()) {
      const index = (i - flow.seen + cards.length) % cards.length;
      const at = flip(index, p, cards.length, options.reduced, solid);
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
        from = slot(i + 1, solid);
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
  function advance(dt: number) {
    if (starting) return;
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

  function readCard(mesh: T.Mesh) {
    const { clientWidth: w, clientHeight: h } = canvas;
    const project = (x: number) => mesh.localToWorld(new T.Vector3(x, 0, 0)).project(camera);
    const center = project(0),
      a = project(-width / 2),
      b = project(width / 2);
    const pixels = Math.hypot((a.x - b.x) * w, (a.y - b.y) * h) / 2;
    canvas.dataset.card = [((1 + center.x) * w) / 2, ((1 - center.y) * h) / 2, pixels]
      .map((n) => n.toFixed(1))
      .join("/");
    return pixels;
  }

  function tick(now: number) {
    const dt = options.still ? 0 : Math.max(0, (now - last) / 1000);
    last = now;
    advance(Math.min(dt, 0.05));
    starting = false;
    second.visible = slab.visible = false;
    const entering = flow.phase === "out";
    if (entering) flow = next(flow, "done", cards.length);
    const inCase = flow.phase === "casing" || flow.phase === "cased";
    if (inCase) casing(dt);
    else if (flow.phase === "browsing" || flow.phase === "flipping") browse(now, entering ? 0 : dt);
    else drawPack(now, dt);
    render(inCase, dt);
  }
  function render(inCase: boolean, dt: number) {
    reducedMotion.value = options.reduced;
    seconds.value = options.reduced ? 0 : (seconds.value + dt) % 60;
    const top = flow.phase === "flipping" && p >= 0.5 ? flow.seen + 1 : flow.seen;
    const pixels = readCard(atIndex(top).mesh);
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

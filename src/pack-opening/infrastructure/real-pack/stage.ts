import * as T from "three";
import { opening } from "../../application/real-pack/opening";
import type { SoundPort } from "../../application/sound/sound-port";
import { initial } from "../../domain/real-pack/motion";
import { cut } from "../../domain/real-pack/shape";
import { model } from "./model";
import { stack } from "./stack";
import { studioScene } from "./studio";

export const counts = { created: 0, disposed: 0 };
export type Options = { inside: boolean; still: boolean; reduced: boolean };

export function stage(canvas: HTMLCanvasElement, options: Options, sound?: SoundPort) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.outputColorSpace = T.SRGBColorSpace;
  const camera = new T.PerspectiveCamera(30, 1, 0.1, 20);
  const studio = studioScene(renderer);
  const state = initial();
  const action = sound ? opening(state, sound) : undefined;
  const cards = action ? stack() : undefined;
  if (cards) studio.scene.add(cards.group);
  const pack = model(state);
  studio.scene.add(pack.group);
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
  const point = new T.Vector2();
  const ray = new T.Raycaster();
  let hovering = false,
    space = false;
  let pointer: number | null = null;
  const events = new AbortController();
  const listener = { signal: events.signal };
  function locate(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    point.set(
      (2 * (e.clientX - rect.left)) / rect.width - 1,
      1 - (2 * (e.clientY - rect.top)) / rect.height,
    );
    hovering = Math.max(Math.abs(point.x), Math.abs(point.y)) <= 1;
  }
  function scale() {
    return (
      canvas.clientHeight / (2 * camera.position.z * Math.tan(T.MathUtils.degToRad(camera.fov / 2)))
    );
  }
  function local() {
    return {
      x: (point.x * canvas.clientWidth) / (2 * scale()),
      y: (point.y * canvas.clientHeight) / (2 * scale()),
    };
  }
  function hit() {
    ray.setFromCamera(point, camera);
    const uv = ray.intersectObject(pack.target, false)[0]?.uv;
    if (!uv || uv.y < 0.1 || uv.y > cut - 0.04) return false;
    state.u = uv.x;
    state.v = uv.y;
    return true;
  }
  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (!e.isPrimary) return;
      locate(e);
      if (pointer === e.pointerId) action?.move(local(), scale(), performance.now());
    },
    listener,
  );
  canvas.addEventListener(
    "pointerleave",
    () => {
      hovering = false;
    },
    listener,
  );
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (!e.isPrimary || e.button !== 0 || space || pointer !== null) return;
      locate(e);
      if (action || hit()) {
        action?.down(local());
        pointer = e.pointerId;
        canvas.setPointerCapture(pointer);
      }
    },
    listener,
  );
  function release(e: PointerEvent) {
    if (pointer !== e.pointerId) return;
    pointer = null;
    action?.release(e.type === "pointerup");
  }
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const)
    canvas.addEventListener(type, release, listener);
  canvas.addEventListener(
    "keydown",
    (e) => {
      if (action) {
        if (["Space", "Enter", "ArrowRight"].includes(e.code)) {
          e.preventDefault();
          if (!e.repeat && pointer === null) action.step();
        }
        return;
      }
      if (e.code !== "Space") return;
      e.preventDefault();
      if (pointer === null) {
        space = true;
        state.u = state.v = 0.5;
      }
    },
    listener,
  );
  canvas.addEventListener(
    "keyup",
    (e) => {
      if (e.code === "Space") space = false;
    },
    listener,
  );
  function reset() {
    action?.release(false);
    space = false;
    pointer = null;
    hovering = false;
  }
  canvas.addEventListener("blur", reset, listener);
  window.addEventListener("blur", reset, listener);
  let last = performance.now();
  function tilt(now: number, dt: number) {
    const idle = !hovering && !space && !options.reduced;
    const x = hovering ? -point.y * 0.16 : idle ? 0.025 * Math.sin(now * 0.001) : 0;
    const y = hovering ? point.x * 0.24 : idle ? 0.045 * Math.sin(now * 0.0008) : 0;
    const rotation = pack.group.rotation;
    const weight = 1 - T.MathUtils.smoothstep(state.extract, 0.28, 1);
    rotation.x = options.still ? 0 : T.MathUtils.damp(rotation.x, x * weight, 10, dt);
    rotation.y = options.still ? 0 : T.MathUtils.damp(rotation.y, y * weight, 10, dt);
    return rotation;
  }
  function updateOpening(now: number, dt: number) {
    if (action && cards) {
      const { band, visible, recoil } = action.tick(dt, now, options.reduced, scale());
      if (state.phase === "out") pack.group.rotation.set(0, 0, 0);
      pack.group.position.x = recoil;
      pack.updateBand(band, visible);
      pack.update();
      cards.pose(state, pack.group, camera.position.z);
      studio.moveShadow(T.MathUtils.smoothstep(state.extract, 0.38, 1));
      canvas.dataset.phase = state.phase;
      for (const key of ["tension", "tear", "gape", "extract"] as const)
        canvas.dataset[key] = state[key].toFixed(3);
    }
  }
  function tick(now: number) {
    const dt = Math.max(0, (now - last) / 1000);
    last = now;
    const rotation = tilt(now, dt);
    pack.face.visible = !options.inside;
    updateOpening(now, dt);
    pack.group.updateMatrixWorld();
    const pressed = !action && (space || (pointer !== null && hit()));
    if (pressed || state.press > 0) {
      state.press = T.MathUtils.damp(state.press, pressed ? 1 : 0, 14, dt);
      if (state.press < 0.0001) state.press = 0;
      pack.update();
    }
    canvas.dataset.press = state.press.toFixed(2);
    canvas.dataset.air = state.air.toFixed(2);
    canvas.dataset.tilt = `${rotation.x.toFixed(2)}/${rotation.y.toFixed(2)}`;
    renderer.render(studio.scene, camera);
  }
  renderer.setAnimationLoop(tick);
  counts.created++;
  return () => {
    renderer.setAnimationLoop(null);
    events.abort();
    resize.disconnect();
    cards?.dispose();
    sound?.ripStop();
    pack.dispose();
    studio.dispose();
    renderer.dispose();
    counts.disposed++;
  };
}

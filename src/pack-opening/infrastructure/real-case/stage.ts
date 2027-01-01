import * as T from "three";
import { departing, hasSnapped, pose, snaps, tilt } from "../../domain/real-case/motion";
import { studioScene } from "../real-pack/studio";
import { createSoundEngine } from "../sound/sound-engine";
import { model } from "./model";

export const counts = { created: 0, disposed: 0 };
type Options = { still: boolean; reduced: boolean };

function controls(canvas: HTMLCanvasElement, activate: () => void, canTilt: () => boolean) {
  const events = new AbortController();
  const listener = { signal: events.signal };
  const target = new T.Vector2();
  let drag: { id: number; x: number; y: number; moved: boolean } | undefined;
  function release() {
    drag = undefined;
    target.set(0, 0);
  }
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (!e.isPrimary || e.button !== 0 || drag) return;
      canvas.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
    },
    listener,
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (!e.isPrimary) return;
      if (drag) {
        if (drag.id !== e.pointerId) return;
        const dx = e.clientX - drag.x,
          dy = e.clientY - drag.y;
        if (Math.hypot(dx, dy) > 5) drag.moved = true;
        if (canTilt()) target.copy(tilt(dy / 155, dx / 155));
      } else if (canTilt()) {
        target.set(
          (e.offsetY / canvas.clientHeight - 0.5) * 0.24,
          (e.offsetX / canvas.clientWidth - 0.5) * 0.36,
        );
      }
    },
    listener,
  );
  canvas.addEventListener(
    "pointerup",
    (e) => {
      if (drag?.id !== e.pointerId) return;
      const tap = !drag.moved;
      release();
      if (tap) activate();
    },
    listener,
  );
  for (const type of ["pointercancel", "lostpointercapture", "pointerleave"] as const)
    canvas.addEventListener(
      type,
      (e) => {
        if (e.isPrimary) release();
      },
      listener,
    );
  canvas.addEventListener(
    "keydown",
    (e) => {
      if (e.code !== "Space" && e.key !== "Enter") return;
      e.preventDefault();
      if (!e.repeat && !drag) {
        release();
        activate();
      }
    },
    listener,
  );
  window.addEventListener("blur", release, listener);
  return { target, dispose: () => events.abort() };
}

function floorShadow(scene: T.Scene) {
  // 袋用の影の平面を使い、ケースの進みに応じて濃さを変える。
  const shadow = scene.children.find(
    (item): item is T.Mesh<T.PlaneGeometry, T.ShaderMaterial> =>
      item instanceof T.Mesh && item.material instanceof T.ShaderMaterial,
  );
  if (!shadow) throw new Error("スタジオの影がありません");
  const fade = { value: 1 };
  shadow.material.uniforms.fade = fade;
  shadow.material.fragmentShader = `uniform float fade;
 varying vec2 p;
 void main(){
 float d=dot(p,p);
 gl_FragColor=vec4(.05,.09,.17,fade*(.17*exp(-22.*d)+.25*exp(-65.*d)));
 }`;
  return { shadow, fade };
}

export function stage(canvas: HTMLCanvasElement, options: Options) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const camera = new T.PerspectiveCamera(30, 1, 0.1, 30);
  const studio = studioScene(renderer);
  const { shadow, fade } = floorShadow(studio.scene);
  const sound = createSoundEngine();
  const view = model();
  studio.scene.add(view.root);
  const resize = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.position.z = 8.95 * Math.max(1, 0.72 / camera.aspect);
    camera.far = camera.position.z + 8;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.setSize(w, h, false);
  });
  resize.observe(canvas);
  let phase: "stack" | "casing" | "sealed" = "stack";
  let p = 0,
    flash = 0,
    last = performance.now();
  // はまった瞬間から操作できる。残りの補間が終わるまで待たせない。
  const seated = () => phase !== "stack" && (options.reduced || hasSnapped(p));
  const input = controls(
    canvas,
    () => {
      if (phase !== "stack" && !seated()) return;
      sound.unlockFromGesture();
      phase = phase === "stack" ? "casing" : "stack";
      p = flash = 0;
      view.root.rotation.set(0, 0, 0);
      last = performance.now();
    },
    () => seated() && !options.reduced,
  );

  function tick(now: number) {
    const dt = options.still ? 0 : Math.max(0, (now - last) / 1000);
    last = now;
    advance(dt, options.reduced);
    draw(dt, options.reduced);
  }
  function advance(dt: number, reduced: boolean) {
    flash = reduced ? 0 : Math.max(0, flash - dt / 0.19);
    if (phase === "casing") {
      const next = T.MathUtils.damp(p, 1, 4.4, dt);
      if (snaps(p, next)) {
        sound.play("pop");
        if (!reduced) flash = 1;
      }
      p = next;
      if (p >= 0.995) {
        phase = "sealed";
        p = 1;
      }
    }
  }
  function draw(dt: number, reduced: boolean) {
    const { root, slab, front, rest } = view;
    const at = pose(p, camera.aspect < 0.72, reduced && phase !== "stack");
    const progress = at.p;
    slab.visible = phase !== "stack";
    slab.position.set(0, at.y, at.z);
    slab.rotation.y = at.yaw;
    slab.scale.setScalar(at.scale);
    front.position.set(at.card.x, at.card.y, at.card.z);
    front.rotation.y = at.card.yaw;
    front.scale.setScalar(at.card.scale);
    front.material.color.setScalar(1 + flash * 2);
    rest.forEach((mesh, i) => {
      const slot = departing(i, progress);
      mesh.visible = slot.visible;
      mesh.position.set(slot.x, slot.y, slot.z);
      mesh.scale.setScalar(slot.scale);
      mesh.material.color.setScalar(slot.brightness);
    });
    const rotation = root.rotation;
    for (const axis of ["x", "y"] as const) {
      rotation[axis] = reduced ? 0 : T.MathUtils.damp(rotation[axis], input.target[axis], 8, dt);
    }
    root.scale.setScalar(1 + 0.03 * flash);
    shadow.position.y = -1.52 - 0.54 * progress;
    shadow.scale.set(1.9 + 0.65 * progress, 1.75, 1);
    fade.value = 1 - progress * 0.32;
    canvas.dataset.phase = phase;
    canvas.dataset.slab = p.toFixed(2);
    canvas.dataset.tilt = `${rotation.x.toFixed(2)}/${rotation.y.toFixed(2)}`;
    renderer.render(studio.scene, camera);
  }
  renderer.setAnimationLoop(tick);
  counts.created++;
  return () => {
    renderer.setAnimationLoop(null);
    input.dispose();
    resize.disconnect();
    sound.dispose();
    view.dispose();
    studio.dispose();
    renderer.dispose();
    counts.disposed++;
  };
}

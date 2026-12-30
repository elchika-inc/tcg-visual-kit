import * as T from "three";
import type { Point } from "../presentations/foil3d/cut";
import { createEffects } from "../presentations/foil3d/effects";
import { studioScene } from "../real-pack/studio";
import type { Card } from "./box";
import { clamp, follow, grid, lights, ratio, type State, stack, type Tier, toss } from "./motion";
import { deck, glow, particles } from "./visuals";
import { type vertical, wrapper } from "./wrapper";

export const counts = { created: 0, disposed: 0 };
export type Frame = State & {
  t: number;
  clock: number;
  reveal: number;
  level: Tier;
  cards: Card[];
  middle: boolean;
  reduced: boolean;
  dir: number;
  tilt: Point;
  spin: Point;
  hover: number;
  cut: typeof vertical;
  pull: number;
  drag: number;
};
export function stage(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio));
  const studio = studioScene(renderer),
    { scene } = studio;
  studio.shadow.visible = false;
  const background = new T.Color("#182842");
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 20);
  camera.position.z = 6;
  const pack = wrapper(scene),
    cards = deck(scene),
    light = glow(scene),
    sparks = particles(scene);
  const fx = createEffects(renderer, scene, camera);
  counts.created++;
  let w = 1,
    h = 1,
    unit = 1,
    layout = grid(1, 1, 6);
  function resize() {
    const width = Math.max(1, canvas.clientWidth),
      height = Math.max(1, canvas.clientHeight);
    unit = Math.min(width / 1.56, height / 2.15);
    w = width / unit;
    h = height / unit;
    layout = grid(w, h, 6);
    Object.assign(camera, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2 });
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    fx.resize(width, height);
    canvas.dataset.columns = String(layout.columns);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  function cellAt(p: Point) {
    return layout.cells.findIndex(
      (c) =>
        Math.abs(c.x - p.x) < layout.scale * 0.5 &&
        Math.abs(c.y - p.y) < layout.scale * ratio * 0.5,
    );
  }
  function gain(f: Frame) {
    return f.reduced ? 0.35 : 1;
  }
  function sizeOf(i: number, f: Frame) {
    return layout.scale * (f.hover === i && f.phase === "result" ? 1.06 : 1);
  }
  function arrange(i: number, f: Frame) {
    const cell = layout.cells[i],
      card = cards.cards[i];
    if (!card || !cell) return;
    const { mesh, u } = card,
      focus = f.phase === "focus" && f.index === i;
    const p = f.phase === "focus" ? 1 : follow(f.t - 0.055 * i, 8.5);
    const k = focus ? follow(f.t, 13) : 0;
    const sway = Math.sin(f.clock * (0.65 + i * 0.12) + i) * gain(f) * (1 - k);
    const size = sizeOf(i, f);
    mesh.position.set(cell.x * p * (1 - k), cell.y * p * (1 - k), focus ? 1 : -i * 0.02);
    mesh.scale.setScalar(
      T.MathUtils.lerp(T.MathUtils.lerp(1, size, p), Math.min(1.12, w * 0.86), k),
    );
    mesh.rotation.set(0.05 * sway + k * f.spin.y, 0.12 * sway + k * f.spin.x, 0);
    u.brightness.value = f.phase === "focus" && !focus ? 0.22 : 1;
  }
  function browse(
    i: number,
    f: Frame,
    light: ReturnType<typeof lights>,
    shift: Point,
    opening: boolean,
  ) {
    const card = cards.cards[i];
    if (!card) return;
    const { mesh, u } = card;
    const n = i - f.index;
    mesh.visible = n >= 0;
    const returning = f.phase === "throw" && n > 0 ? follow(f.t, 13) : 0;
    const slot = stack(n),
      next = stack(n - 1);
    const x = T.MathUtils.lerp(slot.x, next.x, returning),
      y = T.MathUtils.lerp(slot.y, next.y, returning);
    const sway = opening ? 0 : gain(f);
    const pitch = sway * (f.tilt.y * 0.2 + 0.035 * Math.sin(f.clock * 1.4));
    const yaw = sway * (f.tilt.x * 0.3 + 0.046 * Math.sin(f.clock));
    const jitter = light.tremor;
    mesh.position.set(
      x + shift.x + jitter * Math.sin(181 * f.clock),
      y + shift.y + jitter * Math.cos(227 * f.clock),
      slot.z,
    );
    mesh.rotation.set(pitch, yaw, T.MathUtils.lerp(slot.roll, next.roll, returning));
    mesh.scale.setScalar(light.scale);
    u.white.value = light.white;
    if (n !== 0) return;
    if (f.phase === "throw") {
      const a = toss(f.t, w / 2, f.dir);
      mesh.position.set(a.x + f.drag * (1 - follow(f.t, 6.5)), a.y, a.z);
      mesh.rotation.set(pitch, yaw + a.yaw, a.roll);
      u.bend.value = a.bend;
    } else if (f.phase === "cards") {
      mesh.position.x += f.drag;
      mesh.rotation.z -= f.drag * 0.25;
    }
  }
  function illuminate(f: Frame, result: boolean) {
    const { t, reveal } = f;
    const middle = f.index === 2 && f.middle && f.phase === "cards";
    const level = middle ? 2 : f.level;
    const fade = result ? 1 - clamp(t / 0.6) : 1;
    const l = reveal >= 0 ? lights(level, reveal, f.reduced, fade) : lights(0, 0, f.reduced, 0);
    if (middle) {
      Object.assign(l, lights(1, t, f.reduced), { scale: 1, zoom: 0 });
    }
    scene.background = background.clone().multiplyScalar(1 - 0.97 * l.dark);
    camera.zoom = 1 + l.zoom;
    camera.position.x = 0.024 * l.shake * Math.sin(141 * f.clock);
    camera.position.y = 0.024 * l.shake * Math.cos(178 * f.clock);
    camera.updateProjectionMatrix();
    light.update(l, f.clock, level);
    const live = sparks.update(level, middle ? t : reveal, f.reduced, l.gain, middle);
    return { l, live };
  }
  const materials = new Set<T.Material>();
  function resources() {
    let objects = 0;
    materials.clear();
    scene.traverse((obj) => {
      objects++;
      if (obj instanceof T.Mesh || obj instanceof T.Points) {
        for (const m of [obj.material].flat()) materials.add(m);
      }
    });
    return {
      ...counts,
      objects,
      materials: materials.size,
      programs: renderer.info.programs?.length,
      ...renderer.info.memory,
    };
  }
  function draw(f: Frame) {
    const { phase, t } = f;
    const result = phase === "result" || phase === "focus";
    const opening = phase === "opening" || phase === "pack" || phase === "pull";
    const { l, live } = illuminate(f, result);
    const shift = opening ? pack.update(f.cut, t, f.pull, f.tilt) : { x: 0, y: 0 };
    if (!opening) pack.hide();
    for (const [i, c] of cards.cards.entries()) {
      c.set(f.cards[i]?.tier ?? 0, gain(f));
      c.mesh.visible = true;
      c.u.brightness.value = 1;
      c.u.white.value = c.u.bend.value = 0;
      if (result) arrange(i, f);
      else browse(i, f, l, shift, opening);
      if (opening) c.mesh.visible = !!f.cut;
      c.u.tilt.value = c.mesh.rotation.y + 0.55 * c.mesh.rotation.x;
    }
    fx.render(f.clock * 1000);
    Object.assign(canvas.dataset, {
      foil: cards.cards[f.index]?.u.foil.value,
      foilTier: cards.cards[f.index]?.u.tier.value,
      elapsed: t,
      angle: f.spin.x,
      phase,
      index: f.index + 1,
      level: f.level,
      left: f.left,
      lights: JSON.stringify(l),
      sparks: live,
      counts: JSON.stringify(resources()),
    });
  }
  return {
    draw,
    cellAt,
    point(e: PointerEvent) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - rect.left - rect.width / 2) / unit,
        y: (rect.top + rect.height / 2 - e.clientY) / unit,
      };
    },
    dispose() {
      observer.disconnect();
      pack.dispose();
      cards.dispose();
      light.dispose();
      sparks.dispose();
      fx.dispose();
      studio.dispose();
      renderer.dispose();
      counts.disposed++;
    },
  };
}

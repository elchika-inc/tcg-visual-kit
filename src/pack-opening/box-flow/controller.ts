import { cutSegment, type Point } from "../presentations/foil3d/cut-segment";
import { sampleAudio } from "./audio";
import type { Card, Kind } from "./box";
import { advance, clamp, duration, follow, initial, type State, spin, type Tier } from "./motion";
import { type Frame, stage } from "./stage";
import { vertical } from "./wrapper";

export type Options = {
  kind: Kind;
  cards: Card[];
  level: Tier;
  middle: boolean;
  reduced: boolean;
  sound: boolean;
};
const center = { x: 0, y: 0 };
const now = () => performance.now() / 1000;
export function controller(
  canvas: HTMLCanvasElement,
  opt: Options,
  report: (s: State) => void,
  onResult: (kind: Kind, cards: Card[]) => void,
) {
  const view = stage(canvas),
    audio = sampleAudio();
  const f: Frame = {
    ...initial,
    ...opt,
    t: 0,
    clock: 0,
    reveal: -1,
    dir: 1,
    tilt: center,
    spin: center,
    hover: -1,
    cut: null,
    pull: 0,
    drag: 0,
  };
  let start = now(),
    frozen: number | null = null,
    release = 0,
    angle = 0,
    velocity = 0,
    pitch = 0,
    auto = false;
  let origin: Point | null = null,
    base = 0,
    last = 0,
    previous = 0,
    pulse = 0,
    placed = 0,
    fadeTime = -1;
  function unlock() {
    if (opt.sound) audio.unlock();
  }
  function play(name: Parameters<typeof audio.play>[0]) {
    if (opt.sound) audio.play(name);
  }
  function buzz(pattern: number | number[]) {
    if (!opt.reduced) navigator.vibrate?.(pattern);
  }
  let recorded = false;
  function change(s: State, at = now()) {
    audio.cancel();
    Object.assign(f, s, { t: 0 });
    if (f.phase === "result" && !recorded) {
      recorded = true;
      onResult(opt.kind, opt.cards);
    }
    start = at;
    report({ phase: f.phase, index: f.index, left: f.left });
  }
  function rewind() {
    frozen = null;
    origin = null;
    auto = false;
    angle = pitch = base = 0;
    fadeTime = -1;
    Object.assign(f, { cut: null, drag: 0, pull: 0, tilt: center, hover: -1, reveal: -1 });
    change(advance(f, opt.level, "reset"));
  }
  function reset(left: number) {
    recorded = false;
    f.left = left;
    rewind();
  }
  function open() {
    if (!f.left || f.phase !== "pack") return;
    unlock();
    auto = true;
    change(advance(f, opt.level, "open"));
    play("flip");
  }
  function next(dir = 1) {
    unlock();
    if (f.phase !== "cards") return;
    f.dir = dir;
    change(advance(f, opt.level, "next"));
    play("whoosh");
  }
  function all() {
    unlock();
    frozen = null;
    fadeTime = f.reveal;
    placed = 0;
    f.hover = -1;
    change(advance(f, opt.level, "all"));
  }
  function focus(i: number) {
    if (i < 0) return;
    unlock();
    f.spin = center;
    angle = pitch = velocity = 0;
    fadeTime = -1;
    change({ ...f, phase: "focus", index: i });
    play("pop");
  }
  function close() {
    if (f.phase !== "focus") return;
    origin = null;
    change({ ...f, phase: "result" }, now() - 2);
  }
  function jump(phase: "cards" | "last" | "result") {
    if (!f.left && !recorded && f.phase === "pack") return;
    if (f.phase === "pack") f.left--;
    rewind();
    unlock();
    change({ ...f, phase, index: phase === "last" ? 5 : 0 });
  }
  function seek(p: number) {
    if (f.phase === "pack") {
      if (!f.left) return;
      f.left--;
    }
    frozen = clamp(p);
    f.tilt = center;
    const d = duration[opt.level];
    const charging = d > 0 && p < 0.7;
    change({ ...f, index: 5, phase: charging ? "charge" : "shown" });
  }
  function show(at: number) {
    change(advance(f, opt.level, "done"), at);
    if (opt.level)
      play((["pop", "sting-r", "sting-sr", "sting-ur", "sting-ur"] as const)[opt.level]);
    if (opt.level === 4) play("pop");
    if (opt.level >= 2) buzz([30, 30, 40 + opt.level * 20]);
  }
  function finalCard(t: number) {
    const d = duration[opt.level];
    if (f.phase === "last" && t >= 0.08) {
      if (!d) {
        show(start + 0.08);
        return;
      }
      change(advance(f, opt.level, "done"), start + 0.08);
      pulse = 0;
      if (opt.sound) audio.charge(d);
    }
    if (f.phase !== "charge") return;
    if (!d) {
      show(now());
      return;
    }
    chargeSound(d);
  }
  function chargeSound(d: number) {
    const h = (now() - start) / d;
    if (h >= 1) {
      show(start + d);
      return;
    }

    if (h >= pulse) {
      buzz(12);
      pulse = h + (0.19 - 0.13 * h) / d;
    }
  }
  function opening(t: number) {
    if (auto && t >= 0.23 && !f.cut) {
      f.cut = vertical;
      play("flip");
    }
    if (auto) f.pull = clamp((t - 0.72) / 0.88);
    if (!auto && t >= 0.24) change({ ...f, phase: "pull" }, start);
    if (auto && t >= 1.6) {
      f.tilt = center;
      change(advance(f, opt.level, "done"));
      play("pop");
    }
  }
  function update(t: number) {
    switch (f.phase) {
      case "opening":
        opening(t);
        break;
      case "throw":
        if (t >= 0.42) {
          f.drag = 0;
          change(advance(f, opt.level, "done"));
          if (f.index === 2 && opt.middle) {
            play("sting-r");
            buzz(20);
          }
        }
        break;
      case "last":
      case "charge":
        finalCard(t);
        break;
      case "result":
        while (placed < 6 && t >= 0.32 + 0.055 * placed) {
          play("pop");
          placed++;
        }
        break;
    }
  }
  function seekTime(d: number, p: number) {
    if (!d) return p * 2;
    return p < 0.7 ? (d * p) / 0.7 : d + (2 * (p - 0.7)) / 0.3;
  }
  function reveal() {
    const d = duration[opt.level];
    if (frozen !== null) return seekTime(d, frozen);
    if (f.phase === "charge") return f.t;
    if (f.phase === "shown") return f.t + d;
    if (f.phase === "result" && fadeTime >= 0) return fadeTime;
    return -1;
  }
  function settle(clock: number) {
    const age = clock - release;
    if (f.phase === "focus")
      f.spin = { x: spin(angle, velocity, age), y: pitch * Math.exp(-5 * age) };
    if (f.phase === "pack")
      f.tilt = { x: angle * Math.exp(-13 * age), y: pitch * Math.exp(-13 * age) };
    if (f.phase === "pull") f.pull = base * (1 - 0.28 * follow(age, 13));
    if (f.phase === "cards") f.drag = base * Math.exp(-13 * age);
  }
  let id = 0;
  function frame() {
    if (frozen !== null && opt.level !== f.level) seek(frozen);
    Object.assign(f, opt);
    const clock = now();
    if (frozen === null) update(clock - start);
    f.t = Math.max(0, clock - start);
    f.reveal = reveal();
    f.clock = frozen === null ? clock : f.reveal;
    if (!origin) settle(clock);
    if (f.cut && f.phase === "opening" && auto) f.t = Math.max(0, f.t - 0.23);
    view.draw(f);
    id = requestAnimationFrame(frame);
  }
  function down(e: PointerEvent) {
    if (!["pack", "pull", "cards", "shown", "focus", "result"].includes(f.phase)) return;
    if (!e.isPrimary || (f.phase === "pack" && !f.left)) return;
    unlock();
    canvas.setPointerCapture(e.pointerId);
    origin = view.point(e);
    last = now();
    previous = angle = f.spin.x;
    pitch = f.spin.y;
    velocity = 0;
    base = f.pull;
  }
  function rotate(p: Point, dx: number, dy: number) {
    const x = angle + dx * 4.6;
    velocity = limit((x - previous) / Math.max(0.016, now() - last), 6);
    previous = x;
    last = now();
    f.spin = { x, y: limit(pitch + dy, 0.63) };
    if (f.phase === "pack") f.tilt = { x: limit(dx * 2, 1.1), y: -limit(dy * 2, 1.1) };
    f.hover = view.cellAt(p);
  }
  function limit(v: number, max: number) {
    return Math.max(-max, Math.min(max, v));
  }
  function move(e: PointerEvent) {
    if (!e.isPrimary || frozen !== null) return;
    const p = view.point(e);
    if (f.phase === "cards") f.tilt = { x: limit(p.x, 1), y: -limit(p.y, 1) };
    if (f.phase === "result") f.hover = view.cellAt(p);
    if (origin) drag(p, origin);
  }
  function drag(p: Point, origin: Point) {
    const dx = p.x - origin.x,
      dy = p.y - origin.y;
    if (f.phase === "focus" || (f.phase === "pack" && !edge(origin))) rotate(p, dx, dy);
    if (f.phase === "cards") f.drag = dx;
    if (f.phase === "pull" && f.cut) {
      const n = f.cut.cut.normal;
      f.pull = clamp(base + (dx * n.x + dy * n.y) / 0.65);
    }
  }
  function edge(p: Point) {
    return Math.max(Math.abs(p.x) / 0.59, Math.abs(p.y) / 0.97) >= 0.78;
  }
  function slice(p: Point) {
    angle = f.tilt.x;
    pitch = f.tilt.y;
    if (!origin || !edge(origin)) return;
    const line = cutSegment(origin, p);
    if (!line) return;
    auto = false;
    f.cut = line;
    f.tilt = center;
    angle = pitch = 0;
    change(advance(f, opt.level, "open"));
    play("flip");
  }
  function swipe(dx: number, dy: number) {
    if (Math.abs(dx) > 0.12 || Math.hypot(dx, dy) < 0.05) next(dx < -0.12 ? -1 : 1);
    else base = f.drag;
  }
  function up(e: PointerEvent) {
    if (!origin || !e.isPrimary) return;
    const p = view.point(e),
      dx = p.x - origin.x;
    release = now();
    base = 0;
    switch (f.phase) {
      case "pack":
        slice(p);
        break;
      case "pull":
        base = f.pull;
        if (base >= 0.83) {
          auto = true;
          base = 0;
          change({ ...f, phase: "opening" }, now() - 0.72 - 0.88 * f.pull);
        }
        break;
      case "cards":
        swipe(dx, p.y - origin.y);
        break;
      case "result":
        focus(view.cellAt(p));
        break;
      case "focus":
        angle = f.spin.x;
        pitch = f.spin.y;
        if (release - last > 0.09) velocity = 0;
        break;
      case "shown":
        all();
        break;
    }
    origin = null;
  }
  function cancel() {
    origin = null;
    release = now();
    angle = f.spin.x;
    pitch = f.spin.y;
    velocity = 0;
  }
  function key(e: KeyboardEvent) {
    if (e.key === "Escape" && !document.querySelector("dialog[open]")) close();
  }
  const events = new AbortController();
  const options = { signal: events.signal };
  canvas.addEventListener("pointerdown", down, options);
  canvas.addEventListener("pointermove", move, options);
  canvas.addEventListener("pointerup", up, options);
  canvas.addEventListener("pointercancel", cancel, options);
  window.addEventListener("keydown", key, options);
  change(initial);
  return {
    pause(paused: boolean) {
      cancelAnimationFrame(id);
      if (!paused) frame();
    },
    open,
    next,
    all,
    focus,
    close,
    reset,
    oneLeft() {
      f.left = 1;
      report({ phase: f.phase, index: f.index, left: 1 });
    },
    jump,
    seek,
    unlock,
    stop: audio.stop,
    dispose() {
      events.abort();
      cancelAnimationFrame(id);
      audio.stop();
      view.dispose();
    },
  };
}

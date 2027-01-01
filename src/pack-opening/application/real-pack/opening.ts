import { MathUtils } from "three";
import {
  advance,
  breathe,
  destination,
  initial,
  type Motion,
  peek,
  pinch,
} from "../../domain/real-pack/motion";
import { cut, height } from "../../domain/real-pack/shape";
import { strip } from "../../domain/real-pack/strip";
import type { SoundPort } from "../sound/sound-port";

type Point = { x: number; y: number };
type Grip = { start: Point; mode: "pull" | "draw" | "tap"; moved: boolean; amount: number };
function drawGoal(tap: boolean, amount: number) {
  return tap ? 1 : destination(amount);
}
export function opening(s: Motion, sound: SoundPort) {
  let grip: Grip | undefined;
  let auto = false,
    elapsed = 0,
    from = 0,
    goal = 0;
  let lift = 0,
    lead = 0,
    kick = 0,
    lastRip = 0,
    lastTime = 0;
  let band = strip();

  function pull(distance: number, position: number, scale: number, now: number) {
    if (!s.tear) {
      Object.assign(s, pinch(distance));
      if (!s.tear) return;
      sound.play("pop");
      sound.ripStart();
      kick = 1;
      lastRip = s.tear;
      lastTime = now;
      if (!auto && position < 0.94) return;
    }
    s.tear = advance(s.tear, position);
    const speed = ((s.tear - lastRip) * scale * 1000) / Math.max(1, now - lastTime);
    while (s.tear - lastRip >= 0.036) {
      sound.ripUpdate(speed);
      lastRip += 0.036;
      lastTime = now;
    }
    if (s.tear === 1) {
      sound.ripStop();
      sound.play("whoosh");
      auto = false;
      s.phase = "open";
      goal = peek;
    }
  }
  function draw(target: number) {
    from = s.extract;
    elapsed = 0;
    goal = target;
    auto = true;
    s.phase = "drawing";
  }
  function step() {
    if (auto || grip) return;
    sound.unlockFromGesture();
    if (s.phase === "out") {
      Object.assign(s, initial());
      band = strip();
      lift = lead = 0;
      goal = 0;
      kick = 0;
    } else if (s.phase === "open") draw(1);
    else {
      from = s.tear;
      auto = true;
      elapsed = 0;
      if (s.tear) sound.ripStart();
    }
  }
  function nearMouth(point: Point) {
    return Math.abs(point.x) < 0.55 && point.y > 0.32 && point.y < 0.94;
  }
  function canPull(point: Point) {
    return (
      (s.phase === "sealed" || s.phase === "tearing") &&
      Math.abs(point.x) <= 0.56 &&
      point.y > height * (cut - 0.57) &&
      point.y < 0.98
    );
  }
  function down(point: Point) {
    if (auto) return;
    sound.unlockFromGesture();
    let mode: Grip["mode"] = "tap";
    if (canPull(point)) {
      mode = "pull";
      if (!s.tear) {
        s.direction = point.x < 0 ? 1 : -1;
        s.phase = "pinching";
      } else sound.ripStart();
    } else if (s.phase === "open" && nearMouth(point)) {
      mode = "draw";
      s.phase = "drawing";
    }
    grip = { start: point, mode, moved: false, amount: Math.max(peek, s.extract) };
  }
  function move(point: Point, scale: number, now: number) {
    if (!grip || auto) return;
    const dx = (point.x - grip.start.x) * scale;
    const dy = (point.y - grip.start.y) * scale;
    if (Math.hypot(dx, dy) > 4) grip.moved = true;
    if (grip.mode === "pull" && s.tear < 1) {
      const position = 0.5 + point.x * s.direction;
      lift = point.y - height * (cut - 0.5);
      lead = position - s.tear;
      pull(dx * s.direction, position, scale, now);
    } else if (grip.mode === "draw") {
      s.extract = MathUtils.clamp(grip.amount + dy / 190, peek, 1);
      if (s.extract > 0.85) draw(1);
    }
  }
  function release(click: boolean) {
    if (!grip) return;
    const tap = click && !grip.moved;
    grip = undefined;
    if (auto) return;
    if (s.phase === "pinching") {
      s.phase = "sealed";
      s.tension = 0;
    } else if (s.phase === "tearing") sound.ripStop();
    else if (s.phase === "drawing") {
      draw(drawGoal(tap, s.extract));
      return;
    }
    if (tap) step();
  }
  function animateDraw() {
    const t = MathUtils.smoothstep(elapsed, 0, 0.6 * (goal === 1 ? 1 : 0.45));
    s.extract = MathUtils.lerp(from, goal, t);
    if (t === 1) {
      auto = false;
      s.phase = goal === 1 ? "out" : "open";
      if (goal === 1) sound.play("flip");
    }
  }
  function animate(dt: number, now: number, reduced: boolean, scale: number) {
    // 短縮設定を途中で変えても、それまでに進んだ時間は変えない。
    elapsed += dt * (reduced ? 5 : 1);
    if (auto && s.phase === "drawing") animateDraw();
    else if (auto) {
      const t = elapsed / 1.1;
      pull((28 * t) / 0.24, MathUtils.lerp(from, 1, MathUtils.smoothstep(t, 0.24, 1)), scale, now);
    } else if (s.phase === "open")
      s.extract = MathUtils.damp(s.extract, peek, reduced ? 60 : 10, dt);
  }
  function tick(dt: number, now: number, reduced: boolean, scale: number) {
    animate(dt, now, reduced, scale);
    Object.assign(s, breathe(s, reduced ? dt * 6 : dt));
    kick = reduced ? 0 : kick * Math.exp(-dt * 13);
    const visible =
      s.extract < 0.65 &&
      !(reduced && s.tear === 1) &&
      band.update(s, lift, lead, !!grip || auto, auto, dt);
    return { band, visible, recoil: kick * 0.036 * s.direction };
  }
  return { down, move, release, step, tick };
}

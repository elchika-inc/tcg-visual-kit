import * as T from "three";
import type { opening } from "../../application/real-pack/opening";
import { tilt } from "../../domain/real-case/motion";
import { angles } from "../../domain/real-flow/list";
import type { Flow } from "../../domain/real-flow/motion";

export function controls(
  canvas: HTMLCanvasElement,
  action: ReturnType<typeof opening>,
  scale: () => number,
  current: () => Flow["phase"],
  step: (point?: T.Vector2, code?: string) => void,
  hover: (point?: T.Vector2) => void,
  focusWidth: () => number,
) {
  const events = new AbortController();
  const listener = { signal: events.signal };
  const point = new T.Vector2(),
    target = new T.Vector2();
  let hovering = false;
  let grip: { id: number; x: number; y: number; phase: Flow["phase"]; moved: boolean } | undefined;
  function locate(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    point.set(
      (2 * (e.clientX - rect.left)) / rect.width - 1,
      1 - (2 * (e.clientY - rect.top)) / rect.height,
    );
    hovering = Math.max(Math.abs(point.x), Math.abs(point.y)) <= 1;
    return {
      x: (point.x * rect.width) / (2 * scale()),
      y: (point.y * rect.height) / (2 * scale()),
    };
  }
  function bag(phase: Flow["phase"]) {
    return ["sealed", "pinching", "tearing", "open", "drawing"].includes(phase);
  }
  function drag(e: PointerEvent) {
    if (!grip) return;
    const dx = e.clientX - grip.x,
      dy = e.clientY - grip.y;
    if (Math.hypot(dx, dy) > 5) grip.moved = true;
    if (grip.phase === "focus" && grip.moved)
      target.copy(angles(dx / focusWidth(), dy / focusWidth()));
    if (grip.phase === "cased") target.copy(tilt(dy / 155, dx / 155));
  }
  function reset() {
    if (grip && bag(grip.phase)) action.release(false);
    grip = undefined;
    target.set(0, 0);
    hovering = false;
  }
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (!e.isPrimary || e.button !== 0 || grip) return;
      const phase = current();

      grip = { id: e.pointerId, x: e.clientX, y: e.clientY, phase, moved: false };
      canvas.setPointerCapture(e.pointerId);
      const pos = locate(e);
      if (bag(phase)) action.down(pos);
    },
    listener,
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (!e.isPrimary) return;
      const pos = locate(e);
      if (!grip) {
        if (current() === "listed") hover(point);
        if (current() === "cased") target.set(-point.y * 0.12, point.x * 0.18);
        return;
      }
      if (grip.id !== e.pointerId) return;
      if (bag(grip.phase)) return action.move(pos, scale(), performance.now());
      drag(e);
    },
    listener,
  );
  canvas.addEventListener(
    "pointerleave",
    (e) => {
      hovering = false;
      if (!grip && e.pointerType !== "touch" && current() === "listed") hover();
      if (!grip) target.set(0, 0);
    },
    listener,
  );
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const)
    canvas.addEventListener(
      type,
      (e) => {
        if (grip?.id !== e.pointerId) return;
        const { phase, moved } = grip;
        grip = undefined;
        target.set(0, 0);
        const up = e.type === "pointerup";
        if (bag(phase)) action.release(up);
        else if (up && !moved && phase === current()) {
          if (phase === "listed") locate(e);
          step(point);
        }
      },
      listener,
    );
  canvas.addEventListener(
    "keydown",
    (e) => {
      const list = current() === "listed" || current() === "focus";
      if (
        !["Space", "Enter", "ArrowRight"].includes(e.code) &&
        !(list && ["ArrowLeft", "Escape"].includes(e.code))
      )
        return;
      e.preventDefault();
      if (e.repeat || grip) return;
      if (bag(current())) action.step();
      else step(undefined, e.code);
    },
    listener,
  );
  canvas.addEventListener("blur", reset, listener);
  window.addEventListener("blur", reset, listener);
  return {
    target,
    dragging: () => grip?.phase === "focus" && grip.moved,
    dispose: () => events.abort(),
    lean(rotation: T.Euler, now: number, dt: number, reduced: boolean, weight = 1) {
      const x = hovering ? -point.y * 0.16 : reduced ? 0 : 0.025 * Math.sin(now * 0.001);
      const y = hovering ? point.x * 0.24 : reduced ? 0 : 0.045 * Math.sin(now * 0.0008);
      rotation.x = T.MathUtils.damp(rotation.x, x * weight, 10, dt);
      rotation.y = T.MathUtils.damp(rotation.y, y * weight, 10, dt);
    },
  };
}

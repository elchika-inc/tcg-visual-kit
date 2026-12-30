export type Tier = 0 | 1 | 2 | 3 | 4;
export const strength = [0, 0, 0.4, 1.25, 1.6] as const;
export const duration = [0, 0, 0.5, 1.05, 1.4] as const;
export const ratio = 88 / 63;
export const time = (t: number) => (Number.isFinite(t) ? Math.max(0, t) : 0);
export const clamp = (t: number) => Math.min(1, time(t));
export const follow = (t: number, k: number) => 1 - Math.exp(-k * time(t));
export function charge(level: Tier, progress: number) {
  const h = clamp(progress),
    s = strength[level],
    q = h * h;
  return {
    dark: Math.min(1, h * 1.6) * (s < 1 ? 0.92 : 1),
    edge: s ? 0.25 + q * (0.8 + level * 0.45) : 0,
    halo: q * 0.35,
    rays: q * h * 1.1 * s,
    spread: q * 0.35,
    tremor: q * (0.012 + level * 0.006),
    zoom: -0.05 * h,
    scale: 1 + 0.05 * q,
    shake: 0,
    flash: 0,
    white: 0,
    ring: 0,
    second: 0,
  };
}
export function hit(level: Tier, elapsed: number) {
  const t = time(elapsed),
    s = strength[level],
    p = clamp(t / 1.9),
    end = charge(level, 1);
  const ring = (age: number) => 1 - clamp(age / 0.75);
  return {
    ...charge(level, 0),
    edge: end.edge * (1 - p),
    dark: s ? end.dark * (1 - (s < 1 ? 0.36 : 0) * p) : 0,
    halo: s ? 0.35 - 0.3 * p : 0,
    rays: (1.1 - 0.15 * p) * s,
    spread: s ? 0.35 + 0.65 * clamp(t / 0.9) : 0,
    flash: 1.5 * s * (1 - clamp(t / 0.8)),
    white: s ? 0.85 * (1 - clamp(t / 0.55)) : 0,
    shake: s ? Math.max(0.3, s * 0.75) * Math.exp(-8 * t) : 0,
    zoom: level ? (0.05 + level * 0.028) * Math.exp(-7 * t) : 0,
    scale: level ? 1 + (0.04 + level * 0.035) * (1 - clamp(t / 0.45)) : 1,
    ring: level ? ring(t) : 0,
    second: s >= 1.2 && t >= 0.32 ? ring(t - 0.32) : 0,
  };
}
export function lights(level: Tier, elapsed: number, reduced: boolean, fade = 1) {
  const t = time(elapsed),
    d = duration[level];
  const f = t < d ? charge(level, t / d) : hit(level, t - d);
  const gain = (reduced ? 0.35 : 1) * clamp(fade);
  for (const key of ["edge", "halo", "rays", "flash", "white", "shake", "tremor"] as const)
    f[key] *= gain;
  return { ...f, zoom: f.zoom * clamp(fade), dark: f.dark * clamp(fade), gain };
}
export function burst(level: Tier, reduced: boolean, middle = false) {
  const n = middle ? (level === 4 ? 220 : 50) : ([0, 26, 90, 340, 560] as const)[level];
  const k = reduced ? 0.4 : 1;
  return { first: Math.round(n * k), second: !middle && strength[level] >= 1.2 ? 120 * k : 0 };
}
export function random(i: number) {
  const x = Math.sin(i * 71.73 + 13.2) * 43758.545;
  return x - Math.floor(x);
}
export function spark(i: number, elapsed: number, level: Tier) {
  const t = time(elapsed),
    angle = random(i) * Math.PI * 2,
    x = Math.cos(angle),
    y = Math.sin(angle);
  const r = 0.5 / Math.max(Math.abs(x), Math.abs(y) / ratio);
  const speed = 1.2 + 5.5 * random(i + 700) + level * 0.13;
  const distance = (speed * follow(t, 2.1)) / 2.1;
  const life = 0.7 + 0.8 * random(i + 1400) + level * 0.05;
  return {
    x: x * (r + distance),
    y: y * (r + distance) + 0.54 * t - 1.85 * t * t,
    z: (random(i + 2100) - 0.5) * distance,
    speed: speed * Math.exp(-2.1 * t),
    alpha: 1 - clamp(t / life),
  };
}
export function toss(t: number, half: number, dir: number) {
  const p = follow(t, 6.5);
  return {
    x: dir * (time(half) + 1.5) * p,
    y: -0.24 * p,
    z: 0.42 * p,
    roll: -dir * 0.45 * p,
    yaw: dir * 0.5 * p,
    bend: dir * Math.min(0.5, (1 - p) * 1.8),
  };
}
export function stack(i: number) {
  const side = i % 2 ? 1 : -1;
  return { x: side * i * 0.009, y: -i * 0.018, z: -i * 0.012, roll: side * i * 0.008 };
}
export function grid(w: number, h: number, count: number) {
  let columns = 1,
    scale = 0;
  for (let c = 1; c <= Math.min(count, 6); c++) {
    const rows = Math.ceil(count / c);
    const size = Math.min(
      (time(w) * 0.94) / (c * 1.09 - 0.09),
      (time(h) * 0.94) / (ratio * (rows * 1.09 - 0.09)),
    );
    if (size > scale) {
      scale = size;
      columns = c;
    }
  }
  scale = Math.min(1, scale);
  const rows = Math.ceil(count / columns);
  const cells = Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / columns),
      n = Math.min(columns, count - row * columns);
    return {
      x: ((i % columns) - (n - 1) / 2) * scale * 1.09,
      y: ((rows - 1) / 2 - row) * scale * ratio * 1.09,
    };
  });
  return { columns, rows, cells, scale };
}
export function spin(angle: number, velocity: number, elapsed: number) {
  const t = time(elapsed),
    stop = Math.round(angle / Math.PI) * Math.PI;
  return stop + (angle - stop + velocity * t) * Math.exp(-3 * t);
}
export type Phase =
  | "pack"
  | "opening"
  | "pull"
  | "cards"
  | "throw"
  | "last"
  | "charge"
  | "shown"
  | "result"
  | "focus";
export type State = { phase: Phase; index: number; left: number };
export const initial: State = { phase: "pack", index: 0, left: 24 };
export function advance(
  state: State,
  level: Tier,
  event: "open" | "next" | "done" | "all" | "reset",
): State {
  const { phase, left } = state;
  if (event === "reset") return { ...initial, left };
  if (event === "all") return { ...state, phase: "result" };
  if (event === "open" && phase === "pack" && left > 0)
    return { ...state, phase: "opening", left: left - 1 };
  if (event === "next" && phase === "cards") return { ...state, phase: "throw" };
  if (event !== "done") return state;
  return complete(state, level);
}
function complete(state: State, level: Tier): State {
  const { phase, index } = state;
  if (phase === "opening") return { ...state, phase: "cards" };
  if (phase === "throw")
    return { ...state, index: index + 1, phase: index === 4 ? "last" : "cards" };
  if (phase === "last" && duration[level]) return { ...state, phase: "charge" };
  if (phase === "last" || phase === "charge") return { ...state, phase: "shown" };
  return state;
}

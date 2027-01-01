import { MathUtils } from "three";

export const height = 1.62;
export const cut = 0.885;
export const columns = 42;
export const minimum = 0.001;
export type State = {
  air: number;
  u: number;
  v: number;
  press: number;
  tension?: number;
  direction?: number;
  tear?: number;
  gape?: number;
  extract?: number;
};

export function ripple(u: number) {
  if (u === 0 || u === 1) return 0;
  const t = Math.PI * u;
  return 0.002 * Math.sin(t) * (Math.sin(13 * t) + Math.sin(23 * t) + Math.sin(32 * t));
}

function edgeOffset(v: number, u: number, tooth: number) {
  if (v === 0) return tooth;
  if (v === 1) return -tooth;
  return v === cut ? ripple(u) : 0;
}
export function vertex(column: number, row: number, band: boolean, side: 1 | -1, state: State) {
  const u = column / columns;
  const v = band ? cut + ((1 - cut) * row) / 8 : cut * (row / 44);
  const tooth = (column % 2) * 0.013;
  const offset = edgeOffset(v, u, tooth);
  const p = { u, v, x: u - 0.5, y: height * (v - 0.5 + offset), z: side * depth(u, v, state) };
  if (state.tension && !state.tear) {
    const x = fromStart(u, state),
      y = (v - cut) * height;
    const d = Math.hypot(x, y);
    // 切り取り線で帯と本体をつなぎ、帯に近いほどつまみを局所化する。
    const pull =
      state.tension * Math.exp(-2.6 * d - 2.6 * x * MathUtils.smoothstep(v, cut - 0.08, cut));
    p.x += (state.direction ?? 1) * 0.045 * pull;
    p.y += 0.024 * pull;
    p.z +=
      0.038 * pull +
      Math.sin(16 * Math.atan2(y, x) + 6.5 * d) * 0.044 * state.tension * Math.exp(-1.45 * d);
  }
  if (!band && state.gape) {
    const lip = opening(u, v, state) * MathUtils.smoothstep(v, cut * 0.84, cut);
    p.y += side === 1 ? -0.082 * lip : 0.052 * lip;
    if (side === 1) p.z += 0.055 * lip;
  }
  return p;
}

function fromStart(u: number, state: State) {
  return state.direction === -1 ? 1 - u : u;
}

function opening(u: number, v: number, state: State) {
  if (!state.gape || u === 0 || u === 1 || v > cut) return 0;
  const torn =
    state.tear === 1 ? 1 : MathUtils.smoothstep((state.tear ?? 0) - fromStart(u, state), 0, 0.08);
  return (
    state.gape * torn * Math.sin(Math.PI * u) ** 0.48 * MathUtils.smoothstep(v, cut * 0.56, cut)
  );
}

export function depth(u: number, v: number, state: State) {
  const base = sealedDepth(u, v, state);
  if (!state.gape) return base;
  const e = state.extract ?? 0;
  const bulge =
    Math.sin(Math.PI * e) *
    MathUtils.smoothstep(e, 0.1, 0.2) *
    (1 - MathUtils.smoothstep(e, 0.75, 0.85));
  return base + opening(u, v, state) * (0.13 + 0.032 * bulge);
}

function sealedDepth(u: number, v: number, state: State) {
  const edge = Math.min(u, 1 - u);
  const rise = MathUtils.smoothstep(v, 0.07, 0.11) * MathUtils.smoothstep(cut - v, 0.015, 0.065);
  if (!rise || edge === 0) return minimum;
  const air = 0.07 * state.air * Math.sin(Math.PI * u) ** 0.38;
  const cards = 0.035 * MathUtils.smoothstep(edge, 0.04, 0.09);
  const fin = 0.004 * Math.sin(Math.PI * Math.min(1, edge / 0.05));
  const r2 = (u - state.u) ** 2 + ((v - state.v) * height) ** 2;
  const dent = state.press * (0.125 * Math.exp(-r2 / 0.009) - 0.017 * Math.exp(-r2 / 0.045));
  return minimum + rise * Math.max(0, air + cards + fin - dent);
}

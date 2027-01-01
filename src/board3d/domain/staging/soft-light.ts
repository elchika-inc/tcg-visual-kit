// 幅方向は中央が 0、両端が ±1。長さ方向は根元が 0、先が 1。
function unit(t: number) {
  return Number.isFinite(t) ? Math.max(0, Math.min(1, t)) : 0;
}

export function hill(x: number) {
  const d = unit(1 - Math.abs(x));
  return d * d * (3 - 2 * d);
}

export function stripe(x: number) {
  return (hill(5 * x) + 0.35 * hill(x)) / 1.35;
}

export function spot(x: number, y: number) {
  return stripe(Math.hypot(x, y));
}

export function column(x: number, height: number) {
  const y = unit(height);
  return stripe(x) * hill(y) * (0.65 + 0.35 * unit(y * 5));
}

export const arrowLight = (t: number) => unit(t) ** 1.5;
// 胴があるときは接続面だけ胴と同じ幅にし、はみ出す光を根元で消す。
export function arrowHead(u: number, y: number, joined: boolean) {
  const blend = hill(unit(u * 5));
  const base = joined ? stripe(y * 1.6) : 0;
  const tip = hill(u) * stripe(y / (1 - 0.95 * u));
  return blend * base + (1 - blend) * tip;
}

// 飛び始めるまでは隣り合う二片が同じ辺を描く。重なっても合計 0.6 まで。
export function fragmentLight(age: number) {
  return 0.3 * unit(1 - age / 0.3);
}

export const tailLength = 0.35;
export const trail = (distance: number) => unit(1 - distance / tailLength);

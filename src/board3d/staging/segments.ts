type Ease = (t: number) => number;
type Segment = [ms: number, to: number, ease?: Ease];

export function track(start: number, ...segments: Segment[]) {
  return (ms: number) => {
    if (!(ms >= 0)) return start;
    let value = start;
    for (const [duration, to, ease] of segments) {
      if (ms < duration) {
        const t = ms / duration;
        return value + (to - value) * (ease ? ease(t) : t);
      }
      ms -= duration;
      value = to;
    }
    return value;
  };
}

function cubic(t: number, a: number, b: number) {
  const u = 1 - t;
  return 3 * u * t * (u * a + t * b) + t ** 3;
}

// x は単調なので、二分探索で同じ点の y を求められる。
function bezier(x1: number, y1: number, x2: number, y2: number): Ease {
  return (x) => {
    if (!(x > 0)) return 0;
    if (x >= 1) return 1;
    let low = 0;
    let high = 1;
    for (let i = 0; i < 32; i++) {
      const mid = (low + high) / 2;
      if (cubic(mid, x1, x2) < x) low = mid;
      else high = mid;
    }
    return cubic((low + high) / 2, y1, y2);
  };
}

export const easing = {
  fly: bezier(0.45, 0.05, 0.2, 1),
  stop: bezier(0.22, 1, 0.36, 1),
  drop: bezier(0.3, 1.35, 0.55, 1),
  elastic: (t: number) => (t === 1 ? 1 : 1 - 2 ** (-10 * t) * Math.cos((2 * Math.PI * t) / 0.85)),
  sineOut: (t: number) => Math.sin((Math.PI * t) / 2),
  sineIn: (t: number) => (t === 1 ? 1 : 1 - Math.cos((Math.PI * t) / 2)),
  sineInOut: (t: number) => (1 - Math.cos(Math.PI * t)) / 2,
  quadOut: (t: number) => 1 - (1 - t) ** 2,
  quadIn: (t: number) => t ** 2,
  cubicOut: (t: number) => 1 - (1 - t) ** 3,
};

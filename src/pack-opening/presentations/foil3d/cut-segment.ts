export const PACK_WIDTH = 1.18;
export const PACK_HEIGHT = 1.94;
export const MIN_STROKE = PACK_WIDTH * 0.15;

export type Point = { x: number; y: number };
type Plane = { normal: Point; offset: number };
export type Cut = Plane & { width: number; direction: Point };

const edges: Plane[] = [
  { normal: { x: 1, y: 0 }, offset: PACK_WIDTH / 2 },
  { normal: { x: -1, y: 0 }, offset: PACK_WIDTH / 2 },
  { normal: { x: 0, y: 1 }, offset: PACK_HEIGHT / 2 },
  { normal: { x: 0, y: -1 }, offset: PACK_HEIGHT / 2 },
];

function dot(a: Point, b: Point) {
  return a.x * b.x + a.y * b.y;
}

// 袋の中心を原点とし、中心を含む半平面を残す。カード幅は 1。
export function cutSegment(start: Point, end: Point, previous: readonly Cut[] = []) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy);
  if (length < MIN_STROKE) return null;
  const direction = { x: dx / length, y: dy / length };
  const normal = { x: -direction.y, y: direction.x };
  const offset = dot(normal, start);
  if (offset < 0) {
    normal.x *= -1;
    normal.y *= -1;
  }

  // 始点から直線に沿った距離の区間を、外周と過去の切り口で絞る。
  let lo = -Infinity;
  let hi = Infinity;
  for (const edge of [...edges, ...previous]) {
    const distance = edge.offset - dot(edge.normal, start);
    const slope = dot(edge.normal, direction);
    if (Math.abs(slope) < 1e-9) {
      if (distance <= 1e-9) return null;
    } else if (slope > 0) hi = Math.min(hi, distance / slope);
    else lo = Math.max(lo, distance / slope);
  }
  if (Math.min(hi, length) <= Math.max(lo, 0)) return null;
  return {
    origin: { x: start.x + lo * direction.x, y: start.y + lo * direction.y },
    cut: { normal, offset: Math.abs(offset), width: hi - lo, direction },
  };
}

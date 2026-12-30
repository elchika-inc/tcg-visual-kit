import { type Cut, cutSegment, type Point } from "./cut-segment";

export { type Cut, MIN_STROKE, PACK_HEIGHT, PACK_WIDTH, type Point } from "./cut-segment";

export function cutPack(start: Point, end: Point, previous: readonly Cut[] = []): Cut | null {
  return cutSegment(start, end, previous)?.cut ?? null;
}

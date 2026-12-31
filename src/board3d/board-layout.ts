import {
  type BoardDef,
  type BoardSource,
  defaultBoard,
  type Seat,
  tableSize,
  validateBoard,
  zonesOf,
} from "./board-def";
export const cardHeight = 88 / 63;
export const fieldCount = 5;
export const slotHeight = 1.76;

function side(def: BoardDef, seat: Seat) {
  const zones = zonesOf(def, seat).map(({ kind, label, x, z, width, height, labelAt }) => ({
    kind,
    label,
    x,
    z,
    space: "table" as const,
    width: width ?? def.slotWidth,
    height: height ?? def.slotHeight,
    labelAt: labelAt ?? (kind === "slot" ? ("toward-center" as const) : ("beside" as const)),
  }));
  const deck = zones.find((s) => s.kind === "stack");
  const discard = zones.find((s) => s.kind === "pile");
  if (!deck || !discard) throw new Error("束がありません");
  return { field: zones.filter((s) => s.kind === "slot"), deck, discard };
}

export function boardLayout(
  aspect: number,
  source: BoardSource = defaultBoard,
  previous?: BoardDef,
) {
  const def = typeof source === "function" ? source(aspect) : source;
  validateBoard(def, previous);
  return {
    ...tableSize(def),
    centerZ: def.centerZ,
    slotWidth: def.slotWidth,
    slotHeight: def.slotHeight,
    ...side(def, "self"),
    opponent: side(def, "opponent"),
  };
}
export type Layout = ReturnType<typeof boardLayout>;

export function tablePose(zone: Layout["deck"], sideways = false) {
  const { space, label, x, z } = zone;
  return { space, label, x, z, y: 0.065, rotation: sideways ? -Math.PI / 2 : 0 };
}

// 扇の端のカードが回転した後の横幅も含めて、必要な距離を逆算する。
export function handPoses(count: number, aspect: number, fov: number) {
  const spread = Math.min(0.71, 3.4 / Math.max(count - 1, 1));
  const angle = 0.21;
  const width = (count - 1) * spread + 1 + cardHeight * Math.sin(angle);
  const height = Math.max(7.4, width / (aspect * 0.91));
  const distance = height / (2 * Math.tan((fov * Math.PI) / 360));
  return Array.from({ length: count }, (_, i) => {
    const t = count === 1 ? 0 : (2 * i) / (count - 1) - 1;
    return {
      space: "camera" as const,
      x: (t * spread * (count - 1)) / 2,
      y: -height / 2 + 0.77 - 0.19 * t * t,
      z: -distance + i * 0.04,
      rotation: -t * angle,
    };
  });
}

// 傾きで角が手前に出ても、幅と高さの両方を確保する。
export const inspectTilt = 0.16;
export function inspectDistance(aspect: number, fov: number) {
  const tan = Math.tan((fov * Math.PI) / 360);
  const margin = ((1 + cardHeight) * Math.sin(inspectTilt)) / 2 + 0.03;
  return Math.max(0.6 / aspect, cardHeight / 1.45) / tan + margin;
}

function fanZ(layout: Layout) {
  return layout.centerZ - layout.depth / 2 - 0.15;
}
export function opponentHand(count: number, layout = boardLayout(1)) {
  const spread = Math.min(0.5, 2.6 / Math.max(count - 1, 1));
  return Array.from({ length: count }, (_, i) => {
    const t = count === 1 ? 0 : (2 * i) / (count - 1) - 1;
    return {
      space: "table" as const,
      label: "手札",
      x: (i - (count - 1) / 2) * spread,
      y: 0.09 + i * 0.036,
      z: fanZ(layout) + 0.16 * t * t,
      rotation: -t * 0.2,
    };
  });
}

export const viewTargetZ = -1.5;
// 各端を視線方向と画面の縦方向へ分解し、投影後に余白が残る距離を求める。
export function viewDistance(layout: Layout, aspect: number, fov: number, phi: number) {
  const tan = Math.tan((fov * Math.PI) / 360);
  const near = layout.centerZ + layout.depth / 2 - viewTargetZ;
  const far = fanZ(layout) - 0.85 - viewTargetZ;
  const width = (layout.width / 2 + 0.1) / (tan * aspect);
  const height = (z: number) =>
    (Math.abs(z) * Math.cos(phi)) / (tan * (aspect < 1 ? 0.8 : 0.94)) + z * Math.sin(phi);
  return Math.max(width + near * Math.sin(phi), height(near), height(far));
}

export const cardHeight = 88 / 63;
export const fieldCount = 5;
export const slotHeight = 1.76;

function slot(label: string, x: number, z: number) {
  return { label, space: "table" as const, x, z };
}
export function boardLayout(aspect: number) {
  const narrow = aspect < 1;
  const gap = narrow ? 1.42 : 1.62;
  return {
    width: narrow ? 7.25 : 9,
    depth: 10,
    centerZ: -2.5,
    opponent: {
      field: Array.from({ length: fieldCount }, (_, i) => slot("場", (i - 2) * gap, -4.16)),
      deck: slot("山札", -2 * gap, -6.26),
      discard: slot("捨て札", 2 * gap, -6.26),
    },
    slotWidth: narrow ? 1.12 : 1.48,
    slotHeight,
    field: Array.from({ length: fieldCount }, (_, i) => slot("場", (i - 2) * gap, -0.84)),
    deck: slot("山札", 2 * gap, 1.26),
    discard: slot("捨て札", -2 * gap, 1.26),
  };
}
export type Layout = ReturnType<typeof boardLayout>;

export function tablePose(zone: Layout["deck"], sideways = false) {
  return { ...zone, y: 0.065, rotation: sideways ? -Math.PI / 2 : 0 };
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

const fanZ = -7.65;
export function opponentHand(count: number) {
  const spread = Math.min(0.5, 2.6 / Math.max(count - 1, 1));
  return Array.from({ length: count }, (_, i) => {
    const t = count === 1 ? 0 : (2 * i) / (count - 1) - 1;
    return {
      space: "table" as const,
      label: "手札",
      x: (i - (count - 1) / 2) * spread,
      y: 0.09 + i * 0.036,
      z: fanZ + 0.16 * t * t,
      rotation: -t * 0.2,
    };
  });
}

export const viewTargetZ = -1.5;
// 各端を視線方向と画面の縦方向へ分解し、投影後に余白が残る距離を求める。
export function viewDistance(layout: Layout, aspect: number, fov: number, phi: number) {
  const tan = Math.tan((fov * Math.PI) / 360);
  const near = layout.centerZ + layout.depth / 2 - viewTargetZ;
  const far = fanZ - 0.85 - viewTargetZ;
  const width = (layout.width / 2 + 0.1) / (tan * aspect);
  const height = (z: number) =>
    (Math.abs(z) * Math.cos(phi)) / (tan * (aspect < 1 ? 0.8 : 0.94)) + z * Math.sin(phi);
  return Math.max(width + near * Math.sin(phi), height(near), height(far));
}

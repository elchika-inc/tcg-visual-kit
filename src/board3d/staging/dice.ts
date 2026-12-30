export const rolls = [
  { faces: [3, 5], label: "先攻: 相手" },
  { faces: [6, 2], label: "先攻: あなた" },
  { faces: [1, 4], label: "先攻: 相手" },
  { faces: [5, 5], label: "もう一度" },
] as const;

type Roll = (typeof rolls)[number];
export const edge = 0.5;
const quarter = Math.PI / 2;
// BoxGeometry の面の順（+X, -X, +Y, -Y, +Z, -Z）。向かい合う目の和は 7。
export const faceOrder = [3, 4, 1, 6, 2, 5] as const;
const stop = {
  1: [0, 0],
  2: [-quarter, 0],
  3: [0, quarter],
  4: [0, -quarter],
  5: [quarter, 0],
  6: [Math.PI, 0],
} as const;

function pose(face: Roll["faces"][number], side: number, remaining: number) {
  const [x, z] = stop[face];
  // 止まる姿勢から手前へ逆算する。回転中の一番低い角を卓の少し上に保つ。
  const angle = remaining * 4 * Math.PI;
  const height = ((Math.abs(Math.cos(angle)) + Math.abs(Math.sin(angle))) * edge) / 2;
  return {
    x: side * (0.43 + 0.3 * remaining),
    y: height + 0.08,
    offset: 3.6 * remaining,
    pitch: x + angle,
    roll: z,
  };
}

export function diceAt(result: Roll, age: number, reduced: boolean) {
  if (!(age >= 0 && age < (reduced ? 1 : 2.5))) return;
  const remaining = reduced ? 0 : Math.max(0, 1 - age / 1.2) ** 2;
  return {
    poses: [pose(result.faces[0], -1, remaining), pose(result.faces[1], 1, remaining)] as const,
    label: remaining === 0 && age < 2.2 ? result.label : undefined,
    opacity: age <= 2.2 ? 1 : (2.5 - age) / 0.3,
  };
}

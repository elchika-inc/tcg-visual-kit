import { cutSegment, PACK_HEIGHT, PACK_WIDTH } from "../presentations/foil3d/cut-segment";

const y = PACK_HEIGHT * (0.5 - 0.12);
export const stripSegment = cutSegment({ x: -PACK_WIDTH / 2, y }, { x: PACK_WIDTH / 2, y });

export function stripPose(value: number, top: number) {
  const t = Number.isNaN(value) ? 0 : Math.min(1, Math.max(0, value));
  const lift = Math.min(1, t * 4);
  const flight = Math.max(0, (t - 0.25) / 0.75);
  return {
    angle: ((35 * Math.PI) / 180) * lift + 4 * Math.PI * flight,
    x: 1.35 * flight ** 2,
    // 縦長の画面でも、最後は帯の下端まで上辺を越える。
    y: top * flight ** 3,
    opacity: Math.min(1, (1 - t) * 4),
  };
}

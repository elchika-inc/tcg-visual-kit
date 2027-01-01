import { MAX_TILT, type Tilt } from "./tilt";

const periods = [12, 15, 20, 30];
function cycle(index: number) {
  return periods[index % periods.length] ?? 30;
}
const turn = 2 * Math.PI;

// カード幅を 1 とする。画面の半幅・半高はカードの中心と同じ奥行きで測る。
export function floaterPose(
  index: number,
  seconds: number,
  tilt: Tilt,
  halfWidth: number,
  halfHeight: number,
) {
  const phase = index * 0.381966;
  const period = cycle(index);
  const spin = cycle(index + 1);
  const angle = turn * (phase + (seconds % period) / period);
  const u = Math.cos(angle);
  const v = Math.sin(angle);
  // 四隅を丸めた長方形の軌道。楕円よりも対角線上でカードの中央から離れる。
  const scale = (u ** 4 + v ** 4) ** -0.25;
  const z = 0.18 * Math.sin(angle + index * 2);
  // 最も手前でも投影倍率は 1.06 未満。視差と物の外接円の分も空ける。
  const rx = Math.min(0.59, halfWidth / 1.06 - 0.06) - (index % 3) * 0.015;
  const ry = Math.min(0.77, halfHeight / 1.06 - 0.06) - (index % 3) * 0.02;
  const shift = (0.08 * z) / MAX_TILT;
  return {
    x: rx * u * scale + tilt.x * shift,
    y: ry * v * scale - tilt.y * shift,
    z,
    rotation: turn * (phase + (seconds % spin) / spin),
  };
}

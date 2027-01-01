import { MathUtils } from "three";
import { cut } from "./shape";

export const size = 512;
const wrap = (i: number) => (i + size) % size;

// 整数の基底を回して、タイルをまたぐ移動が常に格子の整数倍になるようにする。
const bases = [
  [7, 0],
  [10, 9],
  [3, 25],
  [-28, 39],
] as const;
export function foilNormals() {
  const field = new Float32Array(size * size);
  for (const [level, [a, b]] of bases.entries()) {
    const period = a * a + b * b;

    // 格子座標を元の両軸へ射影。縦横どちらに一周しても同じ値を引く。
    function sample(x: number, y: number) {
      const index = (n: number) => ((n % period) + period) % period;
      const hash =
        Math.sin(index(a * x + b * y) * 12.9898 + index(a * y - b * x) * 78.233) * 43758.5453;
      return hash - Math.floor(hash);
    }
    for (let i = 0; i < field.length; i++) {
      const u = (i % size) / size,
        v = Math.floor(i / size) / size;
      const x = a * u - b * v,
        y = b * u + a * v;
      const j = Math.floor(x),
        k = Math.floor(y);
      const t = MathUtils.smoothstep(x - j, 0, 1);
      const line = (r: number) => MathUtils.lerp(sample(j, r), sample(j + 1, r), t);
      const n = MathUtils.lerp(line(k), line(k + 1), MathUtils.smoothstep(y - k, 0, 1));
      field[i] = (field[i] ?? 0) + (1 - Math.abs(2 * n - 1)) ** 2 / 2 ** level;
    }
  }
  const get = (x: number, y: number) => field[wrap(y) * size + wrap(x)] ?? 0;
  return pixels(size, size, (x, y) => [
    6 * (get(x - 1, y) - get(x + 1, y)),
    6 * (get(x, y + 1) - get(x, y - 1)),
  ]);
}

export function outsideNormals(width: number, h: number) {
  return pixels(width, h, (x, y) => {
    const u = x / width,
      v = 1 - y / h;
    if (v >= cut || v <= 0.07) return [0, 0.75 * Math.sin(400 * Math.PI * v)];
    return [
      0.048 * Math.sin(27 * u + Math.sin(17 * v)),
      0.035 * Math.sin(34 * v + Math.sin(21 * u)),
    ];
  });
}

function pixels(w: number, h: number, slope: (x: number, y: number) => [number, number]) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const [x, y] = slope(i % w, Math.floor(i / w));
    const scale = 127 / Math.sqrt(1 + x * x + y * y);
    data[4 * i] = 128 + x * scale;
    data[4 * i + 1] = 128 + y * scale;
    data[4 * i + 2] = 128 + scale;
    data[4 * i + 3] = 255;
  }
  return data;
}

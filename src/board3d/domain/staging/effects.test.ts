import { expect, test } from "bun:test";
import { PerspectiveCamera, Vector3 } from "three";
import {
  canFlash,
  flashAt,
  flashOpacity,
  flybyAt,
  lengths,
  particleAt,
  particleCount,
  parts,
  plateOpacity,
  progress,
  ringAt,
} from "./effects";

test("なしを選ぶ → どの時刻にも描く物がない", () => {
  expect(parts("なし")).toEqual([]);
});
test("全部を選ぶ → 各部が単独と同じ長さで消える", () => {
  expect(parts("全部")).toEqual(["輪", "粒", "光"]);
  for (const part of parts("全部")) {
    expect(parts(part)).toEqual([part]);
    expect(progress(part, 0)).toBe(0);
    expect(progress(part, lengths[part] / 2)).toBe(0.5);
    expect(progress(part, lengths[part])).toBeUndefined();
  }
});
for (const [part, sample] of [
  ["輪", ringAt],
  ["粒", (s: number) => particleAt(0, s)],
  ["光", (s: number) => ({ opacity: flashAt(s) })],
] as const) {
  test(`${part}の開始前・終了以降 → 見えず、途中は見える`, () => {
    for (const t of [-1, lengths[part], Number.MAX_VALUE]) expect(sample(t).opacity).toBe(0);
    expect(sample(lengths[part] / 2).opacity).toBeGreaterThan(0);
  });
  test(`${part}に同じ時刻を渡す → 有限で同じ値になる`, () => {
    for (const t of [0, 0.1, Number.MAX_VALUE]) {
      expect(sample(t)).toEqual(sample(t));
      expect(Object.values(sample(t)).every(Number.isFinite)).toBe(true);
    }
  });
}
test("輪が広がる → 半径が減らず薄くなる", () => {
  let last = ringAt(0);
  for (let i = 1; i <= 350; i++) {
    const ring = ringAt(i / 1000);
    expect(ring.radius).toBeGreaterThanOrEqual(last.radius);
    expect(ring.opacity).toBeLessThan(last.opacity);
    last = ring;
  }
});
test("粒を番号と時刻で指定 → 全粒が卓以上の同じ位置に出る", () => {
  for (let i = 0; i < particleCount; i++) {
    for (const t of [-1, 0, 0.125, 0.25, 0.375, 0.5, Number.MAX_VALUE]) {
      const p = particleAt(i, t);
      expect(p).toEqual(particleAt(i, t));
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(Object.values(p).every(Number.isFinite)).toBe(true);
    }
  }
});
test("光が重なる → 明るい方を使い、上限は0.25", () => {
  expect(flashOpacity([])).toBe(0);
  for (let i = 0; i <= 250; i++) {
    const t = i / 1000;
    expect(flashOpacity([t, t / 2])).toBe(Math.max(flashAt(t), flashAt(t / 2)));
    expect(flashAt(t)).toBeLessThanOrEqual(0.25);
  }
});
test("直前の光から0.34秒未満 → 次の光を出さない", () => {
  expect(canFlash(0, undefined, 0, 0)).toBe(true);
  expect(canFlash(1.339, 1, 0, 1)).toBe(false);
  expect(canFlash(1.34, 1, 0, 1)).toBe(true);
});

test("着地をまたぐコマで光の残りが0.2秒未満 → 光を出さない", () => {
  expect(canFlash(1, undefined, 0.05, 0)).toBe(true);
  expect(canFlash(1, undefined, 0.18, 0)).toBe(false);
});
test("開始間隔が十分でも直近の山と予定の山が合計3つ → 次の光を出さない", () => {
  expect(canFlash(1.05, 0.7, 0, 2)).toBe(true);
  expect(canFlash(1.05, 0.7, 0, 3)).toBe(false);
});

test("光の板 → 0.1秒まで濃くなり、その後は薄くなって0.35秒で消える", () => {
  for (const t of [Number.NaN, -1, 0, 0.35, 1]) expect(plateOpacity(t)).toBe(0);
  for (let i = 1; i < 35; i++) {
    const opacity = plateOpacity(i / 100);
    expect(opacity).toBe(plateOpacity(i / 100));
    expect(opacity).toBeCloseTo(i <= 10 ? i / 10 : (35 - i) / 25, 10);
  }
});

test("飛来の開始前・終了以降・不正な入力 → 位置を返さない", () => {
  const camera = new PerspectiveCamera(40, 1);
  camera.position.set(0, 12, 10);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  for (const time of [-1, Number.NaN, 0.45, 1]) {
    expect(flybyAt(new Vector3(), camera, time)).toBeUndefined();
  }
  expect(flybyAt(new Vector3(Number.NaN, 0, 0), camera, 0)).toBeUndefined();
  for (const aspect of [0, -1, Number.NaN]) {
    camera.aspect = aspect;
    expect(flybyAt(new Vector3(), camera, 0)).toBeUndefined();
  }
});

test("飛来を異なる画角・視点で投影 → 左上の外から対象の真上を通り右下の外へ進む", () => {
  const point = new Vector3(-1, 0, -2);
  for (const [aspect, y, z] of [
    [0.9, 18, 0.01],
    [1.3, 12, 10],
    [2, 4, 12],
  ] as const) {
    const camera = new PerspectiveCamera(40, aspect);
    camera.position.set(0, y, z);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const sample = (time: number) => {
      const result = flybyAt(point, camera, time);
      if (!result) throw new Error("飛来の位置がない");
      expect(flybyAt(point, camera, time)).toEqual(result);
      expect(result.position.y).toBeCloseTo(0.3 + 0.9 * Math.max(0, 1 - time / 0.225), 8);
      return result.position;
    };
    expect(sample(0.225).distanceTo(new Vector3(-1, 0.3, -2))).toBeLessThan(1e-8);
    let last = sample(0).project(camera);
    expect(last.x).toBeLessThan(-1);
    for (let i = 1; i < 90; i++) {
      const next = sample(i * 0.005).project(camera);
      expect(next.x).toBeGreaterThan(last.x);
      expect(next.y).toBeLessThan(last.y);
      last = next;
    }
    expect(last.x).toBeGreaterThan(1);
  }
});

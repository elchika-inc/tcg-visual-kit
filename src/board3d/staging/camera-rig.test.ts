import { expect, test } from "bun:test";
import { PerspectiveCamera, Vector3 } from "three";
import { boardLayout } from "../board-layout";
import {
  cameraModes,
  cameraRig,
  cameraStrengths,
  cameraTiming,
  impactAt,
  offset,
} from "./camera-rig";

const zero = { zoom: 0, pan: 0, roll: 0, shake: 0 };
test("真上から手前のカードへ寄る → 画面の上下が反転しない", () => {
  const camera = new PerspectiveCamera();
  const target = new Vector3(0, 0, -1.5);
  camera.position.set(0, 17, -1.4983);
  camera.lookAt(target);
  const rotation = camera.quaternion.clone();
  cameraRig(camera, target).apply("寄る", 0.5, 0.65, new Vector3(0, 0, 1), boardLayout(1));
  expect(camera.position.y).toBeLessThan(17);
  expect(camera.quaternion.equals(rotation)).toBe(true);
});
test("全型を1001時点で評価 → 有限で上限内、両端となしは常にゼロ", () => {
  for (const mode of cameraModes)
    for (let i = 0; i <= 1000; i++) {
      const v = offset(mode, i / 1000, 0.625);
      if (!i || i === 1000 || mode === "なし") expect(v).toEqual(zero);
      expect(
        Math.abs(v.shake) <= 0.003 &&
          v.zoom >= 0 &&
          v.zoom <= 0.01 &&
          v.pan >= 0 &&
          v.pan <= 0.006 &&
          Math.abs(v.roll) <= Math.PI / 360,
      ).toBe(true);
    }
});
test("命中から揺らす → 同時刻で同じ値、命中前と最後はゼロ", () => {
  const sample = (t: number) => offset("寄って揺れる", t, 0.5).shake;
  expect(sample(0.49)).toBe(0);
  expect(sample(0.5)).toBe(0.003);
  expect(sample(0.625)).toBeLessThan(0);
  expect(sample(0.62)).toBe(sample(0.62));
  expect(sample(1)).toBe(0);
});
test("斜めの視点でずれを足して引く → 位置と向きが完全に一致", () => {
  const camera = new PerspectiveCamera();
  camera.position.set(2, 12, 15);
  const target = new Vector3(0, 0, -1.5);
  camera.lookAt(target);
  const rig = cameraRig(camera, target);
  const p = camera.position.clone(),
    q = camera.quaternion.clone();
  for (const strength of cameraStrengths)
    for (const mode of cameraModes) {
      rig.apply(mode, 0.5, 0.5, new Vector3(1, 0, 1), boardLayout(1), strength);
      expect(camera.position.equals(p) && camera.quaternion.equals(q)).toBe(
        mode === "なし" || mode === "とどめ",
      );
      rig.restore();
      expect(camera.position.equals(p)).toBe(true);
      expect(camera.quaternion.equals(q)).toBe(true);
    }
});
test("着地が開始と同時 → 進み具合0で揺れない", () => {
  expect(offset("寄って揺れる", 0, 0)).toEqual(zero);
});
test("奥の角が画面端に近い → 寄る量を縮めて画面内に保つ", () => {
  const camera = new PerspectiveCamera(90, 1);
  const target = new Vector3(0, 0, -1.5);
  camera.position.set(0, 6.04, -1.4999);
  camera.lookAt(target);
  cameraRig(camera, target).apply("寄る", 0.5, 0.65, target, boardLayout(1));
  expect(camera.position.y).toBeLessThan(6.04);
  camera.updateMatrixWorld();
  expect(new Vector3(4.5, 0, -7.5).project(camera).y).toBeLessThan(1);
});
test("強さを省略 → 弱と同じ", () => {
  for (const mode of cameraModes)
    for (const t of [0, 0.25, 0.5, 0.75, 1])
      expect(offset(mode, t, 0.5)).toEqual(offset(mode, t, 0.5, "弱"));
});
test("同じ型で中間まで進む → 弱、中、強の順に動く量が増える", () => {
  for (const mode of ["寄る", "寄って揺れる", "傾く"] as const) {
    const weak = offset(mode, 0.5, 0.5, "弱");
    const medium = offset(mode, 0.5, 0.5, "中");
    const strong = offset(mode, 0.5, 0.5, "強");
    for (const key of ["zoom", "pan", "roll", "shake"] as const) {
      if (!weak[key]) continue;
      expect(medium[key]).toBeGreaterThan(weak[key]);
      expect(strong[key]).toBeGreaterThan(medium[key]);
    }
  }
});
for (const [strength, zoom, pan, degrees, shake] of [
  ["弱", 0.01, 0.006, 0.5, 0.003],
  ["中", 0.06, 0.036, 2, 0.008],
  ["強", 0.14, 0.084, 4, 0.015],
] as const) {
  test(`${strength}で全型を1001時点で評価 → 上限内で両端となしはゼロ`, () => {
    const roll = (degrees * Math.PI) / 180;
    expect(offset("寄って揺れる", 0.5, 0.5, strength)).toEqual({ zoom, pan, roll: 0, shake });
    expect(offset("傾く", 0.5, 0.5, strength).roll).toBe(roll);
    for (const mode of cameraModes)
      for (let i = 0; i <= 1000; i++) {
        const v = offset(mode, i / 1000, 0.5, strength);
        if (!i || i === 1000 || mode === "なし") expect(v).toEqual(zero);
        expect(
          Math.abs(v.zoom) <= zoom &&
            Math.abs(v.pan) <= pan &&
            Math.abs(v.roll) <= roll &&
            Math.abs(v.shake) <= shake,
        ).toBe(true);
      }
  });
  if (strength !== "弱")
    test(`${strength}で卓がはみ出す → 寄る量を縮めない`, () => {
      const camera = new PerspectiveCamera(90, 1);
      const target = new Vector3(0, 0, -1.5);
      camera.position.set(0, 6.04, -1.4999);
      camera.lookAt(target);
      cameraRig(camera, target).apply("寄る", 0.5, 0.65, target, boardLayout(1), strength);
      expect(camera.position.y).toBeCloseTo(6.04 * (1 - zoom), 10);
    });
}

function frontCamera() {
  const camera = new PerspectiveCamera(90, 1);
  camera.position.z = 10;
  const target = new Vector3();
  return { camera, target, rig: cameraRig(camera, target) };
}

test("強で下端に近いカードと中央のカードを映す → 両方の中心が収まり、戻すと元の姿勢に一致", () => {
  const { camera, target, rig } = frontCamera();
  const edge = new Vector3(0, -9.5, 0);
  const p = camera.position.clone();
  const q = camera.quaternion.clone();
  rig.apply("寄って揺れる", 0.5, 0.5, target, boardLayout(1), "強", [target, edge]);
  camera.updateMatrixWorld();
  expect(edge.clone().project(camera).y).toBeGreaterThanOrEqual(-1);
  expect(Math.abs(target.clone().project(camera).x)).toBeLessThan(1);
  expect(camera.position.z).toBeCloseTo(9.5, 5);
  expect(camera.position.x).toBeCloseTo(0.3 * (0.5 / 1.4), 5);
  rig.restore();
  expect(camera.position.equals(p)).toBe(true);
  expect(camera.quaternion.equals(q)).toBe(true);
});

test("中央のカードと元から画面外のカード → 全型で手加減なしの位置と向きに一致", () => {
  const { camera, target, rig } = frontCamera();
  for (const mode of cameraModes) {
    rig.apply(mode, 0.5, 0.5, target, boardLayout(1), "強");
    const p = camera.position.clone();
    const q = camera.quaternion.clone();
    rig.restore();
    rig.apply(mode, 0.5, 0.5, target, boardLayout(1), "強", [target, new Vector3(12, 0, 0)]);
    expect(camera.position.equals(p)).toBe(true);
    expect(camera.quaternion.equals(q)).toBe(true);
    rig.restore();
  }
});

test("強で進み具合を0.001刻みにする → 制限の前後を含め隣の位置との差は0.0045以下", () => {
  const { camera, target, rig } = frontCamera();
  const previous = camera.position.clone();
  const edge = new Vector3(0, -9.5, 0);
  // 制限前の最大速度は 10 × 0.14 × π。刻み幅を掛け、探索の誤差を含めて丸める。
  for (let i = 0; i <= 1000; i++) {
    rig.apply("寄る", i / 1000, 0.65, target, boardLayout(1), "強", [edge]);
    expect(camera.position.distanceTo(previous)).toBeLessThanOrEqual(0.0045);
    previous.copy(camera.position);
    rig.restore();
  }
});

test("中で右下のカードを傾ける → 元から画面外のカードがあっても下端に収まる", () => {
  const { camera, target, rig } = frontCamera();
  const corner = new Vector3(9, -9.9, 0);
  rig.apply("傾く", 0.5, 0.5, target, boardLayout(1), "中", [new Vector3(20, 0, 0), corner]);
  camera.updateMatrixWorld();
  expect(corner.project(camera).y).toBeGreaterThanOrEqual(-1);
  expect(camera.rotation.z).toBeGreaterThan(0);
  rig.restore();
  expect(camera.rotation.z).toBeCloseTo(0, 10);
});

test("衝撃の着地前と動作終了時・不正時刻 → 全成分がゼロ、着地時はばねの位置がゼロ", () => {
  for (const t of [-1, NaN, 0.49, 1]) {
    expect(Object.values(impactAt(t, 0.5, 0.4, "強"))).toEqual([0, 0, 0, 0, 0]);
  }
  const hit = impactAt(0.5, 0.5, 0.4, "強");
  expect(Math.hypot(hit.kickX, hit.kickY)).toBe(0);
  expect(hit.amplitude).toBe(0.5);
  expect(impactAt(0.1, 0, 1, "中").amplitude).toBeCloseTo(0.28, 10);
  expect(impactAt(0.23, 0, 1, "中").amplitude).toBe(0);
});

for (const [strength, peak, unit] of [
  ["弱", 0.003, 0.0035],
  ["中", 0.006, 0.007],
  ["強", 0.012, 0.014],
] as const) {
  const sample = (time: number) => impactAt(time, 0, 1, strength);
  test(`${strength}で下向きに当たる → 逆へ弾かれ、山を越えて反転し0.5秒で山の1%未満`, () => {
    const values = Array.from({ length: 501 }, (_, i) => -sample(i / 1000).kickY);
    const max = Math.max(...values);
    expect(Math.abs(sample(0.5).kickY)).toBeLessThan(max * 0.01);
    expect(Math.abs(max / peak - 1)).toBeLessThan(0.05);
    expect(values.indexOf(max)).toBeGreaterThanOrEqual(50);
    expect(values.indexOf(max)).toBeLessThanOrEqual(65);
    expect(Math.min(...values)).toBeLessThan(0);
    expect(Math.abs(sample(0.056).kickX)).toBe(0);
    const angled = impactAt(0.056, 0, 1, strength, 3, -4);
    expect(angled.kickX).toBeCloseTo(-0.6 * peak, 6);
    expect(angled.kickY).toBeCloseTo(0.8 * peak, 6);
  });
  test(`${strength}で動作時間を倍にする → 同じ秒数で同じ値、ぶれは振幅と単位の積の2倍以内`, () => {
    for (let i = 0; i <= 500; i++) {
      const t = i / 1000;
      const value = sample(t);
      expect(value).toEqual(sample(t));
      expect(value).toEqual(impactAt(t / 2, 0, 2, strength));
      const limit = 2 * value.amplitude * unit;
      expect(Math.abs(value.jitterX)).toBeLessThanOrEqual(limit);
      expect(Math.abs(value.jitterY)).toBeLessThanOrEqual(limit);
      if (t >= 0.23) expect(value.amplitude).toBe(0);
    }
  });
}

test("衝撃で画面端のカードを映す → 中と強で中心が収まり、画面幅ゼロでも位置は有限", () => {
  for (const strength of ["中", "強"] as const) {
    const { camera, target, rig } = frontCamera();
    const edge = new Vector3(0, 9.999, 0);
    const hit = rig.apply("衝撃", 0.5, 0.5, target, boardLayout(1), strength, [edge]);
    camera.updateMatrixWorld();
    expect(edge.project(camera).y).toBeLessThanOrEqual(1);
    expect(hit?.jitterY).toBeCloseTo(-camera.position.y / 20, 10);
    rig.restore();
    camera.aspect = 0;
    camera.updateProjectionMatrix();
    rig.apply("衝撃", 0.55, 0.5, target, boardLayout(1), strength, [], 1, new Vector3(1, 1, 0));
    expect(camera.position.toArray().every(Number.isFinite)).toBe(true);
  }
});

test("ドラッグで置く → 衝撃だけ着地から残り0.14秒を使い、通常再生と同じ速さになる", () => {
  const motion = { landing: 0.65, duration: 0.4 };
  const drag = cameraTiming("衝撃", motion, true);
  expect(drag.landing).toBe(0);
  expect(drag.duration).toBeCloseTo(0.14, 10);
  expect(cameraTiming("衝撃", motion, false)).toEqual(motion);
  expect(cameraTiming("寄って揺れる", motion, true)).toEqual(motion);
  const normal = impactAt(0.79, motion.landing, motion.duration, "強");
  const hit = impactAt(0.4, drag.landing, drag.duration, "強");
  expect(hit.kickY).toBeCloseTo(normal.kickY, 10);
  expect(hit.jitterX).toBeCloseTo(normal.jitterX, 10);
});

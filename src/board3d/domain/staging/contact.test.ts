import { expect, test } from "bun:test";
import { PerspectiveCamera, Scene, Vector3 } from "three";
import { createEffectLayer } from "../../infrastructure/staging/effect-layer";
import { cardHeight } from "../board-layout";
import {
  columnAt,
  doubleRingAt,
  edgeAt,
  riseAt,
  sealAt,
  showers,
  sparkAt,
  waveAt,
} from "./contact";
import {
  contactModes,
  effectModes,
  flashAt,
  lengths,
  originalEffectModes,
  particleAt,
  ringAt,
} from "./effects";

test("既存の型に選択肢を追加 → 元の順と輪・粒・光の値を保つ", () => {
  expect(originalEffectModes).toEqual(["なし", "輪", "粒", "光", "全部"]);
  expect(effectModes).toEqual([
    ...originalEffectModes,
    "飛来",
    "斬撃",
    ...contactModes,
    "光の矢",
    "破片",
    "はがれる",
    "打ち消し",
    "縁を走る光",
  ]);
  expect(ringAt(0.175)).toEqual({ radius: 0.825, opacity: 0.45 });
  expect(particleAt(0, 0.25)).toEqual({ x: 0.35, z: 0, y: 0.5, opacity: 0.95 * 0.75 });
  expect(flashAt(0.125)).toBe(0.22);
});

for (const [part, sample] of [
  ["二重の輪", doubleRingAt],
  ["印", sealAt],
  ...(["縁の輪", "外輪", "内輪"] as const).map(
    (key) => [key, (s: number) => waveAt(key, s)] as const,
  ),
  ...(["縁の柱", "上る柱"] as const).map((key) => [key, (s: number) => columnAt(key, s)] as const),
] as const) {
  test(`${part}の開始前・途中・終了と不正時刻 → 途中のみ有限で再現できる`, () => {
    for (const s of [-1, NaN, lengths[part], 100]) expect(sample(s)).toBeUndefined();
    const t = lengths[part] / 2;
    const state = sample(t);
    expect(state).toEqual(sample(t));
    expect(typeof state === "number" ? state : state?.opacity).toBeGreaterThan(0);
    expect(Object.values(state ?? {}).every(Number.isFinite)).toBe(true);
  });
}

for (const { part, count, sample } of Object.values(showers)) {
  test(`${part}の全粒を同じ時刻で再計算 → 寿命内だけ見えて位置が一致する`, () => {
    for (let i = 0; i < count; i++) {
      for (const s of [-1, NaN, lengths[part] + 0.001, 100]) expect(sample(i, s)).toBeUndefined();
      const state = sample(i, 0.15);
      expect(state?.opacity).toBeGreaterThan(0);
      expect(state).toEqual(sample(i, 0.15));
      expect(Object.values(state ?? {}).every(Number.isFinite)).toBe(true);
    }
  });
}

test("二重の輪が広がる → 半径は減らず最初の3分の1で半分を超える", () => {
  let previous = 0;
  for (let i = 0; i < 480; i++) {
    const radius = doubleRingAt(i / 1000)?.radius ?? 0;
    expect(radius).toBeGreaterThanOrEqual(previous);
    previous = radius;
  }
  expect(doubleRingAt(0.16)?.radius).toBeGreaterThan(0.55);
});
test("印が回る → 明るさの山は一つで角度は時間に比例する", () => {
  let last = 0;
  for (let i = 0; i <= 620; i++) {
    const state = sealAt(i / 1000);
    const opacity = state?.opacity ?? 0;
    if (i === 0 || i === 620) expect(opacity).toBe(0);
    if (i > 0 && i <= 310) expect(opacity).toBeGreaterThan(last);
    if (i > 310) expect(opacity).toBeLessThan(last);
    if (state) expect(state.angle).toBeCloseTo((0.48 * i) / 620, 10);
    last = opacity;
  }
});
test("火花が寿命の後半に入る → 下向きに動く", () => {
  for (let i = 0; i < 10; i++) expect(sparkAt(i, 0.5)?.y).toBeLessThan(sparkAt(i, 0.4)?.y ?? 0);
});
test("縁の粒が飛ぶ → カードの周から外へ出て卓の面より下に出ない", () => {
  for (let i = 0; i < 18; i++) {
    const start = edgeAt(i, 0);
    if (!start) throw Error("出発点がない");
    expect(Math.max(Math.abs(start.x), Math.abs(start.z) / cardHeight)).toBeCloseTo(0.5, 10);
    let low = Infinity;
    let bounced = false;
    for (let ms = 1; ms < 460; ms++) {
      const point = edgeAt(i, ms / 1000);
      if (!point) break;
      expect(Math.hypot(point.x, point.z)).toBeGreaterThan(Math.hypot(start.x, start.z));
      expect(point.y).toBeGreaterThanOrEqual(0);
      low = Math.min(low, point.y);
      if (low < 0.001 && point.y > 0.003) bounced = true;
    }
    expect(bounced).toBe(true);
  }
});
test("上る粒が飛ぶ → カードの内側から上へ動く", () => {
  for (let i = 0; i < 22; i++) {
    const start = riseAt(i, 0.1);
    if (!start) throw Error("粒がない");
    expect(Math.hypot(start.x, start.z)).toBeLessThanOrEqual(0.500001);
    expect(riseAt(i, 0.45)?.y).toBeGreaterThan(start.y);
  }
});
test("画面幅ゼロで連続再生 → 最大4組で、期限・停止・動きの軽減で消える", () => {
  const scene = new Scene();
  const layer = createEffectLayer(scene);
  const camera = new PerspectiveCamera(45, 0);
  const point = new Vector3();
  for (const mode of contactModes) {
    layer.begin(0, true, true, 0);
    for (const t of [-1, NaN, lengths[mode]]) layer.start(mode, point, t);
    expect(layer.update(camera)).toBe("");
    for (let i = 0; i < 6; i++) layer.start(mode, point, 0.1);
    const labels = layer.update(camera);
    expect(labels.split("中心:")).toHaveLength(5);
    expect(labels).not.toMatch(/NaN|Infinity/);
    expect(scene.children).toHaveLength(4);
    layer.begin(lengths[mode], false, true, 1);
    expect(layer.update(camera)).toBe("");
    expect(scene.children.every((o) => !o.visible)).toBe(true);
    layer.begin(0, false, false, 0);
    layer.start(mode, point, 0.1);
    expect(layer.update(camera)).toBe("");
  }
  layer.dispose();
  expect(scene.children).toHaveLength(0);
});

test("横向きのカードから粒が飛ぶ → 出発点と進行方向が90度回る", () => {
  for (let i = 0; i < 18; i++) {
    for (const t of [0, 0.15]) {
      const upright = edgeAt(i, t);
      const sideways = edgeAt(i, t, -Math.PI / 2);
      if (!upright || !sideways) throw Error("粒がない");
      expect(sideways.x).toBeCloseTo(-upright.z, 10);
      expect(sideways.z).toBeCloseTo(upright.x, 10);
    }
  }
});

test("卓の横と反対側に移動する → 柱の表面がカメラを向き、高さを保つ", () => {
  const scene = new Scene();
  const layer = createEffectLayer(scene);
  const camera = new PerspectiveCamera();
  layer.begin(0, true, true, 0);
  layer.start("縁から散る", new Vector3(), 0.1);
  for (const x of [1, 0, -1]) {
    camera.position.set(x, 5, -1);
    layer.update(camera);
    const beam = scene.children[0]?.children.find((o) => o.scale.x === 0.38);
    if (!beam) throw Error("柱がない");
    expect(
      beam.getWorldDirection(new Vector3()).distanceTo(new Vector3(x, 0, -1).normalize()),
    ).toBeLessThan(1e-8);
    expect(beam.scale.y).toBe(cardHeight);
  }
  layer.dispose();
});

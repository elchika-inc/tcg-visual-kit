import { expect, test } from "bun:test";
import * as THREE from "three";
import { createContactLayer } from "../../infrastructure/staging/contact-layer";
import { contactModes, strikeModes } from "./effects";
import {
  arrowHead,
  arrowLight,
  column,
  fragmentLight,
  hill,
  spot,
  stripe,
  tailLength,
  trail,
} from "./soft-light";

test("丸い光の中心から外へ進む → 1 から単調に減って外の端で 0", () => {
  expect(spot(0, 0)).toBe(1);
  expect(spot(1, 0)).toBe(0);
  for (let i = 1; i <= 100; i++) {
    expect(spot(i / 100, 0)).toBeLessThanOrEqual(spot((i - 1) / 100, 0));
    expect(spot(i / 100, 0)).toBe(spot(0, -i / 100));
  }
});
test("線を横切る → 左右対称で芯と両端の間ににじみが残る", () => {
  expect(stripe(0)).toBe(1);
  expect(stripe(1)).toBe(0);
  expect(stripe(-1)).toBe(0);
  expect(stripe(0.4)).toBeGreaterThan(0);
  expect(stripe(0.4)).toBeLessThan(1);
  for (let i = 0; i <= 100; i++) expect(stripe(i / 100)).toBe(stripe(-i / 100));
});
test("柱の中央から離れる → 横の両端と上端で消える", () => {
  for (let i = 0; i <= 100; i++) {
    const y = i / 100;
    expect(column(-1, y)).toBe(0);
    expect(column(1, y)).toBe(0);
    expect(column(y, 1)).toBe(0);
    expect(column(y, y)).toBeLessThanOrEqual(column(0, y));
  }
  expect(column(0, 0.2)).toBeGreaterThan(column(0, 0));
});
test("矢の尾から先端へ進む → 0 から単調に増えて 1", () => {
  expect(arrowLight(0)).toBe(0);
  expect(arrowLight(1)).toBe(1);
  for (let i = 1; i <= 100; i++)
    expect(arrowLight(i / 100)).toBeGreaterThanOrEqual(arrowLight((i - 1) / 100));
});
test("矢じりの根元 → 胴がないと消え、つながると胴と同じ明るさになる", () => {
  for (let i = -100; i <= 100; i++) {
    const y = i / 100;
    expect(arrowHead(0, y, false)).toBe(0);
    expect(arrowHead(0, y, true)).toBe(stripe(y * 1.6));
    expect(arrowHead(1, y, true)).toBe(0);
  }
});
test("破片の辺が重なる → 2 枚の合計が 0.6 以下で、飛ぶにつれて消える", () => {
  expect(fragmentLight(0)).toBeGreaterThan(0);
  for (let i = 0; i <= 60; i++) expect(2 * fragmentLight(i / 1000)).toBeLessThanOrEqual(0.6);
  expect(fragmentLight(0.1)).toBeLessThan(fragmentLight(0.06));
  expect(fragmentLight(0.3)).toBe(0);
});
test("縁を走る光の先頭から周の 1/4 以上離れる → 尾の端で消える", () => {
  expect(tailLength).toBeGreaterThanOrEqual(0.25);
  expect(trail(0)).toBe(1);
  expect(trail(tailLength)).toBe(0);
  expect(trail(0.24)).toBeGreaterThan(0);
});
test("範囲外や非数を繰り返し渡す → 同じ有限の明るさを返す", () => {
  for (const f of [
    hill,
    spot,
    stripe,
    column,
    arrowLight,
    trail,
    fragmentLight,
    (x: number, y: number) => arrowHead(x, y, true),
  ]) {
    for (const x of [-3, 0.4, 2, Number.NaN, Infinity, -Infinity]) {
      for (const y of [0.25, Number.NaN, -2, 3]) {
        const value = f(x, y);
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(1);
        expect(f(x, y)).toBe(value);
      }
    }
  }
});

// a3aeeb9 で命中から 0.1 秒後に数えた輪、板、粒、柱の順。
const expected = {
  二重の輪: [2, 0, 0, 0],
  印: [4, 16, 0, 0],
  火花: [0, 0, 20, 0],
  縁から散る: [2, 0, 18, 1],
  立ちのぼる: [4, 0, 22, 1],
  光の矢: [2, 42, 36, 0],
  破片: [0, 168, 0, 0],
  はがれる: [0, 24, 24, 0],
  打ち消し: [2, 0, 29, 0],
  縁を走る光: [2, 94, 0, 0],
};
for (const mode of [...contactModes, ...strikeModes]) {
  test(`${mode} を既定の硬いで描く → 変更前の形と個数になる`, () => {
    const scene = new THREE.Scene();
    const layer = createContactLayer(scene, (m) => m);
    layer.start(mode, new THREE.Vector3(), 0.1, 0, { origin: { x: -3, z: 0 } });

    layer.update(new THREE.PerspectiveCamera(), []);

    const counts = new Map<string, number>();
    scene.traverseVisible((m) => {
      if (!(m instanceof THREE.Mesh)) return;
      expect(m.material.map).toBeNull();
      const key = m.geometry.type + m.geometry.getAttribute("position").count;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    });
    const actual = ["RingGeometry194", "PlaneGeometry4", "PlaneGeometry441", "PlaneGeometry39"].map(
      (k) => counts.get(k) ?? 0,
    );
    expect(actual).toEqual(expected[mode]);
    layer.dispose();
    expect(scene.children).toHaveLength(0);
  });
}

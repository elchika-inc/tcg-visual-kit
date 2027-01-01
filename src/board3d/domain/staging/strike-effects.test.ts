import { expect, test } from "bun:test";
import { Mesh, PerspectiveCamera, Scene, Texture, Vector3 } from "three";
import { createEffectLayer } from "../../infrastructure/staging/effect-layer";
import { cardHeight } from "../board-layout";
import {
  contactModes,
  lengths,
  originalEffectModes,
  type Part,
  parts,
  type StrikeMode,
  strikeModes,
} from "./effects";
import {
  arrowAt,
  ashAt,
  borderPoint,
  cancelAt,
  edgeLightAt,
  emberAt,
  fragment,
  fragmentAt,
  fragments,
  impactAt,
  lead,
  tileAt,
  tileDelay,
  tiles,
} from "./strike-effects";

function read(mode: StrikeMode, age: number) {
  const scene = new Scene();
  const layer = createEffectLayer(scene);
  const camera = new PerspectiveCamera(50, 0);
  layer.begin(0, true, true, 0);
  layer.start(mode, new Vector3(3, 0, 4), age, undefined, 0, { origin: { x: 0, z: 0 } });
  const result = layer.update(camera);
  layer.dispose();
  expect(scene.children).toHaveLength(0);
  return result;
}
const ranges: [StrikeMode, Part, number][] = [
  ["光の矢", "矢の帯", -lead],
  ["光の矢", "閃光", 0],
  ["光の矢", "命中の輪", 0],
  ["光の矢", "散る火花", 0],
  ["破片", "割れ目", 0],
  ["はがれる", "タイル", 0],
  ["はがれる", "灰", 0],
  ["打ち消し", "光の玉", 0],
  ["打ち消し", "縮む輪", 0],
  ["打ち消し", "×印", 0.12],
  ["打ち消し", "散る火花", 0],
  ["縁を走る光", "歯車", 0],
  ["縁を走る光", "縁の帯", 0],
];
for (const mode of strikeModes) ranges.push([mode, mode, mode === "光の矢" ? -lead : 0]);
for (const [mode, part, start] of ranges) {
  test(`${mode}の${part}の開始前・途中・終了と不正時刻 → 途中だけ同じ進みを返す`, () => {
    const label = `${part}:`;
    for (const age of [start - 0.001, start + lengths[part], NaN])
      expect(read(mode, age)).not.toContain(label);
    const mid = start + lengths[part] / 2;
    const value = read(mode, mid);
    expect(value).toContain(label);
    expect(value).not.toMatch(/NaN|Infinity/);
    expect(read(mode, mid)).toBe(value);
  });
}
test("矢の伸びの真ん中 → 半分より短く、命中で対象に届く", () => {
  for (const approach of [lead, 0.08]) {
    expect(arrowAt(-approach / 2, approach)?.tip).toBeLessThan(0.5);
    expect(arrowAt(0, approach)?.tip).toBe(1);
  }
  expect(read("光の矢", 0)).toContain("矢先:3/0.15/4");
  expect(read("光の矢", -0.01)).not.toMatch(/閃光|散る火花|命中の輪/);
  expect(arrowAt(0.12)?.tail).toBe(0);
  expect(arrowAt(0.23)?.tail).toBeCloseTo(0.5);
});
test("矢の火花 → 進行方向の半分に収まり、卓の下に出ない", () => {
  for (const angle of [0, 2, -1.1])
    for (let i = 0; i < 18; i++) {
      for (let ms = 0; ms < 420; ms += 5) {
        const p = emberAt(i, ms / 1000, angle);
        if (!p) break;
        expect(p.x * Math.cos(angle) + p.z * Math.sin(angle)).toBeGreaterThanOrEqual(0);
        expect(p.y).toBeGreaterThanOrEqual(0);
      }
    }
});
test("破片の番号が同じ → 形が同じで、面積の合計はカード全体", () => {
  expect(fragments).toHaveLength(24);
  let area = 0;
  for (const [i, part] of fragments.entries()) {
    expect(fragment(i)).toEqual(part.vertices);
    const [a, b, c] = part.vertices;
    if (!a || !b || !c) throw new Error("頂点が不足");
    const size = ((b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)) / 2;
    expect(size).toBeGreaterThan(0);
    area += size;
  }
  expect(Math.abs(area - cardHeight)).toBeLessThan(cardHeight * 0.01);
});
test("破片の割れ目が光る間 → 静止し、その後外へ飛んで落ちる", () => {
  for (const [i, part] of fragments.entries()) {
    const start = fragmentAt(i, 0);
    for (const t of [0.03, 0.06]) expect(fragmentAt(i, t)).toEqual(start);
    const mid = fragmentAt(i, 0.16);
    if (!mid) throw new Error("飛ばない");
    expect(Math.hypot(mid.x, mid.z)).toBeGreaterThan(Math.hypot(part.x, part.z));
    expect(mid.y).toBeGreaterThan(0);
    expect(fragmentAt(i, 0.51)?.y).toBeLessThan(mid.y);
    for (let ms = 0; ms < 520; ms += 5)
      expect(fragmentAt(i, ms / 1000)?.y).toBeGreaterThanOrEqual(0);
  }
  expect(fragmentAt(0, 0.25)?.y).toBeGreaterThan(fragmentAt(0, 0.227)?.y ?? 1);
});
test("24枚のタイル → 左上から右下へ時差があり、行き先か真上で縮んで消える", () => {
  expect(tiles).toHaveLength(24);
  for (const i of tiles.keys()) {
    const delay = tileDelay(i);
    expect(delay).toBeCloseTo(0.034 * Math.floor(i / 4) + 0.01 * (i % 4));
    if (i) expect(delay).toBeGreaterThan(tileDelay(i - 1));
    expect(tileAt(i, delay)?.scale).toBe(1);
    expect(tileAt(i, delay + 0.15, { x: 2, z: 1 })?.y).toBeCloseTo(0.4);
    const end = tileAt(i, 0.51);
    expect(end?.scale).toBeCloseTo(0.3);
    expect(end?.y).toBe(1.5);
    expect(end?.opacity).toBe(0);
    expect(tileAt(i, 0.51, { x: 2, z: 1 })).toMatchObject({ x: 2, z: 1, y: 0, opacity: 0 });
  }
});
test("打ち消しの開始から → 輪が縮み、120msで初めて×印が出る", () => {
  let r = 1.9;
  for (let ms = 0; ms < 360; ms++) {
    const state = cancelAt(ms / 1000);
    expect(state?.ring?.radius).toBeLessThanOrEqual(r);
    r = state?.ring?.radius ?? 0;
    expect(!!state?.cross).toBe(ms >= 120);
  }
});
test("縁の光 → 280msでちょうど1周し先頭は常に縁にある", () => {
  for (let ms = 0; ms < 280; ms++) {
    const head = edgeLightAt(ms / 1000)?.head;
    if (head === undefined) throw new Error("先頭がない");
    expect(head).toBeCloseTo(ms / 280);
    const { x, z } = borderPoint(head);
    expect(Math.max(Math.abs(x) * 2, (Math.abs(z) * 2) / cardHeight)).toBeCloseTo(1);
  }
  expect(borderPoint(1)).toEqual(borderPoint(0));
  expect(edgeLightAt(0.28)?.head).toBeUndefined();
});
test("矢を添える動作を変える → 出す・効果を使うでは二重の輪になる", () => {
  for (const a of ["play", "effect"] as const)
    expect(parts("光の矢", a)).toEqual(parts("二重の輪"));
  for (const a of ["attack", "target"] as const) expect(parts("光の矢", a)).toEqual(["光の矢"]);
});
test("光の矢の始点がない → 命中前は描かず、対象に二重の輪の部品だけを返す", () => {
  expect(parts("光の矢", "target", false)).toEqual(parts("二重の輪"));
  const layer = createEffectLayer(new Scene());
  const camera = new PerspectiveCamera();
  const sample = (mode: "光の矢" | "二重の輪", age: number) => {
    layer.begin(0, true, true, 0);
    layer.start(mode, new Vector3(3, 0, 4), age, undefined, 0, { action: "target" });
    return layer.update(camera);
  };
  expect(sample("光の矢", -0.05)).toBe("");
  const expected = sample("二重の輪", 0.1);
  expect(expected).toContain("中心:3/4");
  expect(sample("光の矢", 0.1)).toBe(expected);
  layer.dispose();
});
test("既存の型 → 部品の順を保つ", () => {
  expect(
    [...originalEffectModes, "飛来", "斬撃", ...contactModes].map((mode) =>
      parts(mode as Parameters<typeof parts>[0]),
    ),
  ).toEqual([
    [],
    ["輪"],
    ["粒"],
    ["光"],
    ["輪", "粒", "光"],
    ["飛来"],
    ["斬り跡", "紙片"],
    ["二重の輪"],
    ["印"],
    ["火花"],
    ["縁から散る"],
    ["立ちのぼる"],
  ]);
});
test("時刻を戻す・不正な時刻 → 式は状態を持たず有限値か非表示を返す", () => {
  for (const t of [-1, NaN, 0, 0.15, 0.4, 1]) {
    const sample = () => [
      arrowAt(t),
      impactAt(t),
      emberAt(1, t),
      fragmentAt(0, t),
      tileAt(1, t),
      ashAt(2, t),
      cancelAt(t),
      edgeLightAt(t),
    ];
    const first = sample();
    expect(sample()).toEqual(first);
    JSON.stringify(first, (_, v) => {
      if (typeof v === "number") expect(Number.isFinite(v)).toBe(true);
      return v;
    });
  }
});
test("同時に5回開始・停止・再開 → 上限4組で絵を借り、読み込み前は板に戻る", () => {
  const scene = new Scene(),
    camera = new PerspectiveCamera(),
    map = new Texture();
  const layer = createEffectLayer(scene);
  const play = (texture?: Texture) => {
    layer.begin(0, true, true, 0);
    for (let i = 0; i < 5; i++)
      layer.start("破片", new Vector3(i, 0, 0), 0.2, undefined, 0, { map: texture });
    const labels = layer.update(camera);
    expect(labels.match(/破片:/g)).toHaveLength(4);
    expect(labels).not.toContain("中心:0/0");
    let painted = 0;
    scene.traverse((o) => {
      if (o instanceof Mesh && o.material.map === map) painted++;
    });
    return painted;
  };
  expect(play(map)).toBe(96);
  const groups = scene.children.slice();
  expect(play()).toBe(0);
  expect(scene.children).toHaveLength(4);
  expect(scene.children[0]).toBe(groups[0]);
  layer.begin(0, false, false, 0);
  expect(layer.update(camera)).toBe("");
  layer.dispose();
  map.dispose();
});

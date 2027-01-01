import { expect, test } from "bun:test";
import {
  cuts,
  filters,
  filterWeights,
  findCut,
  findFilter,
  findFrame,
  findMaterial,
  findShine,
  findStone,
  frameShapeIndex,
  frameShapes,
  frames,
  frameTier,
  frameWeights,
  gemSettings,
  interpolate,
  materials,
  patternWeight,
  ringSettings,
  shines,
  stones,
} from "./materials";

test("材質の一覧 → 名前が異なる6種類が揃う", () => {
  expect(materials.map((m) => m.name)).toEqual(["絹", "粒", "格子", "光条", "夜", "極光"]);
});
test("すべての光り方 → 各数値が定義域に収まる", () => {
  for (const m of shines) {
    for (const [value, min, max] of [
      [m.ripple, 0, 1],
      [m.scales, 0, 1],
      [m.hairline, 0, 1],
      [m.stars, 0, 1],
      [m.watermark, 0, 1],
      [m.band, 0, 1],
      [m.silk, 0, 1],
      [m.grain, 0, 1],
      [m.lattice, 0, 1],
      [m.rays, 0, 1],
      [m.scale, 1, 128],
      [m.speed, 0, 2],
      [m.width, 0.1, 2],
      [m.base, 0, 0xffffff],
    ] as const) {
      expect(value).toBeGreaterThanOrEqual(min);
      expect(value).toBeLessThanOrEqual(max);
    }
    expect(Number.isInteger(m.base)).toBe(true);
    expect([0, 1]).toContain(m.ink);
  }
});
test("登録名と未知の名前 → 該当する材質と先頭の材質を返す", () => {
  for (const m of materials) expect(findMaterial(m.name)).toBe(m);
  expect(findMaterial("雪")).toBe(materials[0]);
});
test("石とカットの一覧 → 表示順に別々の番号を割り当てる", () => {
  expect(stones).toEqual(["ルビー", "サファイア", "エメラルド", "ダイヤ", "オパール"]);
  expect(cuts).toEqual(["ラウンド", "ステップ", "プリンセス", "カボション", "ローズ"]);
  stones.forEach((stone, i) => {
    cuts.forEach((cut, j) => {
      expect(gemSettings({ stone, cut })).toEqual({ stone: i, cut: j });
    });
  });
});
test("未指定と未知の石・カット → ルビーとラウンドに戻る", () => {
  expect(gemSettings({})).toEqual({ stone: 0, cut: 0 });
  expect(findStone("未知")).toBe("ルビー");
  expect(findCut("未知")).toBe("ラウンド");
});
test("石とカットの切り替え中 → 別の種類を経由しない", () => {
  for (const ratio of [0.1, 0.5, 0.9]) {
    const next = interpolate(a, { ...a, stone: 4, cut: 3 }, ratio);
    expect(next.stone).toBe(4);
    expect(next.cut).toBe(3);
  }
});
const zero = { ripple: 0, scales: 0, hairline: 0, stars: 0, watermark: 0 };
const a = {
  ...zero,
  ...gemSettings({}),
  frameShape: -1,
  ...frameWeights("紙"),
  ...filterWeights("なし"),
  hue: 0,
  full: 0,
  gold: 0,
  silver: 0,
  sparkle: 0,
  rings: 0,
  strength: 0,
  bend: 0,
  band: 0,

  silk: 1,
  grain: 0,
  lattice: 1,
  rays: 0,
  scale: 4,
  speed: 1,
  width: 1,
  r: 1,
  g: 0,
  b: 1,
  ink: 0,
};
const b = {
  ...zero,
  ...gemSettings({}),
  frameShape: -1,
  ...frameWeights("金"),
  ...filterWeights("白黒"),
  hue: 180,
  full: 1,
  gold: 1,
  silver: 1,
  sparkle: 1,
  rings: 1,
  strength: 1,
  bend: 1,
  band: 1,

  silk: 0,
  grain: 1,
  lattice: 0,
  rays: 1,
  scale: 20,
  speed: 0,
  width: 2,
  r: 0,
  g: 1,
  b: 0,
  ink: 1,
};
test("補間率が端点または範囲外 → 近い側の値に一致する", () => {
  for (const t of [-1, 0]) expect(interpolate(a, b, t)).toEqual(a);
  for (const t of [1, 2]) expect(interpolate(a, b, t)).toEqual(b);
});
test("補間率が半分 → 全項目が中間値になる", () => {
  expect(interpolate(a, b, 0.5)).toEqual({
    ...zero,
    ...gemSettings({}),
    frameShape: -1,
    paper: 0.5,
    steel: 0,
    shards: 0,
    chrome: 0,
    goldFrame: 0.5,
    foilFrame: 0,
    wood: 0,
    marble: 0,
    neon: 0,
    vine: 0,
    monochrome: 0.5,
    selective: 0,
    duotone: 0,
    halftone: 0,
    hue: 90,
    full: 0.5,
    gold: 0.5,
    silver: 0.5,
    sparkle: 0.5,
    rings: 0.5,
    strength: 0.5,
    bend: 0.5,
    band: 0.5,

    silk: 0.5,
    grain: 0.5,
    lattice: 0.5,
    rays: 0.5,
    scale: 12,
    speed: 0.5,
    width: 1.5,
    r: 0.5,
    g: 0.5,
    b: 0.5,
    ink: 0.5,
  });
});
test("補間する → 両端の材質は変わらない", () => {
  const before = [{ ...a }, { ...b }];
  interpolate(a, b, 0.25);
  expect([a, b]).toEqual(before);
});

test("既存の6種類 → 名前、並び、すべての数値が変わらない", () => {
  expect(
    materials.map(({ name, silk, grain, lattice, rays, scale, speed, width, base, ink }) => [
      name,
      silk,
      grain,
      lattice,
      rays,
      scale,
      speed,
      width,
      base,
      ink,
    ]),
  ).toEqual([
    ["絹", 1, 0.08, 0, 0, 44, 0.6, 0.8, 0xc9d0dc, 0],
    ["粒", 0, 1, 0, 0, 112, 0.4, 0.55, 0xbac2d1, 0],
    ["格子", 0, 0, 1, 0, 10, 0.55, 1.2, 0xf8fafc, 0],
    ["光条", 0, 0, 0, 1, 86, 0.8, 0.65, 0xced1db, 0],
    ["夜", 0.85, 0.22, 0, 0, 24, 0.75, 1.4, 0x101633, 1],
    ["極光", 1, 0, 0, 0, 3, 1, 0.95, 0x061d26, 1],
  ]);
});
test("光り方の一覧 → なしの後に既存の12種類が続き、未知の名前は帯になる", () => {
  expect(shines.map((row) => row.name)).toEqual([
    "なし",
    "帯",
    "絹",
    "粒",
    "格子",
    "光条",
    "夜",
    "極光",
    "波紋",
    "うろこ",
    "ヘアライン",
    "星空",
    "透かし",
  ]);
  expect(shines[1]).toMatchObject({ ...zero, band: 1, silk: 0, grain: 0, lattice: 0, rays: 0 });
  expect(shines.slice(2, 8)).toEqual(materials.map((row) => ({ ...row, ...zero, band: 0 })));
  for (const row of shines) expect(findShine(row.name)).toBe(row);
  expect(findShine("雪")).toBe(findShine("帯"));
  expect(findShine("雪").name).toBe("帯");
});

test("光り方がなし → 10 個の重みがすべて 0 になる", () => {
  expect(findShine("なし")).toMatchObject({
    ...zero,
    band: 0,
    silk: 0,
    grain: 0,
    lattice: 0,
    rays: 0,
  });
});

test("模様の係数 → なしは 0、ほかは 1、絹からなしへの中間は 0.54 になる", () => {
  for (const row of shines) expect(patternWeight(row)).toBe(row.name === "なし" ? 0 : 1);
  const { name: _name, base: _base, ...silk } = findShine("絹");
  const { name: _target, base: _color, ...none } = findShine("なし");
  expect(patternWeight(interpolate({ ...a, ...silk }, { ...a, ...none }, 0.5))).toBeCloseTo(0.54);
});

test("絹から追加の光り方へ半分まで切り替える → 対応する重みだけが半分になる", () => {
  const { name: _name, base: _base, ...silk } = findShine("絹");
  const keys = {
    波紋: "ripple",
    うろこ: "scales",
    ヘアライン: "hairline",
    星空: "stars",
    透かし: "watermark",
  };
  for (const [name, key] of Object.entries(keys)) {
    const { name: _target, base: _color, ...pattern } = findShine(name);
    expect(interpolate({ ...a, ...silk }, { ...a, ...pattern }, 0.5)).toMatchObject({
      ...zero,
      [key]: 0.5,
      silk: 0.5,
    });
  }
});

test("フィルターの一覧 → 5種類が並び、未知の名前はなしになる", () => {
  expect(filters).toEqual(["なし", "白黒", "1 色を残す", "2 色刷り", "網点"]);
  expect(findFilter("雪")).toBe("なし");
  filters.forEach((name, index) => {
    expect(findFilter(name)).toBe(name);
    expect(Object.values(filterWeights(name))).toEqual(
      [1, 2, 3, 4].map((i) => Number(i === index)),
    );
  });
});
test("色相の中点 → 0度をまたぐ短い向きを選び、半周なら増える", () => {
  for (const [from, to, mid] of [
    [350, 10, 0],
    [10, 350, 0],
    [0, 180, 90],
    [180, 0, 270],
    [360, 0, 0],
  ] as const) {
    expect(interpolate({ ...a, hue: from }, { ...b, hue: to }, 0.5).hue).toBe(mid);
  }
});
test("補間中に段を切り替える → 重みは非負で合計は1以下", () => {
  let current = a;
  for (const name of [...filters, ...filters]) {
    current = interpolate(current, { ...a, ...filterWeights(name) }, 0.31);
    const { monochrome, selective, duotone, halftone } = current;
    expect(Math.min(monochrome, selective, duotone, halftone)).toBeGreaterThanOrEqual(0);
    expect(monochrome + selective + duotone + halftone).toBeLessThanOrEqual(1 + Number.EPSILON);
  }
});

test("枠の一覧 → なしを先頭に12種類が並び、未知の名前はなしになる", () => {
  expect(frames).toEqual([
    "なし",
    "紙",
    "鋼",
    "割れた箔",
    "クロム",
    "金",
    "虹の箔",
    "木",
    "大理石",
    "ネオン",
    "唐草",
  ]);
  expect(findFrame("雪")).toBe("なし");
  frames.forEach((name, index) => {
    expect(findFrame(name)).toBe(name);
    expect(Object.values(frameWeights(name))).toEqual(
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => Number(i === index)),
    );
  });
});

test("枠を補間中に切り替える → 重みは非負で合計は1以下", () => {
  let current = a;
  for (const frame of [...frames, ...frames]) {
    current = interpolate(current, { ...a, ...frameWeights(frame) }, 0.37);
    const weights = Object.keys(frameWeights(frame)).map(
      (key) => current[key as keyof ReturnType<typeof frameWeights>],
    );
    expect(Math.min(...weights)).toBeGreaterThanOrEqual(0);
    expect(weights.reduce((sum, w) => sum + w, 0)).toBeLessThanOrEqual(1 + Number.EPSILON);
  }
});

test("木から唐草へ半分切り替える → 両方の重みが半分になる", () => {
  const m = interpolate({ ...a, ...frameWeights("木") }, { ...a, ...frameWeights("唐草") }, 0.5);
  expect(m.wood).toBe(0.5);
  expect(m.vine).toBe(0.5);
});

test("枠の窓 → 紙から虹の箔は段0〜5、追加枠・なしには段がない", () => {
  frames.forEach((frame, index) => {
    expect(frameTier(frameWeights(frame))).toBe(index <= 6 ? index - 1 : -1);
  });
});
test("紙・なしから金へ補間 → 窓は最も重い枠に従い、重みがすべて0なら段がない", () => {
  for (const ratio of [-1, 0, 0.2, 0.5, 0.51, 1, 2]) {
    const m = interpolate(a, b, ratio);
    expect(frameTier(m)).toBe(ratio <= 0.5 ? 0 : 4);
    const fromNone = interpolate({ ...a, ...frameWeights("なし") }, b, ratio);
    expect(frameTier(fromNone)).toBe(ratio <= 0 ? -1 : 4);
  }
});

test("形を指定 → 素材より選んだ形を優先する", () => {
  expect(frameTier({ ...a, frameShape: frameShapeIndex("石座") })).toBe(4);
  expect(frameTier({ ...b, frameShape: frameShapeIndex("細い縁") })).toBe(0);
});
test("素材に合わせる → 最大の重みの素材で形を決める", () => {
  expect(frameShapeIndex()).toBe(-1);
  expect(frameTier({ ...b, frameShape: frameShapeIndex("素材に合わせる") })).toBe(4);
});
test("素材なしで石座を指定 → 枠を描かない", () => {
  expect(frameTier({ ...frameWeights("なし"), frameShape: frameShapeIndex("石座") })).toBe(-1);
});
test("金の面取りから木へ → 金の重みが残る間だけ面取りになる", () => {
  const gold = { ...b, frameShape: frameShapeIndex("面取り") };
  const wood = { ...gold, ...frameWeights("木") };
  expect(frameTier(interpolate(gold, wood, 0.5))).toBe(2);
  expect(frameTier(interpolate(gold, wood, 1))).toBe(-1);
});
test("形を変更 → 途中の番号を使わない", () => {
  expect(interpolate(a, { ...b, frameShape: frameShapeIndex("銘板") }, 0.5).frameShape).toBe(3);
});

test("形の一覧 → 素材に合わせるから二重の細線まで順に並ぶ", () => {
  expect(frameShapes).toEqual([
    "素材に合わせる",
    "細い縁",
    "太い縁",
    "面取り",
    "銘板",
    "石座",
    "二重の細線",
  ]);
  expect(frameShapeIndex("二重の細線")).toBe(5);
});

test("虹の箔で素材に合わせる → 二重の細線になる", () => {
  expect(
    frameTier({ ...frameWeights("虹の箔"), frameShape: frameShapeIndex("素材に合わせる") }),
  ).toBe(5);
});

test("虹の箔に石座、紙に二重の細線 → 選んだ形が優先される", () => {
  expect(frameTier({ ...frameWeights("虹の箔"), frameShape: frameShapeIndex("石座") })).toBe(4);
  expect(frameTier({ ...frameWeights("紙"), frameShape: frameShapeIndex("二重の細線") })).toBe(5);
});

test("金から虹の箔へ補間 → 半分を超えると石座から二重の細線になる", () => {
  const foil = { ...b, ...frameWeights("虹の箔") };
  for (const ratio of [0.25, 0.5, 0.75]) {
    const next = interpolate(b, foil, ratio);
    expect(next.foilFrame).toBe(ratio);
    expect(frameTier(next)).toBe(ratio <= 0.5 ? 4 : 5);
  }
});

test("輪の光 → 省略と切は0、入は1になる", () => {
  expect(ringSettings({})).toEqual({ rings: 0 });
  expect(ringSettings({ rings: false })).toEqual({ rings: 0 });
  expect(ringSettings({ rings: true })).toEqual({ rings: 1 });
});

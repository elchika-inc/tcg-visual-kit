// 模様の重みは各 0〜1、細かさは 1〜128、速さは 0〜2、虹の幅は 0.1〜2。
// 地は sRGB、印は黒 0・白 1。補間の前に地を線形 RGB に展開する。
export const materials = [
  {
    name: "絹",
    silk: 1,
    grain: 0.08,
    lattice: 0,
    rays: 0,
    scale: 44,
    speed: 0.6,
    width: 0.8,
    base: 0xc9d0dc,
    ink: 0,
  },
  {
    name: "粒",
    silk: 0,
    grain: 1,
    lattice: 0,
    rays: 0,
    scale: 112,
    speed: 0.4,
    width: 0.55,
    base: 0xbac2d1,
    ink: 0,
  },
  {
    name: "格子",
    silk: 0,
    grain: 0,
    lattice: 1,
    rays: 0,
    scale: 10,
    speed: 0.55,
    width: 1.2,
    base: 0xf8fafc,
    ink: 0,
  },
  {
    name: "光条",
    silk: 0,
    grain: 0,
    lattice: 0,
    rays: 1,
    scale: 86,
    speed: 0.8,
    width: 0.65,
    base: 0xced1db,
    ink: 0,
  },
  {
    name: "夜",
    silk: 0.85,
    grain: 0.22,
    lattice: 0,
    rays: 0,
    scale: 24,
    speed: 0.75,
    width: 1.4,
    base: 0x101633,
    ink: 1,
  },
  {
    name: "極光",
    silk: 1,
    grain: 0,
    lattice: 0,
    rays: 0,
    scale: 3,
    speed: 1,
    width: 0.95,
    base: 0x061d26,
    ink: 1,
  },
] as const;

export function findMaterial(name: string) {
  return materials.find((item) => item.name === name) ?? materials[0];
}

const extraWeights = { ripple: 0, scales: 0, hairline: 0, stars: 0, watermark: 0 };
const plain = { ...extraWeights, band: 0, silk: 0, grain: 0, lattice: 0, rays: 0 };

const bandShine = {
  ...extraWeights,
  name: "帯",
  band: 1,
  silk: 0,
  grain: 0,
  lattice: 0,
  rays: 0,
  scale: 56,
  speed: 0.6,
  width: 1,
  base: 0xbac2d1,
  ink: 0,
} as const;

export const shines = [
  { ...bandShine, name: "なし", band: 0 },
  bandShine,
  ...materials.map((row) => ({ ...row, ...extraWeights, band: 0 })),
  { ...plain, name: "波紋", ripple: 1, scale: 84, speed: 0.65, width: 1, base: 0x85c9dc, ink: 0 },
  { ...plain, name: "うろこ", scales: 1, scale: 14, speed: 0.7, width: 1, base: 0x49898c, ink: 0 },
  {
    ...plain,
    name: "ヘアライン",
    hairline: 1,
    scale: 112,
    speed: 0.8,
    width: 2,
    base: 0x9099a6,
    ink: 0,
  },
  { ...plain, name: "星空", stars: 1, scale: 24, speed: 1, width: 1, base: 0x080e28, ink: 1 },
  {
    ...plain,
    name: "透かし",
    watermark: 1,
    scale: 6,
    speed: 0.5,
    width: 1,
    base: 0x526990,
    ink: 0,
  },
] as const;

export function patternWeight(m: Record<keyof typeof plain, number>) {
  const extra = m.ripple + m.scales + m.hairline + m.stars + m.watermark;
  return Math.min(1, Math.max(0, m.silk + m.grain + m.lattice + m.rays + m.band + extra));
}

export function findShine(name: string) {
  return shines.find((row) => row.name === name) ?? bandShine;
}

export const filters = ["なし", "白黒", "1 色を残す", "2 色刷り", "網点"] as const;
export type Filter = (typeof filters)[number];

export function findFilter(name: string): Filter {
  return filters.find((filter) => filter === name) ?? filters[0];
}

export function filterWeights(filter: Filter) {
  return {
    monochrome: Number(filter === "白黒"),
    selective: Number(filter === "1 色を残す"),
    duotone: Number(filter === "2 色刷り"),
    halftone: Number(filter === "網点"),
  };
}

export const frames = [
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
] as const;
export type Frame = (typeof frames)[number];

export function findFrame(name: string): Frame {
  return frames.find((frame) => frame === name) ?? frames[0];
}

export function frameWeights(frame: Frame) {
  return {
    paper: Number(frame === "紙"),
    steel: Number(frame === "鋼"),
    shards: Number(frame === "割れた箔"),
    chrome: Number(frame === "クロム"),
    goldFrame: Number(frame === "金"),
    foilFrame: Number(frame === "虹の箔"),
    wood: Number(frame === "木"),
    marble: Number(frame === "大理石"),
    neon: Number(frame === "ネオン"),
    vine: Number(frame === "唐草"),
  };
}

export const frameShapes = [
  "素材に合わせる",
  "細い縁",
  "太い縁",
  "面取り",
  "銘板",
  "石座",
  "二重の細線",
] as const;
export type FrameShape = (typeof frameShapes)[number];

export function findFrameShape(name: string): FrameShape {
  return frameShapes.find((shape) => shape === name) ?? frameShapes[0];
}

export function frameShapeIndex(shape: FrameShape = frameShapes[0]) {
  return frameShapes.indexOf(shape) - 1;
}

// 補間中も、対象の素材の重みが残っている間は有効な形を返す。
export function frameTier(m: ReturnType<typeof frameWeights> & { frameShape?: number }) {
  const weights = [m.paper, m.steel, m.shards, m.chrome, m.goldFrame, m.foilFrame];
  const largest = Math.max(...weights);
  if (largest === 0) return -1;
  const shape = m.frameShape ?? -1;
  return shape >= 0 ? shape : weights.indexOf(largest);
}

export const stones = ["ルビー", "サファイア", "エメラルド", "ダイヤ", "オパール"] as const;
export type Stone = (typeof stones)[number];
export const cuts = ["ラウンド", "ステップ", "プリンセス", "カボション", "ローズ"] as const;
export type Cut = (typeof cuts)[number];

export function findStone(name?: string) {
  return stones.find((stone) => stone === name) ?? stones[0];
}

export function findCut(name?: string) {
  return cuts.find((cut) => cut === name) ?? cuts[0];
}

export function gemSettings({ stone, cut }: Pick<ShineSettings, "stone" | "cut">) {
  return { stone: stones.indexOf(findStone(stone)), cut: cuts.indexOf(findCut(cut)) };
}

export function ringSettings({ rings }: Pick<ShineSettings, "rings">) {
  return { rings: Number(rings ?? false) };
}

export type ShineSettings = {
  stone?: Stone;
  cut?: Cut;
  frame?: Frame;
  frameShape?: FrameShape;
  filter?: Filter;
  hue?: number;
  shine: (typeof shines)[number]["name"];
  apply: "overlay" | "full";
  tint: "虹" | "金" | "銀";
  sparkle: boolean;
  rings?: boolean;
  strength: number;
  bend: boolean;
};

export type LinearShine = Record<
  | Exclude<keyof (typeof shines)[number], "name" | "base">
  | "r"
  | "g"
  | "b"
  | "full"
  | "gold"
  | "silver"
  | "sparkle"
  | keyof ReturnType<typeof ringSettings>
  | "strength"
  | keyof ReturnType<typeof filterWeights>
  | keyof ReturnType<typeof frameWeights>
  | "frameShape"
  | "hue"
  | keyof ReturnType<typeof gemSettings>
  | "bend",
  number
>;

export function interpolate(a: LinearShine, b: LinearShine, ratio: number): LinearShine {
  if (ratio <= 0) return { ...a };
  if (ratio >= 1) return { ...b };
  const result = { ...a };
  for (const key of Object.keys(result) as (keyof LinearShine)[]) {
    result[key] = a[key] + (b[key] - a[key]) * ratio;
  }
  // 種類の番号を補間すると、途中で無関係な形や石、カットが現れる。
  result.frameShape = b.frameShape;
  result.stone = b.stone;
  result.cut = b.cut;
  // 色相は円周上の短い方を通り、半周なら増える方へ進む。
  const forward = (b.hue - a.hue + 360) % 360;
  const delta = forward > 180 ? forward - 360 : forward;
  result.hue = (a.hue + delta * ratio + 360) % 360;
  return result;
}

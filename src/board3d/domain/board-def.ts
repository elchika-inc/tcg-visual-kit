export type ZoneKind = "slot" | "stack" | "pile";
export type Seat = "self" | "opponent";

export interface ZoneDef {
  id: string; // 席の中で重ならない名前
  kind: ZoneKind;
  label: string; // マットに書く文字。空なら書かない
  x: number; // 卓の上の位置（自分の席から見た向き）
  z: number;
  width?: number; // 枠の大きさ。無ければ、定義の既定
  height?: number;
  labelAt?: "toward-center" | "beside";
}

export interface BoardDef {
  slotWidth: number; // 枠の大きさの既定
  slotHeight: number;
  centerZ: number; // 卓の中心線。相手の側を写す時の軸にもなる
  self: ZoneDef[];
  opponent: ZoneDef[] | "mirror";
  width?: number; // 卓の幅と奥行き。無ければ、枠から計算する
  depth?: number;
}

export type BoardSource = BoardDef | ((aspect: number) => BoardDef);

export function row(
  count: number,
  { z, gap, label, idPrefix }: { z: number; gap: number; label: string; idPrefix: string },
): ZoneDef[] {
  return Array.from({ length: count }, (_, i) => ({
    id: idPrefix + i,
    kind: "slot",
    label,
    x: (i - (count - 1) / 2) * gap,
    z,
  }));
}

export function defaultBoard(aspect: number): BoardDef {
  const narrow = aspect < 1;
  const gap = narrow ? 1.42 : 1.62;
  return {
    width: narrow ? 7.25 : 9,
    depth: 10,
    centerZ: -2.5,
    slotWidth: narrow ? 1.12 : 1.48,
    slotHeight: 1.76,
    self: [
      ...row(5, { z: -0.84, gap, label: "場", idPrefix: "field" }),
      { id: "deck", kind: "stack", label: "山札", x: 2 * gap, z: 1.26 },
      { id: "discard", kind: "pile", label: "捨て札", x: -2 * gap, z: 1.26 },
    ],
    opponent: "mirror",
  };
}

export function zonesOf(def: BoardDef, seat: Seat): ZoneDef[] {
  if (seat === "self") return def.self;
  if (def.opponent !== "mirror") return def.opponent;
  const mirrored = def.self.map((zone) => ({
    ...zone,
    x: zone.x === 0 ? 0 : -zone.x,
    z: 2 * def.centerZ - zone.z,
  }));
  const slots = mirrored
    .filter((zone) => zone.kind === "slot")
    .sort((a, b) => a.x - b.x || Math.abs(a.z - def.centerZ) - Math.abs(b.z - def.centerZ));
  let i = 0;
  return mirrored.map((zone) => (zone.kind === "slot" ? (slots[i++] ?? zone) : zone));
}

export function tableSize(def: BoardDef) {
  const zones = [...def.self, ...zonesOf(def, "opponent")];
  // 既定の横長の卓の左右に各0.52、前後に各0.36の余白がある。
  return {
    width:
      def.width ??
      2 * (Math.max(...zones.map((s) => Math.abs(s.x) + (s.width ?? def.slotWidth) / 2)) + 0.52),
    depth:
      def.depth ??
      2 *
        (Math.max(
          ...zones.map((s) => Math.abs(s.z - def.centerZ) + (s.height ?? def.slotHeight) / 2),
        ) +
          0.36),
  };
}

function positive(n: number) {
  if (!Number.isFinite(n) || n <= 0) throw new Error("大きさは正の有限値で指定してください");
}
function validateSeat(def: BoardDef, seat: Seat, previous?: BoardDef) {
  const zones = zonesOf(def, seat);

  const before = previous && zonesOf(previous, seat);
  if (
    before &&
    (before.length !== zones.length ||
      before.some((z, i) => z.id !== zones[i]?.id || z.kind !== zones[i]?.kind))
  )
    throw new Error("場のidまたは種類の並びが変わりました");
  const ids = new Set<string>();
  for (const s of zones) {
    if (ids.has(s.id)) throw new Error(`席の中で場のidが重複しています: ${s.id}`);
    ids.add(s.id);
    positive(s.width ?? def.slotWidth);
    positive(s.height ?? def.slotHeight);
    if (!Number.isFinite(s.x) || !Number.isFinite(s.z)) throw new Error("場の位置が不正です");
  }
  const count = (kind: ZoneKind) => zones.filter((s) => s.kind === kind).length;
  if (!count("slot") || !count("stack") || !count("pile"))
    throw new Error("各席に場、山札、捨て札が各1つ以上必要です");
}
export function validateBoard(def: BoardDef, previous?: BoardDef) {
  positive(def.slotWidth);
  positive(def.slotHeight);
  if (!Number.isFinite(def.centerZ)) throw new Error("卓の中心が不正です");
  for (const seat of ["self", "opponent"] as const) {
    validateSeat(def, seat, previous);
  }
  const { width, depth } = tableSize(def);
  positive(width);
  positive(depth);
}

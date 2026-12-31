import { expect, test } from "bun:test";
import { BoxGeometry, Group, Mesh, MeshPhysicalMaterial, Raycaster, Vector3 } from "three";
import { createDeck } from "./board-card";
import { defaultBoard } from "./board-def";
import { hitPile, hitStack, inside } from "./board-input";
import { boardLayout, tablePose } from "./board-layout";
import { cardsAt, discardCard, draw, play, primary, restock, sampleSetup } from "./board-state";
import { eventFor, sample } from "./staging/events";

const def = defaultBoard(1);
def.self.push(
  { ...primary(def.self, "stack"), id: "予備", x: 5 },
  { ...primary(def.self, "pile"), id: "控え", x: -5 },
);
const { zones } = boardLayout(1, def);
const start = sampleSetup(def, "self");
test("追加の束に戻して引き、追加の捨て札へ捨てる", () => {
  const next = restock(start, zones, 0, "予備");
  expect(next.zones.予備).toEqual([0]);
  const drawn = draw(next, zones, "予備");
  expect(drawn.hand).toEqual([...start.hand, 0]);
  expect(eventFor(next, drawn, def)?.action).toBe("draw");
  const discarded = discardCard(drawn, zones, 2, "控え");
  expect(discarded.zones.控え).toEqual([2]);
  expect(eventFor(drawn, discarded, def)?.action).toBe("discard");
  for (const kind of ["stack", "pile"] as const) {
    const id = primary(zones, kind).id;
    expect(discarded.zones[id]).toBe(start.zones[id]);
  }
  expect(sample(start, "shuffle", def)).toBe(start);
});
test("場の種類が違う、定義や状態に無い場合は同じ参照を返す", () => {
  const pile = primary(zones, "pile").id;
  expect(draw(start, zones, pile)).toBe(start);
  expect(play(start, zones, 4, pile)).toBe(start);
  expect(restock(start, zones, 0, pile)).toBe(start);
  expect(discardCard(start, zones, 0, "予備")).toBe(start);
  expect(discardCard(start, zones, 0, "未定義")).toBe(start);
  const missing = { ...start, zones: {} };
  expect(draw(missing, zones)).toBe(missing);
});
test("予備の束は0枚・1枚・0枚で上面が有限で1枚の時だけ当たる", () => {
  const back = new MeshPhysicalMaterial();
  const part = createDeck(back);
  const base = tablePose(
    primary(
      zones.filter((z) => z.id === "予備"),
      "stack",
    ),
  );
  const top = new Vector3();
  const next = restock(start, zones, 0, "予備");
  for (const state of [start, next, draw(next, zones, "予備")]) {
    const count = cardsAt(state, "予備").length;
    expect(part.place(base, count, top)).toBe(state === next);
    expect(top.y).toBe(base.y + (state === next ? 0.012 : 0));
    expect(top.toArray().every(Number.isFinite)).toBe(true);
    expect(hitStack(zones, state, new Vector3(base.x + 0.54, 0, base.z))).toEqual(
      state === next ? { seat: "self", zone: "予備" } : undefined,
    );
    expect(part.mesh.visible).toBe(state === next);
  }
  part.dispose();
  back.dispose();
});
for (const zone of zones.filter((z) => z.kind === "pile")) {
  test(`斜めから枠外で一番上に落とす ${zone.id}`, () => {
    const top = new Group();
    top.add(new Mesh(new BoxGeometry(1, 0.02, 1.4)));
    top.position.set(zone.x, 0.5, zone.z);
    top.updateMatrixWorld();
    const point = new Vector3(zone.x, 0, zone.z - 1);
    const ray = new Raycaster(
      new Vector3(zone.x, 2, zone.z + 3),
      new Vector3(0, -1, -2).normalize(),
    );
    expect(inside(point, zone)).toBe(false);
    const hit = hitPile(zones, point, ray, (id) => (id === zone.id ? top : undefined));
    expect(hit?.id).toBe(zone.id);
    expect(cardsAt(discardCard(start, zones, 0, hit?.id), zone.id).at(-1)).toBe(0);
  });
}

test("末尾の予備の束だけが消えた時も定義の変更を拒む", () => {
  expect(() => boardLayout(1, { ...def, self: def.self.slice(0, -1) }, def)).toThrow(/並び/);
});

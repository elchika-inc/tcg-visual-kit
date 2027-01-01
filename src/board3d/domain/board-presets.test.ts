import { expect, test } from "bun:test";
import { type BoardDef, defaultBoard, row, tableSize, validateBoard, zonesOf } from "./board-def";
import { boardPresets, presetNames } from "./board-presets";
import { cardsAt, discardCard, draw, play, primary, sampleSetup, slots } from "./board-state";

test("README の 3 枚の列が検査を通る", () => {
  const def = defaultBoard(1.6);
  const board: BoardDef = {
    ...def,
    self: [
      ...row(3, { z: -0.84, gap: 1.62, label: "場", idPrefix: "field" }),
      ...def.self.filter((zone) => zone.kind !== "slot"),
    ],
  };
  validateBoard(board);
});

for (const name of presetNames) {
  test(`${name} は縦横比を変えても両席の全枠が卓に収まる`, () => {
    let previous: BoardDef | undefined;
    for (const aspect of [0.5, 0.8, 1.6, 2.2]) {
      const def = boardPresets[name](aspect);
      validateBoard(def, previous);
      previous = def;
      const { width, depth } = tableSize(def);
      for (const seat of ["self", "opponent"] as const) {
        for (const z of zonesOf(def, seat)) {
          expect(Math.abs(z.x) + (z.width ?? def.slotWidth) / 2).toBeLessThanOrEqual(width / 2);
          expect(
            Math.abs(z.z - def.centerZ) + (z.height ?? def.slotHeight) / 2,
          ).toBeLessThanOrEqual(depth / 2);
        }
      }
    }
  });

  test(`${name} の両席で見本の山札から引いて出して捨てる`, () => {
    const def = boardPresets[name](1.6);
    for (const seat of ["self", "opponent"] as const) {
      const zones = zonesOf(def, seat);
      const start = sampleSetup(def, seat);
      const deck = primary(zones, "stack").id;
      const pile = primary(zones, "pile").id;
      const id = cardsAt(start, deck).at(-1);
      const slot = slots(zones).find((z) => start.zones[z.id] === null);
      if (id === undefined || !slot) throw new Error("山札か空き枠がない");
      const drawn = draw(start, zones);
      expect(drawn.hand).toEqual([...start.hand, id]);
      expect(drawn.zones).toEqual({ ...start.zones, [deck]: cardsAt(start, deck).slice(0, -1) });
      const played = play(drawn, zones, id, slot.id);
      expect(played.hand).toEqual(start.hand);
      expect(played.zones).toEqual({
        ...drawn.zones,
        [slot.id]: { id, sideways: false, back: false },
      });
      const discarded = discardCard(played, zones, id);
      expect(discarded.zones).toEqual({ ...drawn.zones, [pile]: [...cardsAt(start, pile), id] });
    }
  });
}

import { type BoardDef, defaultBoard, row } from "./board-def";
import { primary } from "./board-state";

// 手札が後列にかからないよう、卓の前後に余白を取る。
function base(aspect: number) {
  const def = defaultBoard(aspect);
  const rear = { z: 1.38, labelAt: "toward-center" } as const;
  const deck = { ...primary(def.self, "stack"), ...rear };
  const discard = { ...primary(def.self, "pile"), ...rear };
  return { def: { ...def, depth: 13.5 }, deck, discard, gap: deck.x / 2 };
}

function twoRows(aspect: number): BoardDef {
  const { def, deck, discard, gap } = base(aspect);
  return {
    ...def,
    self: [
      ...row(4, { z: -0.94, gap, label: "前列", idPrefix: "front" }),
      ...row(3, { z: deck.z, gap, label: "後列", idPrefix: "rear" }),
      deck,
      discard,
    ],
  };
}

function extraStacks(aspect: number): BoardDef {
  const { def, deck, discard, gap } = base(aspect);
  return {
    ...def,
    self: [
      ...row(3, { z: -0.94, gap, label: "場", idPrefix: "field" }),
      deck,
      { ...deck, id: "deck2", x: gap },
      discard,
      { ...discard, id: "reserve", x: -gap, label: "控え" },
    ],
  };
}

export const presetNames = ["既定", "2 列", "束を足した形"] as const;
export const boardPresets = {
  既定: defaultBoard,
  "2 列": twoRows,
  束を足した形: extraStacks,
} satisfies Record<(typeof presetNames)[number], (aspect: number) => BoardDef>;

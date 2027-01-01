import { expect, test } from "bun:test";
import { shines } from "./materials";
import { RARITY_SHINE } from "./rarity-shine";

test("レア度の表には n・r・sr・ur がそろう", () => {
  expect(Object.keys(RARITY_SHINE).sort()).toEqual(["n", "r", "sr", "ur"]);
});

test("どのレア度も一覧にある光り方を使い、強さは 0 以上 1 以下になる", () => {
  const names = shines.map(({ name }) => name);
  for (const { shine, strength } of Object.values(RARITY_SHINE)) {
    expect(names).toContain(shine);
    expect(strength).toBeGreaterThanOrEqual(0);
    expect(strength).toBeLessThanOrEqual(1);
  }
});

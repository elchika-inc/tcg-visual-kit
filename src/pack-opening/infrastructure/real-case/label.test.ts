import { expect, test } from "bun:test";
import { cardName } from "../../../shared/domain/card-face";
import { slabLabel } from "./label";

test("札を作る → 名前と大文字のレアリティを別の行に出す", () => {
  expect(slabLabel({ name: cardName, rarity: "ur" })).toEqual(["サンプルカード", "UR ・ 封入済み"]);
});

import { expect, test } from "bun:test";
import { cardName } from "../../../shared/domain/card-face";
import { boardLayout as testLayout } from "../board-layout";
import { cardsAt, flip, primary, sampleSetup, slotCards } from "../board-state";
import {
  bannerAt,
  bannerModes,
  canCut,
  cropFor,
  cutAt,
  cutModes,
  originalCutModes,
  visibleCardFor,
} from "./screen-overlay";

const layout = testLayout(1),
  def = layout.def,
  zones = layout.zones,
  otherZones = layout.opponent.zones;
const initialBoard = () => sampleSetup(def, "self");
const initialOpponent = () => sampleSetup(def, "opponent");

const frame = { width: 1100, height: 800 };
for (const mode of [...bannerModes, ...originalCutModes.slice(1)]) {
  const banner = mode === "横から流れる" || mode === "中央でひらく";
  const at = (t: number, size = frame) =>
    banner ? bannerAt(mode, t, size) : cutAt(mode, t * 0.9, size);
  test(`${mode} で開始前・終了以降 → 表示しない`, () => {
    for (const t of [-0.1, 1, 2, NaN]) expect(at(t)).toBeUndefined();
  });
  test(`${mode} の停止中 → 位置と大きさが一定で同じ時刻の値が一致する`, () => {
    const start = banner ? 0.25 : 0.2;
    for (const t of [start, 0.5, 0.75]) {
      expect({ ...at(t), t: 0 }).toEqual({ ...at(start), t: 0 });
      expect(at(t)).toEqual(at(t));
    }
  });
  test(`${mode} の入場と退場 → 一方向に進む`, () => {
    const slide = mode === "横から流れる" || mode === "斜めの帯";
    for (const [start, direction, length] of [
      [0, 1, banner ? 0.25 : 0.2],
      [0.75, -1, 0.25],
    ] as const) {
      const step = length / 20;
      for (let i = 1; i < 20; i++) {
        const a = at(start + step * (i - 1)),
          b = at(start + step * i);
        if (!a || !b) throw Error("途中で消えた");
        if (slide) expect(b.x).toBeGreaterThan(a.x);
        else expect((b.height - a.height) * direction).toBeGreaterThan(0);
        expect((b.opacity - a.opacity) * direction).toBeGreaterThan(0);
      }
    }
  });
  test(`${mode} で幅・高さがゼロや微小 → 有限で負の寸法を返さない`, () => {
    for (const width of [0, 0.01, 390])
      for (const height of [0, 0.01, 844])
        for (const t of [0, 0.1, 0.5, 0.99]) {
          const box = at(t, { width, height });
          expect(Object.values(box ?? {}).every(Number.isFinite)).toBe(true);
          expect(box?.width).toBeGreaterThanOrEqual(0);
          expect(box?.height).toBeGreaterThanOrEqual(0);
        }
  });
}
test("なし → どの時刻もカットインが見えない", () => {
  for (let i = -10; i <= 110; i++) expect(cutAt("なし", i / 100, frame)).toBeUndefined();
});
test("効果を使う → 着地だけの再生となしを除いてカットインを始める", () => {
  for (const mode of cutModes) {
    expect(canCut("effect", true, mode)).toBe(false);
    expect(canCut("effect", false, mode)).toBe(mode !== "なし");
    expect(canCut("attack", false, mode)).toBe(false);
  }
});
test("絵と同じ比の箱 → 絵の全体を切り出す", () => {
  expect(cropFor(630, 880, 630 / 880)).toEqual({ x: 0, y: 0, width: 630, height: 880 });
});
test("横長の箱 → 幅いっぱいで上下の中央を切り出し、比が箱と同じ", () => {
  const crop = cropFor(630, 880, 3);
  expect(crop).toEqual({ x: 0, y: 335, width: 630, height: 210 });
});
test("絵より縦長の箱 → 高さいっぱいで左右の中央を切り出す", () => {
  expect(cropFor(630, 880, 0.5)).toEqual({ x: 95, y: 0, width: 440, height: 880 });
});
test("大きさか比が 0・負・NaN・無限大 → 切り出さない", () => {
  const cases: [number, number, number][] = [
    [0, 880, 1],
    [630, 0, 1],
    [630, 880, 0],
    [630, 880, -1],
    [NaN, 880, 1],
    [630, 880, NaN],
    [630, 880, Infinity],
  ];
  for (const [w, h, r] of cases) expect(cropFor(w, h, r)).toBeUndefined();
});

test("自分の手札・両側の表向きの場 → 読み込み後だけ絵と題を返す", () => {
  const self = initialBoard();
  const opponent = initialOpponent();
  for (const id of [
    ...self.hand,
    ...[...slotCards(self, zones), ...slotCards(opponent, otherZones)].flatMap((c) =>
      c && !c.back ? [c.id] : [],
    ),
  ]) {
    expect(visibleCardFor(id, self, opponent, undefined, layout)).toBeUndefined();
    expect(visibleCardFor(id, self, opponent, id.toString(), layout)).toEqual({
      image: id.toString(),
      title: cardName,
    });
  }
});

test("自分と相手の裏向き・相手の手札・場を離れたカード → 絵も題も返さない", () => {
  const self = flip(initialBoard(), zones, 0);
  const opponent = initialOpponent();
  for (const id of [
    0,
    ...opponent.hand,
    ...slotCards(opponent, otherZones).flatMap((c) => (c?.back ? [c.id] : [])),
    ...cardsAt(self, primary(zones, "pile").id),
    -1,
  ]) {
    expect(visibleCardFor(id, self, opponent, "絵", layout)).toBeNull();
  }
});

test("集中線の開始前・終了以降・不正な時刻や寸法 → 表示しない", () => {
  for (const age of [-1, NaN, 1.1, 2]) expect(cutAt("集中線", age, frame)).toBeUndefined();
  for (const n of [-1, NaN, 0, Infinity]) {
    expect(cutAt("集中線", 0.3, { ...frame, width: n })).toBeUndefined();
    expect(cutAt("集中線", 0.3, { ...frame, height: n })).toBeUndefined();
  }
});
test("集中線の停止中 → 短辺の6割の絵は中央に止まり、線だけ8度回る", () => {
  for (const size of [frame, { width: 390, height: 844 }]) {
    for (let i = 0; i <= 70; i++) {
      const age = (15 + i) / 100;
      const box = cutAt("集中線", age, size);
      expect(box).toEqual(cutAt("集中線", age, size));
      const h = Math.min(size.width, size.height) * 0.6;
      expect(box).toEqual({
        t: age / 1.1,
        x: size.width / 2,
        y: size.height / 2,
        width: (h * 63) / 88,
        height: h,
        angle: 0,
        opacity: 1,
        rotation: expect.closeTo((8 * i) / 70, 8),
      });
    }
  }
});
test("集中線の入りと出 → 0.15秒で現れ、0.85秒から0.25秒で消える", () => {
  for (let i = 0; i < 110; i++) {
    const box = cutAt("集中線", i / 100, frame);
    expect(box?.opacity).toBeCloseTo(Math.min(1, i / 15, (110 - i) / 25), 8);
  }
});

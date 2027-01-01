import { expect, test } from "bun:test";
import { createScreenLayer } from "../../infrastructure/staging/screen-overlay-layer";
import { boardLayout as testLayout } from "../board-layout";
import { flip, sampleSetup, slotCards } from "../board-state";
import { cutAt, visibleCardFor } from "./screen-overlay";
import { streaksAt } from "./streaks";

const frame = { width: 1100, height: 900 };
const at = (t: number) => streaksAt(t, frame);

const layout = testLayout(1),
  def = layout.def,
  zones = layout.zones,
  otherZones = layout.opponent.zones;
const initialBoard = () => sampleSetup(def, "self");
const initialOpponent = () => sampleSetup(def, "opponent");

test("暗幕の開始・停止・終了 → 不透明度が単調に増減する", () => {
  expect([0, 0.15, 0.7, 1].map((t) => at(t).shade)).toEqual([0, 0.44, 0.44, 0]);
  for (let i = 1; i <= 100; i++) {
    const delta = at(i / 100).shade - at((i - 1) / 100).shade;
    if (i <= 15) expect(delta).toBeGreaterThan(0);
    else if (i <= 70) expect(delta).toBe(0);
    else expect(delta).toBeLessThan(0);
  }
});

test("走る線の両端 → 逆の傾きで時間をずらし、各帯の3割で最も濃くなる", () => {
  expect(at(0).lines.map((l) => l.color)).toEqual(
    Array(3).fill(["#f08a24", "#f08a24", "#f3edca"]).flat(),
  );
  for (const [i, start, end, angle] of [
    [0, 0, 0.55, -14],
    [8, 0.096, 0.646, 14],
  ] as const) {
    const line = (t: number) => {
      const value = at(t).lines[i];
      if (!value) throw Error("帯がない");
      return value;
    };
    expect(line(start)).toMatchObject({ x: -60, angle, opacity: 0, y: 8 + i * 10 });
    expect(line(start + 0.001).opacity).toBeGreaterThan(0);
    expect(line(start + 0.165).opacity).toBeCloseTo(0.9, 10);
    expect(line(start + 0.275).x).toBeGreaterThan(-10);
    expect(line(end - 0.001).opacity).toBeGreaterThan(0);
    expect(line(end).x).toBeCloseTo(40, 8);
    expect(line(end).opacity).toBeCloseTo(0, 8);
  }
});

test("円い印の出入り → 回転して等倍で止まり、縮んで消える", () => {
  for (const [t, scale, angle, opacity] of [
    [0, 1.6, -20, 0],
    [0.22, 1, 0, 0.85],
    [0.75, 1, 0, 0.7],
    [1, 0.8, 0, 0],
  ] as const)
    expect(at(t).circle).toMatchObject({ scale, angle, opacity });
});

test("カードの出入り → 1.04倍まで行き過ぎ、等倍に戻るまで透けない", () => {
  for (const [t, y, scale, opacity] of [
    [0, 18, 0.6, 0],
    [0.25, -2, 1.04, 1],
    [0.72, 0, 1, 1],
    [1, 30, 0.35, 0],
  ] as const) {
    expect(at(t).card.y).toBeCloseTo(y, 10);
    expect(at(t).card.scale).toBeCloseTo(scale, 10);
    expect(at(t).card.opacity).toBe(opacity);
  }
  for (let i = 0; i <= 1000; i++) {
    const card = at(i / 1000).card;
    expect(card.scale).toBeLessThanOrEqual(1.04);
    if (i >= 250 && i <= 720) expect(card.opacity).toBe(1);
  }
});

test("題の札 → 左から遅れて現れ、カードの退場とともに消える", () => {
  for (let i = 0; i <= 100; i++) {
    const { x, opacity } = at(i / 100).title;
    if (i <= 18) expect([x, opacity]).toEqual([-8, 0]);
    if (i >= 32 && i <= 72) expect([x, opacity]).toEqual([0, 1]);
  }
  expect(at(1).title.opacity).toBe(0);
});

test("卓の大きさと時刻 → 高さの上限を守り、巻き戻しても同じ値になる", () => {
  for (const [width, height, h, diameter] of [
    [1100, 900, 420, 280],
    [500, 600, 312, 204],
    [390, 844, 300, 200],
    [390, 600, 252, 168],
  ] as const) {
    const size = { width, height };
    const box = streaksAt(0.5, size);
    expect(box.height).toBe(h);
    expect(box.width).toBeCloseTo((h * 63) / 88);
    expect(box.circle.diameter).toBeCloseTo(diameter);
    const snapshot = cutAt("走る線", 0.49, size);
    expect(snapshot).toMatchObject(box);
    cutAt("走る線", 0.9, size);
    expect(cutAt("走る線", 0.49, size)).toEqual(snapshot);
  }
});

test("走る線の開始前・0.98秒以降・不正な時刻や寸法 → 表示しない", () => {
  for (const age of [-1, NaN, 0.98, 1]) expect(cutAt("走る線", age, frame)).toBeUndefined();
  for (const n of [0, -1, NaN, Infinity]) {
    expect(cutAt("走る線", 0.2, { ...frame, width: n })).toBeUndefined();
    expect(cutAt("走る線", 0.2, { ...frame, height: n })).toBeUndefined();
  }
});

test("走る線で裏向き・相手の手札 → 絵も題も表示せず、読み込み待ちだけ時計を進める", () => {
  const self = flip(initialBoard(), zones, 0);
  const opponent = initialOpponent();
  const layer = createScreenLayer((node) => node);
  const labels: unknown[] = [];
  for (const id of [
    0,
    ...opponent.hand,
    ...slotCards(opponent, otherZones).flatMap((c) => (c?.back ? [c.id] : [])),
    ...self.hand,
  ]) {
    layer.cut(id, "走る線", 0, (i) =>
      visibleCardFor<HTMLImageElement>(i, self, opponent, undefined, layout),
    );
    layer.draw(frame as DOMRect, labels, () => undefined);
    expect(layer.active).toBe(self.hand.includes(id));
    layer.begin(0.98, false);
    layer.draw(frame as DOMRect, labels, () => undefined);
    expect(layer.active).toBe(false);
    expect(labels).toEqual([]);
  }
});

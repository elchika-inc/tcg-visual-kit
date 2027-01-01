import { expect, test } from "bun:test";
import { Group, PerspectiveCamera, Quaternion, Scene, Vector3 } from "three";
import { createEffectLayer } from "../../infrastructure/staging/effect-layer";
import { createStrikeLayer } from "../../infrastructure/staging/strike-layer";
import { cardHeight } from "../board-layout";
import { parts, scrapAt, scrapCount, slashAt } from "./effects";
import { motions, originalMotions, samplePose } from "./motion";
import { hitDirection, recoilAt, strike, strikeAt } from "./strike";

const origin = { position: new Vector3(0, 0.1, 0), rotation: new Quaternion(), scale: 1 };
const view = { camera: new Vector3(), target: new Vector3(3, 0.1, -4) };
const direction = hitDirection(origin.position, view.target);
function sample(seconds: number) {
  return samplePose(strike, origin, origin, seconds / strike.duration, false, false, view);
}
test("溜めて叩くを選ぶ → 既存の末尾に続き、溜め終わりと着地に鳴る", () => {
  expect(motions.attack).toEqual([
    ...originalMotions.attack,
    strike,
    expect.objectContaining({ action: "attack", name: "引いて突進" }),
  ]);
  expect(strike.duration).toBe(0.915);
  expect(Math.abs(strike.landing - 0.448)).toBeLessThan(0.002);
  expect(strike.sounds).toEqual([
    [0.25, "whoosh"],
    [0.41, "pop"],
  ]);
  for (const motion of originalMotions.attack) {
    expect(samplePose(motion, origin, origin, 0.5, false, false, view).stretch).toBeUndefined();
  }
});

test("溜め → 最後の3割だけ震え、距離の12%下がって浮く", () => {
  for (let i = 0; i <= 175; i++) expect(strikeAt(i / 1000).offset).toBe(0);
  expect(strikeAt(0.21).offset).not.toBe(0);
  const pose = sample(0.25);
  expect(pose.scale).toBeCloseTo(1.13);
  expect(pose.position.y).toBeGreaterThan(0.1);
  expect(pose.position.x).toBeCloseTo(-0.36);
  expect(pose.position.z).toBeCloseTo(0.48);
});

test("突き → 時刻の2.3乗で進み、終端が最速で縦に伸びる", () => {
  const fraction = (seconds: number) => (strikeAt(seconds).turn + 0.15) / 1.15;
  expect(fraction(0.33)).toBeCloseTo(0.5 ** 2.3, 8);
  const speeds = Array.from(
    { length: 16 },
    (_, i) => fraction(0.26 + i * 0.01) - fraction(0.25 + i * 0.01),
  );
  expect(speeds.at(-1)).toBe(Math.max(...speeds));
  const pose = sample(0.41);
  expect(pose.position.z).toBeCloseTo(-3.2);
  expect(pose.stretch?.forward).toBeCloseTo(1.1);
  expect(pose.stretch?.across).toBeCloseTo(0.94);
});

test("止めから戻り → めり込んでつぶれ、弧の中央で最も横に出て元に戻る", () => {
  expect(sample(0.45).stretch).toMatchObject({ forward: 0.93, across: 1.05 });
  expect(sample(0.45).position.z).toBeLessThan(-3.2);
  expect(strikeAt(0.515).offset).toBe(0.04);
  expect(strikeAt(0.515).stretch).toBeUndefined();
  const arcs = Array.from({ length: 41 }, (_, i) => strikeAt(0.515 + i * 0.01).lateral ?? 0);
  expect(arcs.indexOf(Math.max(...arcs))).toBe(20);
  expect(arcs[20]).toBeCloseTo(0.15);
  expect(sample(0.915)).toEqual(origin);
  expect(strikeAt(0.915)).toMatchObject({ height: 0, scale: 1, turn: 0 });
});

test("押される → 対象があるときだけ着地で光り、縮んで押し戻される", () => {
  expect(recoilAt(0, hitDirection(origin.position))).toBeUndefined();
  const rest = { offset: 0, angle: 0, scale: 1, flash: 0 };
  expect(recoilAt(-0.01, direction)).toEqual(rest);
  expect(recoilAt(0, direction)).toMatchObject({ flash: 1, scale: 0.975 });
  expect(recoilAt(0.04, direction)?.flash).toBe(0);
  expect(recoilAt(0.09, direction)?.offset).toBeGreaterThan(0);
  expect(recoilAt(0.286, direction)).toEqual(rest);
});

test("押されるの減衰 → 逆向きの2つ目の山は1つ目より小さい", () => {
  const values = Array.from({ length: 181 }, (_, i) => recoilAt(0.105 + i / 1000, direction));
  const offsets = values.map((v) => v?.offset ?? 0);
  const first = Math.max(...offsets);
  const second = Math.min(...offsets);
  expect(second).toBeLessThan(0);
  expect(offsets.indexOf(second)).toBeGreaterThan(offsets.indexOf(first));
  expect(-second).toBeLessThan(first * 0.5);
  expect(Math.max(...values.map((v) => Math.abs(v?.angle ?? 0)))).toBeLessThanOrEqual(0.17);
});

test("斬撃 → 斬り跡が伸び、太さを保ってから消える", () => {
  expect(parts("斬撃")).toEqual(["斬り跡", "紙片"]);
  expect(slashAt(0.015)?.length).toBeCloseTo(0.65 * cardHeight);
  expect(slashAt(0.03)?.length).toBeCloseTo(1.3 * cardHeight);
  expect(slashAt(0.155)?.width).toBeCloseTo(slashAt(0.03)?.width ?? 0);
  expect(slashAt(0.25)?.opacity).toBeLessThan(1);
  expect(slashAt(0.315)).toBeUndefined();
});

test("紙片 → 14枚が扇の中で減速して寿命で消える", () => {
  expect(scrapCount).toBe(14);
  for (let i = 0; i < scrapCount; i++) {
    const scrap = scrapAt(i, 0);
    if (!scrap) throw Error("紙片がない");
    expect(Math.abs(scrap.angle)).toBeLessThanOrEqual((72 * Math.PI) / 180);
    expect(scrap.life).toBeGreaterThanOrEqual(0.35);
    expect(scrap.life).toBeLessThanOrEqual(0.75);
    expect(scrapAt(i, scrap.life)).toBeUndefined();
    let speed = scrap.speed;
    for (let t = 0.01; t < scrap.life; t += 0.01) {
      const next = scrapAt(i, t);
      expect(next).toEqual(scrapAt(i, t));
      expect(next?.speed).toBeLessThan(speed);
      speed = next?.speed ?? 0;
    }
  }
});

test("時刻を再指定する → 負数やNaNでも有限で同じ値になり、幅0なら斬撃は出ない", () => {
  for (const t of [-1, NaN, 0.1, 0.44, 0.8]) {
    const read = () => [sample(t), strikeAt(t), recoilAt(t, direction), slashAt(t), scrapAt(0, t)];
    expect(read()).toEqual(read());
    JSON.stringify(read(), (_, v) => {
      if (typeof v === "number") expect(Number.isFinite(v)).toBe(true);
      return v;
    });
  }
  const layer = createEffectLayer(new Scene());
  layer.begin(0, false, true, 0);
  layer.start("斬撃", new Vector3(), 0);
  expect(layer.update(new PerspectiveCamera(45, 0))).toBe("");
  layer.dispose();
});

for (const inspecting of [false, true]) {
  const condition = inspecting ? "攻撃中に拡大表示する" : "溜めの途中で攻撃を取り消す";
  test(`${condition} → 着地時刻を過ぎても対象が光らず動かない`, () => {
    const canvas = { dataset: {} } as HTMLCanvasElement;
    const layer = createStrikeLayer(canvas);
    const group = new Group();
    const target = new Group();
    const run = {
      action: "attack" as const,
      id: 0,
      motion: strike,
      from: origin,
      to: origin,
      view,
      other: false,
      landing: false,
    };
    let flashes = 0;
    const light = () => {
      flashes++;
    };
    layer.begin(0, false, true);
    layer.draw(run, group, origin, 0.2 / strike.duration, target, true);
    layer.react(light);
    layer.end();
    layer.begin(0.22, false, !inspecting);
    if (inspecting) layer.draw(run, group, origin, 0.42 / strike.duration, target, true);
    expect(layer.react(light)).toBe(false);
    expect(flashes).toBe(0);
    expect(target.position.length()).toBe(0);
    expect(target.scale.x).toBe(1);
    layer.end();
  });
}

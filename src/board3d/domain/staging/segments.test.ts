import { expect, test } from "bun:test";
import { PerspectiveCamera, Quaternion, Vector3 } from "three";
import { createPlayer } from "../../application/staging/player";
import { impactAt } from "./camera-rig";
import { motions, samplePose, towardFront } from "./motion";
import { descentTiming, segmentedMotions } from "./segmented-motions";
import { easing, track } from "./segments";

test("区間の前・境界・待ち・終了後 → 値がつながり端で止まる", () => {
  const value = track(2, [100, 5, easing.fly], [80, 5], [100, -3, easing.drop]);
  expect(value(-1)).toBe(2);
  for (const ms of [100, 130, 180]) expect(value(ms)).toBe(5);
  for (const ms of [100, 180, 280]) {
    expect(value(ms - 1e-6)).toBeCloseTo(value(ms), 5);
    expect(value(ms + 1e-6)).toBeCloseTo(value(ms), 5);
  }
  expect(value(300)).toBe(-3);
});

test("空・長さゼロ・NaN → 始点か即時の行き先を返す", () => {
  expect(track(2)(100)).toBe(2);
  expect(track(2, [0, 4])(0)).toBe(4);
  expect(track(2, [0, 4])(NaN)).toBe(2);
});

test("全緩急の端 → 0 と 1 に一致する", () => {
  for (const ease of Object.values(easing)) {
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
  }
});
test("落とす・弾性 → 途中で 1 を越える", () => {
  expect(easing.drop(0.6)).toBeGreaterThan(1);
  expect(easing.elastic(0.4)).toBeGreaterThan(1);
  expect(easing.elastic(0.85)).toBeLessThan(1);
});
test("遠くへ飛ぶ → 出だしが遅く、x に対応する y を返す", () => {
  expect(easing.fly(0.2)).toBeLessThan(0.2);
  expect(Math.abs(easing.fly(0.3) - 0.3297)).toBeLessThan(0.001);
});

function at(name: string) {
  const m = segmentedMotions.find((m) => m.name === name);
  if (!m) throw Error(name);
  return (ms: number) => m.steps(ms / (1000 * m.duration), false);
}

test("構えて放る → 構えでは移動せず飛行の中ほどが最高で接地時に高さゼロ", () => {
  const step = at("構えて放る");
  for (let ms = 0; ms <= 120; ms++) expect(step(ms).travel).toBe(0);
  expect(step(250).height).toBeCloseTo(1.2);
  for (let ms = 0; ms <= 720; ms++) expect(step(ms).height).toBeLessThanOrEqual(step(250).height);
  expect(step(440).height).toBeCloseTo(0);
});
test("引いて突進 → 引くあいだ、移動の割合が負。命中で最大になり元の位置を越えて戻る", () => {
  const step = at("引いて突進");
  for (let ms = 1; ms <= 90; ms++) expect(step(ms).travel).toBeLessThan(0);
  expect(step(190).travel).toBeCloseTo(0.7);
  for (let ms = 0; ms <= 460; ms++) expect(step(ms).travel).toBeLessThanOrEqual(step(190).travel);
  expect(step(290).travel).toBeLessThan(0);
  expect(step(460).travel).toBe(0);
});
test("持ち上げて返す・めくりながら弧で → 270 ms・222 ms で表裏の境を通る", () => {
  for (const [name, ms] of [
    ["持ち上げて返す", 270],
    ["めくりながら弧で", 222],
  ] as const) {
    const step = at(name);
    expect(step(ms - 1).turn).toBeLessThan(0.5);
    expect(step(ms).turn).toBeCloseTo(0.5);
    expect(step(ms + 1).turn).toBeGreaterThan(0.5);
  }
});
test("立ち上がる → 待機後に 55 度を保ち元へ戻る", () => {
  const step = at("立ち上がる");
  expect(step(120).tilt).toBe(0);
  for (const ms of [340, 500, 700]) expect(step(ms).tilt).toBe(55);
  expect(step(900).tilt).toBe(0);
});

const from = {
  position: new Vector3(0, 0.065, 1),
  rotation: new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2),
  scale: 1,
};
const to = { ...from, position: new Vector3(2, 0.065, 0) };
test("斜めの対象に命中 → 卓の面で対象側に 18 度回し距離の 7 割進む", () => {
  const m = segmentedMotions.find((m) => m.action === "attack");
  if (!m) throw Error("攻撃なし");
  const pose = samplePose(m, from, from, m.landing, false, false, {
    camera: new Vector3(),
    target: to.position,
  });
  expect(pose.position.x).toBeCloseTo(1.4);
  expect(pose.rotation.angleTo(from.rotation)).toBeCloseTo(Math.PI / 10);
  expect(new Vector3(0, 1, 0).applyQuaternion(pose.rotation).x).toBeGreaterThan(0);
});
test("追加した型を逆順でも読む → 選択名は一意で時刻ごとに同じ有限値を返す", () => {
  const camera = new PerspectiveCamera(30, 0);
  for (const m of segmentedMotions) {
    expect(motions[m.action].filter((other) => other.name === m.name)).toHaveLength(1);
    expect(samplePose(m, from, to, 0)).toEqual(from);
    expect(samplePose(m, from, to, 1)).toEqual(to);
    for (const t of [NaN, -1, 0, 0.2, 0.5, 0.8, 1]) {
      const step = m.steps(t, false);
      expect(Object.values(step).every(Number.isFinite)).toBe(true);
      m.steps(1, false);
      expect(m.steps(t, false)).toEqual(step);
      const pose = samplePose(m, from, to, t);
      expect(towardFront(pose, camera, 1)).toEqual(pose);
      expect(
        [...pose.position.toArray(), ...pose.rotation.toArray(), pose.scale].every(Number.isFinite),
      ).toBe(true);
    }
  }
});
test("ドラッグから出す・捨てる → 離した場所から下降し接地音だけを鳴らす", () => {
  for (const motion of segmentedMotions) {
    if (!motion.descentStart) continue;
    const sounds: string[] = [];
    const player = createPlayer((s) => sounds.push(s));
    player.start({ motion, action: motion.action, id: 1, from, to, other: false, landing: true });
    expect(player.advance(1, 0, 1)?.pose).toEqual(from);
    const x = player.advance(1, 0.02, 1)?.pose.position.x;
    expect(x).toBeGreaterThan(0);
    expect(x).toBeLessThan(2);
    expect(player.advance(1, 1, 1)?.pose).toEqual(to);
    expect(sounds).toEqual(["pop"]);
  }
});

test("ドラッグ後の放り・立ち上がり → 下降の60 ms後・起き上がり完了の340 msから衝撃が出る", () => {
  for (const m of segmentedMotions) {
    if (m.action !== "play" && m.action !== "effect") continue;
    const { landing, duration } = descentTiming(m) ?? m;
    const seconds = m.action === "play" ? 0.06 : 0.34;
    expect(landing * duration).toBeCloseTo(seconds);
    expect(impactAt((seconds - 0.01) / duration, landing, duration, "中").amplitude).toBe(0);
    expect(
      impactAt((seconds + 0.01) / duration, landing, duration, "中").amplitude,
    ).toBeGreaterThan(0);
  }
});

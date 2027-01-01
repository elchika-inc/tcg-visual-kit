import { expect, test } from "bun:test";
import { PerspectiveCamera, Quaternion, Spherical, Vector3 } from "three";
import { createPlayer, nextElapsed, takePlaybackDelta } from "../../application/staging/player";
import { boardLayout, opponentHand, viewDistance, viewTargetZ } from "../board-layout";
import { poseAt, poseModes } from "./camera-pose";
import { cameraRig, impactAt, offset, originalCameraModes } from "./camera-rig";
import { motions } from "./motion";
import { lineLead } from "./overlay";
import { pauseFor, playbackAt } from "./playback";

const home = { tilt: 0, zoom: 0, x: 0, y: 0 };
for (const [mode, time, tilt, zoom, x, y] of [
  ["身を乗り出す", 0.4, 2, 0.04, 0.05, 0],
  ["回り込む", 0.35, -3, 0.1, 0.12, 0.12],
  ["とどめ", 0.88, 4, 0.1, 0, 0.06],
] as const) {
  test(`${mode}の入りが終わる → 強さに応じて構えを保ち、戻りきったあとで0`, () => {
    for (const [strength, scale] of [
      ["弱", 0.5],
      ["中", 1],
      ["強", 1.5],
    ] as const) {
      const at = (t: number) => poseAt(mode, t, 0.5, 1, strength, 1, 1);
      expect(at(-1)).toEqual(home);
      expect(at(time)).toEqual({
        tilt: tilt * scale,
        zoom: zoom * scale,
        x: x * scale,
        y: y * scale,
      });
      expect(at(1)).toEqual(at(time));
      expect(Math.abs(at(1.2).tilt)).toBeLessThan(Math.abs(at(1).tilt));
      expect(at(1.5)).toEqual(home);
    }
  });
  test(`${mode}の入りの途中で終了 → 連続して戻る`, () => {
    const at = (t: number) => poseAt(mode, t, 0.1, 0.2, "中", 1, 1);
    expect(at(0.2).tilt).not.toBe(0);
    expect(at(0.2 + 1e-8).tilt).toBeCloseTo(at(0.2 - 1e-8).tilt, 5);
  });
}
test("行き先が左右・奥・手前・中心 → 画面右と下が正", () => {
  for (const x of [-2, 0, 2])
    for (const z of [-1, 0, 1]) {
      const p = poseAt("回り込む", 0.5, 0.5, 1, "中", x, z);
      expect(Math.sign(p.x)).toBe(Math.sign(x));
      expect(Math.sign(p.y)).toBe(Math.sign(z));
    }
});
test("卓に着く → 900msで引いた所から行き過ぎず定位置", () => {
  const at = (t: number) => poseAt("卓に着く", t, 0.2, 0.4, "中", 0, 0);
  expect(at(0)).toEqual({ ...home, tilt: 22, zoom: -0.35 });
  for (let i = 1; i <= 900; i++)
    expect(at(i / 1000).tilt).toBeLessThanOrEqual(at((i - 1) / 1000).tilt);
  expect(at(0.9)).toEqual(home);
});
test("震える → 命中から260msだけ正負に減衰する", () => {
  const at = (t: number) => poseAt("震える", t, 1, 1, "中", 0, 0);
  expect(at(0.99)).toEqual(home);
  expect(at(1.26)).toEqual(home);
  const samples = Array.from({ length: 260 }, (_, i) => at(1 + i / 1000).tilt);
  expect(Math.min(...samples)).toBeLessThan(0);
  expect(Math.max(...samples.slice(0, 100))).toBeGreaterThan(Math.max(...samples.slice(160)));
  expect(at(1).zoom).toBeCloseTo(0.0036 * Math.sin(0.4), 8);
});
test("同時刻と不正時刻・幅0 → 同じ値か有限の定位置", () => {
  const camera = new PerspectiveCamera(40, 0);
  const rig = cameraRig(camera, new Vector3());
  for (const mode of poseModes) {
    const at = (t: number) => poseAt(mode, t, 0.2, 0.4, "強", 1, -1);
    expect(at(Number.NaN)).toEqual(home);
    expect(at(-1)).toEqual(home);
    expect(at(0.22)).toEqual(at(0.22));
    rig.apply(mode, 0.5, 0.2, new Vector3(), boardLayout(0));
    expect(camera.position.toArray().every(Number.isFinite)).toBe(true);
    rig.restore();
  }
});
test("従来の型を中で半分まで進める → 既存の式と一致", () => {
  expect(originalCameraModes.map((m) => offset(m, 0.5, 0.5, "中"))).toEqual([
    { zoom: 0, pan: 0, roll: 0, shake: 0 },
    { zoom: 0.06, pan: 0.036, roll: 0, shake: 0 },
    { zoom: 0.06, pan: 0.036, roll: 0, shake: 0.008 },
    { zoom: 0, pan: 0, roll: Math.PI / 90, shake: 0 },
  ]);
  expect(impactAt(0.5, 0.5, 1, "中").jitterY).toBe(0.0035);
});
test("停止区間 → 再生の時間が進まない。半速では実時間が倍", () => {
  expect(pauseFor("effect", true)).toBe(0);
  expect(pauseFor("attack", false)).toBe(0);
  for (const [action, duration] of [
    ["play", 0.06],
    ["attack", 0.07],
  ] as const) {
    for (const speed of [1, 0.5, 0.25]) {
      const at = (real: number) => playbackAt(real * speed, pauseFor(action, true), false);
      expect(at(-0.1).elapsed).toBe(-0.1 * speed);
      expect(at(0)).toEqual({ elapsed: 0, rate: 0 });
      expect(at(duration / speed - 1e-6)).toEqual(at(0));
      expect(at(duration / speed + 0.1).elapsed).toBeCloseTo(0.1 * speed, 9);
    }
  }
});
test("停止と減速を連結 → 出入りで倍率が連続し中央は0.3倍", () => {
  const at = (t: number) => playbackAt(t + 0.07, 0.07, true);
  expect(at(0.3).elapsed - at(0.1).elapsed).toBeCloseTo(0.06, 9);
  expect(at(0.42).elapsed).toBeCloseTo(0.168, 9);
  expect(at(0).rate).toBe(1);
  for (const t of [0.06, 0.36, 0.42]) {
    expect(at(t - 1e-8).rate).toBeCloseTo(at(t + 1e-8).rate, 7);
    expect(at(t - 1e-8).elapsed).toBeCloseTo(at(t + 1e-8).elapsed, 7);
  }
  expect(at(0.2)).toEqual(at(0.2));
  expect(at(Number.NaN).elapsed).toBe(0);
  expect(playbackAt(1, 0, false)).toEqual({ elapsed: 1, rate: 1 });
});

function overheadCamera() {
  const camera = new PerspectiveCamera(40, 1.6, 0.1, 150);
  const layout = boardLayout(camera.aspect);
  const target = new Vector3(0, 0, viewTargetZ);
  const distance = viewDistance(layout, camera.aspect, camera.fov, 0.0001);
  camera.position.setFromSpherical(new Spherical(distance, 0.0001, 0)).add(target);
  camera.lookAt(target);
  return { camera, layout, target, rig: cameraRig(camera, target) };
}

test("卓の四隅が外れてもカードの中心が収まる → 構えを縮めない", () => {
  const { camera, layout, target, rig } = overheadCamera();
  const shot = rig.apply("回り込む", 0.5, 0.65, new Vector3(1, 0, -0.84), layout, "中", [target]);
  camera.updateMatrixWorld();
  expect(shot?.ratio).toBe(1);
  expect(
    new Vector3(layout.width / 2, 0, layout.centerZ - layout.depth / 2).project(camera).y,
  ).toBeGreaterThan(1);
  expect(Math.abs(target.clone().project(camera).y)).toBeLessThan(1);
});

test("強で画面端のカードの中心が外れる → 構えを縮め、最初から外の札は制約に含めない", () => {
  const { camera, layout, target, rig } = overheadCamera();
  const edge = new Vector3(-10, 0, target.z);
  const outside = new Vector3(-20, 0, target.z);
  camera.updateMatrixWorld();
  expect(edge.clone().project(camera).x).toBeGreaterThan(-1);
  expect(outside.clone().project(camera).x).toBeLessThan(-1);
  for (const mode of ["身を乗り出す", "回り込む", "とどめ"] as const) {
    const center = mode === "とどめ" ? new Vector3(0, 0, -8) : edge;
    const shot = rig.apply(mode, 0.9, 0.5, new Vector3(1, 0, -0.84), layout, "強", [
      center,
      outside,
    ]);
    camera.updateMatrixWorld();
    expect(shot?.ratio).toBeGreaterThan(0);
    expect(shot?.ratio).toBeLessThan(1);
    const ndc = center.clone().project(camera);
    expect(Math.max(Math.abs(ndc.x), Math.abs(ndc.y))).toBeLessThanOrEqual(1);
    rig.restore();
  }
});

test("真上から手前へ回り込む → 卓の奥にある相手の手札の中心が収まる", () => {
  const { camera, layout, rig } = overheadCamera();
  const shot = rig.apply(
    "回り込む",
    0.5,
    0.65,
    new Vector3(1, 0, -0.84),
    layout,
    "中",
    [],
    1,
    undefined,
    0.5,
    5,
  );
  camera.updateMatrixWorld();
  expect(shot?.ratio).toBeLessThan(1);
  for (const { x, y, z } of opponentHand(5)) {
    const center = new Vector3(x, y, z).project(camera);
    expect(Math.max(Math.abs(center.x), Math.abs(center.y))).toBeLessThanOrEqual(1);
  }
});

test("線の繰越と次のコマで命中を越える → 停止中のカメラとカードが命中時刻で一致", () => {
  const player = createPlayer(() => {});
  const from = { position: new Vector3(), rotation: new Quaternion(), scale: 1 };
  const motion = motions.attack[0];
  if (!motion) throw new Error("攻める型がない");
  const run = player.start(
    { id: 0, action: "attack", motion, from, to: from, other: false, landing: false },
    lineLead,
  );
  if (!run) throw new Error("再生が始まらない");
  expect(player.advance(0, lineLead + 0.18, 1)?.t).toBe(0);
  const hit = motion.duration * motion.landing;
  const time = playbackAt(nextElapsed(run, 0.04) - hit, 0.07, false);
  expect(time.rate).toBe(0);
  const dt = takePlaybackDelta(run, hit + time.elapsed - run.elapsed);
  expect(nextElapsed(run, dt)).toBeCloseTo(hit, 9);
  expect(player.advance(0, dt, 1)?.t).toBe(motion.landing);
  expect(player.advance(0, 0, 1)?.t).toBe(motion.landing);
});

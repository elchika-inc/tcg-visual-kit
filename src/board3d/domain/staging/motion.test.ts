import { expect, test } from "bun:test";
import { PerspectiveCamera, Quaternion, Vector3 } from "three";
import { createPlayer, progressAt } from "../../application/staging/player";
import { cardHeight, boardLayout as testLayout } from "../board-layout";
import {
  cardsAt,
  discardCard,
  draw,
  flip,
  playBack,
  primary,
  recall,
  restock,
  sampleSetup,
  slotCards,
  slots,
  turn,
} from "../board-state";
import { eventFor, sample } from "./events";
import { actions, motions, original, originalMotions, samplePose, towardFront } from "./motion";

const layout = testLayout(1),
  def = layout.def,
  zones = layout.zones;
const initialBoard = () => sampleSetup(def, "self");

const vacant = Object.fromEntries(slots(zones).map((z) => [z.id, null]));

test("手札に戻す → 場から末尾へ移し、両側の番号を返す。場にない番号なら不変", () => {
  const s = initialBoard();
  const after = sample(s, "recall", def);
  expect(after.hand).toEqual([...s.hand, 0]);
  expect(slotCards(after, zones)[0]).toBeNull();
  expect(s).toEqual(initialBoard());
  expect(recall(s, zones, 4)).toBe(s);
  for (const other of [true, false])
    expect(eventFor(s, after, def, other)).toEqual({ action: "recall", id: 0, other });
});
test("効果を使う → 状態は変えず同じ姿勢に戻る", () => {
  const s = initialBoard();
  expect(sample(s, "effect", def)).toBe(s);
  for (const m of motions.effect) {
    expect(samplePose(m, from, from, 0)).toEqual(from);
    expect(
      samplePose(m, from, from, 0.25, false, false, { camera: new Vector3(0, 5, 4) }),
    ).not.toEqual(from);
    expect(samplePose(m, from, from, 1)).toEqual(from);
  }
});
test("対象に取る → 状態を保ち相手のカードが元の位置に戻る", () => {
  const s = initialBoard();
  expect(sample(s, "target", def)).toBe(s);
  for (const m of motions.target) {
    expect(samplePose(m, from, from, 0.125, true)).not.toEqual(from);
    expect(samplePose(m, from, from, 1, true)).toEqual(from);
  }
});
test("攻める → 相手の手前まで進み状態と姿勢が戻る", () => {
  const s = initialBoard();
  expect(sample(s, "attack", def)).toBe(s);
  for (const m of motions.attack) {
    for (const side of [-1, 1]) {
      const origin = { ...from, position: new Vector3(0, 0.1, side) };
      const view = { camera: new Vector3(), target: new Vector3(0, 0.1, -side) };
      expect(
        samplePose(m, origin, origin, m.landing, side < 0, false, view).position.z,
      ).toBeCloseTo(m.name === "引いて突進" ? -0.4 * side : -0.6 * side);
      expect(samplePose(m, origin, origin, 1, side < 0, false, view)).toEqual(origin);
    }
  }
});
test("山札に戻す → 場から一番上に移し、両側の番号を返す。場にない番号なら不変", () => {
  const s = initialBoard();
  const after = sample(s, "restock", def);
  expect(cardsAt(after, primary(zones, "stack").id)).toEqual([
    ...cardsAt(s, primary(zones, "stack").id),
    0,
  ]);
  expect(slotCards(after, zones)[0]).toBeNull();
  expect(s).toEqual(initialBoard());
  expect(restock(s, zones, 4)).toBe(s);
  for (const other of [true, false])
    expect(eventFor(s, after, def, other)).toEqual({ action: "restock", id: 0, other });
});
test("切り分けの2枚目 → 0.1秒待ち、横に出ずに上がる", () => {
  const player = createPlayer(() => {});
  const motion = motions.shuffle[0];
  if (!motion) throw Error("型なし");
  const end = { ...from, position: from.position.clone().setY(0.7) };
  player.start({
    id: -2,
    action: "shuffle",
    motion,
    from,
    to: end,
    other: false,
    landing: false,
    view: { index: 1, stationary: true, camera: new Vector3() },
  });
  expect(player.advance(-2, 0.05, 1)?.pose).toEqual(from);
  expect(player.advance(-2, 0.45, 1)?.pose.position.y).toBeCloseTo(0.55);
  expect(player.advance(-2, 0.4, 1)?.pose).toEqual(end);
});
test("配る → 状態を変えず5枚目も2秒以内に手札へ着く", () => {
  const s = initialBoard();
  expect(sample(s, "deal", def)).toBe(s);
  for (const motion of motions.deal) {
    const delay = (motion.delay ?? 0) * 4;
    expect(progressAt(motion.duration + delay - delay, motion.duration)).toBe(1);
    expect(delay).toBeGreaterThan(0);
    expect(delay + motion.duration).toBeLessThanOrEqual(2);
    const p = createPlayer(() => {});
    p.start({
      id: -5,
      action: "deal",
      motion,
      from,
      to,
      other: false,
      landing: false,
      view: { index: 4, camera: new Vector3() },
    });
    expect(p.advance(-5, delay / 2, 1)?.pose).toEqual(from);
    expect(p.advance(-5, delay / 2 + motion.duration, 1)?.pose).toEqual(to);
  }
});
test("攻める途中に効果を使う → 現在地から飛ばずに枠に戻る", () => {
  for (const m of motions.effect) {
    expect(samplePose(m, from, to, 0.00001).position.distanceTo(from.position)).toBeLessThan(0.001);
    expect(samplePose(m, from, to, 0.99999).position.distanceTo(to.position)).toBeLessThan(0.001);
  }
});
const from = {
  position: new Vector3(1, 0.4, 1),
  rotation: new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2),
  scale: 1,
};
const to = { ...from, position: new Vector3(2, 0.09, 2) };

for (const action of actions) {
  test(`${action} の選択肢 → 既定と複数の型がある`, () => {
    expect(new Set([original, ...motions[action].map((m) => m.name)]).size).toBeGreaterThan(2);
  });
  for (const motion of motions[action]) {
    test(`${action + motion.name} の始点から終点 → 端点と厚みを守り、同じ姿勢でも有限`, () => {
      expect(samplePose(motion, from, to, 0)).toEqual(
        motion.lightPlate ? { ...to, scale: 0 } : from,
      );
      expect(samplePose(motion, from, to, 1)).toEqual(to);
      for (let i = 0; i <= 100; i++) {
        const t = i / 100;
        const pose = samplePose(motion, from, to, t);
        for (const x of [-0.5, 0.5])
          for (const y of [-cardHeight / 2, cardHeight / 2])
            for (const z of [-0.028, 0.002]) {
              const corner = new Vector3(x, y, z)
                .multiplyScalar(pose.scale)
                .applyQuaternion(pose.rotation)
                .add(pose.position);
              expect(corner.y).toBeGreaterThanOrEqual(-1e-9);
            }
        const same = samplePose(motion, from, from, t);
        expect(
          [...same.position.toArray(), ...same.rotation.toArray(), same.scale].every(
            Number.isFinite,
          ),
        ).toBe(true);
        const mirrored = samplePose(
          motion,
          { ...from, position: from.position.clone().negate().setY(0.4) },
          { ...to, position: to.position.clone().negate().setY(0.09) },
          t,
          true,
        );
        expect(mirrored.position.x).toBeCloseTo(-pose.position.x);
        expect(mirrored.position.z).toBeCloseTo(-pose.position.z);
      }
    });
  }
}
test("ドラッグから着地 → 離した姿勢から型別に下り、叩きつける音の時点で枠に届く", () => {
  const mid = motions.play.map((m) => samplePose(m, from, to, 0.5, false, true).position);
  expect(new Set(mid.map((v) => v.x)).size).toBe(3);
  const slam = motions.play.find((m) => m.name === "叩きつける");
  if (!slam) throw Error("型がない");
  expect(samplePose(slam, from, to, 0, false, true)).toBe(from);
  expect(
    samplePose(slam, from, to, 0.5, false, true).position.distanceTo(to.position),
  ).toBeLessThan(1e-8);
});
test("伏せる → 番号と側を返し、元の手札を保つ。埋まった枠や手札外なら変わらない", () => {
  const s = initialBoard();
  const after = sample(s, "back", def);
  expect(after.hand).toEqual([5, 6, 7, 8]);
  expect(slotCards(after, zones)[1]).toEqual({ id: 4, back: true, sideways: false });
  expect(s).toEqual(initialBoard());
  expect(playBack(s, zones, 4, "field0")).toBe(s);
  expect(playBack(s, zones, 40, "field1")).toBe(s);
  for (const other of [true, false])
    expect(eventFor(s, after, def, other)).toEqual({ action: "back", id: 4, other });
});
test("出す → 番号と側を返す", () => {
  const s = initialBoard();
  for (const other of [true, false])
    expect(eventFor(s, sample(s, "play", def), def, other)).toEqual({
      action: "play",
      id: 4,
      other,
    });
});
test("引く → 番号と側を返す", () => {
  const state = initialBoard();
  for (const other of [true, false])
    expect(eventFor(state, draw(state, zones), def, other)).toEqual({
      id: 40,
      action: "draw",
      other,
    });
});
test("同じ状態・場が空 → 動作なし", () => {
  const s = initialBoard();
  expect(eventFor(s, s, def)).toBeUndefined();
  const empty = { ...s, zones: { ...s.zones, ...vacant } };
  for (const action of ["turn", "wake", "flip", "discard"] as const)
    expect(sample(empty, action, def)).toBe(empty);
});
test("場から捨てる → 番号と側が一致し、ドラッグ着地でも有限", () => {
  const s = initialBoard(),
    after = sample(s, "discard", def);
  expect(after).toEqual(discardCard(s, zones, 0));
  for (const other of [true, false])
    expect(eventFor(s, after, def, other)).toEqual({ id: 0, action: "discard", other });
  for (const motion of motions.discard) {
    const pose = samplePose(motion, from, to, 0.5, false, true);
    expect(pose.scale).toBe(1);
    expect(pose.position.y).toBeGreaterThan(to.position.y);
    expect(pose.position.y).toBeLessThan(from.position.y);
  }
});
test("寝かせる・起こす → 適切な向きのカードの番号と側を返す", () => {
  const s = initialBoard();
  expect(sample(s, "turn", def)).toEqual(turn(s, zones, 0, true));
  expect(sample(s, "wake", def)).toEqual(turn(s, zones, 2, false));
  for (const other of [true, false]) {
    expect(eventFor(s, sample(s, "turn", def), def, other)).toEqual({
      id: 0,
      action: "turn",
      other,
    });
    expect(eventFor(s, sample(s, "wake", def), def, other)).toEqual({
      id: 2,
      action: "wake",
      other,
    });
  }
});
test("表と裏をめくる → 番号と側が一致し、同じ配置なら動作なし", () => {
  const s = initialBoard(),
    next = sample(s, "flip", def);
  expect(next).toEqual(flip(s, zones, 0));
  for (const other of [true, false]) {
    expect(eventFor(s, next, def, other)).toEqual({ id: 0, action: "flip", other });
    expect(eventFor(next, s, def, other)).toEqual({ id: 0, action: "flip", other });
    expect(eventFor(s, initialBoard(), def, other)).toBeUndefined();
  }
});
test("時間ゼロ・半速・ちょうど終点・大きな時間 → 順番に一度ずつ鳴り、上書きと破棄で止まる", () => {
  const sounds: string[] = [];
  const player = createPlayer((s) => sounds.push(s));
  const motion = motions.draw[0];
  if (!motion) throw Error("弧がない");
  const run = { id: 1, action: "draw" as const, other: false, from, to, motion, landing: false };
  player.start(run);
  expect(player.advance(1, 0, 1)?.t).toBe(0);
  expect(player.advance(1, 0.6, 0.5)?.t).toBe(0.5);
  expect(player.advance(1, 0.3, 1)?.t).toBe(1);
  expect(player.advance(1, 1, 1)).toBeUndefined();
  expect(sounds).toEqual(["whoosh", "flip"]);
  player.start(run);
  player.advance(1, 0.1, 1);
  player.start(run);
  expect(player.advance(1, 0, 1)?.t).toBe(0);
  expect(player.advance(1, 999, 1)?.t).toBe(1);
  expect(sounds.slice(2)).toEqual(["whoosh", "whoosh", "flip"]);
  player.start(run);
  player.cancel(1);
  expect(player.advance(1, 1, 1)).toBeUndefined();
  player.start(run);
  player.dispose();
  expect(player.advance(1, 1, 1)).toBeUndefined();
});

test("引いて弾く → 0.4秒で引き切り、0.6秒で当たり、揺れて元に戻る", () => {
  const motion = originalMotions.attack.at(-1);
  if (!motion) throw Error("攻める型がない");
  expect(motion).toMatchObject({
    name: "引いて弾く",
    duration: 1,
    landing: 0.6,
    sounds: [
      [0.4, "whoosh"],
      [0.6, "pop"],
    ],
  });
  for (const [t, turn] of [
    [0, 0],
    [0.2, -0.1875],
    [0.4, -0.25],
    [0.5, 0.0625],
    [0.6, 1],
    [0.6 + 0.4 / 3, -4 / 9],
    [0.6 + 0.8 / 3, 1 / 9],
    [1, 0],
  ] as const) {
    const step = motion.steps(t, false);
    expect(step.travel).toBe(0);
    expect(step.height).toBeCloseTo(0.15 * Math.sin(Math.PI * t), 10);
    expect(step.turn).toBeCloseTo(turn, 10);
  }
});

test("見せてから置く → 入りと出は一方向で、正面に0.6秒止まる", () => {
  const weight = motions.play.find((m) => m.name === "見せてから置く")?.frontWeight;
  if (!weight) throw Error("正面に寄せる型がない");
  expect(motions.play.filter((m) => m.frontWeight)).toHaveLength(1);
  for (const t of [-1, 0, 1, 2, Number.NaN]) expect(weight(t)).toBe(0);
  let last = 0;
  for (let i = 0; i <= 115; i++) {
    const w = weight(i / 115);
    expect(w).toBe(weight(i / 115));
    if (i <= 25) expect(w).toBeGreaterThanOrEqual(last);
    if (i >= 25 && i <= 85) expect(w).toBe(1);
    if (i > 85) expect(w).toBeLessThanOrEqual(last);
    last = w;
  }
});
test("カメラを動かして正面に寄せる → 中心に正対し、高さ55%か幅70%に収まる", () => {
  for (const aspect of [1.6, 0.4]) {
    const camera = new PerspectiveCamera(47, aspect);
    camera.position.set(-2, 10, 4);
    camera.lookAt(1, 0, -1);
    camera.updateMatrixWorld();
    const pose = towardFront(from, camera, 1);

    const center = pose.position.clone().project(camera);
    expect(Math.hypot(center.x, center.y)).toBeLessThan(1e-12);
    expect(pose.rotation.angleTo(camera.quaternion)).toBeLessThan(1e-7);
    const corner = new Vector3(0.5, cardHeight / 2, 0)
      .applyQuaternion(pose.rotation)
      .add(pose.position)
      .project(camera);
    expect(aspect > 1 ? corner.y : corner.x).toBeCloseTo(aspect > 1 ? 0.55 : 0.7, 10);
    expect(towardFront(from, camera, 0.5).position.distanceTo(from.position)).toBeCloseTo(
      pose.position.distanceTo(from.position) / 2,
    );
  }
});
test("画角・縦横比・重みが不正 → 元の姿勢を保つ", () => {
  for (const n of [0, -1, Number.NaN]) {
    expect(towardFront(from, new PerspectiveCamera(n), 1)).toBe(from);
    expect(towardFront(from, new PerspectiveCamera(40, n), 1)).toBe(from);
    expect(towardFront(from, new PerspectiveCamera(), n)).toBe(from);
  }
});

test("光の板から現れる → 開始から置き場にいて、0.1秒で等倍になる", () => {
  const m = motions.play.find((m) => m.lightPlate);
  if (!m) throw Error("板の型がない");
  expect(m.duration).toBe(0.35);
  expect(m.landing * m.duration).toBeCloseTo(0.1);
  for (const other of [true, false]) {
    for (const time of [0, 0.05, 0.099, 0.1, 0.2, 0.35]) {
      expect(samplePose(m, from, to, time / m.duration, other)).toEqual({
        ...to,
        scale: time < 0.1 ? 0 : 1,
      });
    }
  }
});

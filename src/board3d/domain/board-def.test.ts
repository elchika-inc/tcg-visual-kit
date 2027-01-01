import { expect, test } from "bun:test";
import { Euler, PerspectiveCamera, Vector3 } from "three";
import { inside } from "../infrastructure/board-input";
import { labelPoint } from "../infrastructure/mat";
import { defaultBoard, tableSize, validateBoard, zonesOf } from "./board-def";
import { boardLayout, cardHeight, opponentHand, viewDistance, viewTargetZ } from "./board-layout";
import { primary } from "./board-state";
import { cameraRig } from "./staging/camera-rig";
import { slotCorners } from "./staging/card-overlay";

function at<T>(items: T[], index: number): T {
  const value = items[index];
  if (value === undefined) throw new Error("対象がありません");
  return value;
}
// 変更前に測った順に、卓の幅・枠幅・場の横座標を並べる。
for (const [aspect, width, slotWidth, xs] of [
  [0.5, 7.25, 1.12, [-2.84, -1.42, 0, 1.42, 2.84]],
  [0.8, 7.25, 1.12, [-2.84, -1.42, 0, 1.42, 2.84]],
  [1.6, 9, 1.48, [-3.24, -1.62, 0, 1.62, 3.24]],
  [2.2, 9, 1.48, [-3.24, -1.62, 0, 1.62, 3.24]],
] as const) {
  test(`既定の座標と相手の順 ${aspect}`, () => {
    const l = boardLayout(aspect);
    expect([l.width, l.depth, l.centerZ, l.slotWidth, l.slotHeight]).toEqual([
      width,
      10,
      -2.5,
      slotWidth,
      1.76,
    ]);
    for (const seat of ["self", "opponent"] as const) {
      const self = seat === "self";
      const side = self ? l : l.opponent;
      const [deckX, pileX, deckZ, fieldZ] = self
        ? [xs[4], xs[0], 1.26, -0.84]
        : [xs[0], xs[4], -6.26, -4.16];
      const expected = [
        ...xs.map((x) => ["場", x, fieldZ]),
        ["山札", deckX, deckZ],
        ["捨て札", pileX, deckZ],
      ];
      const zones = side.zones;
      expect(zones.map((s) => [s.label, s.x, s.z])).toEqual(expected);
      expect(zonesOf(defaultBoard(aspect), seat).map((s) => [s.label, s.x, s.z])).toEqual(expected);
      for (const s of zones) {
        expect([s.width, s.height, s.space]).toEqual([slotWidth, 1.76, "table"]);
        const point =
          s.label === "場"
            ? { x: s.x, z: s.z + (self ? -0.88 - 0.13 : 0.88 + 0.36) }
            : { x: Math.sign(s.x) * (Math.abs(s.x) - slotWidth / 2 - 0.68), z: s.z + 0.1 };
        expect(labelPoint(s, l.centerZ)).toEqual(point);
        expect(labelPoint({ ...s, label: "別名" }, l.centerZ)).toEqual(point);
      }
    }
  });
}
test("枠の寸法と判定と四隅", () => {
  const def = defaultBoard(1);
  Object.assign(at(def.self, 5), { x: 0, width: 2, height: 1 });
  Object.assign(at(def.self, 0), { x: 1, z: 2, width: 4, height: 2, labelAt: "beside" });
  const l = boardLayout(1, def);
  expect(primary(l.zones, "stack")).toMatchObject({ x: 0, width: 2, height: 1 });
  expect(labelPoint(primary(l.zones, "stack"), l.centerZ).x).toBeCloseTo(1.68);
  expect(inside(new Vector3(0.99, 0, 1.26), primary(l.zones, "stack"))).toBe(true);
  expect(inside(new Vector3(1.01, 0, 1.26), primary(l.zones, "stack"))).toBe(false);
  expect(inside(new Vector3(0, 0, 1.8), primary(l.zones, "stack"))).toBe(false);
  expect(slotCorners(l, 0)).toEqual([
    { x: -1, z: 1 },
    { x: 3, z: 1 },
    { x: 3, z: 3 },
    { x: -1, z: 3 },
  ]);
});
test("不正な定義と縦横比による列の変更を拒む", () => {
  const def = defaultBoard(1);
  for (const kind of ["slot", "stack", "pile"])
    expect(() =>
      validateBoard({ ...def, self: def.self.filter((z) => z.kind !== kind) }),
    ).toThrow();
  expect(() => validateBoard({ ...def, slotWidth: 0 })).toThrow();
  expect(() => validateBoard({ ...def, opponent: [...def.self, at(def.self, 0)] })).toThrow(/重複/);
  const next = defaultBoard(0.5);
  at(next.self, 0).id = "変更";
  expect(() => validateBoard(next, def)).toThrow(/並び/);
});
for (const aspect of [0.2, 390 / 844, 1, 1.6, 3]) {
  test(`右に寄せた卓の幅と両視点の画角 ${aspect}`, () => {
    const def = defaultBoard(aspect);
    delete def.width;
    delete def.depth;
    def.opponent = zonesOf(def, "opponent");
    for (const seat of [def.self, def.opponent]) {
      at(seat, 5).x = 5;
      at(seat, 6).x = 7;
    }
    at(def.self, 6).z += 1;
    at(def.opponent, 6).z -= 1;
    for (const s of [...def.self, ...def.opponent])
      expect(tableSize(def).width / 2).toBeGreaterThan(Math.abs(s.x) + def.slotWidth / 2);
    const l = boardLayout(aspect, def);
    expect(opponentHand(1, l)[0]?.z).toBeCloseTo(-8.65);

    for (const phi of [0.0001, 0.72]) {
      const distance = viewDistance(l, aspect, 40, phi);
      function check(x: number, y: number, z: number) {
        const v = new Vector3(x, y, z - viewTargetZ).applyEuler(new Euler(phi - Math.PI / 2, 0, 0));
        const half = (distance - v.z) * Math.tan(Math.PI / 9);
        expect(Math.abs(v.x)).toBeLessThan(half * aspect);
        expect(Math.abs(v.y)).toBeLessThan(half);
      }
      for (const sign of [-1, 1]) check(l.width / 2, 0, l.centerZ + (sign * l.depth) / 2);
      for (const pose of opponentHand(6, l))
        for (const x of [-0.5, 0.5])
          for (const y of [-cardHeight / 2, cardHeight / 2]) {
            const v = new Vector3(x, y, 0).applyEuler(new Euler(-Math.PI / 2, 0, pose.rotation));
            check(pose.x + v.x, pose.y + 0.028, pose.z + v.z);
          }
    }
  });
}

test("手札6枚のまま奥行きを変えると新しいカメラと同じ画角判定になる", () => {
  const camera = new PerspectiveCamera(40, 1, 0.1, 150);
  const target = new Vector3(0, 0, -1.5);
  camera.position.set(0, 23.7, -1.498);
  camera.lookAt(target);
  function ratio(rig: ReturnType<typeof cameraRig>, depth: number) {
    const result = rig.apply(
      "震える",
      0.51,
      0.5,
      target,
      { ...boardLayout(1), depth },
      "強",
      [],
      1,
      undefined,
      0.51,
      6,
    );
    rig.restore();
    return result?.ratio;
  }
  const rig = cameraRig(camera, target);
  ratio(rig, 10);
  const fresh = ratio(cameraRig(camera, target), 14);
  expect(fresh).toBeLessThan(1);
  expect(ratio(rig, 14)).toBe(fresh);
});

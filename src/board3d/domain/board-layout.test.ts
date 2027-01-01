import { expect, test } from "bun:test";
import { Euler, Vector3 } from "three";
import {
  boardLayout,
  cardHeight,
  handPoses,
  inspectDistance,
  inspectTilt,
  opponentHand,
  tablePose,
  viewDistance,
  viewTargetZ,
} from "./board-layout";
import { slots as fields, primary } from "./board-state";

const { zones, slotWidth } = boardLayout(1.6);
const field = fields(zones),
  deck = primary(zones, "stack"),
  discard = primary(zones, "pile");
test("場の5枠 → 重ならず等間隔で、寝たカードだけ90度回る", () => {
  expect(field).toHaveLength(5);
  const gaps = field.slice(1).map((s, i) => s.x - (field[i]?.x ?? 0));
  for (const gap of gaps) {
    expect(gap).toBeGreaterThan(slotWidth);
    expect(gap).toBeCloseTo(gaps[0] ?? 0);
  }
  for (const zone of field) {
    expect(tablePose(zone).rotation).toBe(0);
    expect(tablePose(zone, true).rotation).toBe(-Math.PI / 2);
  }
});
test("場・山札・捨て札 → 卓の区画の中心に重なる", () => {
  for (const zone of [...field, deck, discard]) {
    expect(tablePose(zone)).toMatchObject({ space: "table", x: zone.x, z: zone.z });
  }
});
for (const [w, h] of [
  [390, 844],
  [1440, 900],
] as const) {
  for (const count of [1, 5, 10]) {
    test(`${w}×${h} で手札${count}枚 → 回転後の左右端がカメラの画角内に収まる`, () => {
      for (const fov of [32, 40]) {
        const poses = handPoses(count, w / h, fov);
        expect(poses).toHaveLength(count);
        for (const { space, x, z, rotation } of poses) {
          expect(space).toBe("camera");
          const halfWidth =
            (Math.abs(Math.cos(rotation)) + cardHeight * Math.abs(Math.sin(rotation))) / 2;
          expect(Math.abs(x) + halfWidth).toBeLessThan(
            ((-z - 0.003) * Math.tan((fov * Math.PI) / 360) * w) / h,
          );
        }
      }
    });
  }
}
for (const aspect of [1, 1.6]) {
  test(`縦横比が${aspect} → 従来の区画と同じ位置`, () => {
    const layout = boardLayout(aspect);
    expect(fields(layout.zones).map(({ x, z }) => [x, z])).toEqual(
      [-3.24, -1.62, 0, 1.62, 3.24].map((x) => [x, -0.84]),
    );
    expect(primary(layout.zones, "stack")).toMatchObject({ x: 3.24, z: 1.26 });
    expect(primary(layout.zones, "pile")).toMatchObject({ x: -3.24, z: 1.26 });
    expect(layout).toMatchObject({ width: 9, depth: 10, slotWidth: 1.48, slotHeight: 1.76 });
  });
}
test("縦長 → 狭いマットに全区画が重ならず収まる", () => {
  const l = boardLayout(390 / 844);
  expect(l.width).toBeLessThan(9);
  expect(fields(l.zones)).toHaveLength(5);
  const slots = [...fields(l.zones), primary(l.zones, "stack"), primary(l.zones, "pile")];
  for (const [i, s] of slots.entries()) {
    expect(Math.abs(s.x) + l.slotWidth / 2).toBeLessThan(l.width / 2);
    expect(Math.abs(s.z) + l.slotHeight / 2).toBeLessThan(l.depth / 2);
    for (const t of slots.slice(i + 1))
      expect(Math.abs(s.x - t.x) >= l.slotWidth || Math.abs(s.z - t.z) >= l.slotHeight).toBe(true);
  }
});
for (const aspect of [0.2, 390 / 844, 1, 1.6, 3]) {
  test(`縦横比が${aspect} → 大きく見るカードの傾いた四隅も画角内`, () => {
    for (const fov of [32, 40, 60]) {
      const distance = inspectDistance(aspect, fov);
      for (const a of [-inspectTilt, 0, inspectTilt])
        for (const b of [-inspectTilt, 0, inspectTilt])
          for (const x of [-0.5, 0.5])
            for (const y of [-cardHeight / 2, cardHeight / 2]) {
              const v = new Vector3(x, y, 0.028).applyEuler(new Euler(a, b, 0));
              const half = (distance - v.z) * Math.tan((fov * Math.PI) / 360);
              expect(Math.abs(v.x)).toBeLessThan(half * aspect);
              expect(Math.abs(v.y)).toBeLessThan(half);
            }
    }
  });
}

test("縦長で隣同士を寝かせる → カードの面が重ならない", () => {
  const field = fields(boardLayout(390 / 844).zones);
  for (const [i, slot] of field.entries()) {
    const next = field[i + 1];
    if (next) expect(next.x - slot.x).toBeGreaterThan(cardHeight);
  }
});

for (const aspect of [390 / 844, 1, 1.6]) {
  test(`縦横比が${aspect} → 相手の区画を向かいに写し、枠も寝たカードも重ならない`, () => {
    const l = boardLayout(aspect);
    const other = l.opponent;
    expect(primary(other.zones, "stack").x).toBe(-primary(l.zones, "stack").x);
    expect(primary(other.zones, "pile").x).toBe(-primary(l.zones, "pile").x);
    expect(fields(other.zones)).toHaveLength(5);
    for (const [i, s] of [
      ...fields(other.zones),
      primary(other.zones, "stack"),
      primary(other.zones, "pile"),
    ].entries()) {
      expect(Math.abs(s.x) + l.slotWidth / 2).toBeLessThan(l.width / 2);
      expect(Math.abs(s.z - l.centerZ) + l.slotHeight / 2).toBeLessThan(l.depth / 2);
      expect(s.z).toBeCloseTo(2 * l.centerZ - (i < 5 ? -0.84 : 1.26));
      const next = fields(other.zones)[i + 1];
      if (next) expect(next.x - s.x).toBeGreaterThan(Math.max(l.slotWidth, cardHeight));
    }
  });
  test(`縦横比が${aspect} → 両視点で卓と相手の手札の四隅が収まる`, () => {
    const l = boardLayout(aspect);
    for (const phi of [0.0001, 0.72]) {
      const distance = viewDistance(l, aspect, 40, phi);
      function check(x: number, y: number, z: number) {
        const v = new Vector3(x, y, z - viewTargetZ).applyEuler(new Euler(phi - Math.PI / 2, 0, 0));
        const half = (distance - v.z) * Math.tan(Math.PI / 9);
        expect(Math.abs(v.x)).toBeLessThan(half * aspect);
        expect(Math.abs(v.y)).toBeLessThan(half);
      }
      for (const sign of [-1, 1]) check(l.width / 2, 0, l.centerZ + (sign * l.depth) / 2);
      for (const pose of opponentHand(6))
        for (const x of [-0.5, 0.5])
          for (const y of [-cardHeight / 2, cardHeight / 2]) {
            const v = new Vector3(x, y, 0).applyEuler(new Euler(-Math.PI / 2, 0, pose.rotation));
            check(pose.x + v.x, pose.y + 0.028, pose.z + v.z);
          }
    }
  });
}

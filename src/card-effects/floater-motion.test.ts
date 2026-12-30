import { expect, test } from "bun:test";
import { floaterPose } from "./floater-motion";
import { MAX_TILT } from "./tilt";

const front = { x: 0, y: 0 };

test("同じ時刻と番号 → 同じ姿勢、番号を変えると別の位置になる", () => {
  const positions = new Set<string>();
  for (let i = 0; i < 16; i++) {
    const pose = floaterPose(i, 2, front, 1, 1);
    expect(floaterPose(i, 2, front, 1, 1)).toEqual(pose);
    positions.add(JSON.stringify([pose.x, pose.y, pose.z]));
  }
  expect(positions.size).toBe(16);
});

test("60 秒後 → 位置と自転が元に戻り、境目の直前から滑らかにつながる", () => {
  for (let i = 0; i < 16; i++) {
    const at = (t: number) => floaterPose(i, t, front, 1, 1);
    expect(at(62)).toEqual(at(2));
    const a = at(59.9);
    const b = at(0);
    expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeLessThan(0.06);
    expect(Math.cos(a.rotation - b.rotation)).toBeGreaterThan(0.998);
  }
});

test("縦横の最小余白と最大の傾き → 物の外周まで箱に収まり、中央の手前を通らない", () => {
  const radius = 0.04;
  for (const x of [-MAX_TILT, MAX_TILT]) {
    for (const y of [-MAX_TILT, MAX_TILT]) {
      for (let i = 0; i < 16; i++) {
        for (let t = 0; t < 60; t += 0.5) {
          const p = floaterPose(i, t, { x, y }, 0.5 / 0.78, 0.5 / 0.53);
          const edgeX = Math.abs(p.x);
          const edgeY = Math.abs(p.y);
          expect(edgeX + radius).toBeLessThan(0.8);
          expect(edgeY + radius).toBeLessThan((0.7 * 88) / 63);
          expect(edgeX - radius > 0.3 || edgeY - radius > (0.3 * 88) / 63).toBe(true);
        }
      }
    }
  }
});

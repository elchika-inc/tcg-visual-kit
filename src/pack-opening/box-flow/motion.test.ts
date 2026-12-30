import { expect, test } from "bun:test";
import {
  advance,
  burst,
  charge,
  duration,
  grid,
  hit,
  initial,
  lights,
  ratio,
  spark,
  spin,
  stack,
  strength,
  toss,
} from "./motion";

const tiers = [0, 1, 2, 3, 4] as const;
for (const level of tiers) {
  const expected = [0, 0, 0.4, 1.25, 1.6] as const;
  test(`段 ${level} → ${expected[level]}`, () => {
    expect(strength[level]).toBe(expected[level]);
    expect(duration[level]).toBe(([0, 0, 0.5, 1.05, 1.4] as const)[level]);
  });
  test(`段 ${level} の当たり → 2 回目の輪は段 3 以上で 0.32 秒から`, () => {
    expect(hit(level, 0.319).second).toBe(0);
    expect(hit(level, 0.32).second).toBe(level >= 3 ? 1 : 0);
    expect(hit(level, 1.08).second).toBe(0);
  });
  test(`段 ${level} の火花 → 段別の数と軽減率、上限を守る`, () => {
    const b = burst(level, false),
      small = burst(level, true);
    expect(b.first).toBe(([0, 26, 90, 340, 560] as const)[level]);
    expect(b.second).toBe(level >= 3 ? 120 : 0);
    expect(small.first).toBe(Math.round(b.first * 0.4));
    expect(small.second).toBe(b.second * 0.4);
    expect(b.first + b.second).toBeLessThanOrEqual(700);
  });
  if (level < 2) continue;
  test(`段 ${level} の溜め → 縁だけから単調に強まり最大値に達する`, () => {
    const start = charge(level, 0),
      end = charge(level, 1);
    expect(start).toMatchObject({ dark: 0, edge: 0.25, halo: 0, rays: 0, tremor: 0 });
    expect(end).toMatchObject({
      dark: level === 2 ? 0.92 : 1,
      edge: 0.25 + (0.8 + level * 0.45),
      halo: 0.35,
      rays: 1.1 * expected[level],
      spread: 0.35,
      tremor: 0.012 + level * 0.006,
      zoom: -0.05,
      scale: 1.05,
    });
    for (const k of ["dark", "edge", "halo", "rays", "tremor", "scale"] as const) {
      for (let i = 1; i <= 20; i++)
        expect(charge(level, i / 20)[k]).toBeGreaterThanOrEqual(charge(level, (i - 1) / 20)[k]);
    }
  });
  test(`段 ${level} の当たり → 白と縁が消えても筋が残る`, () => {
    expect(hit(level, 0.55).white).toBe(0);
    expect(hit(level, 1.9).edge).toBe(0);
    expect(hit(level, 1.9).rays).toBeCloseTo(0.95 * expected[level]);
    const d = duration[level];
    for (const k of ["flash", "rays", "shake", "white"] as const)
      expect(lights(level, d, true)[k]).toBeCloseTo(0.35 * hit(level, 0)[k]);
  });
}
test("途中のレア → 通常50個、最高段220個", () => {
  expect(burst(2, false, true).first).toBe(50);
  expect(burst(4, false, true).first).toBe(220);
});
test("同じ火花 → 再現し、減速して落下し消える", () => {
  for (let i = 0; i < 700; i++) {
    const a = spark(i, 0.2, 4),
      b = spark(i, 1.2, 4);
    expect(a).toEqual(spark(i, 0.2, 4));
    expect(b.speed / a.speed).toBeCloseTo(Math.exp(-2.1));
    expect(spark(i, 2, 4).y).toBeLessThan(b.y);
    expect(spark(i, 2, 4).alpha).toBe(0);
  }
});
test("左右へ投げる → 画面半幅とカード幅の和を越え同じ向きに傾く", () => {
  for (const dir of [-1, 1]) {
    const p = toss(0.42, 2.5, dir);
    expect(p.x * dir).toBeGreaterThan(3.5);
    expect(p.roll * dir).toBeLessThan(0);
    expect(p.yaw * dir).toBeGreaterThan(0);
  }
});
test("束 → 先頭は中央、下ほど下と奥", () => {
  expect(stack(0).x).toBeCloseTo(0);
  for (let i = 1; i < 6; i++) {
    expect(stack(i).y).toBeLessThan(stack(i - 1).y);
    expect(stack(i).z).toBeLessThan(stack(i - 1).z);
  }
});
test("横長と縦長 → 3列と2列、端数行は中央", () => {
  expect(grid(1440, 900, 6)).toMatchObject({ columns: 3, rows: 2 });
  expect(grid(390, 844, 6)).toMatchObject({ columns: 2, rows: 3 });
  const g = grid(1440, 900, 5);
  expect(g.columns).toBe(3);
  expect(g.cells[3]?.x).toBe(-(g.cells[4]?.x ?? 0));
});
test("1〜12枚 → 幅と高さの94%に全体が収まる", () => {
  for (const [w, h] of [
    [4.6, 2.15],
    [1.56, 2.45],
    [0, 0],
    [1440, 900],
    [390, 844],
  ] as const) {
    for (let n = 1; n <= 12; n++) {
      const { cells, scale } = grid(w, h, n);
      expect(cells).toHaveLength(n);
      for (const c of cells) {
        expect(2 * Math.abs(c.x) + scale).toBeLessThanOrEqual(w * 0.94 + 1e-8);
        expect(2 * Math.abs(c.y) + ratio * scale).toBeLessThanOrEqual(h * 0.94 + 1e-8);
      }
    }
  }
});
test("離した角度が半回転の前後 → 慣性の後に近い面で止まる", () => {
  expect(spin(0.4 * Math.PI, 2, 6)).toBeCloseTo(0);
  expect(spin(0.6 * Math.PI, -2, 6)).toBeCloseTo(Math.PI);
});
test("開封から5回投げる → どこからでも一覧へ進め、最後は溜めて見せる", () => {
  let s = advance(initial, 3, "open");
  expect(s.phase).toBe("opening");
  s = advance(s, 3, "done");
  for (let i = 0; i < 5; i++) {
    expect(s).toMatchObject({ phase: "cards", index: i });
    expect(advance(s, 3, "all").phase).toBe("result");
    s = advance(advance(s, 3, "next"), 3, "done");
  }
  expect(s.phase).toBe("last");
  expect(advance(s, 1, "done").phase).toBe("shown");
  s = advance(s, 3, "done");
  expect(s.phase).toBe("charge");
  s = advance(s, 3, "done");
  expect(s.phase).toBe("shown");
  expect(advance(s, 3, "all").phase).toBe("result");
  expect(advance(s, 3, "reset")).toEqual({ ...initial, left: 23 });
  expect(advance({ ...s, left: 0 }, 3, "reset")).toEqual({ ...initial, left: 0 });
});
test("負・NaN・同時刻 → 値が有限で再現する", () => {
  for (const t of [-1, Number.NaN, 0, 0.4, 1.5]) {
    const snapshot = () => [
      charge(3, t),
      hit(3, t),
      lights(3, t, true),
      spark(1, t, 3),
      toss(t, 2, 1),
      { angle: spin(1, 0, t) },
    ];
    expect(snapshot()).toEqual(snapshot());
    for (const o of snapshot()) expect(Object.values(o).every(Number.isFinite)).toBe(true);
  }
});

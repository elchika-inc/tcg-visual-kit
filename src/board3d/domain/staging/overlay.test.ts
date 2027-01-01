import { describe, expect, test } from "bun:test";
import {
  arrowAngle,
  arrowScale,
  fitCenter,
  leadingLineAt,
  lineAt,
  lineDuration,
  lineModes,
  linePoints,
  numberAt,
  numberDuration,
  numberModes,
  resultAt,
  resultCenter,
  rubberWidth,
  targetCenter,
} from "./overlay";

const from = { x: 14, y: 70 };
const to = { x: 54, y: 30 };

test("着地までが短い → 線を最低0.3秒出す", () => {
  expect(lineDuration(0.4, 0.5)).toBe(0.3);
  expect(lineDuration(0.8, 0.625)).toBe(0.5);
});

for (const mode of lineModes) {
  describe(`線 ${mode}`, () => {
    test("開始前・終了後・巨大な時刻 → 透明、途中 → 選択中だけ見える", () => {
      for (const age of [-1, 0, 0.15, 0.3, 0.4, Number.MAX_VALUE]) {
        const value = lineAt(mode, age, 0.3);
        expect(value).toEqual(lineAt(mode, age, 0.3));
        expect(Object.values(value).every(Number.isFinite)).toBe(true);
        expect(value.opacity > 0).toBe(mode !== "なし" && age >= 0 && age < 0.3);
      }
    });
    test("時間が進む → 先は戻らず対象に届いて止まり、最後に薄くなる", () => {
      let tip = 0;
      expect(lineAt(mode, 0, 1).tip).toBe(0);
      for (let i = 0; i <= 100; i++) {
        const value = lineAt(mode, i / 100, 1);
        expect(value.tip).toBeGreaterThanOrEqual(tip);
        expect(value.tip).toBeLessThanOrEqual(1);
        tip = value.tip;
      }
      expect(lineAt(mode, 0.6, 1).tip).toBe(1);
      if (mode !== "なし")
        expect(lineAt(mode, 0.9, 1).opacity).toBeLessThan(lineAt(mode, 0.6, 1).opacity);
    });
    test("曲線の途中 → 弧と太い矢印が上に膨らみ、両端が一致しても有限", () => {
      expect(linePoints(mode, from, to, 0).end).toEqual(from);
      expect(linePoints(mode, from, to, 1).end).toEqual(to);
      expect(linePoints(mode, from, from, 0.5)).toEqual({ first: from, control: from, end: from });
      const middle = linePoints(mode, from, to, 0.5).end;
      expect(middle.x).toBe(mode === "弧" || mode === "太い矢印" ? 40 : 34);
      expect(middle.y < 50).toBe(mode === "弧" || mode === "太い矢印");
    });
  });
}

for (const mode of numberModes) {
  test(`数字 ${mode} → 途中だけ上に表示し、同じ時刻で同じ値になる`, () => {
    for (const age of [-1, 0, 0.35, numberDuration, 1, Number.MAX_VALUE]) {
      const value = numberAt(mode, age);
      expect(value).toEqual(numberAt(mode, age));
      expect(Object.values(value).every(Number.isFinite)).toBe(true);
      expect(value.offset).toBeLessThan(0);
      expect(value.opacity > 0).toBe(mode !== "なし" && age >= 0 && age < numberDuration);
    }
  });
}
test("数字の途中 → 浮く型は上昇、弾む型は等倍に戻ってから消える", () => {
  expect(numberAt("浮いて消える", 0.5).offset).toBeLessThan(numberAt("浮いて消える", 0).offset);
  expect(numberAt("弾む", 0).scale).toBeGreaterThan(1);
  expect(numberAt("弾む", 0.35)).toMatchObject({ scale: 1, opacity: 1 });
  expect(numberAt("弾む", 0.6).opacity).toBeLessThan(1);
});
test("四隅の外・内側・枠より大きい四角 → 枠内に寄せ、収まらない軸は中央", () => {
  const frame = { width: 100, height: 80 };
  const box = { width: 40, height: 10 };
  for (const x of [-100, 150])
    for (const y of [-100, 150])
      expect(fitCenter({ x, y }, box, frame)).toEqual({ x: x < 0 ? 20 : 80, y: y < 0 ? 5 : 75 });
  expect(fitCenter(to, box, frame)).toEqual(to);
  expect(fitCenter(to, { width: 101, height: 90 }, frame)).toEqual({ x: 50, y: 40 });
});

test("同じ列を真上から見る → 弧は横にも膨らみ、到達時の矢じりは対象へ向く", () => {
  const target = { x: from.x, y: 10 };
  const middle = linePoints("弧", from, target, 0.5).end;
  expect(middle.x).toBeGreaterThan(from.x);
  expect(middle.y).toBeLessThan(40);
  const { control, end } = linePoints("弧", from, target, 1);
  expect(end).toEqual(target);
  expect(control.x).toBe(end.x);
  expect(control.y).toBeGreaterThan(end.y);
});

test("ゴムの先と濃さ → 0.3で届き、最後の1割で消える", () => {
  for (const [t, tip, opacity] of [
    [0, 0, 1],
    [0.15, 0.5, 1],
    [0.3, 1, 1],
    [0.9, 1, 1],
    [0.95, 1, 0.5],
    [1, 1, 0],
  ] as const) {
    const value = lineAt("ゴム", t, 1);
    expect(value.tip).toBeCloseTo(tip, 10);
    expect(value.opacity).toBeCloseTo(opacity, 10);
  }
});

test("ゴムの曲線 → 到達までは直線、その後は中点が垂直に震えて収まる", () => {
  for (const [t, wave] of [
    [0.15, 0],
    [0.3, 0],
    [0.3 + 0.7 / 12, 11 / 12],
    [0.3 + 0.7 / 4, -0.75],
    [1, 0],
  ] as const) {
    const { tip } = lineAt("ゴム", t, 1);
    const { first, control, end } = linePoints("ゴム", from, to, tip, t);
    for (const axis of ["x", "y"] as const) {
      const mid = (from[axis] + 3 * first[axis] + 3 * control[axis] + end[axis]) / 8;
      // この斜めの線では、垂直ベクトルは (40, 40)。
      expect(mid).toBeCloseTo((from[axis] + end[axis]) / 2 + 40 * 0.08 * wave, 10);
    }
  }
});

test("ゴムが伸縮する → 長さに反比例し、両端が重なっても2〜6pxに収まる", () => {
  expect(rubberWidth(100, 100)).toBe(4);
  expect(rubberWidth(100, 125)).toBeCloseTo(3.2);
  expect(rubberWidth(100, 80)).toBe(5);
  expect(rubberWidth(100, 300)).toBe(2);
  expect(rubberWidth(100, 50)).toBe(6);
  expect(rubberWidth(100, 0)).toBe(6);
  expect(rubberWidth(0, 0)).toBe(4);
});

test("溜めの開始から終了まで → 先は二次式で戻らずに届き、不透明度は1", () => {
  let previous = 0;
  for (let i = 0; i <= 30; i++) {
    const { tip, opacity } = leadingLineAt(i / 100 - 0.3, 0.2);
    expect(tip).toBeGreaterThanOrEqual(previous);
    expect(tip).toBeCloseTo(1 - (1 - i / 30) ** 2, 12);
    expect(opacity).toBe(1);
    previous = tip;
  }
  expect(previous).toBe(1);
});

test("動作の開始後 → 先は届いたまま、着地前の0.1秒だけ薄くなる", () => {
  for (const landing of [0.2, 0.3, 0.45, 0.5, 0.6]) {
    for (const rest of [landing, 0.1, 0.05, 0, -1]) {
      const value = leadingLineAt(landing - rest, landing);
      expect(value.tip).toBe(1);
      expect(value.opacity).toBeCloseTo(Math.min(1, Math.max(0, rest * 10)), 12);
    }
  }
});

test("同時 → 直線・弧とゴムの伸びと減衰は従来の比率", () => {
  for (const mode of ["直線", "弧", "ゴム"] as const) {
    expect(lineAt(mode, 0.15, 1).tip).toBeCloseTo(0.15 / (mode === "ゴム" ? 0.3 : 0.55));
    expect(lineAt(mode, 0.95, 1).opacity).toBeCloseTo(mode === "ゴム" ? 0.5 : 0.2);
  }
});

test("太い矢印の長さが60px未満 → 矢じりの長さは半分、幅は同じ比率", () => {
  for (const length of [0, 20, 59, 60, 120]) {
    expect(30 * arrowScale(length)).toBeCloseTo(Math.min(30, length / 2));
    expect(34 * arrowScale(length)).toBeCloseTo(34 * Math.min(1, length / 60));
  }
  for (const length of [-1, Number.NaN]) expect(arrowScale(length)).toBe(0);
});

test("太い矢印を伸ばす → 弧と同じ時刻に同じ曲線を通る", () => {
  for (const age of [-1, 0, 0.3, 0.55, 0.9, 1]) {
    const value = lineAt("太い矢印", age, 1);
    expect(value).toEqual(lineAt("弧", age, 1));
    expect(linePoints("太い矢印", from, to, value.tip)).toEqual(
      linePoints("弧", from, to, value.tip),
    );
  }
});

test("結果の札が開始前・終了以降・不正な時刻 → 出ない", () => {
  for (const age of [-1, Number.NaN, 1, 2, Infinity]) expect(resultAt(age)).toBeUndefined();
});

test("結果の札の時刻を進める → 0.12秒で拡大し0.7秒静止、0.18秒で消える", () => {
  expect(resultAt(0)).toEqual({ scale: 0.8, opacity: 0 });
  for (let i = 0; i < 100; i++) {
    const age = i / 100;
    const value = resultAt(age);
    expect(value).toEqual(resultAt(age));
    expect(value?.scale).toBeCloseTo(i < 12 ? 0.8 + (0.2 * i) / 12 : 1);
    expect(value?.opacity).toBeCloseTo(i < 12 ? i / 12 : i <= 82 ? 1 : (100 - i) / 18);
  }
});

test("結果の札の横幅を確保する → カードと数字を避けて右、左、下の順に置く", () => {
  const card = { left: 100, right: 150, top: 50, bottom: 110 };
  const box = { width: 86, height: 60 };
  const frame = { width: 390, height: 300 };
  const number = { ...card, right: 210 };
  expect(resultCenter(card, [number], box, frame)).toEqual({ x: 259, y: 80 });
  expect(resultCenter(card, [number], box, { ...frame, width: 280 })).toEqual({ x: 43, y: 80 });
  expect(resultCenter({ ...card, left: 80 }, [number], box, { ...frame, width: 220 })).toEqual({
    x: 115,
    y: 146,
  });
  for (const width of [0, -1, Number.NaN]) {
    expect(resultCenter(card, [], box, { ...frame, width })).toBeUndefined();
    expect(resultCenter(card, [], { ...box, width }, frame)).toBeUndefined();
  }
});

test("同時で命中後も対象の札が残る → 数字の上に4px空け、離れた数字は避けない", () => {
  const tip = { x: 100, y: 124 },
    box = { width: 44, height: 26 },
    frame = { width: 390, height: 395 };
  const number = { top: 80, bottom: 120, left: 60, right: 140 };
  expect(targetCenter(tip, [number], box, frame)).toEqual({ x: 100, y: 63 });
  expect(targetCenter(tip, [{ ...number, left: 150, right: 230 }], box, frame)).toEqual({
    x: 100,
    y: 100,
  });
  expect(targetCenter({ x: 0, y: 0 }, [], box, frame)).toEqual({ x: 22, y: 13 });
});

describe("太い矢印の向き", () => {
  test("まっすぐな線 → 始点から終点へ向く", () => {
    const { first, control, end } = linePoints("直線", from, to, 1);
    expect(arrowAngle(from, first, control, end, 30)).toBeCloseTo(-Math.PI / 4);
  });

  for (const [name, target] of [
    ["縦", { x: 14, y: -230 }],
    ["横", { x: 314, y: 70 }],
    ["斜め", { x: 214, y: -130 }],
  ] as const) {
    for (const tip of [0.1, 0.3, 0.6, 1]) {
      test(`${name}・進み${tip} → 付け根の横ずれが1px以内で先端を向く`, () => {
        const { first, control, end } = linePoints("太い矢印", from, target, tip);
        // 伸びる途中の先端を逆順にたどり、描画ライブラリとは独立に弧長を測る。
        let prev = { point: end, distance: 0 };
        const samples = [prev];
        for (let i = 1; i <= 1000; i++) {
          const point = linePoints("太い矢印", from, target, tip * (1 - i / 1000)).end;
          const distance =
            prev.distance + Math.hypot(point.x - prev.point.x, point.y - prev.point.y);
          prev = { point, distance };
          samples.push(prev);
        }
        const length = 30 * arrowScale(prev.distance);
        const base = samples.find((sample) => sample.distance >= length)?.point;
        if (!base) throw new Error("付け根が見つからない");
        const angle = arrowAngle(from, first, control, end, length);
        const x = end.x - base.x;
        const y = end.y - base.y;
        expect(Math.abs(x * Math.sin(angle) - y * Math.cos(angle))).toBeLessThanOrEqual(1);
        expect(x * Math.cos(angle) + y * Math.sin(angle)).toBeGreaterThan(0);
      });
    }
  }

  test("矢じりより短い曲線 → 始点から終点へ向く", () => {
    const { first, control, end } = linePoints("太い矢印", from, { x: 14, y: 60 }, 1);
    expect(arrowAngle(from, first, control, end, 30)).toBeCloseTo(-Math.PI / 2);
  });

  test("始点と終点が一致 → 終点の接線を使い、全点一致でも有限値を返す", () => {
    expect(arrowAngle(from, from, to, from, 30)).toBeCloseTo((3 * Math.PI) / 4);
    expect(Number.isFinite(arrowAngle(from, from, from, from, 0))).toBe(true);
  });
});

test("叩きつけるの境目 → 大きく現れて縮み、止まってから高さの55%だけ上へ消える", () => {
  for (const [t, scale, angle, opacity, rise] of [
    [0, 1.7, -5, 0.6, 0],
    [0.09, 0.94, -3, 0.825, 0],
    [0.16, 1, -3, 1, 0],
    [0.62, 1, -3, 1, 0],
    [1, 0.96, -3, 0, 0.55],
  ] as const) {
    const value = numberAt("叩きつける", t * numberDuration);
    expect(value.scale).toBeCloseTo(scale, 10);
    expect(value.angle).toBeCloseTo(angle, 10);
    expect(value.opacity).toBeCloseTo(opacity, 10);
    expect(value.rise).toBeCloseTo(rise, 10);
    expect(value.offset).toBe(-36);
  }
});

test("叩きつけるの全区間 → 最小0.94倍、16〜62%は静止、不正時刻は表示しない", () => {
  for (let i = 0; i <= 1000; i++) {
    const age = (i / 1000) * numberDuration;
    const value = numberAt("叩きつける", age);
    expect(value).toEqual(numberAt("叩きつける", age));
    expect(value.scale).toBeGreaterThanOrEqual(0.94);
    if (i >= 160 && i <= 620)
      expect(value).toMatchObject({ scale: 1, angle: -3, rise: 0, opacity: 1, offset: -36 });
  }
  for (const age of [-1, NaN]) {
    const value = numberAt("叩きつける", age);
    expect(value.opacity).toBe(0);
    expect(Object.values(value).every(Number.isFinite)).toBe(true);
  }
});

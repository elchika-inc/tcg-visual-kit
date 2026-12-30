import { CubicBezierCurve, Vector2 } from "three";

export const targetText = "対象";
export const resultText = ["5", "対", "3", "勝ち"] as const;
export const resultDuration = 1;
export const lineActions = ["attack", "target"] as const;
export const originalLineModes = ["なし", "直線", "弧", "ゴム"] as const;
export const lineModes = [...originalLineModes, "太い矢印", "流れる矢印"] as const;
export type LineMode = (typeof lineModes)[number];
export const numberActions = ["attack", "effect"] as const;
export const originalNumberModes = ["なし", "浮いて消える", "弾む"] as const;
export const numberModes = [...originalNumberModes, "叩きつける"] as const;
export type NumberMode = (typeof numberModes)[number];

export type Point = { x: number; y: number };
export type Size = { width: number; height: number };

export function lineDuration(duration: number, landing: number) {
  return Math.max(0.3, duration * landing);
}

function progress(age: number, duration: number) {
  return age >= duration - 1e-10 ? 1 : Math.max(0, age / duration);
}

export const lineLead = 0.3;

// 動作の開始を0秒とし、溜めは負の時刻で表す。
export function leadingLineAt(age: number, landing: number) {
  const t = progress(age, landing);
  const s = progress(age + lineLead, lineLead);
  return {
    t,
    tip: 1 - (1 - s) ** 2,
    opacity: t === 1 ? 0 : Math.min(1, (landing - age) / 0.1),
  };
}

export function lineAt(mode: LineMode, age: number, duration: number) {
  const t = progress(age, duration);
  return {
    t,
    tip: Math.min(1, t / (mode === "ゴム" ? 0.3 : 0.55)),
    opacity: mode === "なし" || age < 0 ? 0 : Math.min(1, (1 - t) / (mode === "ゴム" ? 0.1 : 0.25)),
  };
}

export function rubberWidth(initial: number, distance: number) {
  if (distance === 0) return initial === 0 ? 4 : 6;
  return Math.max(2, Math.min(6, (4 * initial) / distance));
}

// 三次ベジェ曲線を先端で分割し、出どころ側だけを描く。
// 縦に並ぶときも弧が見えるよう、最初の制御点だけ右に寄せる。
// 上へのずれを距離の1/3未満に抑え、終点に向かう接線を残す。
export function linePoints(mode: LineMode, from: Point, to: Point, tip: number, t = 0) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const curved = mode === "弧" || mode === "太い矢印";
  const lift = curved ? Math.hypot(dx, dy) * 0.21 : 0;
  const bend = curved ? Math.abs(dy) * 0.4 : 0;
  const x = (dx * tip) / 3;
  const y = (dy * tip) / 3;
  if (mode === "ゴム" && tip === 1 && t >= 0.3) {
    const v = (t - 0.3) / 0.7;
    // 中点では両制御点の重みの合計が3/4。垂直方向にずらす量を逆算する。
    const shift = (4 / 3) * 0.08 * (1 - v) * Math.sin(6 * Math.PI * v);
    return {
      first: { x: from.x + x - dy * shift, y: from.y + y + dx * shift },
      control: { x: from.x + 2 * x - dy * shift, y: from.y + 2 * y + dx * shift },
      end: to,
    };
  }
  const rest = 1 - tip;
  return {
    first: { x: from.x + x + bend * tip, y: from.y + y - lift * tip },
    control: {
      x: from.x + 2 * x + 2 * bend * tip * rest,
      y: from.y + 2 * y - lift * tip * (1 + rest),
    },
    end: {
      x: from.x + dx * tip + 3 * bend * tip * rest * rest,
      y: from.y + dy * tip - 3 * lift * tip * rest,
    },
  };
}

export const numberDuration = 0.7;
export function numberAt(mode: NumberMode, age: number) {
  if (mode === "叩きつける") {
    const visible = Number.isFinite(age) && age >= 0;
    const t = visible ? progress(age, numberDuration) : 0;
    const drop = Math.min(1, t / 0.09);
    const settle = Math.min(1, Math.max(0, (t - 0.09) / 0.07));
    const fade = Math.max(0, (t - 0.62) / 0.38);
    return {
      t,
      offset: -36,
      rise: 0.55 * fade,
      angle: -5 + 2 * drop,
      scale: 1.7 - 0.76 * drop + 0.06 * settle - 0.04 * fade,
      opacity: visible ? (0.6 + 0.4 * Math.min(1, t / 0.16)) * (1 - fade) : 0,
    };
  }
  const t = progress(age, numberDuration);
  const bounce = mode === "弾む";
  return {
    t,
    offset: bounce ? -36 : -24 - 56 * t,
    scale: bounce ? 1 + 0.5 * Math.max(0, 1 - t / 0.3) ** 2 : 1,
    opacity: mode === "なし" || age < 0 ? 0 : bounce ? Math.min(1, (1 - t) / 0.4) : 1 - t,
  };
}

function constrain(value: number, size: number, limit: number) {
  const margin = Math.min(size, limit) / 2;
  return Math.max(margin, Math.min(value, limit - margin));
}

export function fitCenter(center: Point, box: Size, frame: Size) {
  return {
    x: constrain(center.x, box.width, frame.width),
    y: constrain(center.y, box.height, frame.height),
  };
}

// 矢じりの長さは、描いた部分の半分まで。幅も同じ比率で縮める。
export function arrowScale(length: number) {
  return Number.isFinite(length) ? Math.min(1, Math.max(0, length / 60)) : 0;
}

// 終点だけで急に曲がっても、付け根から先端へ向くようにする。
export function arrowAngle(from: Point, first: Point, control: Point, end: Point, length: number) {
  if (from.x === end.x && from.y === end.y) {
    return Math.atan2(end.y - control.y, end.x - control.x);
  }
  const curve = new CubicBezierCurve(
    new Vector2(from.x, from.y),
    new Vector2(first.x, first.y),
    new Vector2(control.x, control.y),
    new Vector2(end.x, end.y),
  );
  const base = curve.getPointAt(Math.max(0, 1 - length / curve.getLength()));
  return Math.atan2(end.y - base.y, end.x - base.x);
}

export function resultAt(age: number) {
  if (!Number.isFinite(age) || age < 0 || age >= resultDuration - 1e-10) return;
  const enter = Math.min(1, age / 0.12);
  return { scale: 0.8 + 0.2 * enter, opacity: Math.min(enter, (resultDuration - age) / 0.18) };
}

export type Bounds = { left: number; right: number; top: number; bottom: number };

// 数字とカードの両方を避ける。拡大の途中も等倍の場所を確保する。
export function resultCenter(card: Bounds, numbers: Bounds[], box: Size, frame: Size) {
  if (!Object.values(card).every(Number.isFinite)) return;
  if (!(box.width > 0 && box.height > 0 && frame.width >= box.width && frame.height >= box.height))
    return;
  const gap = 6;
  const y = constrain((card.top + card.bottom) / 2, box.height, frame.height);
  const obstacles = [card, ...numbers];
  // 弾む数字が縮んでも札を動かさず、余裕のない側では必要な幅だけ使う。
  const middle = (card.left + card.right) / 2;
  const space = 64;
  const right = Math.max(...obstacles.map((b) => b.right)) + gap + box.width / 2;
  if (right + box.width / 2 <= frame.width)
    return {
      x: Math.max(
        right,
        Math.min(frame.width - box.width / 2, middle + space + gap + box.width / 2),
      ),
      y,
    };
  const left = Math.min(...obstacles.map((b) => b.left)) - gap - box.width / 2;
  if (left >= box.width / 2)
    return { x: Math.min(left, Math.max(box.width / 2, middle - space - gap - box.width / 2)), y };
  const below = Math.max(...obstacles.map((b) => b.bottom)) + gap + box.height / 2;
  if (below + box.height / 2 <= frame.height)
    return { x: constrain((card.left + card.right) / 2, box.width, frame.width), y: below };
}

// 「同時」で命中後も線が残る場合は、対象の札だけを数字の上へ寄せる。
export function targetCenter(tip: Point, numbers: Bounds[], box: Size, frame: Size) {
  const center = fitCenter({ x: tip.x, y: tip.y - 24 }, box, frame);
  for (const number of numbers) {
    if (center.x + box.width / 2 <= number.left || center.x - box.width / 2 >= number.right)
      continue;
    if (center.y - box.height / 2 >= number.bottom) continue;
    center.y = Math.min(center.y, number.top - 4 - box.height / 2);
  }
  return fitCenter(center, box, frame);
}

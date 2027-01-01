import { MathUtils, type PerspectiveCamera, Quaternion, Vector3 } from "three";
import { cardHeight } from "../board-layout";
import type { Action } from "./events";

import { segmentedMotions } from "./segmented-motions";
import { hitDirection, type Stretch, type StrikeStep, strike } from "./strike";

export const original = "いまのまま";
export type Pose = {
  position: Vector3;
  rotation: Quaternion;
  scale: number;
  stretch?: Stretch & { direction: Vector3 };
};
export type Sound = "whoosh" | "pop" | "flip";
export type View = {
  index?: number;
  stationary?: boolean;
  fan?: Vector3;
  camera: Vector3;
  target?: Vector3;
};
export interface Motion {
  name: string;
  action: Action;
  duration: number;
  delay?: number;
  lightPlate?: boolean;
  frontWeight?: (t: number) => number;
  landing: number;
  descentStart?: number;
  flip?: "horizontal" | "edge" | "triple";
  sounds: readonly [number, Sound][];
  steps: (
    t: number,
    other: boolean,
  ) => StrikeStep & {
    travel: number;
    height: number;
    turn: number;
    scale?: number;
    tilt?: number;
    aim?: number;
  };
}
const plateLanding = 0.1 / 0.35;
const plateScale = (t: number) => Number(t + 1e-10 >= plateLanding);
const ramp = (t: number, start: number, end: number) => MathUtils.smoothstep(t, start, end);
function turns(action: "turn" | "wake"): Motion[] {
  return [
    {
      action,
      name: "行き過ぎ",
      duration: 0.4,
      landing: 0.75,
      sounds: [],
      steps: (t) => ({
        travel: ramp(t, 0, 1),
        height: 0,
        turn: 1.12 * ramp(t, 0, 0.75) - 0.12 * ramp(t, 0.75, 1),
      }),
    },
    {
      action,
      name: "浮いて回る",
      duration: 0.6,
      landing: 0.75,
      sounds: [[0, "whoosh"]],
      steps: (t) => ({
        travel: ramp(t, 0, 1),
        height: 0.38 * (ramp(t, 0, 0.25) - ramp(t, 0.75, 1)),
        turn: ramp(t, 0.25, 0.75),
      }),
    },
  ];
}
function pullAndRelease(t: number) {
  if (t < 0.4) return -0.25 * (1 - (1 - t / 0.4) ** 2);
  if (t < 0.6) return -0.25 + 1.25 * ((t - 0.4) / 0.2) ** 2;
  const u = (t - 0.6) / 0.4;
  return (1 - u) ** 2 * Math.cos(3 * Math.PI * u);
}

export const originalMotions: Record<Action, Motion[]> = {
  turn: turns("turn"),
  wake: turns("wake"),
  recall: [
    {
      action: "recall",
      name: "弧",
      duration: 0.6,
      landing: 0.5,
      sounds: [[0, "whoosh"]],
      steps: (t) => ({
        travel: ramp(t, 0, 1),
        height: 1.25 * Math.sin(Math.PI * t),
        turn: ramp(t, 0.25, 0.75),
      }),
    },
    {
      action: "recall",
      name: "すべる",
      duration: 0.3,
      landing: 0.7,
      sounds: [[0, "whoosh"]],
      steps: (t) => ({ travel: t, height: 0, turn: t }),
    },
  ],
  effect: [
    {
      action: "effect",
      name: "見せる",
      duration: 0.8,
      landing: 0.65,
      sounds: [[0, "whoosh"]],
      steps: (t) => {
        const lift = ramp(t, 0, 0.35) - ramp(t, 0.65, 1);
        return { travel: 0, height: 1.5 * lift, turn: lift };
      },
    },
    {
      action: "effect",
      name: "脈",
      duration: 0.6,
      landing: 0.75,
      sounds: [
        [0, "pop"],
        [0.3, "pop"],
      ],
      steps: (t) => ({
        travel: 0,
        height: 0,
        turn: 0,
        scale: 1 + 0.09 * Math.sin(2 * Math.PI * t) ** 2,
      }),
    },
    {
      action: "effect",
      name: "傾く",
      duration: 0.4,
      landing: 0.5,
      sounds: [[0, "whoosh"]],
      steps: (t) => ({ travel: 0, height: 0, turn: Math.sin(Math.PI * t) }),
    },
  ],
  target: [
    {
      action: "target",
      name: "揺れる",
      duration: 0.4,
      landing: 0.75,
      sounds: [[0, "pop"]],
      steps: (t) => ({ travel: 0, height: 0, turn: 0.09 * Math.sin(4 * Math.PI * t) }),
    },
    {
      action: "target",
      name: "浮く",
      duration: 0.6,
      landing: 0.75,
      sounds: [[0, "whoosh"]],
      steps: (t) => ({ travel: 0, height: 0.38 * (ramp(t, 0, 0.25) - ramp(t, 0.75, 1)), turn: 0 }),
    },
  ],
  attack: [
    {
      action: "attack",
      name: "突く",
      duration: 0.4,
      landing: 0.5,
      sounds: [
        [0, "whoosh"],
        [0.2, "pop"],
      ],
      steps: (t) => ({
        travel: 0,
        height: 0.15 * Math.sin(Math.PI * t),
        turn: ramp(t, 0, 0.5) - ramp(t, 0.5, 1),
      }),
    },
    {
      action: "attack",
      name: "溜めて突く",
      duration: 0.8,
      landing: 0.625,
      sounds: [
        [0.3, "whoosh"],
        [0.5, "pop"],
      ],
      steps: (t) => ({
        travel: 0,
        height: 0.18 * Math.sin(Math.PI * t),
        turn: -0.15 * ramp(t, 0, 0.375) + 1.15 * ramp(t, 0.375, 0.625) - ramp(t, 0.625, 1),
      }),
    },
    {
      action: "attack",
      name: "飛びかかる",
      duration: 0.8,
      landing: 0.625,
      sounds: [
        [0, "whoosh"],
        [0.5, "pop"],
      ],
      steps: (t) => ({
        travel: 0,
        height: 1.5 * (ramp(t, 0, 0.375) - ramp(t, 0.375, 0.625)),
        turn: ramp(t, 0.125, 0.625) - ramp(t, 0.625, 1),
      }),
    },
    {
      action: "attack",
      name: "引いて弾く",
      duration: 1,
      landing: 0.6,
      sounds: [
        [0.4, "whoosh"],
        [0.6, "pop"],
      ],
      steps: (t) => ({
        travel: 0,
        height: 0.15 * Math.sin(Math.PI * t),
        turn: pullAndRelease(t),
      }),
    },
  ],
  restock: [
    {
      action: "restock",
      name: "上に置く",
      duration: 0.8,
      landing: 0.75,
      sounds: [
        [0, "whoosh"],
        [0.2, "flip"],
        [0.75, "pop"],
      ],
      steps: (t) => ({
        travel: ramp(t, 0, 0.75),
        height: 1.25 * Math.sin(Math.PI * t),
        turn: ramp(t, 0.25, 0.75),
      }),
    },
    {
      action: "restock",
      name: "差し込む",
      duration: 0.6,
      landing: 0.65,
      sounds: [[0, "whoosh"]],
      steps: (t) => ({ travel: ramp(t, 0, 0.65), height: 0, turn: ramp(t, 0.1, 0.55) }),
    },
  ],
  shuffle: [
    {
      action: "shuffle",
      name: "切り分け",
      duration: 0.8,
      delay: 0.1,
      landing: 0.7,
      sounds: [[0, "whoosh"]],
      steps: (t) => ({
        travel: ramp(t, 0.4, 0.6),
        height: 0,
        turn: 1.15 * (ramp(t, 0, 0.35) - ramp(t, 0.7, 1)),
      }),
    },
    {
      action: "shuffle",
      name: "はみ出し",
      duration: 0.6,
      delay: 0.05,
      landing: 0.55,
      sounds: [[0, "whoosh"]],
      steps: (t) => ({ travel: t, height: 0, turn: 0.48 * (ramp(t, 0, 0.45) - ramp(t, 0.55, 1)) }),
    },
  ],
  deal: [
    {
      action: "deal",
      name: "1 枚ずつ",
      duration: 0.6,
      delay: 0.2,
      landing: 0.5,
      sounds: [[0, "whoosh"]],
      steps: (t) => ({
        travel: ramp(t, 0, 1),
        height: 1.1 * Math.sin(Math.PI * t),
        turn: ramp(t, 0.2, 0.7),
      }),
    },
    {
      action: "deal",
      name: "扇",
      duration: 0.8,
      delay: 0.025,
      landing: 0.5,
      sounds: [[0, "whoosh"]],
      steps: (t) => ({
        travel: ramp(t, 0, 1),
        height: 1.4 * Math.sin(Math.PI * t),
        turn: ramp(t, 0.35, 0.8),
      }),
    },
  ],
  discard: [
    {
      action: "discard",
      name: "弧",
      duration: 0.6,
      landing: 0.75,
      sounds: [
        [0, "whoosh"],
        [0.575, "pop"],
      ],
      steps: (t) => ({
        travel: ramp(t, 0, 1),
        height: 1.4 * Math.sin(Math.PI * t),
        turn: ramp(t, 0, 0.75),
      }),
    },
    {
      action: "discard",
      name: "沈む",
      duration: 0.8,
      landing: 0.75,
      sounds: [
        [0.2, "whoosh"],
        [0.775, "pop"],
      ],
      steps: (t) => ({
        travel: ramp(t, 0.375, 0.5),
        height: -0.06 * ramp(t, 0, 0.375) + 0.86 * ramp(t, 0.375, 0.5) - 0.8 * ramp(t, 0.75, 1),
        turn: 0,
        scale: 1 - ramp(t, 0, 0.375) + ramp(t, 0.5, 0.75), // 透明な間も位置を連続させる。
      }),
    },
    {
      action: "discard",
      name: "すべる",
      duration: 0.4,
      landing: 0.75,
      sounds: [[0.375, "pop"]],
      steps: (t) => ({ travel: ramp(t, 0, 1), height: 0.05 * Math.sin(Math.PI * t), turn: 0 }),
    },
  ],
  flip: [
    {
      action: "flip",
      flip: "horizontal",
      name: "浮いて返る",
      duration: 0.8,
      landing: 0.75,
      sounds: [[0.4, "flip"]],
      steps: (t) => ({
        travel: ramp(t, 0, 1),
        height: 1.1 * (ramp(t, 0, 0.25) - ramp(t, 0.75, 1)),
        turn: ramp(t, 0.25, 0.75),
      }),
    },
    {
      action: "flip",
      flip: "edge",
      name: "その場で返る",
      duration: 0.6,
      landing: 0.75,
      sounds: [[0.225, "flip"]],
      steps: (t) => ({ travel: ramp(t, 0, 1), height: 0, turn: ramp(t, 0, 0.75) }),
    },
    {
      action: "flip",
      flip: "triple",
      name: "跳ねて返る",
      duration: 0.8,
      landing: 0.75,
      sounds: [
        [0, "whoosh"],
        [0.3, "flip"],
        [0.775, "pop"],
      ],
      steps: (t) => ({
        travel: ramp(t, 0, 1),
        height: 1.8 * Math.sin(Math.PI * t),
        turn: ramp(t, 0, 0.75),
      }),
    },
  ],
  back: [
    {
      action: "back",
      name: "裏で飛ぶ",
      duration: 0.6,
      landing: 0.75,
      sounds: [
        [0.075, "flip"],
        [0.55, "pop"],
      ],
      steps: (t) => ({
        travel: ramp(t, 0, 0.85),
        height: 1.2 * Math.sin(Math.PI * t),
        turn: ramp(t, 0, 0.25),
      }),
    },
    {
      action: "back",
      name: "空中で返る",
      duration: 0.8,
      landing: 0.75,
      sounds: [
        [0, "whoosh"],
        [0.5, "flip"],
        [0.75, "pop"],
      ],
      steps: (t) => ({
        travel: ramp(t, 0, 0.5),
        height: 1.25 * (ramp(t, 0, 0.5) - ramp(t, 0.75, 1)),
        turn: ramp(t, 0.5, 0.75),
      }),
    },
    {
      action: "back",
      name: "置いて伏せる",
      duration: 1,
      landing: 0.5,
      sounds: [
        [0.5, "pop"],
        [0.75, "flip"],
      ],
      steps: (t) => ({
        travel: ramp(t, 0, 0.5),
        height: t < 0.5 ? 0.5 * Math.sin(2 * Math.PI * t) : 0,
        turn: ramp(t, 0.5, 1),
      }),
    },
  ],
  play: [
    {
      action: "play",
      name: "置く",
      duration: 0.4,
      landing: 0.65,
      sounds: [
        [0.1, "whoosh"],
        [0.38, "pop"],
      ],
      steps: (t) => ({
        travel: ramp(t, 0.25, 0.65),
        height: 0.48 * ramp(t, 0, 0.25) + 0.24 * ramp(t, 0.25, 0.65) - 0.72 * ramp(t, 0.65, 1),
        turn: ramp(t, 0.25, 0.65),
      }),
    },
    {
      action: "play",
      name: "叩きつける",
      duration: 0.5,
      landing: 0.6,
      sounds: [
        [0, "whoosh"],
        [0.4, "pop"],
      ],
      steps: (t) => ({
        travel: ramp(t, 0, 0.6),
        height:
          2.1 * (ramp(t, 0, 0.6) - ramp(t, 0.6, 0.8)) -
          0.03 * (ramp(t, 0.8, 0.9) - ramp(t, 0.9, 1)),
        turn: ramp(t, 0, 0.6),
        scale: 1 - 0.05 * (ramp(t, 0.8, 0.9) - ramp(t, 0.9, 1)),
      }),
    },
    {
      action: "play",
      name: "すべる",
      duration: 0.3,
      landing: 0.7,
      sounds: [[0.28, "pop"]],
      steps: (t) => ({
        travel: ramp(t, 0, 1),
        height: 0.1 * Math.sin(Math.PI * t),
        turn: ramp(t, 0, 0.4),
      }),
    },
    {
      action: "play",
      name: "見せてから置く",
      duration: 1.15,
      landing: 1,
      sounds: [],
      frontWeight: (t) =>
        Number.isFinite(t) ? ramp(t, 0, 0.25 / 1.15) - ramp(t, 0.85 / 1.15, 1) : 0,
      // 正面で止まっている間に、補間の基準を手札から置き場に切り替える。
      steps: (t) => ({ travel: t < 0.5 ? 0 : 1, height: 0, turn: t < 0.5 ? 0 : 1 }),
    },
    {
      action: "play",
      name: "光の板から現れる",
      duration: 0.35,
      landing: plateLanding,
      lightPlate: true,
      sounds: [],
      steps: (t) => ({ travel: 1, height: 0, turn: 1, scale: plateScale(t) }),
    },
  ],
  draw: [
    {
      action: "draw",
      name: "弧",
      duration: 0.6,
      landing: 0.75,
      sounds: [
        [0, "whoosh"],
        [0.3, "flip"],
      ],
      steps: (t) => ({
        travel: ramp(t, 0, 1),
        height: 1.25 * Math.sin(Math.PI * t),
        turn: ramp(t, 0.25, 0.75),
      }),
    },
    {
      action: "draw",
      name: "見せる",
      duration: 1,
      landing: 0.5,
      sounds: [
        [0.1, "flip"],
        [0.5, "whoosh"],
      ],
      steps: (t) => ({
        travel: ramp(t, 0.5, 1),
        height: 1.6 * (ramp(t, 0, 0.25) - ramp(t, 0.5, 1)),
        turn: ramp(t, 0, 0.25),
      }),
    },
    {
      action: "draw",
      name: "すべる",
      duration: 0.3,
      landing: 0.7,
      sounds: [[0, "whoosh"]],
      steps: (t) => ({ travel: t, height: 0, turn: ramp(t, 0.3, 0.7) }),
    },
  ],
};
export const motions = { ...originalMotions, attack: [...originalMotions.attack, strike] };
for (const motion of segmentedMotions) {
  motions[motion.action] = [...motions[motion.action], motion];
}
export type Choices = Record<Action, string>;
export const actions = [
  "draw",
  "play",
  "back",
  "flip",
  "turn",
  "wake",
  "discard",
  "recall",
  "effect",
  "target",
  "attack",
  "restock",
  "shuffle",
  "deal",
] as Action[];
export function findMotion(action: Action, name: string, landing = false) {
  const selected = motions[action].find((m) => m.name === name);
  // 下降のない型をドラッグした場合は「置く」の着地段だけを使う。
  if (landing && (selected?.frontWeight || selected?.lightPlate))
    return motions.play.find((m) => m.name === "置く");
  return selected;
}

function turnAngle(action: Action, other: boolean) {
  if (action === "deal" || action === "draw") return other ? 0 : Math.PI;
  if (action === "play") return other ? -Math.PI : 0;
  return Math.PI;
}
// 離した高さを着地段の始点とし、型の残りの高さの割合で下降する。
function descent(motion: Motion, height: number) {
  const top = motion.steps(motion.descentStart ?? motion.landing, false).height;
  return top === 0 ? 1 : 1 - Math.max(0, height) / top;
}
const axis = new Vector3(0, 1, 0);
export function samplePose(
  motion: Motion,
  from: Pose,
  to: Pose,
  t: number,
  other = false,
  landing = false,
  view?: View,
): Pose {
  if (motion.lightPlate) return { ...to, scale: plateScale(t) };
  if (!(t > 0)) return from;
  if (t >= 1) return to;
  // 再生を重ねたときは現在地から元の枠へ戻しながら次の型を重ねる。
  if (["attack", "target", "effect"].includes(motion.action)) {
    const blend = ramp(t, 0, motion.landing);
    from = {
      position: from.position.clone().lerp(to.position, blend),
      rotation: from.rotation.clone().slerp(to.rotation, blend),
      scale: 1,
    };
  }
  const { step, travel, position } = movement(motion, from, to, t, other, landing);
  const rotation = orientation(motion, from, to, other, landing, travel, step.turn);
  applyGesture(motion, from, position, rotation, other, step.turn, view, t);
  applyAngles(step, position, rotation, other, view);
  if (motion.flip === "edge") {
    // 手前から見た右辺を支点に回し、最後の段で枠の中心へ戻す。
    const direction = new Vector3(0.5, 0, 0).applyQuaternion(from.rotation);

    const offset = direction.sub(new Vector3(0.5, 0, 0).applyQuaternion(rotation));
    position.addScaledVector(
      offset,
      (other ? -1 : 1) *
        (new Vector3(0, 0, 1).applyQuaternion(from.rotation).y < 0 ? -1 : 1) *
        (1 - ramp(t, 0.75, 1)),
    );
  }

  const scale = step.scale ?? 1;

  // 世界の鉛直方向に投影した半幅・半高・厚みの和で、板の最下点を守る。
  const up = axis.clone().applyQuaternion(rotation.clone().invert());
  const floor =
    (Math.abs(up.x) * 0.5 + (Math.abs(up.y) * cardHeight) / 2 + Math.abs(up.z) * 0.028) * scale;
  const minimum = Math.min(
    floor,
    from.position.y < 0 ? from.position.y + (floor - from.position.y) * ramp(t, 0, 0.2) : floor,
    to.position.y < 0 ? to.position.y + (floor - to.position.y) * ramp(1 - t, 0, 0.2) : floor,
  );
  position.y = Math.max(position.y, minimum);
  return finishGesture({ position, rotation, scale }, motion, step, from, view);
}
function movement(
  motion: Motion,
  from: Pose,
  to: Pose,
  t: number,
  other: boolean,
  landing: boolean,
) {
  const start = motion.descentStart ?? motion.landing;
  const phase = landing ? start + (1 - start) * t : t;
  const step = motion.steps(phase, other);
  const travel = landing ? descent(motion, step.height) : step.travel;
  const position = from.position.clone().lerp(to.position, step.aim === undefined ? travel : 0);
  position.y += landing ? Math.min(0, step.height) : step.height;
  return { step, travel, position };
}
function applyAngles(
  step: ReturnType<Motion["steps"]>,
  position: Vector3,
  rotation: Quaternion,
  other: boolean,
  view?: View,
) {
  if (step.tilt) {
    rotation.premultiply(
      new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), MathUtils.degToRad(step.tilt)),
    );
  }
  if (step.aim === undefined || !view?.target) return;
  const delta = view.target.clone().sub(position).setY(0);
  if (!delta.lengthSq()) return;
  position.addScaledVector(delta, step.travel);
  const side = other ? -1 : 1;
  const angle = Math.atan2(-side * delta.x, -side * delta.z);
  const limit = MathUtils.degToRad(18);
  rotation.premultiply(
    new Quaternion().setFromAxisAngle(axis, MathUtils.clamp(angle, -limit, limit) * step.aim),
  );
}
function finishGesture(pose: Pose, motion: Motion, step: StrikeStep, from: Pose, view?: View) {
  if (motion !== strike) return pose;
  const direction = hitDirection(from.position, view?.target);
  if (!direction) return pose;
  pose.position.addScaledVector(direction, step.offset ?? 0);
  pose.position.addScaledVector(new Vector3(-direction.z, 0, direction.x), step.lateral ?? 0);
  if (step.stretch) pose.stretch = { ...step.stretch, direction };
  return pose;
}
function orientation(
  motion: Motion,
  from: Pose,
  to: Pose,
  other: boolean,
  landing: boolean,
  travel: number,
  turn: number,
) {
  if (motion.action === "restock" || motion.action === "recall")
    return from.rotation.clone().slerp(to.rotation, turn);
  if (motion.action === "turn" || motion.action === "wake")
    return from.rotation.clone().slerp(to.rotation, turn);
  if (motion.action === "discard") {
    const rotation = from.rotation.clone().slerp(to.rotation, travel);
    if (!landing && turn)
      rotation.premultiply(new Quaternion().setFromAxisAngle(axis, 2 * Math.PI * turn));
    return rotation;
  }
  // 横軸で返すと長辺で返した終点と面内で半回転ずれるので、その差も補間する。
  const spin = motion.flip === "horizontal" ? new Vector3(1, 0, 0) : axis;
  const angle =
    (motion.flip && other ? -1 : 1) *
    (motion.flip === "triple" ? 3 * Math.PI : turnAngle(motion.action, other));
  const face = from.rotation.clone().multiply(new Quaternion().setFromAxisAngle(spin, angle));
  return face
    .slerp(to.rotation, landing || motion.action === "back" || motion.flip ? travel : turn)
    .multiply(new Quaternion().setFromAxisAngle(spin, -angle * (1 - turn)));
}
function shuffleOffset(view: View | undefined, other: boolean, turn: number) {
  if (view?.stationary) return 0;
  return (other ? -1 : 1) * ((view?.index ?? 0) % 2 === 0 ? -turn : turn);
}
function applyGesture(
  motion: Motion,
  from: Pose,
  position: Vector3,
  rotation: Quaternion,
  other: boolean,
  turn: number,
  view: View | undefined,
  t: number,
) {
  if (view?.fan) position.addScaledVector(view.fan, ramp(t, 0, 0.45) - ramp(t, 0.45, 1));
  if (motion.action === "shuffle") {
    rotation.copy(from.rotation);
    position.x += shuffleOffset(view, other, turn);
    return;
  }
  if (motion.action === "restock" && motion.name === "差し込む") {
    position.x += (other ? 1 : -1) * 1.1 * (ramp(t, 0, 0.65) - ramp(t, 0.65, 1));
  }
  if (motion.action === "attack") {
    rotation.copy(from.rotation);
    if (view?.target)
      position.addScaledVector(view.target.clone().sub(from.position).setY(0), 0.8 * turn);
    return;
  }
  if (motion.action === "target") {
    rotation.copy(from.rotation);
    position.x += other ? -turn : turn;
    return;
  }
  if (motion.action === "effect")
    effectRotation(motion, from, position, rotation, other, turn, view);
}
function effectRotation(
  motion: Motion,
  from: Pose,
  position: Vector3,
  rotation: Quaternion,
  other: boolean,
  turn: number,
  view?: View,
) {
  rotation.copy(from.rotation);
  if (motion.name === "見せる" && view) {
    const normal = new Vector3(0, 0, 1).applyQuaternion(rotation);
    const direction = view.camera.clone().sub(position).normalize();
    const facing = new Quaternion().setFromUnitVectors(normal, direction).multiply(rotation);
    rotation.slerp(facing, turn);
  }
  if (motion.name === "傾く")
    rotation.premultiply(
      new Quaternion().setFromAxisAngle(
        new Vector3(1, 0, 0),
        (((other ? -1 : 1) * Math.PI) / 6) * turn,
      ),
    );
}

// 視野の高さから必要な距離を逆算する。カードの幅は卓の単位で1。
export function towardFront(pose: Pose, camera: PerspectiveCamera, weight: number): Pose {
  const { aspect, fov, position, quaternion } = camera;
  if (!(weight > 0 && weight <= 1 && aspect > 0 && Number.isFinite(aspect) && fov > 0 && fov < 180))
    return pose;
  const height = Math.max(cardHeight / 0.55, 1 / (0.7 * aspect));
  const distance = height / (2 * Math.tan(MathUtils.degToRad(fov / 2)));
  const center = new Vector3(0, 0, -distance).applyQuaternion(quaternion).add(position);
  return {
    position: pose.position.clone().lerp(center, weight),
    rotation: pose.rotation.clone().slerp(quaternion, weight),
    scale: pose.scale,
  };
}

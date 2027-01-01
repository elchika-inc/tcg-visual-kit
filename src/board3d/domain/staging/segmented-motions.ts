import type { Motion } from "./motion";
import { easing, track } from "./segments";

const { fly, drop, elastic, sineOut, sineIn, sineInOut, quadOut, quadIn, cubicOut } = easing;
type Curve = ReturnType<typeof track>;
const zero = () => 0;

function steps(
  duration: number,
  travel: Curve,
  height: Curve,
  turn: Curve = travel,
): Motion["steps"] {
  return (t) => {
    const ms = t * duration;
    return { travel: travel(ms), height: height(ms), turn: turn(ms) };
  };
}

function rise(duration: number, lift: number, weight: Curve): Motion["steps"] {
  return (t) => {
    const amount = weight(t * duration);
    return {
      travel: 0,
      turn: 0,
      height: lift * amount,
      tilt: 55 * amount,
      scale: 1 + 0.15 * amount,
    };
  };
}

const advance = track(0, [90, -0.1, sineOut], [100, 0.7, quadIn], [270, 0, elastic]);
const lift = track(0, [90, 0.5, sineOut], [100, 0.2, quadIn], [270, 0, cubicOut]);
const aim = track(0, [120, 1, sineOut], [70, 1], [270, 0, cubicOut]);
const rotate: Motion = {
  action: "turn",
  name: "浮いて回して落とす",
  duration: 0.42,
  landing: 1,
  sounds: [
    [0, "whoosh"],
    [0.42, "pop"],
  ],
  steps: steps(
    420,
    track(0, [420, 1]),
    track(0, [100, 0.16, sineOut], [180, 0.16], [140, 0, drop]),
    track(0, [280, 1, drop]),
  ),
};

export const segmentedMotions: Motion[] = [
  {
    action: "play",
    name: "構えて放る",
    duration: 0.72,
    landing: 440 / 720,
    descentStart: 380 / 720,
    sounds: [
      [0.12, "whoosh"],
      [0.44, "pop"],
    ],
    steps: steps(
      720,
      track(0, [120, 0], [260, 1, fly]),
      track(0, [120, 0.2, quadOut], [130, 1.2, sineOut], [130, 0.2, sineIn], [60, 0, drop]),
    ),
  },
  {
    action: "flip",
    name: "持ち上げて返す",
    duration: 0.44,
    landing: 1,
    sounds: [
      [0, "whoosh"],
      [0.27, "flip"],
      [0.44, "pop"],
    ],
    steps: steps(
      440,
      track(0, [440, 1]),
      track(0, [120, 0.3, sineOut], [260, 0.3], [60, 0, drop]),
      track(0, [120, 0], [150, 0.5, sineIn], [150, 1, sineOut]),
    ),
  },
  {
    action: "draw",
    name: "めくりながら弧で",
    duration: 0.33,
    landing: 1,
    sounds: [
      [0.09, "whoosh"],
      [0.222, "flip"],
      [0.33, "pop"],
    ],
    steps: steps(
      330,
      track(0, [90, 0], [240, 1, fly]),
      track(0, [90, 0.2, sineOut], [120, 0.6, sineOut], [120, 0, sineIn]),
      track(0, [90, 0], [132, 0.5, sineIn], [108, 1, sineOut]),
    ),
  },
  {
    action: "attack",
    name: "引いて突進",
    duration: 0.46,
    landing: 190 / 460,
    sounds: [
      [0.09, "whoosh"],
      [0.19, "pop"],
    ],
    steps: (t) => {
      const ms = t * 460;
      return { travel: advance(ms), height: lift(ms), turn: 0, aim: aim(ms) };
    },
  },
  {
    action: "effect",
    name: "立ち上がる",
    duration: 0.9,
    landing: 340 / 900,
    sounds: [
      [0.12, "whoosh"],
      [0.9, "pop"],
    ],
    steps: rise(900, 0.7, track(0, [120, 0], [220, 1, cubicOut], [360, 1], [200, 0, sineInOut])),
  },
  {
    action: "discard",
    name: "弧で運ぶ",
    duration: 0.32,
    landing: 1,
    descentStart: 0.5,
    sounds: [
      [0, "whoosh"],
      [0.32, "pop"],
    ],
    steps: steps(
      320,
      track(0, [320, 1, fly]),
      track(0, [160, 0.16, sineOut], [160, 0, sineIn]),
      zero,
    ),
  },
  rotate,
  { ...rotate, action: "wake" },
  {
    action: "target",
    name: "起こして見せる",
    duration: 1.08,
    landing: 1,
    sounds: [
      [0, "whoosh"],
      [1.08, "pop"],
    ],
    steps: rise(1080, 0.4, track(0, [240, 1, cubicOut], [600, 1], [240, 0, sineInOut])),
  },
];

// ドラッグ後は下降区間の先頭が再生の原点になる。
export function descentTiming({ descentStart, landing, duration }: Motion) {
  if (descentStart === undefined) return;
  const remaining = 1 - descentStart;
  return { landing: (landing - descentStart) / remaining, duration: duration * remaining };
}

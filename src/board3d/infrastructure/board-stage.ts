import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import type { CardRarity } from "../../shared/domain/card";
import { type FoilLight, pointerToLight, STATIC_LIGHT } from "../../shared/domain/light";
import {
  createPlayer,
  nextElapsed,
  type Run as PlayerRun,
  progressAt,
  takePlaybackDelta,
} from "../application/staging/player";
import { type BoardSource, defaultBoard, type Seat } from "../domain/board-def";
import {
  boardLayout,
  cardHeight,
  handPoses,
  inspectDistance,
  inspectTilt,
  type Layout,
  opponentHand,
  tablePose,
  viewDistance,
  viewTargetZ,
} from "../domain/board-layout";
import {
  advanceOpponent,
  type BoardSetup,
  type BoardState,
  cardsAt,
  primary,
  sampleSetup,
  slotCards,
} from "../domain/board-state";
import { isPose, poseEnd } from "../domain/staging/camera-pose";
import {
  type CameraMode,
  type CameraStrength,
  cameraRig,
  cameraTiming,
} from "../domain/staging/camera-rig";
import type { CardOptions } from "../domain/staging/card-overlay";
import type { rolls } from "../domain/staging/dice";
import type { EffectMode } from "../domain/staging/effects";
import { type Action, eventFor, sample } from "../domain/staging/events";
import {
  type Choices,
  findMotion,
  type Motion,
  type Sound,
  samplePose,
  towardFront,
  type Pose as WorldPose,
} from "../domain/staging/motion";
import {
  type LineMode,
  lineDuration,
  lineLead,
  type NumberMode,
  type Size,
} from "../domain/staging/overlay";
import { pauseFor, playbackAt } from "../domain/staging/playback";
import {
  type Banner,
  bannerDuration,
  type CutMode,
  canCut,
  visibleCardFor,
} from "../domain/staging/screen-overlay";
import { descentTiming } from "../domain/staging/segmented-motions";
import { hitDirection } from "../domain/staging/strike";
import { lead } from "../domain/staging/strike-effects";
import { handLimit } from "../domain/staging/table-scenes";
import { createBack, createBoardCard, createDeck } from "./board-card";
import { bindInput, type Target } from "./board-input";
import { createMat } from "./mat";
import { createCardLayer } from "./staging/card-overlay-layer";
import { createDiceLayer } from "./staging/dice-layer";
import { createEffectLayer, observeStage } from "./staging/effect-layer";
import { createOverlayLayer } from "./staging/overlay-layer";
import { createStrikeLayer } from "./staging/strike-layer";
import { createTablePanels, type Panels } from "./staging/table-panels-layer";
import { createTableScenes } from "./staging/table-scenes-layer";

// 再生中に相手の場の先頭が変わっても、別のカードを対象にしない。
type Run = PlayerRun & { targetId?: number };

type DiceLayer = ReturnType<typeof createDiceLayer>;

type CameraImpact = ReturnType<ReturnType<typeof cameraRig>["apply"]>;

export interface Gallery {
  showHand?: (button: HTMLButtonElement) => void;
  showIntro?: (button: HTMLButtonElement) => void;
  rollDice?: (result: (typeof rolls)[number]) => boolean;
  panels: Panels;
  accepted?: (action: Action, other: boolean) => void;
  cardOptions?: CardOptions;
  toggleMark?: () => void;
  resultLabel?: boolean;
  targetLabels?: Partial<Record<Action, boolean>>;
  numbers?: Partial<Record<Action, NumberMode>>;
  lineOrder?: "線が先" | "同時";
  lines?: Partial<Record<Action, LineMode>>;
  receiver?: "なし" | "押される";
  effects?: Partial<Record<Action, EffectMode>>;
  hitStop?: boolean;
  softEffects?: boolean;
  cameraStrength?: CameraStrength;
  cameras?: Partial<Record<Action, CameraMode>>;
  choices: Choices;
  speed: number;
  freeze?: Action | "banner";
  banner?: Banner;
  cut?: CutMode;
  showBanner?: () => boolean;
  progress: number;
  report: (
    frame: number,
    labels: string,
    pose: unknown,
    view: unknown,
    effect: string,
    flash: number,
    overlay: string,
    introReady: boolean,
    handReady: boolean,
  ) => void;
  play?: (action: Action) => void;
}

let live = 0;
export function getLiveStageCount() {
  return live;
}

export interface BoardOptions {
  board?: BoardSource;
  setup?: BoardSetup;
  gallery?: Gallery;
  cards: boolean;
  shadows: boolean;
  foil: boolean;
  imageUrl: (rarity: CardRarity) => string;
}

interface Feedback {
  reduced: () => boolean;
  sound: (name: "whoosh" | "pop" | "flip") => void;
  unlock: () => void;
  state: (state: BoardState, opponent: BoardState, layout: Layout, count?: number) => void;
  badge: (seat: Seat, id: string, x: number, y: number, bounds?: THREE.Box3) => void;
  settled: (value: boolean) => void;
  inspect: (id: number | undefined) => void;
  ready: () => void;
}

function createTable(
  initial: Layout,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  options: BoardOptions,
  feedback: Feedback,
  controls: OrbitControls,
  canvas: HTMLCanvasElement,
  cancel: () => void,
  effects: ReturnType<typeof createEffectLayer> | undefined,
  overlays: ReturnType<typeof createOverlayLayer> | undefined,
  dice: DiceLayer | undefined,
  stats: ReturnType<typeof observeStage>,
) {
  let zones = initial;
  let mat = createMat(zones);
  scene.add(mat.mesh);
  const back = createBack();
  const setup = options.setup ?? sampleSetup;
  let state = setup(zones.def, "self");
  let opponent = setup(zones.def, "opponent");
  let step: Parameters<typeof advanceOpponent>[2] = "draw";
  function stacksFor(seat: Seat, list: Layout["zones"]) {
    return list
      .filter((z) => z.kind === "stack")
      .map(({ id }) => {
        const part = createDeck(back);
        part.mesh.rotation.x = -Math.PI / 2;
        if (options.cards) scene.add(part.mesh);
        return { ...part, id, seat, top: new THREE.Vector3() };
      });
  }
  const own = stacksFor("self", zones.zones);
  const otherStacks = stacksFor("opponent", zones.opponent.zones);
  const stacks = [...own, ...otherStacks];
  function first(list: typeof stacks) {
    const stack = list[0];
    if (!stack) throw new Error("山札がありません");
    return stack;
  }
  const pile = first(own),
    otherPile = first(otherStacks);
  function mainCards(side: BoardState) {
    return cardsAt(side, pile.id);
  }
  // 同じフレームのカードごとに枠の列を作り直さない。
  const fields = new WeakMap<BoardState, ReturnType<typeof slotCards>>();
  function fieldOf(side: BoardState) {
    const cached = fields.get(side);
    if (cached) return cached;
    const cards = slotCards(side, side === opponent ? zones.opponent.zones : zones.zones);
    fields.set(side, cards);
    return cards;
  }
  const rarities = ["n", "r", "ur", "sr", "r", "n", "sr", "ur", "r"] as const;
  const cards = new Map<number, ReturnType<typeof createBoardCard>>();
  const targets = new Map<THREE.Object3D, Target>();
  type Pose = ReturnType<typeof tablePose> | ReturnType<typeof handPoses>[number];
  const poses = new Map<number, Pose>();

  let light = STATIC_LIGHT;

  function layout() {
    if (!options.cards) return;
    targets.clear();
    poses.clear();
    place(state, zones.zones, own, handPoses(state.hand.length, camera.aspect, camera.fov));
    place(opponent, zones.opponent.zones, otherStacks, opponentHand(opponent.hand.length, zones));
    for (const [id, pose] of poses) ensureCard(id, pose);
  }
  function place(side: BoardState, list: Layout["zones"], sideStacks: typeof stacks, hand: Pose[]) {
    placeStacks(side, list, sideStacks);
    for (const zone of list) {
      const slot = side.zones[zone.id];
      if (zone.kind === "slot" && slot && "id" in slot)
        poses.set(slot.id, tablePose(zone, slot.sideways));
    }
    for (const zone of list) {
      if (zone.kind !== "pile") continue;
      cardsAt(side, zone.id).forEach((id, i) => {
        const pose = tablePose(zone);
        pose.y += i * 0.032;
        poses.set(id, pose);
      });
    }
    side.hand.forEach((id, i) => {
      const pose = hand[i];
      if (pose) poses.set(id, pose);
    });
  }
  function placeStacks(side: BoardState, list: Layout["zones"], sideStacks: typeof stacks) {
    for (const stack of sideStacks) {
      const zone = list.find((z) => z.id === stack.id);
      if (!zone) continue;
      if (stack.place(tablePose(zone), cardsAt(side, zone.id).length, stack.top))
        targets.set(
          stack.mesh,
          stack.seat === "self" ? { seat: stack.seat, zone: stack.id } : "blocked",
        );
    }
  }
  function selfBack(id: number) {
    return fieldOf(state).some((c) => c?.id === id && c.back);
  }
  function opponentBack(id: number) {
    return opponent.hand.includes(id) || fieldOf(opponent).some((c) => c?.id === id && c.back);
  }
  function startsFaceDown(id: number) {
    return opponentBack(id) || selfBack(id);
  }
  function ensureCard(id: number, pose: Pose) {
    let card = cards.get(id);
    if (!card) {
      const rarity = rarities[id % rarities.length] ?? "n";
      card = createBoardCard(back, rarity, options.imageUrl(rarity));
      cards.set(id, card);
      card.face.illuminate(light);
      const parent = pose.space === "camera" ? camera : scene;
      parent.add(card.group);
      card.group.position.set(pose.x, pose.y, pose.z);
      card.group.rotation.set(parent === camera ? 0 : -Math.PI / 2, 0, pose.rotation);
      if (startsFaceDown(id)) card.group.rotateY(Math.PI);
    }
    if (!card.group.parent && !temporary.has(id)) scene.add(card.group);
    targets.set(card.group, cardTarget(id));
  }
  function cardTarget(id: number): Target {
    if (
      opponentBack(id) ||
      zones.opponent.zones.some((z) => z.kind === "pile" && cardsAt(opponent, z.id).includes(id))
    )
      return "blocked";
    const target = zones.zones.find((z) => z.kind === "pile" && cardsAt(state, z.id).includes(id));
    return target ? { seat: "self", zone: target.id } : id;
  }
  const input = bindInput(canvas, camera, controls, {
    cancelable: !!options.gallery,
    layout: () => zones,
    state: () => state,
    opponent: (id) => fieldOf(opponent).some((c) => c?.id === id && !c.back),
    inspect(id) {
      feedback.settled(false);
      feedback.inspect(id);
    },
    hitObjects: () => targets,
    discardTop: (zone) => cards.get(cardsAt(state, zone).at(-1) ?? -1)?.group,
    start() {
      cancel();
      feedback.unlock();
      feedback.settled(false);
    },
    commit,
  });
  const gallery = options.gallery;
  const strikes = gallery ? createStrikeLayer(canvas) : undefined;
  const scenes = gallery ? createTableScenes(canvas, stats) : undefined;
  const tablePanels = gallery ? createTablePanels(canvas, stats) : undefined;
  const cardLayer = gallery ? createCardLayer(canvas, zones, stats) : undefined;
  let effectLabels = "";
  let overlayLabels = "";
  function project(id: number, frame: Size, origin?: THREE.Vector3) {
    if (!fieldOf(state).some((c) => c?.id === id) && !fieldOf(opponent).some((c) => c?.id === id))
      return;
    const point = (
      origin?.clone() ?? cards.get(id)?.group.getWorldPosition(new THREE.Vector3())
    )?.project(camera);
    if (point)
      return { x: ((1 + point.x) * frame.width) / 2, y: ((1 - point.y) * frame.height) / 2 };
  }
  function startCut(run: Run, age: number) {
    const mode = gallery?.cut ?? "なし";
    if (canCut(run.action, run.landing, mode)) overlays?.screen.cut(run.id, mode, age, visibleCard);
  }
  function visibleCard(id: number) {
    return visibleCardFor(id, state, opponent, cards.get(id)?.artwork, zones);
  }
  function artwork(id: number) {
    if (!fieldOf(state).some((c) => c?.id === id)) return null;
    return cards.get(id)?.artwork;
  }
  // 静止画は毎コマ線を作り直す。カメラ演出を加える前に開始位置を投影する。
  let previewDistance: number | undefined;
  function lineSource(run: Run) {
    return run.action === "attack" ? run.id : fieldOf(state).find((c) => c)?.id;
  }
  function measurePreviewDistance(run: Run) {
    if (!gallery?.freeze || gallery.lines?.[run.action] !== "ゴム") return;
    const from = lineSource(run);
    const to = run.targetId;
    if (from === undefined || to === undefined) return;
    camera.updateMatrixWorld();
    const frame = canvas.getBoundingClientRect();
    const a = project(from, frame, from === run.id ? run.from.position : undefined);
    const b = project(to, frame, to === run.id ? run.from.position : undefined);
    if (a && b) return Math.hypot(b.x - a.x, b.y - a.y);
  }
  function sampleLine(run: Run, age: number) {
    const mode = gallery?.lines?.[run.action];
    if (!mode || mode === "なし" || run.landing) return;
    const from = lineSource(run);
    const to = run.targetId;
    if (from === undefined || to === undefined) return;
    const leading = gallery?.lineOrder === "線が先";
    return {
      origin:
        mode === "流れる矢印"
          ? from === run.id
            ? run.from.position
            : cards.get(from)?.group.getWorldPosition(new THREE.Vector3())
          : undefined,
      targetLabel: gallery?.targetLabels?.[run.action],
      leading,
      initialDistance: gallery?.freeze ? previewDistance : undefined,
      mode,
      from,
      to,
      age,
      duration: leading
        ? run.motion.duration * run.motion.landing
        : lineDuration(run.motion.duration, run.motion.landing),
    };
  }
  const landed = gallery ? new WeakSet<Run>() : undefined;
  function effectTexture(id: number): THREE.Texture | undefined {
    const visible = visibleCard(id);
    if (visible === null) return back.map ?? undefined;
    if (visible) return cards.get(id)?.face.mesh.material.uniforms.art?.value;
  }
  function strikeContext(run: Run, id: number, mode: EffectMode) {
    const source = lineSource(run);
    const side = fieldOf(opponent).some((c) => c?.id === id) ? zones.opponent : zones;
    return {
      action: run.action,
      origin: source === run.id ? run.from.position : poses.get(source ?? -1),
      approach: Math.min(lead, run.motion.duration * run.motion.landing),
      discard: primary(side.zones, "pile"),
      card: mode === "縁を走る光" ? cards.get(id)?.group : undefined,
      map: mode === "破片" || mode === "はがれる" ? effectTexture(id) : undefined,
    };
  }
  function startVisual(run: Run, mode: EffectMode, age: number) {
    const id = run.action === "attack" ? (run.targetId ?? run.id) : run.id;
    const direction =
      run.action === "attack" ? hitDirection(run.to.position, run.view?.target) : undefined;
    effects?.start(
      mode,
      focusPoint(run),
      age,
      direction,
      poses.get(id)?.rotation,
      strikeContext(run, id, mode),
    );
  }
  function startEffect(run: Run, elapsed: number) {
    const age = elapsed - run.motion.duration * run.motion.landing;
    const mode = gallery?.effects?.[run.action];
    if (age < -1e-10) {
      if (mode === "光の矢" && age >= -lead && (run.action === "attack" || run.action === "target"))
        startVisual(run, mode, age);
      return;
    }
    if (mode && mode !== "なし") startVisual(run, mode, Math.max(0, age));
    if (gallery?.resultLabel && run.action === "attack" && run.targetId !== undefined)
      overlays?.result({ id: run.targetId, age: Math.max(0, age) });
    startNumber(run, age);
  }
  function startNumber(run: Run, age: number) {
    const number = gallery?.numbers?.[run.action];
    if (!number || number === "なし") return;
    const attack = run.action === "attack";
    const id = attack ? run.targetId : run.id;
    if (id !== undefined)
      overlays?.number({ mode: number, id, text: attack ? "−300" : "+500", age: Math.max(0, age) });
  }
  const player = createPlayer(feedback.sound);
  let subject: number | undefined;
  let preview:
    | { before: BoardState; after: BoardState; run: Run; shown: boolean; count?: number }
    | undefined;
  let frameNumber = 0;

  function world(group: THREE.Group): WorldPose {
    return {
      position: group.getWorldPosition(new THREE.Vector3()),
      // 「沈む」で倍率が 0 の行列からは回転を復元できない。卓の直下ではローカルの向きが世界の向きになる。
      rotation:
        group.scale.x === 0
          ? group.quaternion.clone()
          : group.getWorldQuaternion(new THREE.Quaternion()),
      scale: group.scale.x,
    };
  }
  // 山札の見本は操作対象に登録しない。材質とテクスチャは元のカードと共有する。
  const temporary = new Map<number, THREE.Group>();
  const batch: Run[] = [];
  const cleanup = new Map<number, () => void>();
  function release(id: number) {
    cleanup.get(id)?.();
    cleanup.delete(id);
    player.cancel(id);
    temporary.get(id)?.removeFromParent();
    temporary.delete(id);
  }
  function clearTemporary() {
    if (batch.length) pile.mesh.visible = mainCards(state).length > 0;
    batch.length = 0;
    for (const id of temporary.keys()) release(id);
  }
  function deckPose(): WorldPose {
    return {
      position: pile.top.clone(),
      rotation: new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, Math.PI, 0)),
      scale: 1,
    };
  }
  function returnToDeck(id: number, action: Action): Run | undefined {
    const card = cards.get(id);
    if (!card || !gallery) return;
    const from = world(card.group);
    card.group.removeFromParent();
    player.cancel(id);
    const motion = findMotion(action, gallery.choices[action]);
    if (!motion || feedback.reduced()) return;
    const copy = card.group.clone();
    temporary.set(id, copy);
    scene.add(copy);
    return { id, action, motion, from, to: deckPose(), other: false, landing: false };
  }
  function begin(before: BoardState, after: BoardState, other: boolean, landing: boolean) {
    if (!gallery) return;
    const event = eventFor(before, after, zones.def, other);
    if (!event) return;
    const { id, action } = event;
    gallery.accepted?.(action, other);
    samples.clear();
    subject = id;
    if (action === "restock") return returnToDeck(id, action);
    const card = cards.get(id);
    const pose = poses.get(id);
    if (!card || !pose) return;
    player.cancel(id);
    card.group.scale.setScalar(1);
    const motion = findMotion(action, gallery.choices[action], landing);
    if (!motion || feedback.reduced()) return;
    const from = world(card.group);
    const hand = pose.space === "camera";
    targetPose(id, pose, hand, card, false);
    if (hand) handTarget(card.group, false);
    const to = { position: position.clone(), rotation: rotation.clone(), scale: 1 };
    return {
      id,
      action,
      other,
      from,
      to,
      motion,
      landing: landing && ["play", "discard"].includes(action),
    };
  }
  function isGesture(action: Action) {
    return action === "attack" || action === "target" || action === "effect";
  }
  function gestureCard(action: Action, target?: number) {
    if (action === "attack" && target === undefined) return;
    return action === "target" ? target : fieldOf(state).find((c) => c)?.id;
  }
  function gesture(action: Action): Run | undefined {
    if (!gallery || feedback.reduced()) return;
    const target = fieldOf(opponent).find((c) => c)?.id;
    const id = gestureCard(action, target);
    const motion = findMotion(action, gallery.choices[action]);
    if (id === undefined || !motion) return;
    const card = cards.get(id);
    if (!card) return;
    samples.clear();
    subject = id;
    player.cancel(id);
    card.group.scale.setScalar(1);
    const slot = poses.get(id);
    if (!slot) return;
    targetPose(id, slot, false, card, false);
    const from = world(card.group);
    const to = { position: position.clone(), rotation: rotation.clone(), scale: 1 };
    const view = {
      camera: camera.position.clone(),
      target: cards.get(target ?? -1)?.group.getWorldPosition(new THREE.Vector3()),
    };
    return {
      id,
      action,
      motion,
      from,
      to,
      view,
      targetId: target,
      other: action === "target",
      landing: false,
    };
  }
  function partSize(split: boolean, index: number, count: number, total: number, used: number) {
    if (split && index === 0) return Math.floor(total / 2);
    return index === count - 1 ? total - used : 1;
  }
  function makeBatch(action: Action) {
    samples.clear();
    if (!gallery || feedback.reduced()) return;
    const motion = findMotion(action, gallery.choices[action]);
    if (!motion) return;
    return action === "deal" ? dealBatch(motion) : shuffleBatch(motion);
  }
  function dealBatch(motion: Motion) {
    if (mainCards(state).length < 5) return;
    for (const [index, pose] of handPoses(5, camera.aspect, camera.fov).entries()) {
      const id = -1 - index;
      const rarity = rarities[(mainCards(state).at(id) ?? 0) % rarities.length] ?? "n";
      const card = createBoardCard(back, rarity, options.imageUrl(rarity));
      card.face.illuminate(light);
      temporary.set(id, card.group);
      cleanup.set(id, card.dispose);
      scene.add(card.group);
      const to = {
        position: new THREE.Vector3(pose.x, pose.y, pose.z).applyMatrix4(camera.matrixWorld),
        rotation: new THREE.Quaternion()
          .setFromAxisAngle(new THREE.Vector3(0, 0, 1), pose.rotation)
          .premultiply(camera.quaternion),
        scale: 1,
      };
      const fan =
        motion.name === "扇"
          ? new THREE.Vector3(-0.45 * pose.x, 0, 0).applyQuaternion(camera.quaternion)
          : undefined;
      batch.push({
        id,
        action: "deal",
        motion,
        from: deckPose(),
        to,
        view: { camera: camera.position.clone(), index, fan },
        other: false,
        landing: false,
      });
    }
    subject = batch.at(-1)?.id;
    return batch[0];
  }
  function splitOffset(index: number, size: number, total: number, used: number) {
    return (index === 0 ? size - total : used) * 0.012;
  }
  function shuffleBatch(motion: Motion) {
    const action = motion.action;
    const total = mainCards(state).length;
    if (total < 2) return;
    const split = motion.name === "切り分け";
    const count = split ? 2 : Math.min(5, total);
    let used = 0;
    for (let index = 0; index < count; index++) {
      const size = partSize(split, index, count, total, used);
      const part = createDeck(back, size);
      const group = new THREE.Group();
      group.add(part.mesh);
      scene.add(group);
      const id = -1 - index;
      temporary.set(id, group);
      cleanup.set(id, part.dispose);
      const from = deckPose();
      from.rotation.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
      from.position.y -= (used + size / 2) * 0.012;
      const to = { ...from, position: from.position.clone() };
      // 上の束は下の束の厚みだけ下げ、下の束は上の束の厚みだけ上げる。
      if (split) to.position.y += splitOffset(index, size, total, used);
      used += size;
      batch.push({
        id,
        action,
        motion,
        from,
        to,
        view: {
          camera: camera.position.clone(),
          index,
          stationary: split ? index === 1 : size > 1,
        },
        other: false,
        landing: false,
      });
    }
    pile.mesh.visible = false;
    subject = batch[0]?.id;
    return batch[0];
  }
  function showBatch(t: number) {
    const first = batch[0];
    if (!first) return;
    const { duration, delay = 0 } = first.motion;
    const time = t * (duration + delay * (batch.length - 1));
    pile.mesh.visible = first.action === "deal" || t === 0 || t === 1;
    for (const run of batch) {
      const local = progressAt(time - delay * (run.view?.index ?? 0), duration);
      apply(run.id, samplePose(run.motion, run.from, run.to, local, false, false, run.view), false);
      const group = temporary.get(run.id);
      if (group)
        group.visible = run.action === "deal" ? local > 0 && local < 1 : !pile.mesh.visible;
    }
  }
  function isBatch(action: Action) {
    return action === "shuffle" || action === "deal";
  }
  function startBatch(action: Action) {
    makeBatch(action);
    for (const run of batch) player.start(run);
    if (!batch.length) return;
    gallery?.accepted?.(action, false);
    feedback.settled(false);
  }
  function playSample(action: Action) {
    if (input.inspected !== undefined || gallery?.freeze) return;
    clearTemporary();
    samples.clear();
    feedback.unlock();
    if (isBatch(action)) return startBatch(action);
    if (isGesture(action)) return playGesture(action);
    commit(sample(state, action, zones.def), sampleSound(action), false);
  }
  function playGesture(action: Action) {
    const run = gesture(action);
    if (!run) return;
    gallery?.accepted?.(action, false);
    const line = sampleLine(run, 0);
    const active = player.start(run, line?.leading ? lineLead : 0);
    startCut(run, 0);
    feedback.settled(false);
    if (!line || !active) return;
    // 同じカードの再生が置き換わったら、前の溜めの線も打ち切る。
    const time = () => (player.get(run.id) === active ? active.elapsed : line.duration);
    overlays?.line({ ...line, leadTime: line.leading ? time : undefined });
  }
  function sampleSound(action: Action): Sound | undefined {
    if (action === "draw") return "whoosh";
    if (action === "flip") return "flip";
    if (action !== "turn" && action !== "wake") return "pop";
  }
  function commit(next: BoardState, sound?: Sound, landing = true) {
    if (next === state) return;
    clearTemporary();
    const before = state;
    state = next;
    layout();
    const source = own.find(
      (stack) => cardsAt(next, stack.id).length < cardsAt(before, stack.id).length,
    );
    if (source) startDraw(state, source);
    feedback.state(state, opponent, zones);
    const run = begin(before, state, false, landing && !source);
    if (run) player.start(run);
    else if (sound) feedback.sound(sound);
    feedback.settled(false);
  }

  function apply(id: number, value: WorldPose, end: boolean) {
    const copy = temporary.get(id);
    if (copy) {
      copy.position.copy(value.position);
      copy.quaternion.copy(value.rotation);
      copy.scale.setScalar(value.scale);
      return;
    }
    const card = cards.get(id);
    if (!card) return;
    const { group } = card;
    if (group.parent !== scene) scene.add(group);
    group.position.copy(value.position);
    group.quaternion.copy(value.rotation);
    group.scale.setScalar(value.scale);
    const hand = end && poses.get(id)?.space === "camera";
    if (hand) camera.attach(group);
    card.setLayer(hand ? 1 : 0);
  }

  let refreshPreview = false;
  function prepare(action: Action) {
    const before = preview?.before ?? state;
    const after = preview?.after ?? sample(before, action, zones.def);
    if (preview) {
      clearTemporary();
      // リサイズ後の手札の姿勢を復元してから、保存済みの後状態を配置する。
      state = before;
      layout();
      for (const [id, pose] of poses) animateCard(id, pose, 1, true);
    }
    refreshPreview = false;
    state = after;
    layout();
    if (action === "draw") startDraw(after, pile);
    const run = previewRun(action, before, after);
    if (run) return { before, after, run, shown: true };
  }
  function previewRun(action: Action, before: BoardState, after: BoardState) {
    if (isBatch(action)) return makeBatch(action);
    if (isGesture(action)) return gesture(action);
    return begin(before, after, false, false);
  }
  function previewForFrame() {
    const action = gallery?.freeze;
    if (
      !action ||
      action === "banner" ||
      !gallery ||
      feedback.reduced() ||
      !findMotion(action, gallery.choices[action])
    )
      return;
    if (!preview && action === "draw" && mainCards(state).length === 0) return;
    if (!preview || refreshPreview) preview = prepare(action);
    return preview;
  }
  function still() {
    const snapshot = previewForFrame();
    if (!snapshot || !gallery) return;
    showPreview(snapshot, gallery.progress);
    startCut(snapshot.run, gallery.progress * snapshot.run.motion.duration);
    const line = sampleLine(snapshot.run, gallery.progress * snapshot.run.motion.duration);
    if (line) overlays?.line({ ...line, leadTime: line.leading ? () => line.age : undefined });
    startEffect(snapshot.run, gallery.progress * snapshot.run.motion.duration);
    return true;
  }
  function drawRun(run: Run, pose: WorldPose, t: number, end: boolean) {
    apply(run.id, stagePose(run, pose, t), end);
    if (run.action === "attack") {
      const group = cards.get(run.id)?.group;
      const target = cards.get(run.targetId ?? -1)?.group;
      if (group) strikes?.draw(run, group, pose, t, target, gallery?.receiver === "押される");
    }
    if (!run.motion.lightPlate || run.landing) return;
    const card = cards.get(run.id);
    if (card) effects?.plate(run.id, card.group, t * run.motion.duration);
  }
  function stagePose(run: Run, pose: WorldPose, t: number) {
    if (!run.motion.frontWeight || run.landing) return pose;
    const weight = run.motion.frontWeight(t);
    canvas.dataset.frontWeight = String(weight);
    return towardFront(pose, camera, weight);
  }
  function showPreview(snapshot: NonNullable<typeof preview>, t: number) {
    const { run, before, after } = snapshot;
    const action = run.action;
    const shown = run.motion.lightPlate || t >= 0.5;
    if (shown !== snapshot.shown) {
      snapshot.shown = shown;
      state = shown ? after : before;
      layout();
    }
    // 状態の記録は一度だけ進めた値のまま、枚数札だけ表示中の束に合わせる。
    if (snapshot.count !== mainCards(state).length) {
      feedback.state(after, opponent, zones, mainCards(state).length);
      snapshot.count = mainCards(state).length;
    }
    for (const [id, pose] of poses) if (id !== run.id) animateCard(id, pose, 1, true);
    if (batch.length) return showBatch(t);
    drawRun(
      run,
      samplePose(run.motion, run.from, run.to, t, run.other, false, run.view),
      t,
      [0, 1].includes(t),
    );
    previewVisibility(run.id, action, t);
  }
  function previewVisibility(id: number, action: Action, t: number) {
    const card = cards.get(id);
    if (action === "restock") {
      const copy = temporary.get(id);
      if (copy) copy.visible = t < 1;
      return;
    }
    if (card) card.group.visible = t !== 0 || action !== "draw";
  }

  function projectedCorners(group: THREE.Group): [number, number][] {
    return [-1, 1].flatMap((x) =>
      [-1, 1].map((y): [number, number] => {
        const point = group
          .localToWorld(new THREE.Vector3(x / 2, (y * cardHeight) / 2, 0))
          .project(camera);
        return [
          ((1 + point.x) * canvas.clientWidth) / 2,
          ((1 - point.y) * canvas.clientHeight) / 2,
        ];
      }),
    );
  }
  function targetCorners(id: number) {
    const card = cards.get(id);
    return card && projectedCorners(card.group);
  }
  function readPose(id: number, group: THREE.Group) {
    const value = world(group);
    const corners = projectedCorners(group);
    return {
      id,
      p: value.position.toArray(),
      q: value.rotation.toArray(),
      s: value.scale,
      corners,
      layer: group.layers.mask,
    };
  }
  // 解放済みのカードは数値だけを保持し、表示物への参照を残さない。
  const samples = new Map<number, ReturnType<typeof readPose>>();
  let canceled: Run | undefined;
  function playing() {
    return subject === undefined ? undefined : player.get(subject);
  }
  function cameraProgress(source: Gallery, active: ReturnType<typeof playing>, delta: number) {
    if (source.freeze) return source.progress;
    if (!active) return 1;
    if (active.waiting && nextElapsed(active, delta) < 0) return;
    return nextProgress(active, delta);
  }
  // 再生器が最終姿勢を描き終えたあとも、停止とカメラの戻りだけは同じ時計で進める。
  let clock:
    | { run: NonNullable<ReturnType<typeof playing>>; real: number; elapsed: number; done: boolean }
    | undefined;
  let rate = 1;
  function clockRun() {
    const active = playing();
    if (
      clock &&
      (clock.done ||
        (active && active !== clock.run) ||
        (!active && clock.elapsed < clock.run.motion.duration - 1e-10) ||
        subject !== clock.run.id)
    )
      clock = undefined;
    return active ?? clock?.run;
  }
  function playbackDelta(dt: number) {
    rate = 1;
    const run = clockRun();
    if (
      !gallery ||
      gallery.freeze ||
      !run ||
      run === canceled ||
      feedback.reduced() ||
      input.inspected !== undefined ||
      input.dragFor(run.id)
    ) {
      clock = undefined;
      return dt;
    }
    const mode = gallery.cameras?.[run.action];
    const pause = pauseFor(run.action, gallery.hitStop);
    if (!pause && !isPose(mode)) {
      clock = undefined;
      return dt;
    }
    return advanceClock(run, dt, gallery.speed, mode, pause);
  }
  function advanceClock(
    run: NonNullable<ReturnType<typeof playing>>,
    dt: number,
    speed: number,
    mode: CameraMode | undefined,
    pause: number,
  ) {
    const { duration, landing } = run.motion;
    const hit = duration * landing;
    const delta = dt * speed;
    const next = nextElapsed(run, delta);
    if (!clock && (run.waiting || next < hit)) return dt;
    const slow = mode === "とどめ";
    const real = clock ? clock.real + delta : next - hit;
    const mapped = playbackAt(real, pause, slow);
    rate = mapped.rate;
    const elapsed = hit + mapped.elapsed;
    const previous = clock?.elapsed ?? run.elapsed;
    const done = elapsed >= poseEnd(mode, duration, hit) && real >= pause + (slow ? 0.42 : 0);
    clock = { run, real, elapsed, done };
    return !pause && !slow ? dt : takePlaybackDelta(run, elapsed - previous) / speed;
  }
  function cameraSeconds(run: Run) {
    if (!clock) return;
    return (
      clock.elapsed -
      (run.landing ? run.motion.duration * (run.motion.descentStart ?? run.motion.landing) : 0)
    );
  }
  function runTiming(mode: CameraMode, run: Run) {
    const descent = run.landing ? descentTiming(run.motion) : undefined;
    return descent ?? cameraTiming(mode, run.motion, run.landing);
  }
  function cameraFrame(dt: number) {
    if (!gallery || feedback.reduced() || input.inspected !== undefined) return;
    const active = playing();
    const run = gallery.freeze ? previewForFrame()?.run : (active ?? clock?.run);
    if (!run || run === canceled || input.dragFor(run.id)) return;
    previewDistance = measurePreviewDistance(run);

    const mode = gallery.cameras?.[run.action];
    if (!mode || mode === "なし") return;
    const t = cameraProgress(gallery, active, dt * gallery.speed);
    if (t === undefined) return;
    const strength = gallery.cameraStrength;
    const centers = cardCenters(run, t, dt * gallery.speed, mode, strength);
    return {
      mode,
      t,
      handCount: opponent.hand.length,
      seconds: cameraSeconds(run),
      ...runTiming(mode, run),
      point: focusPoint(run),
      zones,
      strength,
      centers,
      from: attackOrigin(run),
    };
  }
  function nextCenter(id: number, delta: number) {
    const active = player.get(id);
    return active ? centerAt(active, nextProgress(active, delta)) : cards.get(id)?.group.position;
  }
  function tableCenters(run: Run, t: number, delta: number) {
    const centers = [centerAt(run, t)];
    for (const [id, pose] of poses) {
      // 自分の手札はカメラに追従し、相手の手札はリグ側で投影する。
      if (id === run.id || pose.space === "camera" || opponent.hand.includes(id)) continue;
      const center = nextCenter(id, delta);
      if (center) centers.push(center);
    }
    for (const stack of stacks) if (stack.mesh.visible) centers.push(stack.top);
    return centers;
  }
  function cardCenters(
    run: Run,
    t: number,
    delta: number,
    mode: CameraMode,
    strength?: CameraStrength,
  ) {
    if (mode === "身を乗り出す" || mode === "回り込む" || mode === "とどめ")
      return tableCenters(run, t, delta);
    if (!strength || strength === "弱") return [];
    const centers = [centerAt(run, t)];
    if (run.action !== "attack") return centers;

    // 「対象に取る」と重なると、攻撃開始時の注視点から対象だけが動く。
    const id = fieldOf(opponent).find((c) => c)?.id;
    if (id === undefined) return centers;
    const center = nextCenter(id, delta);
    if (center) centers.push(center);
    return centers;
  }
  // 描画前なので、前のコマの座標ではなく再生器と同じ時刻の姿勢を使う。
  function centerAt(run: Run, t: number) {
    const pose = samplePose(run.motion, run.from, run.to, t, run.other, run.landing, run.view);
    // 寄りの上限も正面への補間後の中心で決める。描画時には演出後の視点で計算し直す。
    const weight = run.motion.frontWeight?.(t);
    return weight ? towardFront(pose, camera, weight).position : pose.position;
  }
  function attackOrigin(run: Run) {
    return run.action === "attack" ? run.from.position : undefined;
  }
  function focusPoint(run: Run) {
    if (run.action === "attack" && run.view?.target) return run.view.target;
    return run.to.position;
  }
  function nextProgress(run: NonNullable<ReturnType<typeof playing>>, delta: number) {
    return progressAt(
      nextElapsed(run, delta),
      run.motion.duration,
      run.landing ? (run.motion.descentStart ?? run.motion.landing) : 0,
    );
  }
  // 空・裏向きだけ裏絵にする。表の読み込み中はボタンを有効にしない。
  function leadingImage(side: BoardState): HTMLCanvasElement | HTMLImageElement | undefined {
    const id = fieldOf(side).find((card) => card)?.id;
    const card = id === undefined ? null : visibleCard(id);
    return card === null ? back.map?.image : card?.image;
  }
  function cameraReport(mode: CameraMode, impact?: CameraImpact) {
    return {
      mode,
      p: camera.position.toArray(),
      q: camera.quaternion.toArray(),
      ...(impact && "tilt" in impact ? impact : { impact }),
      ...(clock ? { rate, elapsed: clock.elapsed } : {}),
    };
  }
  function motionLabels() {
    return (
      player.labels() ||
      (clock && !clock.done ? `${clock.run.action}:${clock.run.motion.name}` : "")
    );
  }
  function report(mode: CameraMode, flash: number, impact?: CameraImpact) {
    if (!gallery) return;
    for (const [id, group] of temporary) samples.set(id, readPose(id, group));
    const group = cards.get(subject ?? -1)?.group;
    const pose = samples.get(subject ?? 0) ?? (group ? readPose(subject ?? 0, group) : undefined);
    gallery.report(
      ++frameNumber,
      motionLabels(),
      samples.size > 1 ? { ...pose, items: [...samples.values()] } : pose,
      cameraReport(mode, impact),
      effectLabels,
      flash,
      overlayLabels,
      !!leadingImage(state) && !!leadingImage(opponent),
      state.hand.length > 0 &&
        state.hand.every((id, index) => index >= handLimit || !!visibleCard(id)),
    );
    strikes?.end();
  }
  function startDraw(side: BoardState, stack: typeof pile) {
    const card = cards.get(side.hand.at(-1) ?? -1);
    if (!card) return;
    scene.add(card.group);
    card.group.position.copy(stack.top);
    card.group.rotation.set(-Math.PI / 2, Math.PI, 0);
  }
  function moveOpponent() {
    if (!options.cards || input.inspected !== undefined) return;
    const next = advanceOpponent(opponent, zones.opponent.zones, step);
    if (next.state === opponent) return;
    const drawn = cardsAt(next.state, otherPile.id).length < cardsAt(opponent, otherPile.id).length;
    feedback.unlock();
    feedback.settled(false);
    const before = opponent;
    opponent = next.state;
    step = next.step;
    layout();
    if (drawn) startDraw(opponent, otherPile);
    feedback.state(state, opponent, zones);
    const run = begin(before, opponent, true, false);
    if (run) player.start(run);
    else if (next.sound) feedback.sound(next.sound);
  }
  if (options.cards) feedback.state(state, opponent, zones);
  const position = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const angles = new THREE.Euler();
  const axisNormal = new THREE.Vector3();
  const axis = new THREE.Vector3(0, 1, 0);
  const twist = new THREE.Quaternion();

  function showCard(id: number, card: ReturnType<typeof createBoardCard>, amount: number) {
    const { group } = card;
    card.setLayer(2);
    if (group.parent !== camera) camera.attach(group);
    position.set(0, 0, -inspectDistance(camera.aspect, camera.fov));
    const { x, y } = input.pointer.clampScalar(-1, 1);
    rotation.setFromEuler(angles.set(-y * inspectTilt, x * inspectTilt, 0));
    if (selfBack(id)) rotation.multiply(twist.setFromAxisAngle(axis, Math.PI));
    return approach(group, amount, false);
  }
  function interrupt(id: number, group: THREE.Group, reduced: boolean) {
    if (player.get(id) && (reduced || input.inspected === id || input.dragFor(id))) {
      player.cancel(id);
      group.scale.setScalar(1);
    }
  }
  function advance(id: number, group: THREE.Group, dt: number) {
    const run = player.get(id);
    if (!run) return;
    if (
      position.distanceToSquared(run.to.position) > 1e-12 ||
      1 - Math.abs(rotation.dot(run.to.rotation)) > 1e-10
    ) {
      player.cancel(id);
      group.scale.setScalar(1);
      return;
    }
    const frame = player.advance(id, dt, gallery?.speed ?? 1);
    if (!frame) return;
    if (
      landed &&
      !landed.has(run) &&
      (gallery?.effects?.[run.action] === "光の矢" ||
        run.elapsed + 1e-10 >= run.motion.duration * run.motion.landing)
    ) {
      if (run.elapsed + 1e-10 >= run.motion.duration * run.motion.landing) landed.add(run);
      startEffect(run, run.elapsed);
    }
    drawRun(run, frame.pose, frame.t, frame.t === 1);
    return frame.t === 1;
  }
  function animateCard(id: number, pose: Pose, amount: number, reduced: boolean, dt = 0) {
    const card = cards.get(id);
    if (!card) return true;
    const { group } = card;
    interrupt(id, group, reduced);
    if (input.inspected === id) return showCard(id, card, amount);
    const hand = pose.space === "camera";
    const drag = input.dragFor(id);
    const slot = targetPose(id, pose, hand, card, !!drag);
    if (drag) return follow(group, drag, hand, reduced, amount);
    if (hand) handTarget(group, input.hover === id && !reduced);
    const staged = advance(id, group, dt);
    if (staged !== undefined) return staged;
    return finish(group, hand, amount, !!slot && !reduced);
  }
  function finish(group: THREE.Group, hand: boolean, amount: number, lift: boolean) {
    if (!approach(group, amount, lift)) return false;
    if (hand && group.parent === scene) camera.attach(group);
    return true;
  }
  function targetPose(
    id: number,
    pose: Pose,
    hand: boolean,
    card: ReturnType<typeof createBoardCard>,
    drag: boolean,
  ) {
    const { group } = card;
    card.setLayer(hand && !drag ? 1 : 0);
    if ((drag || !hand) && group.parent === camera) scene.attach(group);
    const slot =
      fieldOf(state).find((item) => item?.id === id) ??
      fieldOf(opponent).find((item) => item?.id === id);
    position.set(pose.x, pose.y, pose.z);
    rotation.setFromEuler(angles.set(hand ? 0 : -Math.PI / 2, 0, pose.rotation));
    if (slot?.back || opponent.hand.includes(id))
      rotation.multiply(twist.setFromAxisAngle(axis, Math.PI));
    return slot;
  }
  function follow(
    group: THREE.Group,
    drag: NonNullable<ReturnType<typeof input.dragFor>>,
    hand: boolean,
    reduced: boolean,
    amount: number,
  ) {
    // 視線上で卓から浮かせ、カードの中心を指の下に保つ。
    position.copy(drag.point).lerp(camera.position, 0.5 / camera.position.y);
    const tilt = drag.tilt;
    if (hand) rotation.setFromEuler(angles.set(-Math.PI / 2, 0, 0));
    if (!reduced) {
      rotation.premultiply(twist.setFromEuler(angles.set(-tilt.y, 0, -tilt.x)));
      tilt.multiplyScalar(1 - amount);
    }
    group.position.copy(position);
    group.quaternion.copy(rotation);
    return false;
  }
  function handTarget(group: THREE.Group, hover: boolean) {
    if (hover) position.y += 0.2;
    if (group.parent === scene) {
      position.applyMatrix4(camera.matrixWorld);
      rotation.premultiply(camera.quaternion);
    }
  }
  function approach(group: THREE.Group, amount: number, lift: boolean) {
    group.quaternion.slerp(rotation, amount);
    const remaining = group.quaternion.angleTo(rotation);

    group.position.lerp(position, amount);
    // 回転中も板の端が卓を突き抜けない高さを確保する。
    if (lift) {
      const normal = axisNormal.set(0, 0, 1).applyQuaternion(group.quaternion);
      group.position.y = Math.max(
        group.position.y,
        position.y + 0.86 * Math.hypot(normal.x, normal.z),
      );
    }
    if (group.position.distanceToSquared(position) > 1e-6 || remaining > 0.001) {
      return false;
    }
    group.position.copy(position);
    group.quaternion.copy(rotation);
    return true;
  }
  // HTML の枚数札が手前のカードを透かして見えないようにする。
  const localBounds = new THREE.Box3(
    new THREE.Vector3(-0.5, -cardHeight / 2, -0.028),
    new THREE.Vector3(0.5, cardHeight / 2, 0.002),
  );
  const projected = new THREE.Box3();
  const projection = new THREE.Matrix4();
  function inspectBounds() {
    const card = input.inspected === undefined ? undefined : cards.get(input.inspected);
    if (!card) return;
    // 表示中のカードはカメラの直下。厚みを含む外接箱を画面座標へ写す。
    card.group.updateMatrix();
    projection.multiplyMatrices(camera.projectionMatrix, card.group.matrix);
    return projected.copy(localBounds).applyMatrix4(projection);
  }
  function updateDice(dt: number, reduced: boolean) {
    const label = dice?.update(
      dt * (gallery?.speed ?? 1),
      reduced,
      input.inspected !== undefined,
      camera,
      zones.centerZ,
    );
    if (label) overlayLabels = [overlayLabels, label].filter(Boolean).join(",");
  }
  function updateCards(dt: number, reduced: boolean) {
    if (gallery?.cardOptions && cardLayer) {
      const mark = cardLayer.drawMark(
        gallery.cardOptions,
        camera,
        state,
        (id) => cards.get(id)?.group,
        targetCorners,
      );
      const slots = cardLayer.drawSlots(
        state,
        zones,
        camera,
        gallery.cardOptions.slots && state.hand.some((id) => input.dragFor(id)),
      );
      const zoom = cardLayer.drawZoom(
        gallery.cardOptions.zoom && !overlayLabels.includes("カットイン")
          ? input.zoomTarget()
          : null,
        visibleCard,
        dt * gallery.speed,
        reduced,
      );
      const panels = tablePanels?.draw(gallery.panels, dt * gallery.speed, reduced);
      const value = [mark, slots, zoom, panels].filter(Boolean).join("/");
      if (value) canvas.dataset.persistent = value;
      else delete canvas.dataset.persistent;
    }
  }
  function beginStrike(dt: number, reduced: boolean) {
    strikes?.begin(
      dt * (gallery?.speed ?? 1),
      !!gallery?.freeze,
      !reduced && input.inspected === undefined,
    );
  }
  function animate(dt: number) {
    const reduced = feedback.reduced();
    const amount = reduced ? 1 : THREE.MathUtils.damp(0, 1, 15, dt);
    overlays?.begin(
      dt * (gallery?.speed ?? 1),
      !!gallery?.freeze,
      !reduced && input.inspected === undefined,
    );
    effects?.begin(
      dt * (gallery?.speed ?? 1),
      !!gallery?.freeze,
      !reduced && input.inspected === undefined,
      dt,
    );
    if (gallery?.freeze === "banner" && gallery.banner && !reduced && input.inspected === undefined)
      overlays?.screen.banner(gallery.banner, gallery.progress * bannerDuration);
    canvas.removeAttribute("data-front-weight");
    beginStrike(dt, reduced);
    const settled = still() || animateAll(amount, reduced, dt);
    const reacting = strikes?.react((target) => effects?.plate(-1, target, 0.1));
    overlayLabels = overlays?.update(project, artwork, targetCorners) ?? "";
    updateDice(dt, reduced);
    updateScenes(dt, reduced);
    effectLabels = effects?.update(camera, gallery?.softEffects) ?? "";
    updateCards(dt, reduced);
    badges();
    return (
      settled &&
      clock?.done !== false &&
      (!!gallery?.freeze || (!reacting && !effectLabels && !overlayLabels))
    );
  }
  function updateScenes(dt: number, reduced: boolean) {
    const label = scenes?.update(
      dt * (gallery?.speed ?? 1),
      reduced,
      input.inspected !== undefined,
    );
    if (label) overlayLabels = [overlayLabels, label].filter(Boolean).join(",");
  }
  function cameraMoved() {
    const run = batch[0];
    return (
      run?.action === "deal" &&
      run.view &&
      run.view.camera.distanceToSquared(camera.position) > 1e-12
    );
  }
  function moveTemporary(dt: number, reduced: boolean) {
    if (reduced || cameraMoved()) clearTemporary();
    if (batch.length) return moveBatch(dt);
    return moveSingle(dt);
  }
  function showDeal(id: number, t?: number) {
    const group = temporary.get(id);
    if (t === 1) return finishTemporary(id);
    if (group) group.visible = t !== undefined && t > 0;
  }
  function finishTemporary(id: number) {
    const group = temporary.get(id);
    if (group) samples.set(id, readPose(id, group));
    release(id);
  }
  function moveBatch(dt: number) {
    for (const run of batch) {
      const frame = player.advance(run.id, dt, gallery?.speed ?? 1);
      if (frame) apply(run.id, frame.pose, false);
      if (run.action === "deal") showDeal(run.id, frame?.t);
    }
    if (!batch.some((run) => player.get(run.id))) {
      for (const id of temporary.keys()) finishTemporary(id);
      clearTemporary();
    }
    return !batch.length;
  }
  function moveSingle(dt: number) {
    for (const id of temporary.keys()) {
      const frame = player.advance(id, dt, gallery?.speed ?? 1);
      if (frame) apply(id, frame.pose, false);
      if (!frame || frame.t === 1) finishTemporary(id);
    }
    return temporary.size === 0;
  }
  function animateAll(amount: number, reduced: boolean, dt: number) {
    let settled = moveTemporary(dt, reduced) && !input.active;

    for (const [id, pose] of poses) {
      if (!animateCard(id, pose, amount, reduced, dt)) settled = false;
    }
    return settled;
  }
  function badges() {
    if (options.cards) {
      const bounds = inspectBounds();
      for (const stack of stacks) {
        const ndc = position.copy(stack.top).project(camera);
        feedback.badge(
          stack.seat,
          stack.id,
          ((1 + ndc.x) * canvas.clientWidth) / 2,
          ((1 - ndc.y) * canvas.clientHeight) / 2,
          bounds,
        );
      }
    }
  }
  if (gallery) {
    gallery.play = playSample;
    gallery.showHand = (button) => {
      if (gallery.freeze || input.inspected !== undefined || !scenes || scenes.active) return;
      const images: HTMLImageElement[] = [];
      for (const id of state.hand.slice(0, handLimit)) {
        const card = visibleCard(id);
        if (!card) return;
        images.push(card.image);
      }
      if (!images.length) return;
      input.cancelDrag();
      scenes.hand(button, feedback.reduced(), images);
      feedback.settled(false);
    };
    gallery.showIntro = (button) => {
      if (gallery.freeze || input.inspected !== undefined || !scenes || scenes.active) return;
      const left = leadingImage(state);
      const right = leadingImage(opponent);
      if (!left || !right) return;
      input.cancelDrag();
      scenes.intro(button, feedback.reduced(), [left, right]);
      feedback.settled(false);
    };
    gallery.rollDice = (result) => {
      if (
        gallery.freeze ||
        input.inspected !== undefined ||
        !dice?.start(result, feedback.reduced())
      )
        return false;
      feedback.settled(false);
      return true;
    };
    gallery.toggleMark = () => cardLayer?.toggle(state);
    gallery.showBanner = () => {
      if (!gallery.banner || gallery.freeze || feedback.reduced() || input.inspected !== undefined)
        return false;
      overlays?.screen.banner(gallery.banner);
      feedback.settled(false);
      return true;
    };
  }
  return {
    report,
    playbackDelta,
    cameraFrame,
    cancelCamera() {
      clock = undefined;
      canceled = gallery?.freeze ? preview?.run : playing();
    },
    get inspecting() {
      return input.inspected !== undefined;
    },
    ready() {
      if (!back.map?.image) return false;
      for (const card of cards.values()) if (card.face.status !== "ready") return false;
      return true;
    },
    resize(next: Layout) {
      if (JSON.stringify(zones) !== JSON.stringify(next)) {
        scene.remove(mat.mesh);
        mat.dispose();
        mat = createMat(next);
        scene.add(mat.mesh);
      }
      clearTemporary();
      refreshPreview = true;
      zones = next;
      layout();
    },
    animate,
    moveOpponent,
    illuminate(value: FoilLight) {
      light = options.foil ? value : { ...value, intensity: 0 };
      for (const card of cards.values()) card.face.illuminate(light);
    },
    dispose() {
      clearTemporary();
      player.dispose();
      if (gallery) {
        delete gallery.play;
        delete gallery.showIntro;
        delete gallery.showHand;
        scenes?.dispose();
        delete gallery.toggleMark;
        cardLayer?.dispose();
        tablePanels?.dispose();
        delete gallery.showBanner;
      }
      input.dispose();
      for (const card of cards.values()) card.dispose();
      for (const stack of stacks) stack.dispose();
      back.map?.dispose();
      back.dispose();
      mat.dispose();
    },
  };
}

export function createBoardStage(
  canvas: HTMLCanvasElement,
  options: BoardOptions,
  feedback: Feedback,
) {
  const source = options.board ?? defaultBoard;
  function resolve(aspect: number) {
    return typeof source === "function" ? source(aspect) : source;
  }
  const initialAspect =
    canvas.clientWidth && canvas.clientHeight ? canvas.clientWidth / canvas.clientHeight : 1;
  let definition = structuredClone(resolve(initialAspect));
  let currentLayout = boardLayout(initialAspect, definition);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x090b19);
  renderer.autoClear = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = options.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 150);
  scene.add(camera);
  const room = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(room);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.35;
  room.dispose();
  pmrem.dispose();
  const light = new THREE.DirectionalLight(0xfff4ff, 2.6);
  light.target.position.z = -2.5;
  light.position.set(-6, 7, -6.5);
  scene.add(light.target);
  light.castShadow = options.shadows;
  light.shadow.mapSize.set(2048, 2048);
  Object.assign(light.shadow.camera, {
    left: -8,
    right: 8,
    top: 8,
    bottom: -8,
    near: 0.5,
    far: 22,
  });
  light.shadow.camera.updateProjectionMatrix();
  light.shadow.normalBias = 0.009;
  scene.add(light);

  const shade = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.MeshBasicMaterial({
      color: 0,
      transparent: true,
      opacity: 0.62,
      depthTest: false,
      depthWrite: false,
    }),
  );
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  shade.position.z = -1;
  light.layers.enable(2);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.13;
  controls.maxPolarAngle = 1.28;
  controls.minDistance = 5.7;
  controls.target.set(0, 0, viewTargetZ);
  let destination: THREE.Spherical | undefined;
  const stats = observeStage();
  const effects = options.gallery ? createEffectLayer(scene, stats) : undefined;
  const overlays = options.gallery ? createOverlayLayer(canvas, stats) : undefined;
  const dice = options.gallery ? createDiceLayer(scene, canvas, stats) : undefined;
  const table = createTable(
    currentLayout,
    scene,
    camera,
    options,
    feedback,
    controls,
    canvas,
    cancel,
    effects,
    overlays,
    dice,
    stats,
  );
  let radius = 0;
  let overhead = false;
  function preset(top: boolean) {
    const phi = top ? 0.0001 : 0.72;
    return new THREE.Spherical(viewDistance(currentLayout, camera.aspect, camera.fov, phi), phi, 0);
  }
  function position(view: THREE.Spherical) {
    camera.position.setFromSpherical(view).add(controls.target);
    controls.update();
  }
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const previous = radius;
    const next = resolve(camera.aspect);
    const zones = boardLayout(camera.aspect, next, definition);
    definition = structuredClone(next);
    currentLayout = zones;
    radius = preset(overhead).radius;
    controls.maxDistance = Math.max(preset(false).radius, preset(true).radius) * 1.65;
    camera.far = controls.maxDistance + 30;
    camera.updateProjectionMatrix();
    if (!previous) position(preset(false));
    else {
      camera.position
        .sub(controls.target)
        .multiplyScalar(radius / previous)
        .add(controls.target);
      if (destination) destination.radius = radius;
    }
    table.resize(zones);
  }
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  function cancel() {
    destination = undefined;
    table.cancelCamera();
  }
  controls.addEventListener("start", cancel);
  function move(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    table.illuminate(x < 0 || x > 1 || y < 0 || y > 1 ? STATIC_LIGHT : pointerToLight(x, y));
  }
  function leave() {
    table.illuminate(STATIC_LIGHT);
  }
  leave();
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerleave", leave);
  const view = new THREE.Spherical();
  const offset = new THREE.Vector3();
  let last = performance.now();
  let ready = false;
  function updateView(dt: number) {
    if (!controls.enabled) return;
    if (!destination) return controls.update();
    view.setFromVector3(offset.subVectors(camera.position, controls.target));
    for (const key of ["theta", "phi", "radius"] as const) {
      view[key] = THREE.MathUtils.damp(view[key], destination[key], 9, dt);
      if (Math.abs(view[key] - destination[key]) < 0.00001) view[key] = destination[key];
    }
    position(view);
    if (
      view.theta === destination.theta &&
      view.phi === destination.phi &&
      view.radius === destination.radius
    )
      cancel();
  }
  const rig = cameraRig(camera, controls.target);
  function frame(now: number) {
    const real = Math.max(0, (now - last) / 1000);
    const moving = updateView(real);
    const dt = table.playbackDelta(real);
    const shot = table.cameraFrame(dt);
    try {
      let impact: CameraImpact;
      if (shot)
        impact = rig.apply(
          shot.mode,
          shot.t,
          shot.landing,
          shot.point,
          shot.zones,
          shot.strength,
          shot.centers,
          shot.duration,
          shot.from,
          shot.seconds,
          shot.handCount,
        );
      draw(dt, now, moving, shot?.mode ?? "なし", impact);
    } finally {
      if (shot) rig.restore();
    }
  }
  function draw(
    dt: number,
    now: number,
    moving: boolean | undefined,
    mode: CameraMode,
    impact?: CameraImpact,
  ) {
    camera.updateMatrixWorld();
    const settled = table.animate(dt);
    feedback.settled(settled && !moving && !destination && table.ready());
    last = now;
    renderer.clear();
    camera.layers.set(0);
    renderer.render(scene, camera);
    // カメラと手札の距離にかかわらず、卓より前に描く。
    if (options.cards) {
      renderer.clearDepth();
      camera.layers.set(1);
      renderer.render(scene, camera);
      if (table.inspecting) {
        renderer.render(shade, flat);
        renderer.clearDepth();
        camera.layers.set(2);
        renderer.render(scene, camera);
      }
    }
    if (stats) stats.frames++;
    const flash = effects?.drawFlash(renderer, flat) ?? 0;
    table.report(mode, flash, impact);
    if (!ready && table.ready()) {
      ready = true;
      feedback.ready();
    }
  }
  renderer.setAnimationLoop(frame);
  live++;
  return {
    moveOpponent: table.moveOpponent,
    look(top: boolean) {
      if (table.inspecting) return;
      overhead = top;
      radius = preset(top).radius;
      feedback.settled(false);
      if (feedback.reduced()) {
        cancel();
        position(preset(top));
      } else destination = preset(top);
    },
    dispose() {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerleave", leave);
      controls.removeEventListener("start", cancel);
      controls.dispose();
      dice?.dispose();
      overlays?.dispose();
      effects?.dispose();
      if (stats) stats.closed = true;
      table.dispose();
      shade.geometry.dispose();
      shade.material.dispose();
      light.shadow.dispose();
      env.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      live--;
    },
  };
}

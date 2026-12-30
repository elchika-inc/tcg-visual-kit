import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { pointerToLight, STATIC_LIGHT } from "../../shared/light";
import { createCard } from "../presentations/foil3d/card-mesh";
import type { Cut, Point } from "../presentations/foil3d/cut";
import { cutSegment, PACK_HEIGHT, PACK_WIDTH } from "../presentations/foil3d/cut-segment";
import { createEffects } from "../presentations/foil3d/effects";
import { createPack } from "../presentations/foil3d/pack-mesh";

import { hasSnapped } from "../real-case/motion";
import type { SoundName } from "../sound/sound-port";
import { createResinCase } from "./resin-case";
import {
  bagTilt,
  cutMs,
  nextPhase,
  pose,
  progress,
  revealMs,
  type SampleAction,
  type SampleOptions,
  type SamplePhase,
  scrapProgress,
} from "./sample-phases";
import { seatTime, slabMs } from "./slab";
import { createSlab } from "./slab-mesh";
import { flipMs, liftHeight, liftMs, removeMs, removePose } from "./stack";
import { createStack } from "./stack-mesh";
import { stripPose } from "./strip";

export type StageView = SamplePhase | { kind: "loading" | "error" };
let created = 0;
let disposed = 0;
export function stageCounts() {
  return { created, disposed, live: created - disposed };
}

type DrawnCard = Parameters<typeof createCard>[0];

type Settings = {
  options: SampleOptions;
  packUrl: string;
  cards: DrawnCard[];
  imageUrl: (card: DrawnCard) => string;
  sound: (name: SoundName) => void;
  changed: (state: StageView) => void;
  clock?: () => number;
};

export function createSampleStage(host: HTMLDivElement, settings: Settings) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  try {
    return mountStage(renderer, host, settings);
  } catch (error) {
    disposeRenderer(renderer);
    throw error;
  }
}

function disposeRenderer(renderer: THREE.WebGLRenderer) {
  renderer.dispose();
  renderer.forceContextLoss();
  renderer.domElement.remove();
}

function mountStage(
  renderer: THREE.WebGLRenderer,
  host: HTMLDivElement,
  { options, packUrl, cards, imageUrl, sound, changed, clock = () => performance.now() }: Settings,
) {
  const canvas = renderer.domElement;
  canvas.setAttribute("data-pack-sample", "");
  Object.assign(canvas.dataset, options);
  let paused: number | undefined;
  let reduced = false;
  function play(name: SoundName) {
    if (paused === undefined) sound(name);
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
  camera.position.z = 5;
  let effects: ReturnType<typeof createEffects> | undefined;
  function resize() {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    const scale = Math.min(w / 1.55, h / 2.55);
    camera.right = w / scale / 2;
    camera.left = -camera.right;
    camera.top = h / scale / 2;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    effects?.resize(w, h);
  }
  resize();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x101327);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room);
  scene.environment = env.texture;
  room.dispose();
  pmrem.dispose();
  const key = new THREE.DirectionalLight(0xfff4eb, 2.1);
  key.position.set(-2, 3, 4);
  const pack = createPack(packUrl);
  scene.add(key, pack.bag, pack.scrap);
  const history: Cut[] = [];
  let state: SamplePhase = { kind: "pack" };
  let card: ReturnType<typeof createCard> | undefined;
  const stack = options.delivery === "stack" ? createStack(cards, imageUrl) : undefined;
  if (stack) {
    scene.add(stack.group);
    changed({ kind: "loading" });
  }
  let slab: ReturnType<typeof createSlab> | undefined;
  let seated = false;
  let loadingStack = !!stack;
  let started = 0;
  let pending = false;
  function advance(action: SampleAction) {
    if ((pending || loadingStack) && action !== "skip") return;
    const next = nextPhase(state, action, options, cards.length);
    if (next === state) return;
    if (stack && state.kind === "flip" && action === "elapsed") stack.discard();
    state = next;
    pending = false;
    started = clock();
    enterPhase(state);
  }

  function enterPhase(state: SamplePhase) {
    if (state.kind === "cut") {
      history.push(state.cut);
      pack.cut(history);
      play("pop");
      play("whoosh");
    }
    if (state.kind === "case" || state.kind === "sealed") {
      if (state.kind === "case") enterSlab(state.index);
    } else if (stack) {
      enterStackPhase(state);
    } else if ("index" in state) {
      loadCard(state.index);
      return;
    }
    changed(state);
  }

  function enterSlab(index: number) {
    const face = stack?.topFace ?? card;
    const drawn = cards[index];
    if (face && drawn) {
      if (options.finish === "resin") {
        // 暗い背景で樹脂の反射が白く飛ばないよう、封入中だけ光量を下げる。
        scene.environmentIntensity = 0.52;
        key.intensity = 1.35;
        slab = createResinCase(face, drawn, cards.length, camera);
      } else {
        slab = createSlab(face, drawn);
      }
      scene.add(slab.group);
      pack.bag.visible = false;
    }
  }

  function animateSlab(t: number) {
    if (!slab) return;
    slab.draw(state.kind === "sealed" ? 1 : t, camera.top, pointer, reduced);
    if (paused !== undefined || state.kind !== "case") return;
    const snapped = options.finish === "resin" ? hasSnapped(t) : t >= seatTime;
    if (!seated && snapped) {
      seated = true;
      play("pop");
    }
    if (t === 1) advance("elapsed");
  }

  function loadCard(index: number) {
    const drawn = cards[index];
    if (!drawn) return;
    card?.mesh.removeFromParent();
    card?.dispose();
    cardPointer = undefined;
    card = createCard(drawn, imageUrl(drawn));
    pending = true;
    pack.scrap.visible = false;
    changed({ kind: "loading" });
  }

  function enterStackPhase(phase: SamplePhase) {
    if (phase.kind !== "cut") pack.scrap.visible = false;
    if (phase.kind === "remove") play("whoosh");
    if (phase.kind === "flip") play("flip");
    if (phase.kind === "shown" || phase.kind === "reveal") {
      const drawn = cards[phase.index];
      if (drawn) reveal(drawn.rarity, started);
    }
  }

  function attachLoadedCard(now: number) {
    if (!card || !pending || card.mesh.parent) return;
    if (card.status === "error") {
      changed({ kind: "error" });
      card.dispose();
      card = undefined;
      return;
    }
    if (card.status !== "ready") return;
    scene.add(card.mesh);
    started = now;
    play("flip");
    reveal(card.rarity, now);
  }

  function reveal(rarity: DrawnCard["rarity"], now: number) {
    if (rarity === "r") play("sting-r");
    if (rarity === "sr") play("sting-sr");
    if (rarity === "ur") play("sting-ur");
    if (rarity === "sr" || rarity === "ur") effects?.reveal(rarity, now);
  }

  let pointer: Point | undefined;
  let cardPointer: Point | undefined;
  let tracing = false;
  function tilt(now: number) {
    if (reduced) {
      pack.bag.rotation.set(0, 0, 0);
      return;
    }
    if (paused !== undefined) {
      const tilt = bagTilt(pointer ?? { x: 0, y: 0 }, 0);
      pack.bag.rotation.set(tilt.x, tilt.y, 0);
    } else if (state.kind === "pack" && !tracing) {
      const tilt = bagTilt(pointer, now);
      pack.bag.rotation.x = THREE.MathUtils.lerp(pack.bag.rotation.x, tilt.x, 0.14);
      pack.bag.rotation.y = THREE.MathUtils.lerp(pack.bag.rotation.y, tilt.y, 0.14);
    }
  }
  // 正射影された袋の基準面に戻して、傾きを固定したまま切る。
  function local(point: Point) {
    const { x, y } = pack.bag.rotation;
    return {
      x: point.x / Math.cos(y),
      y: (point.y - point.x * Math.sin(x) * Math.tan(y)) / Math.cos(x),
    };
  }

  function animateStrip(t: number, offset: number) {
    const { bag, scrap } = pack;
    const view = stripPose(t, camera.top);
    scrap.visible = t < 1;
    scrap.quaternion.copy(bag.quaternion);
    scrap.rotateX(view.angle);
    // 袋と帯の切り口が一致するように、回転による支点のずれを戻す。
    const pivot = new THREE.Vector3(0, offset, 0);
    scrap.position
      .copy(pivot)
      .applyQuaternion(bag.quaternion)
      .sub(pivot.applyQuaternion(scrap.quaternion));
    scrap.position.x += view.x;
    scrap.position.y += view.y;
    for (const side of scrap.children) {
      if (side instanceof THREE.Mesh) side.material.opacity = view.opacity;
    }
  }
  function animateCard(t: number) {
    if (!card?.mesh.parent || !("index" in state)) return;
    const view = pose(t, state.index === 0 ? history.at(-1)?.normal : undefined, reduced);
    pack.bag.visible = !!view.bag;
    pack.bag.position.set(view.bag?.x ?? 0, view.bag?.y ?? 0, 0);
    card.mesh.position.set(view.card.x, view.card.y, view.card.z);
    card.mesh.scale.setScalar(view.scale);
    card.fade.value = view.fade;
    // 通常はカードが出てからの操作だけを反映し、停止中は直前の操作履歴を使わない。
    const light = paused === undefined ? cardPointer : pointer;
    card.illuminate(
      light ? pointerToLight(light.x + 0.5, 0.5 - (light.y * 63) / 88) : STATIC_LIGHT,
    );
    if (reduced) card.mesh.rotation.set(0, 0, 0);
  }
  function configureEffects() {
    if (reduced || paused !== undefined) {
      effects?.dispose();
      effects = undefined;
    } else effects ??= createEffects(renderer, scene, camera);
  }
  function duration() {
    switch (state.kind) {
      case "case":
        return slabMs;
      case "lift":
        return liftMs;
      case "remove":
        return removeMs;
      case "flip":
        return flipMs;
      case "cut":
        return cutMs;
      default:
        return revealMs;
    }
  }
  function position(now: number) {
    return paused ?? progress((now - started) / duration());
  }
  function publish(t: number) {
    canvas.dataset.phase = state.kind;
    canvas.dataset.card = "index" in state ? String(state.index + 1) : "0";
    canvas.dataset.progress = String(state.kind === "pack" ? (paused ?? 0) : t);
    canvas.dataset.image = stack?.status ?? card?.status ?? "none";
  }
  function animateCut(now: number) {
    if (state.kind !== "cut") return;
    const t = position(now);
    if (!reduced) {
      if (options.opening === "strip") animateStrip(t, state.cut.offset);
      else pack.fly(state.cut, scrapProgress(t));
    }
    if (paused === undefined && state.cut.width >= 1 && t === 1)
      advance(stack ? "elapsed" : "next");
  }
  function updateStack(now: number) {
    if (!stack) return;
    if (loadingStack && stack.status !== "loading") {
      loadingStack = false;
      pending = stack.status === "error";
      changed(pending ? { kind: "error" } : state);
    }
    const moving = state.kind === "lift" || state.kind === "remove" || state.kind === "flip";
    if (moving && paused === undefined && position(now) === 1) advance("elapsed");
  }
  const front = new THREE.Quaternion();
  function animateStack(t: number) {
    if (!stack) return;
    const group = stack.group;
    const cut = history.at(-1);
    const inside = !("index" in state);
    pack.bag.visible = inside;
    group.visible = !inside;
    group.quaternion.copy(inside ? pack.bag.quaternion : front);
    group.position.set(0, 0, 0);
    if (inside && cut) insideBag(group, cut, t);
    const turn = state.kind === "flip" && !reduced ? t : 0;
    stack.draw(inside ? undefined : pointer, turn, camera.right, camera.top);
  }

  function insideBag(group: THREE.Group, cut: Cut, t: number) {
    group.visible = options.opening === "strip" && state.kind !== "cut";
    if (state.kind !== "remove") {
      if (group.visible)
        group.position.y = liftHeight(cut.offset, state.kind === "lift" && !reduced ? t : 1);
      return;
    }
    const travel = reduced ? 0 : t;
    const view = removePose(cut.normal, cut.offset, travel, camera.right, camera.top);
    pack.bag.position.set(view.x, view.y, 0);
    group.quaternion.slerp(front, travel);
    group.position.y = view.lift;
  }
  let frame: number;
  function draw() {
    const now = clock();
    tilt(now);
    animateCut(now);
    attachLoadedCard(now);
    updateStack(now);
    const t = position(now);
    if (slab) animateSlab(t);
    else {
      animateCard(t);
      animateStack(t);
    }
    publish(t);
    if (effects) effects.render(now);
    else renderer.render(scene, camera);
    // 停止中は絵が出たら手動で進める。つまみの位置では自動遷移しない。
    if (pending && card?.mesh.parent && (paused !== undefined || t === 1)) {
      pending = false;
      changed(state);
    }
    frame = requestAnimationFrame(draw);
  }
  host.append(canvas);
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  frame = requestAnimationFrame(draw);
  created++;
  return {
    canvas,
    advance,
    setReduced(value: boolean) {
      reduced = value;
      if (reduced) pack.scrap.visible = false;
      configureEffects();
    },
    seek(value: number | undefined) {
      if (value === undefined && paused !== undefined) started = clock() - paused * duration();
      paused = value === undefined ? undefined : progress(value);
      configureEffects();
    },
    get progress() {
      return state.kind === "pack" ? 0 : position(clock());
    },
    point(x: number, y: number): Point {
      const rect = host.getBoundingClientRect();
      return {
        x: ((2 * (x - rect.left)) / rect.width - 1) * camera.right,
        y: (1 - (2 * (y - rect.top)) / rect.height) * camera.top,
      };
    },
    trace(active: boolean) {
      tracing = active;
    },
    leave() {
      pointer = undefined;
    },
    move({ x, y }: Point) {
      pointer = { x, y };
      if (card) cardPointer = pointer;
    },
    press(start: Point) {
      if (state.kind === "sealed" || (state.kind === "shown" && options.finish !== "none")) {
        advance("next");
        return;
      }
      if (stack && (state.kind === "ready" || state.kind === "shown" || state.kind === "reveal")) {
        advance("next");
        return;
      }
      const { x, y } = local(start);
      if (Math.abs(x) <= PACK_WIDTH / 2 && Math.abs(y) <= PACK_HEIGHT / 2) advance("open");
    },
    slice(start: Point, end: Point) {
      if (state.kind !== "pack" && state.kind !== "cut") return;
      const segment = cutSegment(local(start), local(end), history);
      if (!segment) return;
      advance({ cut: segment.cut });
      if (state.kind === "cut" && state.cut === segment.cut) {
        effects?.cut(segment.origin, segment.cut, pack.bag.quaternion, started);
      }
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      effects?.dispose();
      pack.dispose();
      card?.dispose();
      slab?.dispose();
      stack?.dispose();
      env.dispose();
      disposeRenderer(renderer);
      disposed++;
    },
  };
}

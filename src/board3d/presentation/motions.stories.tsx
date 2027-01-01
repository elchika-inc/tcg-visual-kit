import type { Meta, StoryObj } from "@storybook/react-vite";
import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { SoundContext } from "../../pack-opening/presentation/sound/sound-context";
import { useSoundEngine } from "../../pack-opening/presentation/sound/use-sound-engine";
import { appendHistory } from "../application/staging/table-panels";
import { boardPresets, presetNames } from "../domain/board-presets";
import { poseModes } from "../domain/staging/camera-pose";
import {
  type CameraMode,
  type CameraStrength,
  cameraActions,
  cameraModes,
  cameraStrengths,
  originalCameraModes,
} from "../domain/staging/camera-rig";
import type { Mark } from "../domain/staging/card-overlay";
import { rolls } from "../domain/staging/dice";
import {
  contactModes,
  type EffectMode,
  effectActions,
  effectModes,
  originalEffectModes,
  strikeModes,
} from "../domain/staging/effects";
import type { Action } from "../domain/staging/events";
import {
  actions,
  type Choices,
  motions,
  original,
  originalMotions,
} from "../domain/staging/motion";
import {
  type LineMode,
  lineActions,
  lineModes,
  type NumberMode,
  numberActions,
  numberModes,
  originalLineModes,
  originalNumberModes,
} from "../domain/staging/overlay";
import {
  type Banner,
  bannerModes,
  type CutMode,
  cutModes,
  messages,
  originalCutModes,
} from "../domain/staging/screen-overlay";
import { type Gallery, getLiveStageCount } from "../infrastructure/board-stage";
import type { Panels } from "../infrastructure/staging/table-panels-layer";
import { Board3d } from "./board3d";
import { defaults, imageUrl } from "./board3d.stories";
import "./screen-overlay.css";
import "./overlay.css";
import { segmentedMotions } from "../domain/staging/segmented-motions";
import "./motions.css";

const labels = {
  banner: "帯",
  draw: "引く",
  play: "出す",
  back: "伏せる",
  flip: "めくる",
  turn: "寝かせる",
  wake: "起こす",
  discard: "捨てる",
  deal: "配る",
  shuffle: "切る",
  restock: "山札に戻す",
  attack: "攻める",
  target: "対象に取る",
  effect: "効果を使う",
  recall: "手札に戻す",
};
const initial: Choices = {
  draw: "弧",
  play: "置く",
  back: "裏で飛ぶ",
  flip: "浮いて返る",
  turn: "行き過ぎ",
  wake: "行き過ぎ",
  discard: "弧",
  deal: "1 枚ずつ",
  shuffle: "切り分け",
  restock: "上に置く",
  attack: "突く",
  target: "揺れる",
  effect: "見せる",
  recall: "弧",
};
const tourOrder: Action[] = [
  "draw",
  "play",
  "back",
  "flip",
  "turn",
  "wake",
  "effect",
  "target",
  "attack",
  "recall",
  "restock",
  "discard",
  "shuffle",
  "deal",
];
type MotionStep = {
  motionOnly?: boolean;
  receiver?: Gallery["receiver"];
  cut?: CutMode;
  targetLabel?: boolean;
  resultLabel?: boolean;
  action: Action;
  choice: string;
  effect?: EffectMode;
  line?: LineMode;
  number?: NumberMode;
  hitStop?: boolean;
  camera?: { mode: CameraMode; strength: CameraStrength };
};
type Tour = {
  steps: (MotionStep | { banner: Banner })[];
  index: number;
  fresh: boolean;
  skipped: string[];
};

type Args = {
  stop: "なし" | Action | "banner";
  progress: number;
  hidePanel: boolean;
  current: boolean;
};
const media = window.matchMedia("(prefers-reduced-motion: reduce)");
function subscribe(change: () => void) {
  media.addEventListener("change", change);
  return () => media.removeEventListener("change", change);
}

function availableActions(board: HTMLElement) {
  const { deck, hand, field } = board.dataset;
  const free = !board.hasAttribute("data-inspect");
  const draw = free && Number(deck) > 0;
  const play = free && Number(hand) > 0 && field?.includes("null") === true;
  const turn = free && field?.includes('"sideways":false') === true;
  const wake = free && field?.includes('"sideways":true') === true;
  return {
    draw,
    play,
    back: play,
    recall: turn || wake,
    effect: turn || wake,
    target: free && board.dataset.opponentField?.includes("id") === true,
    attack: (turn || wake) && board.dataset.opponentField?.includes("id") === true,
    restock: turn || wake,
    shuffle: free && Number(deck) >= 2,
    deal: free && Number(deck) >= 5,
    discard: turn || wake,
    flip: turn || wake,
    turn,
    wake,
  };
}
function choose(choices: Choices, action: Action, choice: string): Choices {
  return action === "turn" || action === "wake"
    ? { ...choices, turn: choice, wake: choice }
    : { ...choices, [action]: choice };
}

function selectedChoices(current: boolean, choices: Choices, step?: MotionStep): Choices {
  // 一時的な選択だけを重ねて、元の選び方を保つ。
  return current
    ? {
        draw: original,
        play: original,
        back: original,
        flip: original,
        turn: original,
        wake: original,
        discard: original,
        deal: original,
        shuffle: original,
        restock: original,
        attack: original,
        target: original,
        effect: original,
        recall: original,
      }
    : step
      ? choose(choices, step.action, step.choice)
      : choices;
}

function freezeReason(freeze: Gallery["freeze"], name: string | undefined, reduced: boolean) {
  return (
    freeze &&
    (reduced
      ? "動きを減らす設定では途中停止できません。"
      : name === original
        ? "「いまのまま」には決まった長さがないため途中停止できません。"
        : "")
  );
}

function tourStatus(tour: Tour | undefined, step: Tour["steps"][number] | undefined) {
  if (!tour || !step) return;
  if ("banner" in step) return `${tour.index + 1}/${tour.steps.length} 帯=${step.banner.mode}`;
  const status = `${tour.index + 1}/${tour.steps.length} ${labels[step.action]}=${step.choice}`;
  if (step.hitStop) return `${status} ヒットストップ=あり`;
  if (step.resultLabel) return `${status} 結果の札=あり`;
  if (step.cut && !step.motionOnly) return `${status} カットイン=${step.cut}`;
  if (step.number) return `${status} 数字=${step.number}`;
  if (step.line) return `${status} 線=${step.line}`;
  if (step.effect) return `${status} 効果=${step.effect}`;
  const { camera } = step;
  return camera ? `${status} カメラ=${camera.mode}（${camera.strength}）` : status;
}

function selectCameras(
  activeStep: MotionStep | undefined,
  cameras: NonNullable<Gallery["cameras"]>,
) {
  return activeStep?.camera
    ? { ...cameras, [activeStep.action]: activeStep.camera.mode }
    : activeStep?.motionOnly
      ? {}
      : cameras;
}

function selectEffects(
  step: MotionStep | undefined,
  numbers: NonNullable<Gallery["numbers"]>,
  lines: NonNullable<Gallery["lines"]>,
  effects: NonNullable<Gallery["effects"]>,
) {
  if (step?.cut || step?.resultLabel)
    return { activeNumbers: {}, activeLines: {}, activeEffects: {} };
  if (step?.number)
    return { activeNumbers: { [step.action]: step.number }, activeLines: {}, activeEffects: {} };
  if (step?.line)
    return { activeNumbers: {}, activeLines: { [step.action]: step.line }, activeEffects: {} };
  if (step?.effect)
    return {
      activeNumbers: {},
      activeLines: {},
      activeEffects: { ...effects, [step.action]: step.effect },
    };
  return { activeNumbers: numbers, activeLines: lines, activeEffects: effects };
}

function reportEffect(board: HTMLElement, effect: string, overlay: string) {
  if (overlay) board.dataset.overlay = overlay;
  else delete board.dataset.overlay;
  if (effect) board.dataset.effect = effect;
  else delete board.dataset.effect;
}

function Choice<T extends string>({
  label,
  name,
  modes,
  selected,
  disabled,
  onSelect,
}: {
  label: string;
  name: string;
  modes: readonly T[];
  selected?: T;
  disabled: boolean;
  onSelect: (mode: T) => void;
}) {
  return (
    <label className="choice">
      <span>{label}</span>
      <select
        name={name}
        disabled={disabled}
        value={selected ?? "なし"}
        onChange={(event) => {
          const value = event.currentTarget.value;
          const mode = modes.find((item) => item === value);
          if (mode !== undefined) onSelect(mode);
        }}
      >
        {modes.map((mode) => (
          <option key={mode} value={mode}>
            {mode}
          </option>
        ))}
      </select>
    </label>
  );
}

function screenChoices(step: Tour["steps"][number] | undefined, banner: Banner, cut: CutMode) {
  if (step && "banner" in step)
    return { activeStep: undefined, activeBanner: step.banner, activeCut: "なし" as const };
  const activeCut = step?.cut ?? (step?.effect || step?.line || step?.number ? "なし" : cut);
  return { activeStep: step, activeBanner: banner, activeCut };
}
// 待ちに含めない表示の検査用。時間で消える表示は卓の data-overlay が受け持つ。
function persistentProbe(closed: boolean) {
  if (closed || !new URLSearchParams(location.search).has("persistentProbe")) return {};
  return { text: "対象", element: <output className="persistent-probe">対象</output> };
}

type Labels = { targets: Partial<Record<Action, boolean>>; result: boolean };

function selectedLabels(step: MotionStep | undefined, labels: Labels): Labels {
  if (!step || !(step.cut || step.line || step.effect || step.number || step.resultLabel))
    return labels;
  return { targets: { [step.action]: !!step.targetLabel }, result: !!step.resultLabel };
}

function LabelOptions({
  action,
  labels,
  disabled,
  change,
}: {
  action: Action;
  labels: Labels;
  disabled: boolean;
  change: (value: Labels) => void;
}) {
  if (action !== "attack" && action !== "target") return null;
  return (
    <>
      <Choice
        name={`${action}-targetLabel`}
        label="対象の札"
        modes={["なし", "あり"]}
        selected={labels.targets[action] ? "あり" : "なし"}
        disabled={disabled}
        onSelect={(mode) =>
          change({ ...labels, targets: { ...labels.targets, [action]: mode === "あり" } })
        }
      />
      {action === "attack" && (
        <Choice
          name={`${action}-resultLabel`}
          label="結果の札"
          modes={["なし", "あり"]}
          selected={labels.result ? "あり" : "なし"}
          disabled={disabled}
          onSelect={(mode) => change({ ...labels, result: mode === "あり" })}
        />
      )}
    </>
  );
}

function selectedReceiver(step: MotionStep | undefined, choice: "なし" | "押される") {
  return step?.receiver ?? choice;
}

function stopChoice(
  tour: Tour | undefined,
  step: { hitStop?: boolean } | undefined,
  enabled: boolean,
) {
  return (tour ? step?.hitStop : enabled) ? "あり" : "なし";
}
function Sheet({ stop, progress, hidePanel, current }: Args) {
  const [visibleAction, setVisibleAction] = useState<Action>(actions[0] ?? "draw");
  const { engine } = useSoundEngine();
  const root = useRef<HTMLDivElement>(null);
  const [preset, setPreset] = useState<keyof typeof boardPresets>("既定");
  const [choices, setChoices] = useState(initial);
  const [texture, setTexture] = useState<"硬い" | "にじむ">("硬い");
  const [hitStop, setHitStop] = useState(false);
  const [strength, setStrength] = useState<CameraStrength>("中");
  const [cameras, setCameras] = useState<Partial<Record<Action, CameraMode>>>({});
  const [effects, setEffects] = useState<Partial<Record<Action, EffectMode>>>({});
  const [labelChoices, setLabelChoices] = useState<Labels>({ targets: {}, result: false });
  const [numbers, setNumbers] = useState<Partial<Record<Action, NumberMode>>>({});
  const [lineOrder, setLineOrder] = useState<"線が先" | "同時">("線が先");
  const [lines, setLines] = useState<Partial<Record<Action, LineMode>>>({});
  const [cut, setCut] = useState<CutMode>("なし");
  // 「順に」で卓が入れ替わっても、段と記録を引き継ぐ。
  const panels = useRef<Panels>({ guide: false, phase: 0, history: false, rows: [] });
  const [history, setHistory] = useState<"なし" | "左下に出す">("なし");
  const [cardShine, setCardShine] = useState<"あり" | "なし">("あり");
  const [guide, setGuide] = useState<"なし" | "右下に出す">("なし");
  const nextRoll = useRef(0);
  const [banner, setBanner] = useState<Banner>({ mode: bannerModes[0], text: messages[0] });
  const [zoom, setZoom] = useState<"なし" | "左に出す">("なし");
  const [slots, setSlots] = useState<"なし" | "点線の枠">("なし");
  const [mark, setMark] = useState<Mark>("なし");
  const [receiver, setReceiver] = useState<"なし" | "押される">("なし");
  const [speed, setSpeed] = useState(1);
  const nextSpeed = useRef(1);
  const [reset, setReset] = useState(0);
  const [closed, setClosed] = useState(false);
  const [introReady, setIntroReady] = useState(false);
  const [handReady, setHandReady] = useState(false);
  const [available, setAvailable] = useState<Record<Action, boolean>>({
    draw: true,
    play: true,
    back: true,
    flip: true,
    turn: true,
    wake: true,
    discard: true,
    deal: true,
    shuffle: true,
    restock: true,
    attack: true,
    target: true,
    effect: true,
    recall: true,
  });
  const reduced = useSyncExternalStore(subscribe, () => media.matches);
  const blocked = closed || stop !== "なし" || current || reduced;
  const [tour, setTour] = useState<Tour>();
  const [notice, setNotice] = useState("");
  const onFrame = useRef<(active: string, available: Record<Action, boolean>) => void>(undefined);
  const probe = persistentProbe(closed);
  const step = tour?.steps[tour.index];
  const active = blocked ? undefined : step;
  const { activeStep, activeBanner, activeCut } = screenChoices(active, banner, cut);
  const activeLabels = selectedLabels(activeStep, labelChoices);
  const activeStop = stopChoice(tour, activeStep, hitStop);
  const activeStrength = activeStep?.camera?.strength ?? strength;
  const activeCameras = selectCameras(activeStep, cameras);
  const { activeNumbers, activeLines, activeEffects } = selectEffects(
    activeStep,
    numbers,
    lines,
    effects,
  );
  const activeReceiver = selectedReceiver(activeStep, receiver);
  const status = tourStatus(tour, active);

  function startMotionTour(all: boolean) {
    startTour(
      tourOrder.flatMap((action) =>
        (all ? originalMotions[action].map((m) => m.name) : [choices[action]]).map((choice) => ({
          action,
          choice,
        })),
      ),
    );
  }

  function startCameraTour(strengths: readonly CameraStrength[]) {
    const modes = originalCameraModes.filter((mode) => mode !== "なし");
    startTour(
      strengths.flatMap((strength) =>
        cameraActions.flatMap((action) => {
          const choice =
            choices[action] === original
              ? (motions[action][0]?.name ?? initial[action])
              : choices[action];
          return modes.map((mode) => ({ action, choice, camera: { mode, strength } }));
        }),
      ),
    );
  }

  function startEffectTour() {
    const choiceFor = (action: Action) =>
      choices[action] === original
        ? (motions[action][0]?.name ?? initial[action])
        : choices[action];
    const originalSteps: Tour["steps"] = [
      ...effectActions.flatMap((action) =>
        originalEffectModes
          .slice(1)
          .map((effect) => ({ action, choice: choiceFor(action), effect })),
      ),
      ...lineActions.flatMap((action) =>
        originalLineModes.slice(1).map((line) => ({ action, choice: choiceFor(action), line })),
      ),
      ...numberActions.flatMap((action) =>
        originalNumberModes
          .slice(1)
          .map((number) => ({ action, choice: choiceFor(action), number })),
      ),
      ...originalCutModes
        .slice(1)
        .map((cut) => ({ action: "effect" as const, choice: choiceFor("effect"), cut })),
      ...bannerModes.map((mode) => ({ banner: { ...banner, mode } })),
    ];
    const extraSteps: Tour["steps"] = [
      { action: "attack", choice: choiceFor("attack"), line: "太い矢印", targetLabel: true },
      { action: "target", choice: choiceFor("target"), line: "太い矢印", targetLabel: true },
      { action: "attack", choice: choiceFor("attack"), resultLabel: true },
      { action: "effect", choice: choiceFor("effect"), cut: "集中線" },
      { action: "attack", choice: choiceFor("attack"), effect: "飛来" },
      { action: "attack", choice: choiceFor("attack"), line: "流れる矢印", targetLabel: true },
      { action: "target", choice: choiceFor("target"), line: "流れる矢印", targetLabel: true },
      { action: "attack", choice: choiceFor("attack"), camera: { mode: "衝撃", strength } },
      { action: "attack", choice: choiceFor("attack"), number: "叩きつける" },
      { action: "effect", choice: choiceFor("effect"), cut: "走る線" },
      { action: "attack", choice: "溜めて叩く", receiver: "押される", effect: "斬撃" },
    ];
    const cameraSteps: Tour["steps"] = [
      ...poseModes.map((mode) => ({
        action: "attack" as const,
        choice: choiceFor("attack"),
        camera: { mode, strength: "中" as const },
      })),
      { action: "play", choice: choiceFor("play"), hitStop: true },
      { action: "attack", choice: choiceFor("attack"), hitStop: true },
    ];
    // 寝かせる・起こすは同じ型を共有する。
    const motionSteps = segmentedMotions
      .filter((m) => m.action !== "wake")
      .map((m) => ({
        action: m.action,
        choice: m.name,
        motionOnly: true,
        cut: "なし" as const,
        receiver: "なし" as const,
      }));
    const contacts = contactModes.map((effect) => ({
      action: "play" as const,
      choice: choiceFor("play"),
      effect,
    }));
    const strikes = strikeModes.map((effect): MotionStep => {
      const action = effect === "縁を走る光" ? "effect" : "attack";
      return { action, choice: choiceFor(action), effect };
    });
    startTour([
      ...originalSteps,
      ...extraSteps,
      ...motionSteps,
      ...contacts,
      ...cameraSteps,
      ...strikes,
    ]);
  }
  function startTour(steps: Tour["steps"]) {
    setNotice("");
    setReset((n) => n + 1);
    setTour({ steps, index: 0, fresh: true, skipped: [] });
  }

  const selected = selectedChoices(current, choices, activeStep);
  const freeze = stop === "なし" ? undefined : stop;
  const sampleDisabled = !!tour || closed || !!freeze;
  const name = freeze ? { ...selected, banner: undefined }[freeze] : undefined;
  const reason = freezeReason(freeze, name, reduced);
  const gallery = useMemo<Gallery>(
    () => ({
      panels: panels.current,
      accepted: freeze
        ? undefined
        : (action, other) => {
            const panel = panels.current;
            panel.rows = appendHistory(panel.rows, other, labels[action]);
          },
      choices: initial,
      speed: 1,
      progress: 0,
      freeze,
      report(frame, active, pose, view, effect, flash, overlay, canStart, canShowHand) {
        const host = root.current;
        const board = host?.querySelector<HTMLElement>("[data-board]");
        if (!host || !board) return;
        board.dataset.camera = JSON.stringify(view);
        board.dataset.frame = String(frame);
        if (active) board.dataset.motion = active;
        else delete board.dataset.motion;
        board.dataset.pose = JSON.stringify(pose ?? null);
        reportEffect(board, effect, overlay);
        board.dataset.flash = String(flash);
        const next = availableActions(board);
        // 卓の交換直後は古い舞台の通知が届く。新しい卓に状態が入り、初回描画が済むまで待つ。
        if (board.dataset.deck !== undefined && frame > 1)
          onFrame.current?.(active || effect || overlay, next);
        setIntroReady(canStart);
        setHandReady(canShowHand);
        const key = Object.values(next).join();
        if (host.dataset.available !== key) {
          host.dataset.available = key;
          setAvailable(next);
        }
      },
    }),
    [freeze],
  );
  useLayoutEffect(() => {
    panels.current.history = history === "左下に出す";
    panels.current.guide = guide === "右下に出す";
    gallery.cardOptions = { mark, zoom: zoom === "左に出す", slots: slots === "点線の枠" };
    gallery.banner = activeBanner;
    gallery.cut = activeCut;
    gallery.targetLabels = activeLabels.targets;
    gallery.resultLabel = activeLabels.result;
    gallery.numbers = activeNumbers;
    gallery.lineOrder = lineOrder;
    gallery.lines = activeLines;
    gallery.receiver = activeReceiver;
    gallery.effects = activeEffects;
    gallery.choices = selected;
    gallery.cameras = activeCameras;
    gallery.softEffects = texture === "にじむ";
    gallery.hitStop = activeStop === "あり";
    gallery.cameraStrength = activeStrength;
    nextSpeed.current = speed;
    if (!tour) gallery.speed = speed;
    gallery.progress = progress;
    const board = root.current?.querySelector<HTMLElement>("[data-board]");
    if (board && freeze) board.dataset.settled = "false";
  });
  useLayoutEffect(() => {
    if (!tour || !step) return;
    if (blocked) {
      setTour(undefined);
      return;
    }
    let started = false;
    let idleSince: number | undefined;
    function advance(run: Tour, skipped = run.skipped) {
      onFrame.current = undefined;
      const index = run.index + 1;
      if (index < run.steps.length) {
        setTour({ ...run, index, fresh: false, skipped });
      } else {
        setTour(undefined);
        setNotice(skipped.length ? `飛ばした動作：${skipped.join("、")}` : "");
      }
    }
    function retry(run: Tour, action: Action) {
      if (run.fresh) {
        advance(run, [...run.skipped, labels[action]]);
        return;
      }
      onFrame.current = undefined;
      setReset((n) => n + 1);
      setTour({ ...run, fresh: true });
    }
    const playStep = () => {
      // 拡大表示中の帯は、閉じてから開始する。
      if ("banner" in step) return gallery.showBanner?.() ?? false;
      gallery.play?.(step.action);
      return true;
    };
    onFrame.current = (active, possible) => {
      if (active) {
        idleSince = undefined;
        return;
      }
      if (started) {
        // 「いまのまま」で active が出ないときも、次の空フレームから間を取る。
        const now = performance.now();
        idleSince ??= now;
        if (now - idleSince >= 400 / gallery.speed) advance(tour);
        return;
      }
      if ("action" in step && !possible[step.action]) {
        retry(tour, step.action);
        return;
      }
      gallery.speed = nextSpeed.current;
      started = playStep();
    };
    return () => {
      onFrame.current = undefined;
    };
  }, [blocked, gallery, step, tour]);
  const sound = useMemo(
    () => ({
      ...engine,
      play: (...args: Parameters<typeof engine.play>) => {
        const host = root.current;
        if (host) host.dataset.sounds = [host.dataset.sounds, args[0]].filter(Boolean).join(",");
        engine.play(...args);
      },
    }),
    [engine],
  );
  const summary = actions.map((a) => `${labels[a]}=${selected[a]}`).join("／");
  return (
    <div
      ref={root}
      className="motion-sheet"
      data-card-shine={cardShine}
      data-receiver={activeReceiver}
      data-effect-choice={effectActions
        .map((a) => `${labels[a]}=${activeEffects[a] ?? "なし"}`)
        .join("／")}
      data-choice={summary}
      data-effect-texture={texture}
      data-camera-strength={activeStrength}
      data-camera-choice={cameraActions
        .map((a) => `${labels[a]}=${activeCameras[a] ?? "なし"}`)
        .join("／")}
      data-number-choice={numberActions
        .map((a) => `${labels[a]}=${activeNumbers[a] ?? "なし"}`)
        .join("／")}
      data-line-choice={lineActions
        .map((a) => `${labels[a]}=${activeLines[a] ?? "なし"}`)
        .join("／")}
      data-label-choice={JSON.stringify(activeLabels)}
      data-tour={status}
      data-persistent={probe.text}
      data-sounds=""
    >
      <SoundContext.Provider value={sound}>
        <div className="motion-table">
          {!closed && (
            <div className="scene-board">
              <Board3d
                board={boardPresets[preset]}
                key={[preset, reset, freeze, name, !!reason, cardShine].join("-")}
                {...defaults}
                foil={cardShine === "あり"}
                imageUrl={imageUrl}
                gallery={gallery}
              />
            </div>
          )}
          {probe.element}
        </div>
      </SoundContext.Provider>
      {!hidePanel && (
        <aside>
          <h2>シミュレーター</h2>
          <div className="tour">
            {tour ? (
              <>
                <button type="button" className="run" onClick={() => setTour(undefined)}>
                  止める
                </button>
                <output>{status}</output>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="run"
                  disabled={blocked}
                  onClick={() => startMotionTour(false)}
                >
                  順に再生
                </button>
                <button type="button" disabled={blocked} onClick={() => startMotionTour(true)}>
                  全部の型を順に
                </button>
                <button
                  type="button"
                  disabled={blocked}
                  onClick={() => startCameraTour([strength])}
                >
                  カメラを順に
                </button>
                <button
                  type="button"
                  disabled={blocked}
                  onClick={() => startCameraTour(cameraStrengths)}
                >
                  全部の強さで順に
                </button>
                <button type="button" disabled={blocked} onClick={startEffectTour}>
                  効果を順に
                </button>
              </>
            )}
          </div>
          <h3>演出</h3>
          <Choice
            name="texture"
            label="効果の質感"
            modes={["硬い", "にじむ"] as const}
            selected={texture}
            disabled={!!tour}
            onSelect={setTexture}
          />
          <Choice
            name="hitStop"
            label="ヒットストップ"
            modes={["なし", "あり"] as const}
            selected={activeStop}
            disabled={!!tour}
            onSelect={(value) => setHitStop(value === "あり")}
          />
          <Choice
            name="strength"
            label="カメラの強さ"
            modes={cameraStrengths}
            selected={activeStrength}
            disabled={!!tour || cameraActions.every((a) => selected[a] === original)}
            onSelect={setStrength}
          />
          <Choice
            name="lineOrder"
            label="線の出し方"
            modes={["線が先", "同時"] as const}
            selected={lineOrder}
            disabled={!!tour}
            onSelect={setLineOrder}
          />
          <Choice
            name="zoom"
            label="拡大"
            modes={["なし", "左に出す"] as const}
            selected={zoom}
            disabled={!!tour}
            onSelect={setZoom}
          />
          <Choice
            name="mark"
            label="状態の印"
            modes={["なし", "札", "暗くする"] as const}
            selected={mark}
            disabled={!!tour}
            onSelect={setMark}
          />
          <button
            type="button"
            disabled={[!!tour, closed, !!freeze, !available.discard, mark === "なし"].some(Boolean)}
            onClick={() => gallery.toggleMark?.()}
          >
            印を付ける／外す
          </button>
          <Choice
            name="board"
            label="盤面の形"
            modes={presetNames}
            selected={preset}
            disabled={!!tour}
            onSelect={setPreset}
          />
          <Choice
            name="slots"
            label="置き場の強調"
            modes={["なし", "点線の枠"] as const}
            selected={slots}
            disabled={!!tour}
            onSelect={setSlots}
          />
          {reduced && <p>動きを減らす設定では、順に再生できません。</p>}
          {notice && <p>{notice}</p>}
          <output>
            {summary}／効果の質感={texture}
          </output>
          {reason && <p>{reason}</p>}
          <fieldset>
            <legend>帯</legend>
            <Choice
              name="bannerMode"
              label="帯の型"
              modes={bannerModes}
              selected={activeBanner.mode}
              disabled={!!tour}
              onSelect={(mode) => setBanner({ ...banner, mode })}
            />
            <Choice
              name="bannerText"
              label="文"
              modes={messages}
              selected={banner.text}
              disabled={!!tour}
              onSelect={(text) => setBanner({ ...banner, text })}
            />
            <button
              type="button"
              className="run"
              disabled={sampleDisabled}
              onClick={() => gallery.showBanner?.()}
            >
              帯を出す
            </button>
          </fieldset>
          <div>
            <button
              type="button"
              className="run"
              disabled={sampleDisabled}
              onClick={() => {
                const result = rolls[nextRoll.current];
                if (result && gallery.rollDice?.(result))
                  nextRoll.current = (nextRoll.current + 1) % rolls.length;
              }}
            >
              サイコロを振る
            </button>
          </div>
          <h3>卓のまわり</h3>
          <Choice
            name="guide"
            label="案内の箱"
            modes={["なし", "右下に出す"] as const}
            selected={guide}
            disabled={!!tour}
            onSelect={setGuide}
          />
          <Choice
            name="log"
            label="記録の欄"
            modes={["なし", "左下に出す"] as const}
            selected={history}
            disabled={!!tour}
            onSelect={setHistory}
          />
          <Choice
            name="card-shine"
            label="カードの光り方"
            modes={["あり", "なし"] as const}
            selected={cardShine}
            disabled={!!tour}
            onSelect={setCardShine}
          />
          <div className="tour">
            <button
              type="button"
              className="run"
              disabled={[sampleDisabled, !introReady].some(Boolean)}
              onClick={(event) => gallery.showIntro?.(event.currentTarget)}
            >
              導入を出す
            </button>
            <button
              type="button"
              className="run"
              disabled={[sampleDisabled, !handReady].some(Boolean)}
              onClick={(event) => gallery.showHand?.(event.currentTarget)}
            >
              手札を並べる
            </button>
          </div>
          <h3>動き</h3>
          <Choice
            name="action"
            label="動作"
            modes={actions.map((action) => labels[action])}
            selected={labels[visibleAction]}
            disabled={false}
            onSelect={(label) => {
              const action = actions.find((item) => labels[item] === label);
              if (action !== undefined) setVisibleAction(action);
            }}
          />
          <fieldset key={visibleAction}>
            <legend>{labels[visibleAction]}</legend>
            <Choice
              name={`${visibleAction}-motion`}
              label="型"
              modes={[original, ...motions[visibleAction].map((m) => m.name)]}
              selected={selected[visibleAction]}
              disabled={current || !!tour}
              onSelect={(n) => setChoices(choose(choices, visibleAction, n))}
            />
            <button
              className="run"
              type="button"
              disabled={!!tour || closed || !!freeze || !available[visibleAction]}
              onClick={() => gallery.play?.(visibleAction)}
            >
              再生
            </button>
            {cameraActions.some((action) => action === visibleAction) && (
              <Choice
                name={`${visibleAction}-camera`}
                label="カメラ"
                modes={cameraModes}
                selected={activeCameras[visibleAction] ?? "なし"}
                disabled={!!tour || selected[visibleAction] === original}
                onSelect={(mode) => setCameras((prev) => ({ ...prev, [visibleAction]: mode }))}
              />
            )}
            {visibleAction === "attack" && (
              <Choice
                name={`${visibleAction}-receiver`}
                label="受ける側"
                modes={["なし", "押される"] as const}
                selected={activeReceiver}
                disabled={!!tour || selected[visibleAction] === original}
                onSelect={setReceiver}
              />
            )}
            {effectActions.some((action) => action === visibleAction) && (
              <Choice
                name={`${visibleAction}-effect`}
                label="効果"
                modes={effectModes}
                selected={activeEffects[visibleAction] ?? "なし"}
                disabled={!!tour || selected[visibleAction] === original}
                onSelect={(mode) => setEffects((prev) => ({ ...prev, [visibleAction]: mode }))}
              />
            )}
            {lineActions.some((action) => action === visibleAction) && (
              <Choice
                name={`${visibleAction}-line`}
                label="線"
                modes={lineModes}
                selected={activeLines[visibleAction]}
                disabled={!!tour || selected[visibleAction] === original}
                onSelect={(mode) => setLines((prev) => ({ ...prev, [visibleAction]: mode }))}
              />
            )}
            <LabelOptions
              action={visibleAction}
              labels={activeLabels}
              disabled={!!tour || selected[visibleAction] === original}
              change={setLabelChoices}
            />
            {visibleAction === "effect" && (
              <Choice
                name={`${visibleAction}-cut`}
                label="カットイン"
                modes={cutModes}
                selected={activeCut}
                disabled={!!tour || selected[visibleAction] === original}
                onSelect={setCut}
              />
            )}
            {numberActions.some((action) => action === visibleAction) && (
              <Choice
                name={`${visibleAction}-number`}
                label="数字"
                modes={numberModes}
                selected={activeNumbers[visibleAction]}
                disabled={!!tour || selected[visibleAction] === original}
                onSelect={(mode) => setNumbers((prev) => ({ ...prev, [visibleAction]: mode }))}
              />
            )}
          </fieldset>
          <Choice
            name="speed"
            label="速さ"
            modes={["1 倍", "0.5 倍", "0.25 倍"]}
            selected={`${speed} 倍`}
            disabled={false}
            onSelect={(value) => setSpeed(Number.parseFloat(value))}
          />
          <button
            type="button"
            disabled={!!tour}
            onClick={() => {
              panels.current.phase = 0;
              panels.current.rows = [];
              setReset(reset + 1);
              if (root.current) root.current.dataset.sounds = "";
            }}
          >
            卓を最初に戻す
          </button>
          <button type="button" disabled={!!tour} onClick={() => setClosed(!closed)}>
            {closed ? "卓を開く" : "卓を閉じる"}
          </button>
          {closed && <Live />}
        </aside>
      )}
    </div>
  );
}
function Live() {
  const [count, setCount] = useState<number>();
  useLayoutEffect(() => {
    const id = requestAnimationFrame(() => setCount(getLiveStageCount()));
    return () => cancelAnimationFrame(id);
  }, []);
  return <output>生存 {count}</output>;
}
export default {
  title: "盤面/シミュレーター",
  id: "board3d-motions",
  parameters: { layout: "fullscreen" },
  args: { stop: "なし", progress: 0, hidePanel: false, current: false },
  argTypes: {
    stop: {
      name: "途中で止める動作",
      options: ["なし", ...actions, "banner"],
      control: { type: "select", labels },
    },
    progress: { name: "進み具合", control: { type: "range", min: 0, max: 1, step: 0.01 } },
    hidePanel: { name: "操作盤を隠す" },
    current: { name: "すべていまのまま" },
  },
} satisfies Meta<Args>;
export const GalleryStory: StoryObj<Args> = {
  name: "シミュレーター",
  render: (args) => <Sheet {...args} />,
};

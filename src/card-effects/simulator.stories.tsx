import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useId, useRef, useState } from "react";
import { artwork, palette } from "../pack-opening/presentations/foil3d/story-art";
import { usePrefersReducedMotion } from "../shared/use-prefers-reduced-motion";
import { readCardImage } from "./card-image";
import { createStage, getLiveStageCount, type StageObject } from "./card-stage";
import { counts, createFloaters } from "./floaters";
import { createMaterialCard } from "./material-card";
import {
  cuts,
  type Frame,
  type FrameShape,
  filters,
  frameShapeIndex,
  frameShapes,
  frames,
  frameTier,
  frameWeights,
  shines,
  stones,
} from "./materials";
import { type Rim, rims } from "./rim";
import { connectCase } from "./simulator-case";
import { changeSetting, floaterTypes, initialState, type SimulatorState } from "./simulator-state";
import "./simulator.css";

type Args = {
  fixedTime?: number;
  reducedMotion?: boolean;
  gray?: boolean;
  artOnly?: boolean;
  frameOnly?: "black" | "white";
  lightPosition?: "topLeft" | "bottomRight";
};
const grayUrl =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="63" height="88"><rect width="63" height="88" fill="#808080"/></svg>',
  );
const samples = Object.fromEntries(
  Object.entries(palette).map(([key, colors]) => [key, artwork(key.toUpperCase(), colors, 880)]),
);
const graySamples = Object.fromEntries(Object.keys(samples).map((key) => [key, grayUrl]));

function Simulator({
  fixedTime,
  reducedMotion,
  gray,
  artOnly = false,
  frameOnly,
  lightPosition,
}: Args) {
  const root = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const card = useRef<ReturnType<typeof createMaterialCard> | null>(null);
  const setCase = useRef<ReturnType<typeof connectCase> | null>(null);
  const replace = useRef<((next: StageObject | null) => void) | null>(null);
  const [state, setState] = useState(initialState);
  const latest = useRef(state);
  const image = useRef<HTMLCanvasElement | null>(null);
  const pending = useRef<AbortController | null>(null);
  const [message, setMessage] = useState("");
  const preference = usePrefersReducedMotion();
  const reduced = reducedMotion ?? preference;
  useEffect(() => {
    if (!host.current || !root.current) return;
    const position = lightPosition === "topLeft" ? 0 : 1;
    const instance = createMaterialCard(latest.current, reduced, {
      urls: gray ? graySamples : samples,
      artOnly,
      frameOnly: artOnly ? undefined : frameOnly,
      fixedLight: lightPosition ? { x: position, y: position, intensity: 1 } : undefined,
    });
    card.current = instance;
    if (image.current) instance.setImage(image.current);
    const close = createStage(
      host.current,
      instance,
      reduced,
      fixedTime,
      root.current,
      (setObject, mount) => {
        setCase.current = connectCase(mount);
        setCase.current(latest.current);
        replace.current = setObject;
        if (latest.current.floaters !== "なし") setObject(createFloaters(latest.current.floaters));
      },
    );
    return () => {
      setCase.current = null;
      replace.current = null;
      card.current = null;
      close();
    };
  }, [gray, artOnly, frameOnly, lightPosition, reduced, fixedTime]);

  useEffect(() => () => pending.current?.abort(), []);

  function select(next: SimulatorState, changed?: keyof SimulatorState) {
    if (next.floaters !== latest.current.floaters) replace.current?.(createFloaters(next.floaters));
    setCase.current?.(next);
    latest.current = next;
    setState(next);
    if (changed !== "floaters") card.current?.select(next);
  }
  function change<K extends keyof SimulatorState>(key: K, value: SimulatorState[K]) {
    if (key === "art") clearFile();
    select(changeSetting(latest.current, key, value), key);
  }
  function clearFile() {
    pending.current?.abort();
    pending.current = null;
    image.current = null;
    if (root.current) delete root.current.dataset.loading;
    setMessage("");
  }

  async function load(file: File) {
    const element = root.current;
    if (!element) return;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    element.dataset.loading = "true";
    delete element.dataset.settled;
    setMessage("読み込み中…");
    try {
      const result = await readCardImage(file, controller.signal);
      if (controller.signal.aborted || !card.current) return;
      if (!result.canvas) {
        setMessage(`読み込めませんでした（${result.reason}）`);
        return;
      }
      card.current.setImage(result.canvas);
      image.current = result.canvas;
      select(changeSetting(latest.current, "art", "file"));
      setMessage("選んだ画像を使用中");
    } catch {
      if (!controller.signal.aborted) setMessage("読み込めませんでした");
    } finally {
      if (!controller.signal.aborted) {
        pending.current = null;
        delete element.dataset.loading;
        card.current?.requestDraw();
      }
    }
  }

  const shapeReasonId = useId();
  const weights = frameWeights(state.frame);
  const canChooseShape = frameTier(weights) >= 0;
  const tier = frameTier({ ...weights, frameShape: frameShapeIndex(state.frameShape) });

  function choices<
    K extends
      | "floaters"
      | "stone"
      | "cut"
      | "frame"
      | "frameShape"
      | "rim"
      | "art"
      | "apply"
      | "shine"
      | "tint"
      | "filter"
      | "backdrop",
  >(key: K, label: string, options: [SimulatorState[K], string][], accessibleName = label) {
    const shapeDisabled = key === "frameShape" && !canChooseShape;
    return (
      <div
        role="radiogroup"
        aria-label={accessibleName}
        aria-disabled={shapeDisabled || undefined}
        aria-describedby={shapeDisabled ? shapeReasonId : undefined}
      >
        <span>{label}</span>
        <div className="shine-options">
          {options.map(([value, title]) => (
            <label key={value}>
              <input
                type="radio"
                name={key}
                value={value}
                checked={state[key] === value}
                disabled={
                  (value === "overlay" && state.art === "none") ||
                  shapeDisabled ||
                  ((key === "stone" || key === "cut") && tier !== 4)
                }
                onChange={() => change(key, value)}
              />
              {title}
            </label>
          ))}
        </div>
        {shapeDisabled && (
          <div id={shapeReasonId} className="shine-shape-reason">
            この素材は、形を選べません
          </div>
        )}
      </div>
    );
  }
  function toggle(key: "sparkle" | "bend" | "cased", label: string) {
    return (
      <label className="shine-toggle">
        <span>{label}</span>
        <input
          type="checkbox"
          name={key}
          checked={state[key]}
          onChange={(event) => change(key, event.target.checked)}
        />
        <span aria-hidden="true">{state[key] ? "ON" : "OFF"}</span>
      </label>
    );
  }
  return (
    <div
      className="shine-simulator"
      ref={root}
      data-rim={state.rim}
      data-stone={state.stone}
      data-cut={state.cut}
      data-frame={state.frame}
      data-frame-shape={state.frameShape}
      data-floaters={state.floaters}
      data-floater-count={counts[state.floaters]}
      data-shine={state.shine}
      data-apply={state.apply}
      data-tint={state.tint}
      data-sparkle={state.sparkle}
      data-strength={state.strength}
      data-filter={state.filter}
      data-hue={state.hue}
      data-cased={state.cased}
      data-bend={state.bend}
      data-art={state.art}
      data-backdrop={state.backdrop}
    >
      <div ref={host} className="shine-stage" />
      <section aria-label="カードの設定" className="shine-panel">
        {choices("art", "絵", [
          ["n", "N"],
          ["r", "R"],
          ["sr", "SR"],
          ["ur", "UR"],
          ["none", "絵なし"],
        ])}
        <div className="shine-file">
          <label>
            画像を選ぶ
            <input
              type="file"
              accept="image/*"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (file) void load(file);
              }}
            />
          </label>
          <span role="status">{message}</span>
        </div>
        <fieldset className="shine-frame">
          <legend>枠</legend>
          {choices(
            "frame",
            "素材",
            frames.map((name) => [name, name]),
            "枠の素材",
          )}
          {choices(
            "frameShape",
            "形",
            frameShapes.map((name) => [name, name]),
            "枠の形",
          )}
          {choices(
            "stone",
            "石",
            stones.map((name) => [name, name]),
          )}
          {choices(
            "cut",
            "石のカット",
            cuts.map((name) => [name, name]),
          )}
          {choices(
            "rim",
            "縁の箔",
            rims.map((name) => [name, name]),
          )}
        </fieldset>
        {choices(
          "shine",
          "光り方",
          shines.map(({ name }) => [name, name]),
        )}
        {choices("apply", "当て方", [
          ["overlay", "絵の上に重ねる"],
          ["full", "全面を箔にする"],
        ])}
        {choices("tint", "色み", [
          ["虹", "虹"],
          ["金", "金"],
          ["銀", "銀"],
        ])}
        {toggle("sparkle", "きらめき")}
        <label className="shine-range">
          強さ
          <input
            name="strength"
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={state.strength}
            onChange={(event) => change("strength", event.target.valueAsNumber)}
          />
          <span>{state.strength.toFixed(2)}</span>
        </label>
        {choices(
          "filter",
          "色のフィルター",
          filters.map((name) => [name, name]),
        )}
        {state.art === "none" && <span role="status">絵が無いので効きません</span>}
        <label className="shine-range">
          フィルターの色
          <input
            name="hue"
            type="range"
            min="0"
            max="360"
            value={state.hue}
            disabled={
              state.art === "none" || (state.filter !== "1 色を残す" && state.filter !== "2 色刷り")
            }
            onChange={(event) => change("hue", event.target.valueAsNumber)}
          />
          <span>{state.hue}°</span>
        </label>
        {toggle("bend", "たわみ")}
        {toggle("cased", "ケース")}
        {choices(
          "floaters",
          "まわりを飛ぶ物",
          floaterTypes.map((name) => [name, name]),
        )}
        {choices("backdrop", "背景", [
          ["dark", "暗い"],
          ["light", "明るい"],
        ])}
        <button
          type="button"
          onClick={() => {
            clearFile();
            select(initialState());
          }}
        >
          最初に戻す
        </button>
      </section>
    </div>
  );
}

function Cycles() {
  const [step, setStep] = useState(0);
  const [live, setLive] = useState<number>();
  useEffect(() => {
    if (step === 20) {
      setLive(getLiveStageCount());
      return;
    }
    const timer = setTimeout(() => setStep(step + 1), 150);
    return () => clearTimeout(timer);
  }, [step]);
  if (step < 20 && step % 2 === 0) return <Simulator />;
  return (
    <output>
      {Math.ceil(step / 2)} 回 / 生存 {live}
    </output>
  );
}

export default {
  title: "カード/シミュレーター",
  id: "cardeffects-simulator",
  parameters: { layout: "fullscreen" },
  argTypes: {
    fixedTime: { name: "時刻を固定（秒）", type: "number", control: "number" },
    reducedMotion: { name: "動きを減らす", type: "boolean", control: "boolean" },
    gray: { name: "検査用の灰色の絵", type: "boolean", control: "boolean" },
    frameOnly: { name: "検査用に枠だけを出す", options: ["black", "white"], control: "select" },
    lightPosition: {
      name: "検査用の光の位置",
      options: ["topLeft", "bottomRight"],
      control: "select",
    },
    artOnly: { name: "検査用に絵だけを出す", type: "boolean", control: "boolean" },
  },
} satisfies Meta<Args>;
export const Card: StoryObj<Args> = {
  name: "シミュレーター",
  render: (args) => <Simulator {...args} />,
};
export const Cleanup: StoryObj = { name: "10 回開閉", render: () => <Cycles /> };

type SampleArgs = Pick<Args, "fixedTime" | "reducedMotion">;

function CardSample({
  frame = "なし",
  frameShape,
  rim = "なし",
  fixedTime,
  reducedMotion,
}: SampleArgs & { frame?: Frame; frameShape?: FrameShape; rim?: Rim }) {
  const host = useRef<HTMLDivElement>(null);
  const preference = usePrefersReducedMotion();
  const reduced = reducedMotion ?? preference;
  useEffect(() => {
    if (!host.current) return;
    const card = createMaterialCard(
      { ...initialState(), frame, frameShape: frameShape ?? frameShapes[0], rim },
      reduced,
      {
        urls: samples,
        artOnly: false,
      },
    );
    return createStage(host.current, card, reduced, fixedTime);
  }, [frame, frameShape, rim, reduced, fixedTime]);
  return (
    <figure>
      <div ref={host} />
      <figcaption>
        {frameShape && `${frameShape} / `}
        {frame === "なし" ? rim : frame}
      </figcaption>
    </figure>
  );
}

export const FrameDetails: StoryObj<SampleArgs> = {
  name: "枠の一覧",
  parameters: { controls: { include: ["時刻を固定（秒）", "動きを減らす"] } },
  render: (args) => (
    <div className="frame-details">
      {frames.slice(1).map((frame) => (
        <CardSample key={frame} frame={frame} {...args} />
      ))}
    </div>
  ),
};
const shapes = frameShapes.slice(1);
export const ShapeSamples: StoryObj<SampleArgs & { shape: number }> = {
  name: "形と素材の一覧",
  args: { shape: 4 },
  argTypes: {
    shape: {
      name: "形",
      type: "number",
      options: shapes.map(frameShapeIndex),
      control: { type: "select", labels: { ...shapes } },
    },
  },
  parameters: { controls: { include: ["形", "時刻を固定（秒）", "動きを減らす"] } },
  render: ({ shape, ...args }) => (
    <div className="frame-details">
      {frames.slice(1, 6).map((frame) => (
        <CardSample key={frame} frame={frame} frameShape={shapes[shape]} {...args} />
      ))}
    </div>
  ),
};

export const RimSamples: StoryObj<SampleArgs> = {
  name: "縁の箔の一覧",
  parameters: { controls: { include: ["時刻を固定（秒）", "動きを減らす"] } },
  render: (args) => (
    <div className="frame-details rim-samples">
      {rims.map((rim) => (
        <CardSample key={rim} rim={rim} {...args} />
      ))}
    </div>
  ),
};

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { CardRarity } from "../../shared/card";
import { cardFront, cardName, palette } from "../../shared/card-face";
import { usePrefersReducedMotion } from "../../shared/use-prefers-reduced-motion";
import type { Point } from "../presentations/foil3d/cut";
import { artwork } from "../presentations/foil3d/story-art";
import { createSoundEngine, type SoundEngine } from "../sound/sound-engine";
import type { SoundName } from "../sound/sound-port";
import type { SampleOptions } from "./sample-phases";
import { createSampleStage, type StageView, stageCounts } from "./sample-stage";

const packUrl = artwork("星巡り", palette.sr, 1040);
const cards = (["n", "r", "sr", "ur"] as const).map((rarity, i) => ({
  id: i + 1,
  name: cardName,
  rarity,
}));
function imageUrl({ rarity }: { rarity: CardRarity }) {
  return cardFront(rarity);
}

export const rows = [
  {
    key: "opening",
    label: "口の開け方",
    choices: [
      ["slice", "なぞって切る"],
      ["strip", "帯をちぎる"],
    ],
  },
  {
    key: "delivery",
    label: "カードの出し方",
    choices: [
      ["single", "袋から 1 枚ずつ"],
      ["stack", "束で残す"],
    ],
  },
  {
    key: "finish",
    label: "最後",
    choices: [
      ["none", "なし"],
      ["case", "ケースに入れる"],
      ["resin", "樹脂のケースに入れる"],
    ],
  },
] as const;

type Panel = {
  target: HTMLElement;
  reduced: boolean;
  stopped: boolean;
  setStopped: (value: boolean) => void;
};
function Playback({
  panel,
  paused,
  seek,
  progress,
}: {
  panel?: Panel;
  paused?: number;
  seek?: (value: number | undefined) => void;
  progress?: () => number | undefined;
}) {
  const toggle = (
    <label className={panel ? "shine-toggle" : undefined}>
      <input
        type="checkbox"
        disabled={!seek}
        checked={paused !== undefined}
        onChange={(e) => seek?.(e.target.checked ? progress?.() : undefined)}
      />{" "}
      止めて見る
    </label>
  );
  const range = (
    <>
      <input
        aria-label="進み具合"
        type="range"
        disabled={!seek}
        min={0}
        max={1}
        step={0.01}
        value={paused ?? 0}
        onChange={(e) => seek?.(e.target.valueAsNumber)}
      />
      <output style={{ width: 36 }}>{paused === undefined ? "再生" : paused.toFixed(2)}</output>
    </>
  );
  return panel ? (
    createPortal(
      <>
        {toggle}
        <div className="shine-range">進み具合{range}</div>
      </>,
      panel.target,
    )
  ) : (
    <>
      {toggle}
      {range}
    </>
  );
}

export function Demo({ initial, panel }: { initial: SampleOptions; panel?: Panel }) {
  const [counts, setCounts] = useState(stageCounts);
  const [exit, setExit] = useState("");
  return (
    <div data-created={counts.created} data-disposed={counts.disposed} data-live={counts.live}>
      {exit ? (
        <div
          data-phase={
            exit === "完了" ? "complete" : exit === "スキップ済み" ? "skip" : "unavailable"
          }
          style={{ padding: 24, textAlign: "center" }}
        >
          <p>{exit}</p>
          {panel ? (
            <Playback panel={panel} paused={panel.stopped ? 0 : undefined} />
          ) : (
            <button type="button" onClick={() => setExit("")}>
              最初に戻る
            </button>
          )}
        </div>
      ) : (
        <Opening panel={panel} initial={initial} close={setExit} updateCounts={setCounts} />
      )}
    </div>
  );
}

const tapRadius = 8;
function Opening({
  panel,
  initial,
  close,
  updateCounts,
}: {
  panel?: Panel;
  initial: SampleOptions;
  close: (message: string) => void;
  updateCounts: (counts: ReturnType<typeof stageCounts>) => void;
}) {
  const engine = useRef<SoundEngine | null>(null);
  const preferred = usePrefersReducedMotion();
  const reduced = panel?.reduced ?? preferred;
  const [options, setOptions] = useState<SampleOptions>(initial);
  const [paused, setPaused] = useState<number | undefined>(panel?.stopped ? 0 : undefined);
  const [phase, setPhase] = useState<StageView>({ kind: "pack" });
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<ReturnType<typeof createSampleStage> | null>(null);
  const stroke = useRef<{
    id: number;
    phase: StageView;
    start: Point;
    x: number;
    y: number;
    moved: boolean;
  } | null>(null);
  const sound = useEffectEvent((name: SoundName) => {
    console.debug("開封見本", name);
    engine.current?.play(name);
  });
  const changed = useEffectEvent((next: StageView) => {
    setPhase(next);
    if (next.kind === "complete") close("完了");
    if (next.kind === "skip") close("スキップ済み");
  });
  const restorePause = useEffectEvent(() => {
    if (paused !== undefined) stage.current?.seek(paused);
  });
  const initialReduced = useEffectEvent(() => reduced);
  useEffect(() => {
    if (!host.current) return;
    const audio = createSoundEngine();
    engine.current = audio;
    function hide() {
      if (document.hidden) audio.hide();
    }
    document.addEventListener("visibilitychange", hide);
    function disposeAudio() {
      document.removeEventListener("visibilitychange", hide);
      audio.dispose();
      engine.current = null;
    }
    function unavailable() {
      close("3D を表示できません");
    }
    try {
      const mounted = createSampleStage(host.current, {
        options,
        packUrl,
        cards,
        imageUrl,
        sound,
        changed,
      });
      stage.current = mounted;
      mounted.setReduced(initialReduced());
      restorePause();
      mounted.canvas.addEventListener("webglcontextlost", unavailable);
      updateCounts(stageCounts());
      return () => {
        mounted.canvas.removeEventListener("webglcontextlost", unavailable);
        disposeAudio();
        mounted.dispose();
        stage.current = null;
        stroke.current = null;
        updateCounts(stageCounts());
      };
    } catch (error) {
      console.warn("3D を表示できません", error);
      disposeAudio();
      stage.current?.dispose();
      stage.current = null;
      updateCounts(stageCounts());
      unavailable();
    }
  }, [options, close, updateCounts]);
  useEffect(() => stage.current?.setReduced(reduced), [reduced]);
  function seek(value: number | undefined) {
    if (value === undefined) engine.current?.unlockFromGesture();
    else if (paused === undefined) engine.current?.hide();
    stage.current?.seek(value);
    setPaused(value);
    panel?.setStopped(value !== undefined);
  }
  function track(id: number, x: number, y: number) {
    const press = stroke.current;
    if (press?.id === id && Math.hypot(x - press.x, y - press.y) > tapRadius) press.moved = true;
  }
  const strip = options.opening === "strip";
  const canOpen = strip && phase.kind === "pack";
  const ready = phase.kind === "ready";
  const narrow = phase.kind === "cut" && phase.cut.width < 1;
  const lastLabel = options.delivery === "stack" ? "完了" : "結果を見る";
  function buttonLabel() {
    if (phase.kind === "shown") {
      if (options.finish !== "none") return "ケースに入れる";
      return lastLabel;
    }
    if (phase.kind === "sealed") return "完了";
    if (canOpen) return "開ける";
    if (ready) return "袋を外す";
    if (narrow) return "カードを出す";
    return "次のカード";
  }
  return (
    <div
      data-phase={phase.kind}
      data-card={"index" in phase ? phase.index + 1 : 0}
      data-opening={options.opening}
      data-delivery={options.delivery}
      data-finish={options.finish}
      style={{
        position: "relative",
        height: panel ? "var(--stage-height)" : "100dvh",
        background: "#101327",
        color: "white",
        overflow: "hidden",
      }}
    >
      <div
        ref={host}
        style={{ position: "absolute", inset: 0, touchAction: "none" }}
        onPointerDown={(e) => {
          if (!stage.current || !e.isPrimary || e.button !== 0) return;
          if (paused === undefined) engine.current?.unlockFromGesture();
          e.currentTarget.setPointerCapture(e.pointerId);
          const start = stage.current.point(e.clientX, e.clientY);
          stage.current.trace(true);
          stage.current.move(start);
          stroke.current = {
            id: e.pointerId,
            phase,
            start,
            x: e.clientX,
            y: e.clientY,
            moved: false,
          };
        }}
        onPointerMove={(e) => {
          const current = stage.current;
          track(e.pointerId, e.clientX, e.clientY);
          current?.move(current.point(e.clientX, e.clientY));
        }}
        onPointerLeave={() => stage.current?.leave()}
        onPointerCancel={(e) => {
          if (stroke.current?.id !== e.pointerId) return;
          stage.current?.trace(false);
          stroke.current = null;
        }}
        onPointerUp={(e) => {
          const current = stage.current;
          if (!current || stroke.current?.id !== e.pointerId) return;
          current.trace(false);
          // めくりの終了をまたいで離した指で、次のカードを送らない。
          if (
            (options.delivery === "stack" || options.finish !== "none") &&
            stroke.current.phase !== phase
          ) {
            stroke.current = null;
            return;
          }
          track(e.pointerId, e.clientX, e.clientY);
          if (strip || ready || "index" in phase) {
            if (!stroke.current.moved) current.press(stroke.current.start);
          } else current.slice(stroke.current.start, current.point(e.clientX, e.clientY));
          stroke.current = null;
        }}
      />
      <div
        style={{
          position: "absolute",
          top: 8,
          left: 12,
          right: 12,
          fontSize: 13,
          display: "flex",
          justifyContent: "center",
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        {!panel &&
          rows.map(({ key, label, choices }) => (
            <label key={key} style={{ display: "grid" }}>
              {label}
              <select
                style={{ background: "#282946", padding: 3, borderRadius: 4 }}
                value={options[key]}
                onChange={(event) => {
                  setPhase({ kind: "pack" });
                  setPaused(undefined);
                  setOptions({ ...options, [key]: event.target.value });
                }}
              >
                {choices.map(([value, text]) => (
                  <option key={value} value={value}>
                    {text}
                  </option>
                ))}
              </select>
            </label>
          ))}
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Playback
            panel={panel}
            paused={paused}
            seek={seek}
            progress={() => stage.current?.progress}
          />
          <button
            type="button"
            style={{ padding: 6 }}
            onClick={() => {
              stage.current?.advance("skip");
            }}
          >
            スキップ
          </button>
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          bottom: "4%",
          width: "100%",
          textAlign: "center",
          pointerEvents: "none",
        }}
      >
        {!strip && phase.kind === "pack" && "袋をなぞって切る"}
        {phase.kind === "error" && "画像を読み込めません。スキップできます"}
        {narrow && "もう一度切るか、"}
        {(phase.kind === "sealed" ||
          phase.kind === "shown" ||
          phase.kind === "reveal" ||
          narrow ||
          canOpen ||
          ready) && (
          <button
            type="button"
            style={{
              background: "#f4efff",
              color: "#201a36",
              borderRadius: 24,
              padding: "10px 24px",
              pointerEvents: "auto",
            }}
            onClick={() => {
              if (paused === undefined) engine.current?.unlockFromGesture();
              stage.current?.advance(canOpen ? "open" : "next");
            }}
          >
            {buttonLabel()}
          </button>
        )}
      </div>
    </div>
  );
}

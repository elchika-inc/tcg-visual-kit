import type { Meta, StoryObj } from "@storybook/react-vite";
import { type PointerEvent, useLayoutEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "../../shared/presentation/use-prefers-reduced-motion";
import { boundaries, type DepthMap, maps } from "../domain/layer-maker";
import { layers } from "../domain/parallax-art";
import { readCardImage } from "../infrastructure/card-image";
import { createStage } from "../infrastructure/card-stage";
import { makeLayers, sunset } from "../infrastructure/layer-canvas";
import { createParallaxCard } from "../infrastructure/parallax-card";
import "./layer-maker.css";

const views = { card: "奥行きのカード", map: "地図", back: "奥", middle: "中", front: "手前" };
const frames = { none: "なし", dusk: "夕暮れ", aurora: "極光" };
const blurs = { off: "なし", soft: "弱", wide: "強" };
const widths = { off: 0, soft: 0.06, wide: 0.18 };

function Choices<T extends string>({
  title,
  items,
  value,
  change,
  disabled,
}: {
  title: string;
  items: Partial<Record<T, string>>;
  value: T;
  disabled?: boolean;
  change: (next: T) => void;
}) {
  return (
    <fieldset disabled={disabled}>
      <legend>{title}</legend>
      {(Object.keys(items) as T[]).map((key) => (
        <label key={key}>
          <input
            type="radio"
            name={title}
            value={key}
            checked={value === key}
            onChange={() => change(key)}
          />
          <span>{items[key]}</span>
        </label>
      ))}
    </fieldset>
  );
}

type Args = { noFoil: boolean; noParallax: boolean; markOutside: boolean; noMargin: boolean };
type Sheets = Awaited<ReturnType<typeof makeLayers>>;

function usePicture(title: string, accept: (canvas: HTMLCanvasElement) => void) {
  const pending = useRef<AbortController | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  useLayoutEffect(() => () => pending.current?.abort(), []);
  async function read(file: File) {
    pending.current?.abort();
    const task = new AbortController();
    pending.current = task;
    setLoading(true);
    setMessage("読み込み中…");
    try {
      const result = await readCardImage(file, task.signal);
      if (task.signal.aborted) return;
      if (!result.canvas) {
        setMessage(`読み込めませんでした（${result.reason}）`);
        return;
      }
      accept(result.canvas);
      setMessage(file.name);
    } catch {
      if (!task.signal.aborted) setMessage("読み込めませんでした");
    } finally {
      if (!task.signal.aborted) setLoading(false);
    }
  }
  const input = (
    <div className="layer-file">
      <label>
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void read(file);
          }}
        />
        <span>{title}</span>
      </label>
      <output>{message}</output>
    </div>
  );
  return { input, loading };
}

const brushes = { near: "手前に塗る", far: "奥に塗る", erase: "消す" };
const sizes = { small: "細", medium: "中", large: "太" };
const diameters = { small: 24, medium: 72, large: 144 };

function Brush({
  image,
  base,
  commit,
}: {
  image: HTMLCanvasElement;
  base?: HTMLCanvasElement;
  commit: (canvas: HTMLCanvasElement) => void;
}) {
  const [brush, setBrush] = useState<keyof typeof brushes>("near");
  const [size, setSize] = useState<keyof typeof sizes>("medium");
  const paper = useRef<HTMLCanvasElement>(null);
  const map = useRef<HTMLCanvasElement>(null);
  const paint = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ id: number; x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    paper.current?.getContext("2d")?.drawImage(image, 0, 0, 735, 1024);
  }, [image]);
  useLayoutEffect(() => {
    if (base) map.current?.getContext("2d")?.drawImage(base, 0, 0, 735, 1024);
  }, [base]);

  function prepareBrush(ctx: CanvasRenderingContext2D) {
    ctx.globalCompositeOperation = brush === "erase" ? "destination-out" : "source-over";
    ctx.strokeStyle = brush === "near" ? "white" : "black";
    ctx.lineCap = "round";
    ctx.lineWidth = diameters[size];
  }
  function draw(e: PointerEvent<HTMLCanvasElement>) {
    const canvas = e.currentTarget;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const prev = last.current;
    if (e.type === "pointerdown") {
      if (prev || e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
    } else if (prev?.id !== e.pointerId) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) * canvas.width) / rect.width;
    const y = ((e.clientY - rect.top) * canvas.height) / rect.height;
    prepareBrush(ctx);
    ctx.beginPath();
    if (prev) {
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(x, y);
      ctx.stroke();
    } else {
      ctx.fillStyle = ctx.strokeStyle;
      ctx.arc(x, y, ctx.lineWidth / 2, 0, 2 * Math.PI);
      ctx.fill();
    }
    last.current = { id: e.pointerId, x, y };
  }
  function finish(e: PointerEvent<HTMLCanvasElement>) {
    if (last.current?.id !== e.pointerId) return;
    if (e.type === "pointerup") draw(e);
    last.current = null;
    commit(e.currentTarget);
  }
  function clear() {
    const canvas = paint.current;
    if (!canvas) return;
    canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
    commit(canvas);
  }
  return (
    <div data-brush={brush} data-size={size}>
      <Choices title="筆" items={brushes} value={brush} change={setBrush} />
      <Choices title="太さ" items={sizes} value={size} change={setSize} />
      <p>白いほど手前です。下の地図をなぞって塗ります。</p>
      <div className="layer-editor">
        <canvas ref={paper} width="735" height="1024" />
        <div>
          <canvas ref={map} width="735" height="1024" />
          <canvas
            ref={paint}
            width="735"
            height="1024"
            aria-label="筆で塗る地図"
            onPointerDown={draw}
            onPointerMove={draw}
            onPointerUp={finish}
            onPointerCancel={finish}
            onLostPointerCapture={finish}
          />
        </div>
      </div>
      <button type="button" onClick={clear}>
        塗りを全部消す
      </button>
    </div>
  );
}

const downloads = { back: "奥", middle: "中", front: "手前", map: "地図" };

function save(sheet: HTMLCanvasElement, name: string) {
  const link = document.createElement("a");
  link.href = sheet.toDataURL("image/png");
  link.download = `layer-${name}.png`;
  link.click();
}

function LayerMaker({ noFoil, noParallax, markOutside, noMargin }: Args) {
  const [image, setImage] = useState(sunset);
  const [map, setMap] = useState<DepthMap | "file">("bottom");
  const [custom, setCustom] = useState<HTMLCanvasElement>();
  const picture = usePicture("絵を選ぶ", setImage);
  const depth = usePicture("地図を選ぶ", (canvas) => {
    setCustom(canvas);
    setMap("file");
  });
  const source = map === "file" ? custom : map;
  const [view, setView] = useState<keyof typeof views>("card");
  const [frame, setFrame] = useState<keyof typeof frames>("none");
  const [blur, setBlur] = useState<keyof typeof blurs>("soft");
  const [{ back, front }, setEdges] = useState({ back: 0.35, front: 0.68 });
  const [sheets, setSheets] = useState<Sheets>();
  const [busy, setBusy] = useState(true);
  const [paint, setPaint] = useState(() => document.createElement("canvas"));
  function commit(canvas: HTMLCanvasElement) {
    const copy = canvas.cloneNode() as HTMLCanvasElement;
    copy.getContext("2d")?.drawImage(canvas, 0, 0);
    setPaint(copy);
  }
  const host = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();
  useLayoutEffect(() => {
    if (!source) return;
    const task = new AbortController();
    setBusy(true);
    makeLayers(image, source, back, front, widths[blur], task.signal, paint).then((result) => {
      if (result && !task.signal.aborted) {
        setSheets(result);
        setBusy(false);
      }
    });
    return () => task.abort();
  }, [image, source, back, front, blur, paint]);

  useLayoutEffect(() => {
    const node = host.current;
    if (!node || !sheets) return;
    if (view !== "card") {
      const sheet = sheets[view];
      node.append(sheet);
      node.dataset.ready = "true";
      node.dataset.settled = "true";
      return () => {
        sheet.remove();
        delete node.dataset.ready;
        delete node.dataset.settled;
      };
    }
    const palette = frame === "none" ? "dusk" : frame;
    const border =
      frame === "none"
        ? document.createElement("canvas")
        : (layers(palette)[3] ?? document.createElement("canvas"));
    const card = createParallaxCard({
      palette,
      artwork: [sheets.back, sheets.middle, sheets.front, border],
      noFoil,
      noParallax,
      markOutside,
      noMargin,
      solo: 0,
    });
    return createStage(node, card, reduced);
  }, [sheets, view, frame, reduced, noFoil, noParallax, markOutside, noMargin]);

  return (
    <main
      className="layer-maker"
      data-map={map}
      data-view={view}
      data-frame={frame}
      data-blur={blur}
      aria-busy={busy || picture.loading || depth.loading}
    >
      <section>
        <h1>奥行きの層を作る</h1>
        {picture.input}
        <Choices
          title="奥行きの地図"
          items={custom ? { ...maps, file: "読み込んだ絵" } : maps}
          value={map}
          change={setMap}
          disabled={depth.loading}
        />
        {depth.input}
        <Brush image={image} base={sheets?.base} commit={commit} />
        <fieldset>
          <legend>境目</legend>
          <label>
            奥と中
            <input
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={back}
              onChange={(e) => setEdges(boundaries(e.target.valueAsNumber, front))}
            />
            {back.toFixed(2)}
          </label>
          <label>
            中と手前
            <input
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={front}
              onChange={(e) => setEdges(boundaries(back, Math.max(back, e.target.valueAsNumber)))}
            />
            {front.toFixed(2)}
          </label>
        </fieldset>
        <Choices title="ぼかし" items={blurs} value={blur} change={setBlur} />
        <Choices title="見る物" items={views} value={view} change={setView} />
        <Choices title="枠" items={frames} value={frame} change={setFrame} />
        <fieldset disabled={busy || picture.loading || depth.loading}>
          <legend>層を保存</legend>
          {(Object.keys(downloads) as (keyof typeof downloads)[]).map((key) => (
            <button key={key} type="button" onClick={() => sheets && save(sheets[key], key)}>
              {downloads[key]}
            </button>
          ))}
        </fieldset>
      </section>
      <div className="layer-preview" role="img" aria-label={views[view]} ref={host} />
    </main>
  );
}

export default {
  title: "カード/層を作る",
  id: "cardeffects-layermaker",
  parameters: { layout: "fullscreen" },
  args: { noFoil: false, noParallax: false, markOutside: false, noMargin: false },
  argTypes: {
    noFoil: { name: "箔を切る" },
    noParallax: { name: "視差を切る" },
    markOutside: { name: "絵の外を塗る" },
    noMargin: { name: "余白を 0 にする" },
  },
} satisfies Meta<Args>;

export const Card: StoryObj<Args> = {
  name: "夕凪の灯台",
  render: (args) => <LayerMaker {...args} />,
};

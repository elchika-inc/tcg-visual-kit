import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Choices } from "../choices";
import {
  type Card,
  type Draw,
  draw,
  initialBoxes,
  type Kind,
  packs,
  record,
  resetBox,
  tiles,
} from "./box";
import { controller, type Options } from "./controller";
import type { State, Tier } from "./motion";
import { numberLabel, Panels, Picker } from "./panels";

import { colors, labels } from "./visuals";
import "./style.css";

const hints = {
  pack: "パックの端から、好きな向きになぞって切る",
  opening: "開封中",
  pull: "切り口からカードを引き出す",
  cards: "タップかスワイプで次のカード",
  throw: "次のカードへ",
  last: "最後の 1 枚",
  charge: "最後の 1 枚",
  shown: "タップで一覧へ",
  result: "カードをタップすると拡大",
  focus: "ドラッグで回転",
};
export type Controls = Draw & Pick<Options, "sound" | "reduced">;
export function BoxStage({
  opt,
  set,
  target,
}: {
  opt: Controls;
  set: (next: Controls) => void;
  target?: HTMLElement;
}) {
  const [boxes, setBoxes] = useState(initialBoxes);
  const [kind, select] = useState<Kind>("天の稜線");
  const [choosing, pick] = useState(true);
  const box = boxes[kind];
  const [recorded, setRecorded] = useState(false);
  // 記録後の検査も同じパックを再生し、段の指定だけを反映できるようにする。
  const pack = draw(opt, box.log.length / 6 - Number(recorded));
  const options: Options = {
    ...opt,
    kind,
    cards: pack,
    level: pack[5]?.tier ?? 0,
    middle: pack[2]?.tier === 2,
  };
  const live = useRef(options);
  const [s, report] = useState<State | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const api = useRef<ReturnType<typeof controller> | null>(null);

  useEffect(() => {
    Object.assign(live.current, options);
    if (!opt.sound) api.current?.stop();
  });
  useEffect(() => {
    if (!canvas.current) return;
    const app = controller(canvas.current, live.current, report, (name, cards) => {
      setRecorded(true);
      setBoxes((prev) => ({ ...prev, [name]: record(prev[name], cards) }));
    });
    api.current = app;
    return () => app.dispose();
  }, []);
  useEffect(() => api.current?.pause(choosing), [choosing]);
  const phase = choosing ? undefined : s?.phase,
    index = s?.index ?? 0,
    left = choosing || recorded ? box.left : (s?.left ?? box.left);
  const card = pack[index];
  function choose(name: Kind) {
    select(name);
    pick(false);
    setRecorded(false);
    api.current?.reset(boxes[name].left);
  }
  function reset() {
    setBoxes(resetBox(boxes, kind));
    setRecorded(false);
    pick(true);
    api.current?.reset(24);
  }
  const cards = phase === "cards" || phase === "throw";
  const final = phase === "last" || phase === "charge" || phase === "shown";
  function sound() {
    const sound = !opt.sound;
    live.current.sound = sound;
    set({ ...opt, sound });
    if (sound) api.current?.unlock();
  }
  function inspection() {
    return (
      <>
        <label>
          種{" "}
          <input
            type="number"
            step="1"
            value={opt.seed}
            onChange={(e) => set({ ...opt, seed: Number(e.target.value) })}
          />
        </label>
        <button
          type="button"
          onClick={() => {
            // 記録前の箱には、開封中の1パックもまだ含まれる。
            const pending = phase && phase !== "pack" && !recorded;
            setBoxes({ ...boxes, [kind]: { ...box, left: pending ? 2 : 1 } });
            api.current?.oneLeft();
          }}
        >
          箱を残り 1 にする
        </button>
        {target ? (
          <Choices
            label="最後のカードの段"
            value={opt.level}
            choices={[
              ["抽選", "抽選"],
              ...labels.map((l, i): [Tier, string] => [i as Tier, `${i} · ${l}`]),
            ]}
            change={(level) => set({ ...opt, level })}
          />
        ) : (
          <label>
            最後のカードの段
            <select
              value={opt.level}
              onChange={(e) =>
                set({
                  ...opt,
                  level: e.target.value === "抽選" ? "抽選" : (Number(e.target.value) as Tier),
                })
              }
            >
              <option>抽選</option>
              {labels.map((l, i) => (
                <option key={l} value={i}>
                  {i} · {l}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className={target ? "shine-toggle" : undefined}>
          <input
            type="checkbox"
            checked={opt.middle}
            onChange={(e) => set({ ...opt, middle: e.target.checked })}
          />
          途中にもレア
          {!target && (
            <>
              （あり）<small>検査用。最後より良いカードが途中に出ることがある</small>
            </>
          )}
        </label>
        {!target && (
          <label>
            <input
              type="checkbox"
              checked={opt.reduced}
              onChange={(e) => set({ ...opt, reduced: e.target.checked })}
            />
            動きを減らす
          </label>
        )}
        <button type="button" disabled={choosing} onClick={() => api.current?.jump("cards")}>
          1 枚ずつ へ飛ぶ
        </button>
        <button type="button" disabled={choosing} onClick={() => api.current?.jump("last")}>
          最後の 1 枚 へ飛ぶ
        </button>
        <button type="button" disabled={choosing} onClick={() => api.current?.jump("result")}>
          一覧 へ飛ぶ
        </button>
        <label className={target ? "shine-range" : undefined}>
          溜め〜当たり
          <input
            type="range"
            disabled={choosing}
            min={0}
            max={1}
            step={0.001}
            defaultValue={0}
            onChange={(e) => api.current?.seek(Number(e.target.value))}
          />
        </label>
      </>
    );
  }
  const audio = (
    <button type="button" aria-pressed={opt.sound} onClick={sound}>
      音 {opt.sound ? "入" : "切"}
    </button>
  );
  return (
    <main className="box-flow">
      <header>
        <div>
          BOX 残り <b>{left}</b> / 24 パック
          <progress max={24} value={left} />
        </div>
        <Panels kind={kind} box={box} reset={reset} />
        {target ? (
          createPortal(
            <>
              {inspection()}
              {audio}
            </>,
            target,
          )
        ) : (
          <>
            <details>
              <summary>検査</summary>
              <section>{inspection()}</section>
            </details>
            {audio}
          </>
        )}
      </header>
      <canvas
        ref={canvas}
        aria-label={`${kind}のパックとカード`}
        aria-hidden={choosing}
        style={{
          visibility: choosing ? "hidden" : "visible",
          filter: `hue-rotate(${packs[kind]}deg)`,
        }}
        data-kind={kind}
        data-selecting={choosing}
        data-cards={JSON.stringify(pack)}
        data-total={box.log.length}
        data-types={tiles(box.log, "レア順").length}
      />
      {choosing && <Picker choose={choose} />}
      <footer hidden={choosing}>
        <Caption
          phase={phase}
          card={card}
          kind={kind}
          left={left}
          index={index}
          dots={cards || final}
        />
        <Actions
          left={left}
          again={() => choose(kind)}
          select={() => pick(true)}
          phase={phase}
          cards={cards}
          final={final}
          api={api}
        />
        {phase === "result" && (
          <aside>
            {["一", "二", "三", "四", "五", "六"].map((n, i) => (
              <button type="button" key={n} onClick={() => api.current?.focus(i)}>
                {n}枚目を拡大
              </button>
            ))}
          </aside>
        )}
      </footer>
    </main>
  );
}
function Actions({
  left,
  again,
  select,
  phase,
  cards,
  final,
  api,
}: {
  left: number;
  again: () => void;
  select: () => void;
  phase: State["phase"] | undefined;
  cards: boolean;
  final: boolean;
  api: { current: ReturnType<typeof controller> | null };
}) {
  return (
    <nav>
      {phase === "result" && (
        <>
          <button type="button" onClick={select}>
            パックを選ぶ
          </button>
          <button
            type="button"
            aria-disabled={!left}
            onClick={() => {
              if (left) again();
            }}
          >
            もう 1 パック
          </button>
        </>
      )}
      {phase === "focus" && (
        <button type="button" onClick={() => api.current?.close()}>
          閉じる
        </button>
      )}
      {(cards || final) && (
        <button type="button" onClick={() => api.current?.all()}>
          {final ? "一覧へ" : "まとめて見る"}
        </button>
      )}
      {(phase === "pack" || phase === "opening" || phase === "pull" || cards) && (
        <button
          type="button"
          aria-disabled={!((phase === "pack" && left) || phase === "cards")}
          onClick={() => {
            if (phase === "pack" && left) api.current?.open();
            if (phase === "cards") api.current?.next();
          }}
        >
          {cards ? "次のカード" : "開封する"}
        </button>
      )}
      {phase === "pack" && !left && (
        <button type="button" onClick={select}>
          パックを選ぶ
        </button>
      )}
    </nav>
  );
}

function Caption({
  phase,
  card,
  kind,
  left,
  index,
  dots,
}: {
  phase?: State["phase"];
  card?: Card;
  kind: Kind;
  left: number;
  index: number;
  dots: boolean;
}) {
  return (
    <div aria-live="polite">
      {phase === "pack" && <strong>{kind}</strong>}
      {card && (phase === "cards" || phase === "shown" || phase === "focus") && (
        <strong>
          <b style={{ color: colors[card.tier] }}>{labels[card.tier]}</b>　{kind}{" "}
          {numberLabel(card.number)}
        </strong>
      )}
      <p>
        {!left && (phase === "result" || phase === "pack")
          ? "箱が空。記録から「箱を最初に戻す」"
          : phase
            ? hints[phase]
            : "読み込み中"}
      </p>
      {dots && (
        <div className="dots">
          {["一", "二", "三", "四", "五", "六"].map((n, i) => (
            <i key={n} aria-current={index === i} />
          ))}
        </div>
      )}
    </div>
  );
}

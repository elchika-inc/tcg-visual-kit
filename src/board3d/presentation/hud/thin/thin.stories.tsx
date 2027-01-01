import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  ChevronDown,
  ChevronUp,
  Diamond,
  Pause,
  Pin,
  Play,
  Settings2,
  Shield,
  Shuffle,
  Swords,
  X,
} from "lucide-react";
import { type Dispatch, useEffect, useReducer, useRef, useState } from "react";
import { cardName } from "../../../../shared/domain/card-face";
import {
  type Action,
  available,
  canConfirm,
  flows,
  initial,
  lifeRatio,
  type Part,
  parts,
  phases,
  type State,
  segments,
  slots,
  update,
} from "../../../application/hud/thin/model";
import { Board3d } from "../../board3d";
import { imageUrl } from "../../board3d.stories";
import "./thin.css";

type Props = { s: State; send: Dispatch<Action> };
const art = (n: number) => imageUrl((["sr", "r", "ur", "n", "sr"] as const)[n - 1] ?? "ur");
function visible(s: State, p: Part) {
  return flows.some((f) => f === p) ? s.flow === p : !s.hidden.includes(p);
}
function Settings({ s, send }: Props) {
  const settings = useRef<HTMLDetailsElement>(null);
  return (
    <header>
      <strong>細線</strong>
      <button type="button" onClick={() => send("damage")}>
        ライフを減らす
      </button>
      <button
        type="button"
        onClick={() => {
          send("reset");
          settings.current?.removeAttribute("open");
        }}
      >
        最初に戻す
      </button>
      <details ref={settings}>
        <summary>
          <Settings2 size={14} /> 表示
        </summary>
        <div className="plate">
          {parts.map((p) => (
            <label key={p}>
              <input type="checkbox" checked={visible(s, p)} onChange={() => send({ toggle: p })} />
              {p}
            </label>
          ))}
        </div>
      </details>
    </header>
  );
}
function Life({ life, own = false }: { life: number; own?: boolean }) {
  const [value, setValue] = useState(life);
  const last = useRef(life);
  useEffect(() => {
    const start = performance.now();
    const from = last.current;
    let frame: number;
    function animate(now: number) {
      const progress = Math.max(0, Math.min(1, (now - start) / 300));
      last.current = Math.round(from + (life - from) * progress);
      setValue(last.current);
      if (progress < 1) frame = requestAnimationFrame(animate);
    }
    if (life >= from || matchMedia("(prefers-reduced-motion: reduce)").matches)
      animate(start + 300);
    else frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [life]);
  return (
    <div className="life plate">
      {own ? <strong>あ</strong> : <img src={art(2)} alt="" />}
      <div>
        <b>{own ? "あなた" : "相手"}</b>
        <div className="digits">
          {[1000, 100, 10, 1].map((place) => (
            <span key={place}>
              <span key={Math.floor(value / place)}>
                {place > value && place > 1 ? "" : Math.floor(value / place) % 10}
              </span>
            </span>
          ))}
          <small>LP</small>
        </div>
        <div className="meter">
          <div style={{ width: `${lifeRatio(life) * 100}%` }} />
        </div>
      </div>
    </div>
  );
}
function ClockFace({ s, send }: Props) {
  const name = phases[s.phase];
  return (
    <>
      {visible(s, "ターン") && (
        <div className="phase plate">
          ターン {s.turn} <strong>{name}</strong>
          <div>
            {segments(s.phase).map((on, i) => (
              <i
                key={phases[i]}
                data-on={on}
                aria-current={i === s.phase ? "step" : undefined}
                title={phases[i]}
              />
            ))}
          </div>
        </div>
      )}
      {visible(s, "中央") && (
        <div className="dials" inert={s.flow === "選択"}>
          <div className="dial">
            ターン {s.turn}
            <strong>{name}</strong>
            {phases.map((p, i) => (
              <i
                key={p}
                data-on={i <= s.phase}
                aria-current={s.phase === i ? "step" : undefined}
                style={{ transform: `rotate(${i * 26 - 65}deg) translateY(-42px)` }}
              />
            ))}
          </div>
          <button type="button" aria-pressed={s.manual} onClick={() => send("manual")}>
            チェーン<strong>{s.manual ? "手動" : "オート"}</strong>
          </button>
        </div>
      )}
    </>
  );
}
function Info({ n }: { n: number }) {
  return (
    <div className="info">
      <img src={art(n)} alt={cardName} />
      <div>
        <strong>{cardName}</strong>
        <p>
          <Swords />
          攻撃 <b>1800</b>
        </p>
        <p>
          <Shield />
          守備 <b>1800</b>
        </p>
        <p>
          <Diamond />
          レベル <b>4</b>
        </p>
      </div>
      <b>光属性　／　効果カード</b>
      <span>このカードを場に出したとき、山からカードを１枚選び、手札に加える。</span>
    </div>
  );
}
function Rail({ s, send }: Props) {
  const Fold = s.fold ? ChevronDown : ChevronUp;
  return (
    <aside>
      {visible(s, "詳細") && (
        <section className="plate detail">
          <div className="band">
            <strong>{cardName}</strong>
            <button
              type="button"
              aria-label="留める"
              aria-pressed={s.pinned}
              onClick={() => send("pinned")}
            >
              <Pin />
            </button>
            <button
              type="button"
              aria-label="詳細をたたむ"
              aria-expanded={!s.fold}
              onClick={() => send("fold")}
            >
              <Fold />
            </button>
            <button type="button" aria-label="閉じる" onClick={() => send({ toggle: "詳細" })}>
              <X />
            </button>
          </div>
          {!s.fold && (
            <>
              <small>てんのりょうせん</small>
              <Info n={3} />
            </>
          )}
        </section>
      )}
      {visible(s, "記録") && (
        <section className="plate history">
          <div className="band">
            {["記録", "ガイド"].map((t, i) => (
              <button
                type="button"
                key={t}
                aria-pressed={s.guide === Boolean(i)}
                onClick={() => {
                  if (Boolean(i) !== s.guide) send("guide");
                }}
              >
                {t}
              </button>
            ))}
          </div>
          <div>
            {s.guide
              ? "番号キーで選択。E で段を進め、P で一時停止。"
              : s.log.length
                ? s.log.map((e) => (
                    <p key={e.id} data-chain={e.chain} data-cancelled={e.cancelled}>
                      {e.text}
                    </p>
                  ))
                : "まだ何も起きていません。"}
          </div>
        </section>
      )}
      {visible(s, "再生") && (
        <div className="replay">
          <button
            type="button"
            aria-label="一時停止"
            aria-pressed={s.paused}
            onClick={() => send("paused")}
          >
            {s.paused ? <Play /> : <Pause />}
            <kbd>P</kbd>
          </button>
          {[1, 2, 4].map((speed) => (
            <button
              type="button"
              key={speed}
              aria-pressed={speed === s.speed}
              onClick={() => send({ speed })}
            >
              {speed}×
            </button>
          ))}
        </div>
      )}
      {visible(s, "終了") && (
        <button type="button" className="end" onClick={() => send("next")}>
          ターンエンド <kbd>E</kbd>
        </button>
      )}
    </aside>
  );
}
function Field({ s, send }: Props) {
  return (
    <>
      <div className="slots">
        {slots.map((n) => {
          const order = s.chain.length - s.chain.indexOf(n);
          return (
            <div key={n}>
              {s.occupied.includes(n) ? (
                <>
                  <img src={art(3)} alt={cardName} />
                  {visible(s, "番号") && s.chain.includes(n) && <b className="badge">{order}</b>}
                  {visible(s, "数値") && (
                    <div className="stats">
                      <small>◆4</small>1800 <span>/ 1800</span>
                    </div>
                  )}
                </>
              ) : (
                s.flow === "置き場" && (
                  <button
                    type="button"
                    disabled={!available(s, n)}
                    onClick={() => send({ number: n })}
                  >
                    ＋<kbd>{n}</kbd>
                  </button>
                )
              )}
            </div>
          );
        })}
      </div>
      {visible(s, "山") && (
        <div className="decks">
          {[15, 35].map((count) => (
            <div key={count}>
              <b>{count}</b>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
function Picker({ s, send }: Props) {
  const [peek, setPeek] = useState(false);
  return (
    <section className="picker plate" data-peek={peek}>
      <div className="band">
        <strong>手札に加えるカードを選ぶ — 1 枚</strong>
        <button
          type="button"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            setPeek(true);
          }}
          onLostPointerCapture={() => setPeek(false)}
          onBlur={() => setPeek(false)}
          onKeyDown={(e) => {
            if ([" ", "Enter"].includes(e.key)) setPeek(true);
          }}
          onKeyUp={() => setPeek(false)}
        >
          盤面を確認
        </button>
        <button type="button" disabled={!canConfirm(s)} onClick={() => send("confirm")}>
          決定
        </button>
      </div>
      <div className="grid">
        {slots.map((n) => (
          <button
            type="button"
            key={n}
            aria-pressed={s.selected === n}
            onClick={() => send({ number: n })}
          >
            <kbd>{n}</kbd>
            <img src={art(n)} alt="" />
            {cardName}
            <small>山札</small>
          </button>
        ))}
      </div>
      {s.selected ? <Info n={s.selected} /> : <p>カードを１枚選んでください。</p>}
    </section>
  );
}
function Prompt({ s, send }: Props) {
  if (!s.flow) return null;
  if (s.flow === "選択") return <Picker s={s} send={send} />;
  if (s.flow === "置き場")
    return (
      <div className="hint plate">
        “{cardName}”を置く場所を選ぶ<small>空いている枠をクリック</small>
      </div>
    );
  const menu = s.flow === "操作";
  const Fold = s.mini ? ChevronDown : ChevronUp;
  return (
    <section className="prompt plate" key={s.flow}>
      <div className="band">
        {menu ? cardName : "通常召喚に成功"}
        {menu && (
          <button
            type="button"
            aria-label="操作をたたむ"
            aria-expanded={!s.mini}
            onClick={() => send("mini")}
          >
            <Fold />
          </button>
        )}
      </div>
      {!menu && <p>“{cardName}”の効果を使いますか？</p>}
      {(!menu || !s.mini) &&
        (menu ? ["通常召喚", "裏側でセット"] : ["はい", "いいえ"]).map((label, i) => (
          <button type="button" key={label} onClick={() => send({ number: i + 1 })}>
            {label}
            <kbd>{i + 1}</kbd>
          </button>
        ))}
    </section>
  );
}
function shortcut(e: KeyboardEvent, s: State, send: Dispatch<Action>) {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  if (
    e.target instanceof HTMLElement &&
    e.target.closest("input,textarea,select,[contenteditable]")
  )
    return;
  const k = e.key.toLowerCase();
  if (k === "e" && visible(s, "終了")) send("next");
  if (k === "p" && visible(s, "再生")) send("paused");
  if (/^[1-5]$/.test(k)) send({ number: Number(k) });
}
function Hud() {
  const [s, send] = useReducer(update, initial);
  useEffect(() => {
    const key = (e: KeyboardEvent) => shortcut(e, s, send);
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [s]);
  useEffect(() => {
    if (!s.noticeId) return;
    const id = setTimeout(() => send("clear"), 2000);
    return () => clearTimeout(id);
  }, [s.noticeId]);
  return (
    <div className="thin">
      <Settings s={s} send={send} />
      <div className="layout" data-placing={s.flow === "置き場"}>
        <main>
          <div className="thin-table" inert>
            <Board3d cards={false} shadows foil={false} imageUrl={imageUrl} />
          </div>
          <ClockFace s={s} send={send} />
          <div className="enemy">
            {visible(s, "ライフ") && (
              <>
                <Life life={s.life} />
                <small>思考中</small>
              </>
            )}
            {visible(s, "チェーン") && (
              <div className="plate chain">
                CHAIN
                {s.chain.map((n, i) => (
                  <p key={n}>
                    <b className="badge">{s.chain.length - i}</b>
                    {cardName}
                  </p>
                ))}
              </div>
            )}
          </div>
          {parts.some((p) => visible(s, p)) && <Field s={s} send={send} />}
          <div className="self" inert={s.flow === "選択"}>
            {visible(s, "ライフ") && <Life life={8000} own />}
            {visible(s, "シャッフル") && (
              <button type="button" onClick={() => send("shuffle")}>
                <Shuffle /> シャッフル
              </button>
            )}
          </div>
          {visible(s, "知らせ") && s.notice && (
            <div key={s.notice} className="notice plate">
              {s.notice}
            </div>
          )}
          <Prompt s={s} send={send} />
        </main>
        <Rail s={s} send={send} />
      </div>
    </div>
  );
}
export default {
  title: "盤面/HUD/細線",
  id: "board3d-hud-細線",
  parameters: { layout: "fullscreen" },
} satisfies Meta;
export const Sample: StoryObj = { name: "盤面", render: () => <Hud /> };

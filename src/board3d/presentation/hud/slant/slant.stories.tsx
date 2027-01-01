import type { Meta, StoryObj } from "@storybook/react-vite";
import { ArrowUpDown, Info, Layers, Menu, Volume2, VolumeX, X } from "lucide-react";
import { type Dispatch, useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import { cardFront, cardName } from "../../../../shared/domain/card-face";
import {
  type Action,
  cost,
  initial,
  playable,
  type State,
  update,
} from "../../../application/hud/slant/state";
import type { BoardOptions } from "../../../infrastructure/board-stage";
import { Board3d } from "../../board3d";
import "./slant.css";

const imageUrl: BoardOptions["imageUrl"] = (r) => cardFront(r);
const variants = ["r", "n", "ur", "sr"] as const;
function art(id: number) {
  return imageUrl(variants[id % 4] ?? "n");
}
type Panel = { s: State; send: Dispatch<Action> };
const toggles = {
  名前とライフ: true,
  エネルギー: true,
  山と捨て札: true,
  枚数: true,
  ターン: true,
  選択の幕: true,
  手札: true,
  詳細: true,
  記録: true,
  メニューと音: true,
  整理: true,
};
type Options = typeof toggles;
function Life({ life }: { life: number }) {
  const [value, set] = useState(life);
  const last = useRef(life);
  useEffect(() => {
    const from = last.current;
    last.current = life;
    if (from <= life || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      set(life);
      return;
    }
    const timers = Array.from({ length: from - life }, (_, i) =>
      setTimeout(() => set(from - i - 1), (300 * (i + 1)) / (from - life)),
    );
    return () => timers.forEach(clearTimeout);
  }, [life]);
  return (
    <div className="sl-life sl-plate" key={life} data-hit={life < 20}>
      相手 <strong>{value}</strong>
    </div>
  );
}
function Choice({ send }: Pick<Panel, "send">) {
  return (
    <section className="sl-choice">
      <h1>
        コイントスに勝ちました。
        <br />
        どちらが先攻？
      </h1>
      <div>
        {(["先攻", "後攻"] as const).map((option) => (
          <div key={option}>
            <button type="button" onClick={() => send(option)}>
              {option}
            </button>
            <p>
              {option === "先攻"
                ? "先に行動し 1 枚引く"
                : "手札を交換でき、最初のターンに 2 枚引く"}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
function Details({ id, s, send }: Panel & { id: number }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    if (s.expanded) dialog.current?.showModal();
  }, [s.expanded]);
  const c = cost(id);
  const detail = (
    <section className="sl-detail" data-expanded={s.expanded}>
      <div className="sl-art">
        <img src={art(id)} alt={cardName} />
      </div>
      <div className="sl-copy">
        <small>
          <span className="sl-plate">手札</span>キャラクター
        </small>
        <h2>{cardName}</h2>
        <p>{["風", "水", "光", "星"][id % 4]} / 山の里 / 見習い</p>
        <dl>
          {Object.entries({ コスト: c, 攻撃: 2 + c, 防御: 6 - c }).map(([key, val]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>{val}</dd>
            </div>
          ))}
        </dl>
        <div className="sl-status">
          今できる：
          {s.phase === "self" && s.hand.length
            ? playable(id, s.energy)
              ? "召喚 · セット"
              : "セット"
            : "なし"}
        </div>
        <b>「尾根を渡る風」</b> 山の仲間の攻撃を 1 増やす。
        {s.expanded && (
          <button type="button" onClick={() => send("詳細")}>
            詳細を閉じる
          </button>
        )}
      </div>
    </section>
  );
  return s.expanded ? (
    <dialog className="sl-modal" ref={dialog} onCancel={() => send("詳細")}>
      {detail}
    </dialog>
  ) : (
    detail
  );
}
function Logs({ s }: { s: State }) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (ref.current && s.logs.length) ref.current.scrollTop = ref.current.scrollHeight;
  }, [s.logs]);
  return (
    <section className="sl-log" ref={ref}>
      <h2>対戦ログ</h2>
      {s.logs.map((g) => (
        <section key={g.turn}>
          <h3>ターン {g.turn} · あなた</h3>
          {g.entries.map((e) => (
            <p key={e.id ?? e.text} data-other={e.other} data-note={e.note}>
              {e.text}
            </p>
          ))}
        </section>
      ))}
    </section>
  );
}
function Hand({ s, send, details }: Panel & { details: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const positions = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const old = positions.current;
    positions.current = new Map();
    for (const el of ref.current?.querySelectorAll("button") ?? []) {
      const key = el.value;
      const x = el.offsetLeft;
      positions.current.set(key, x);
      const dx = (old.get(key) ?? x) - x;
      if (
        dx &&
        s.hand.length === old.size &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches
      )
        el.animate([{ translate: `${dx}px` }, { translate: "0px" }], 250);
    }
  }, [s.hand]);
  return (
    <div className="sl-hand">
      {s.selected !== null && (
        <div className="sl-actions sl-plate">
          いまは、{playable(s.selected, s.energy) ? "召喚かセット" : "セット"}ができる。
          <div>
            <button
              type="button"
              className="sl-plate"
              disabled={!playable(s.selected, s.energy)}
              onClick={() => send("召喚")}
            >
              召喚
            </button>
            <button type="button" className="sl-plate" onClick={() => send("セット")}>
              セット
            </button>
            {details && (
              <button type="button" aria-label="詳細" onClick={() => send("詳細")}>
                <Info />
              </button>
            )}
            <button type="button" aria-label="閉じる" onClick={() => send("閉じる")}>
              <X />
            </button>
          </div>
        </div>
      )}
      <div ref={ref} className="sl-cards">
        {s.hand.map((id) => (
          <button
            key={id}
            type="button"
            value={id}
            disabled={s.phase !== "self"}
            data-ready={playable(id, s.energy)}
            aria-pressed={s.selected === id}
            onClick={() => send(id)}
          >
            <img src={art(id)} alt={cardName} />
            <b>{cost(id)}</b>
          </button>
        ))}
      </div>
    </div>
  );
}
function Navigation({ s, send }: Panel) {
  return (
    <div className="sl-nav">
      {s.menu && (
        <div>
          {["遊び方", "設定", "降参", "閉じる"].map((label) => (
            <button type="button" key={label} className="sl-plate" onClick={() => send("メニュー")}>
              {label}
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        className="sl-plate"
        onClick={() => send("メニュー")}
        aria-expanded={s.menu}
      >
        <Menu />
        メニュー
      </button>
      <button type="button" aria-label="音" aria-pressed={s.sound} onClick={() => send("音")}>
        {s.sound ? <Volume2 /> : <VolumeX />}
      </button>
    </div>
  );
}
function Field({ s, send, o }: Panel & { o: Options }) {
  const other = s.phase === "other";
  const can = o.手札 && s.selected !== null && playable(s.selected, s.energy);
  return (
    <>
      {o.名前とライフ && <Life life={s.life} />}
      {o.枚数 && (
        <span key={s.hand.length} className="sl-count sl-plate">
          <Layers />
          {s.hand.length}
        </span>
      )}
      {o.ターン && s.phase !== "choice" && (
        <div className="sl-turn" key={s.phase}>
          <span className="sl-plate">ターン {s.turn}</span>
          <strong className="sl-plate" data-other={other}>
            {other ? "相手" : "あなた"}のターン
          </strong>
          <button type="button" className="sl-plate" disabled={other} onClick={() => send("終了")}>
            ターン終了
          </button>
        </div>
      )}
      <div className="sl-self">
        {o.名前とライフ && (
          <div className="sl-life sl-plate">
            あなた <strong>20</strong>
          </div>
        )}
        {o.エネルギー && (
          <div className="sl-energy">
            {[1, 2, 3, 4, 5].map((i) => (
              <span key={i} data-full={i <= s.energy} />
            ))}
            <button type="button" className="sl-plate" disabled={!can} onClick={() => send("召喚")}>
              召喚
            </button>
          </div>
        )}
      </div>
      {o.山と捨て札 && (
        <div className="sl-deck">
          <span key={s.deck} className="sl-plate">
            デッキ {s.deck}
          </span>
          <span className="sl-plate">トラッシュ 0</span>
        </div>
      )}
      {o.手札 && <Hand s={s} send={send} details={o.詳細} />}
      {o.メニューと音 && <Navigation s={s} send={send} />}
      {o.整理 && (
        <button type="button" className="sl-sort sl-plate" onClick={() => send("整理")}>
          <ArrowUpDown />
          手札を整理 <kbd>K</kbd>
        </button>
      )}
    </>
  );
}
function Demo(o: Options) {
  const [s, send] = useReducer(update, initial);
  const choice = o.選択の幕 && s.phase === "choice";
  useEffect(() => {
    if (s.phase !== "other") return;
    const timer = setTimeout(() => send("戻る"), 1500);
    return () => clearTimeout(timer);
  }, [s.phase]);
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (
        e.target instanceof HTMLElement &&
        e.target.closest("dialog,input,textarea,select,[contenteditable]")
      )
        return;
      if (e.key === "Escape" && s.menu) send("メニュー");
      if (o.整理 && !choice && !e.ctrlKey && !e.altKey && !e.metaKey && e.key.toLowerCase() === "k")
        send("整理");
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [o.整理, choice, s.menu]);
  useLayoutEffect(() => {
    if (!o.手札 && s.selected !== null) send("閉じる");
  }, [o.手札, s.selected]);
  const visible = Object.values(o).some(Boolean);
  return (
    <main className="sl-demo">
      <div className="sl-board" inert>
        <Board3d imageUrl={imageUrl} cards={false} shadows={false} foil={false} />
      </div>
      {visible && (
        <>
          <div className="sl-ui" inert={choice}>
            <section className="sl-field">
              <Field s={s} send={send} o={o} />
            </section>
            {(o.詳細 || o.記録) && (
              <aside>
                {o.詳細 && s.hand.length > 0 && (
                  <Details id={s.selected ?? s.hand[0] ?? 0} s={s} send={send} />
                )}
                {o.記録 && <Logs s={s} />}
              </aside>
            )}
          </div>
          {choice && <Choice send={send} />}
          <div className="sl-tools">
            <button type="button" onClick={() => send("減らす")}>
              ライフを減らす
            </button>
            <button type="button" onClick={() => send("初期化")}>
              最初に戻す
            </button>
          </div>
        </>
      )}
    </main>
  );
}
export default {
  title: "盤面/HUD/斜め",
  id: "board3d-hud-斜め",
  component: Demo,
  args: toggles,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof Demo>;
export const Slant: StoryObj<typeof Demo> = { name: "斜め" };

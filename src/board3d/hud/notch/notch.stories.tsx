import type { Meta } from "@storybook/react-vite";
import {
  ArrowDownUp,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Bug,
  CircleHelp,
  Expand,
  Flag,
  House,
  Settings,
  Volume2,
} from "lucide-react";
import { useEffect, useReducer } from "react";
import { artwork, cardTitle, palette } from "../../../pack-opening/presentations/foil3d/story-art";
import type { BoardOptions } from "../../board-stage";
import { Board3d } from "../../board3d";
import { initial, type Part, parts, resource, segments, tools, update } from "./state";
import "./notch.css";

const icons = {
  記録: BookOpen,
  ヘルプ: CircleHelp,
  全画面: Expand,
  音: Volume2,
  設定: Settings,
  不具合の報告: Bug,
  ホーム: House,
  降参: Flag,
};
const imageUrl: BoardOptions["imageUrl"] = (r) => artwork(r.toUpperCase(), palette[r], 880);
const images = [palette.n, palette.r, palette.sr, palette.ur, palette.n].map((p, i) =>
  artwork(`${cardTitle} ${i + 1}`, p, 880),
);
function Bar({ value, total }: { value: number; total: 5 | 6 }) {
  return (
    <span className="segments" data-total={total}>
      {segments(value, total).map((x) => (
        <i key={x.id} data-on={x.on} />
      ))}
    </span>
  );
}
type State = typeof initial;
type Send = (a: Parameters<typeof update>[1]) => void;
function Player({ s, enemy = false }: { s: State; enemy?: boolean }) {
  const life = enemy ? s.life : 5;
  const name = enemy ? "相手" : "あなた";
  return (
    <section className={`plate player ${enemy ? "enemy" : "self"}`} aria-label={`${name}の札`}>
      <img width="45" height="62" src={images[enemy ? 1 : 2]} alt={cardTitle} />
      <small>{enemy ? "相手 · ふつう" : name}</small>
      <strong>{name}</strong>
      <div className="life">
        <small>ライフ</small>
        <Bar value={life} total={5} />
        <b key={life}>{life}</b>
      </div>
      <div className="counts">
        {Object.entries({ 手札: 5, 山: s.deck, 捨て札: 0, 資源: resource(s.turn) }).map(
          ([label, value]) => (
            <div key={label}>
              <small>{label}</small>
              <strong key={value}>
                {value}
                {label === "資源" && <sub>({value})</sub>}
              </strong>
            </div>
          ),
        )}
      </div>
    </section>
  );
}
function Panel({ s, send }: { s: State; send: Send }) {
  if (s.scene === "dice")
    return (
      <>
        <strong>6 対 2 であなたの勝ち</strong>
        <p>
          あなたが<b>先攻か後攻</b>を選べます。
        </p>
        <button type="button" className="main" onClick={() => send("先攻")}>
          <ArrowRight />
          先攻にする<kbd>スペース</kbd>
        </button>
        <button type="button" className="secondary" onClick={() => send("後攻")}>
          <ArrowLeft />
          後攻にする
        </button>
      </>
    );
  if (s.scene === "hand")
    return (
      <>
        <small>
          あなたの応答
          <CircleHelp />
        </small>
        <strong>引き直し</strong>
        <p className="scroll">
          手札のカードを確かめてください。このまま始めるか、すべてのカードを山に戻して新しい手札に替えるかを選べます。引き直せるのは一度だけです。
        </p>
        <button type="button" className="peek">
          卓を見る
        </button>
      </>
    );
  return (
    <>
      <div className="turn">
        <small>ターン</small>
        <strong>{String(s.turn).padStart(2, "0")}</strong>
        <em>{s.opponent ? "相手" : "あなた"}</em>
        <CircleHelp />
      </div>
      <Bar value={s.phase} total={6} />
      <strong>メイン</strong>
      <p>
        <b>カード</b>を出すか、<b>資源</b>を付けられます。
      </p>
      <button type="button" disabled={s.opponent} className="main" onClick={() => send("進む")}>
        <ArrowRight />
        ターンを終える<kbd>スペース</kbd>
      </button>
    </>
  );
}
function Hud() {
  const [s, send] = useReducer(update, initial);
  useEffect(() => {
    if (!s.opponent) return;
    const id = setTimeout(() => send("戻る"), 1500);
    return () => clearTimeout(id);
  }, [s.opponent]);
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (e.code !== "Space" || e.target !== document.body || e.repeat) return;
      e.preventDefault();
      document.querySelector<HTMLButtonElement>(".notch .main")?.click();
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  const show = (p: Part) => !s.hidden.includes(p);
  const panel = ({ turn: "ターン", hand: "応答", dice: "判断" } as const)[s.scene];
  return (
    <div className="notch">
      <nav aria-label="見本の操作">
        <button
          type="button"
          disabled={s.scene !== "turn" || s.opponent}
          onClick={() => send("サイコロ")}
        >
          サイコロ
        </button>
        <button type="button" onClick={() => send("減少")}>
          ライフを減らす
        </button>
        <button type="button" onClick={() => send("初期化")}>
          最初に戻す
        </button>
        {parts.map((p) => (
          <label key={p}>
            <input type="checkbox" checked={show(p)} onChange={() => send(p)} />
            {p}
          </label>
        ))}
        <output>{s.last}</output>
      </nav>
      <div className="arena">
        <div inert className="notch-board">
          <Board3d cards shadows foil imageUrl={imageUrl} />
        </div>
        {show("道具") && (
          <div className="tools">
            {tools.map((t) => {
              const Icon = icons[t];
              return (
                <button
                  type="button"
                  key={t}
                  aria-label={t}
                  aria-pressed={t === "ホーム" || t === "降参" ? undefined : s.active.includes(t)}
                  onClick={() => send(t)}
                >
                  <Icon />
                  <span>{t}</span>
                </button>
              );
            })}
          </div>
        )}
        {show("相手の札") && <Player s={s} enemy />}
        {show("あなたの札") && <Player s={s} />}
        {show(panel) && (
          <section key={panel} aria-label={panel} className="plate panel">
            <Panel s={s} send={send} />
          </section>
        )}
        {show("結果") && s.scene === "dice" && (
          <div className="center dice">
            <strong>6</strong>
            <strong>2</strong>
          </div>
        )}
        {show("引き直し") && s.scene === "hand" && (
          <div className="center redraw">
            <header className="plate">
              <strong>あなたが{s.first ? "先攻" : "後攻"}</strong>この手札で始めるか、<b>1</b>{" "}
              回だけ <b>5</b> 枚を引き直せます
            </header>
            <Cards s={s} />
            <div>
              <button type="button" className="main" onClick={() => send("開始")}>
                この手札で始める<kbd>スペース</kbd>
              </button>
              <button type="button" onClick={() => send("交換")}>
                引き直す
              </button>
            </div>
          </div>
        )}
        {show("並べ替え") && (
          <div className="sort">
            <button type="button" onClick={() => send("整列")}>
              <ArrowDownUp size={16} />
              並べ替え
            </button>
            {s.scene === "turn" && <Cards s={s} />}
          </div>
        )}
        {s.turn > 1 && show("ターン") && (
          <div key={String(s.opponent)} className="banner" role="status">
            {s.opponent ? "相手" : "あなた"}の番
          </div>
        )}
      </div>
    </div>
  );
}
function Cards({ s }: { s: State }) {
  return (
    <div className="cards">
      {s.hand.map((id) => (
        <img key={id} src={images[id - 1]} alt={`${cardTitle} ${id}`} />
      ))}
    </div>
  );
}
export default {
  title: "盤面/HUD/切り欠き",
  id: "board3d-hud-切り欠き",
  parameters: { layout: "fullscreen" },
} satisfies Meta;
export const Demo = { name: "盤面", render: () => <Hud /> };

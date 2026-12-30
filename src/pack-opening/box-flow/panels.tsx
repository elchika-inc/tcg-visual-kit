import { useRef, useState } from "react";
import { type Box, type Kind, type Order, packs, rates, tiers, tiles } from "./box";
import { colors, labels } from "./visuals";

export function numberLabel(n: number) {
  return `No. ${String(n).padStart(2, "0")}`;
}

export function Picker({ choose }: { choose: (kind: Kind) => void }) {
  return (
    <div className="picker">
      <h1>パックを選ぶ</h1>
      <div>
        {(Object.keys(packs) as Kind[]).map((kind) => (
          <button
            key={kind}
            type="button"
            onClick={() => choose(kind)}
            onKeyDown={(e) => {
              const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[e.key];
              const buttons = e.currentTarget.parentElement?.querySelectorAll("button");
              if (!step || !buttons) return;
              e.preventDefault();
              const i = Array.from(buttons).indexOf(e.currentTarget);
              buttons[(i + step + buttons.length) % buttons.length]?.focus();
            }}
          >
            <i style={{ filter: `hue-rotate(${packs[kind]}deg)` }} />
            {kind}
          </button>
        ))}
      </div>
    </div>
  );
}

function Tiles({ kind, list }: { kind: Kind; list: ReturnType<typeof tiles> }) {
  return (
    <ul>
      {list.map(({ tier, number, count }) => (
        <li key={`${tier}-${number}`} style={{ borderColor: colors[tier] }}>
          <b style={{ color: colors[tier] }}>{labels[tier]}</b>
          {count > 1 && <span>×{count}</span>}
          <div>{kind}</div>
          {numberLabel(number)}
        </li>
      ))}
    </ul>
  );
}

function Log({ kind, box, order }: { kind: Kind; box: Box; order: Order }) {
  const list = tiles(box.log, order);
  if (order !== "レア順") return <Tiles kind={kind} list={list} />;
  return tiers.map((tier) => {
    const group = list.filter((card) => card.tier === tier);
    if (!group.length) return null;
    return (
      <div key={tier}>
        <h3>
          <b style={{ color: colors[tier] }}>{labels[tier]}</b>　
          {group.reduce((n, c) => n + c.count, 0)} 枚
        </h3>
        <Tiles kind={kind} list={group} />
      </div>
    );
  });
}

export function Panels({ kind, box, reset }: { kind: Kind; box: Box; reset: () => void }) {
  const log = useRef<HTMLDialogElement>(null),
    odds = useRef<HTMLDialogElement>(null);
  const [confirm, setConfirm] = useState(false);
  const [order, setOrder] = useState<Order>("レア順");
  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.currentTarget.focus();
          log.current?.showModal();
        }}
      >
        記録
      </button>
      <dialog onKeyDown={cycleFocus} ref={log} aria-label="記録" onClose={() => setConfirm(false)}>
        <button className="dismiss" type="button" onClick={() => log.current?.close()}>
          閉じる
        </button>
        <h2>{kind}の記録</h2>
        {!box.log.length ? (
          <p>まだ開けていない</p>
        ) : (
          <>
            <h3>
              {box.log.length / 6} パック　{box.log.length} 枚　{tiles(box.log, order).length} 種 /
              19 種
            </h3>
            <div className="orders">
              {(["レア順", "出た順", "枚数順"] as const).map((value) => (
                <button
                  type="button"
                  key={value}
                  aria-pressed={order === value}
                  onClick={() => setOrder(value)}
                >
                  {value}
                </button>
              ))}
            </div>
            <Log kind={kind} order={order} box={box} />
            {confirm ? (
              <div>
                <p>箱を最初に戻すと記録が消える</p>
                <button
                  type="button"
                  onClick={() => {
                    log.current?.close();
                    reset();
                  }}
                >
                  戻す
                </button>
                <button type="button" onClick={() => setConfirm(false)}>
                  やめる
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => setConfirm(true)}>
                箱を最初に戻す
              </button>
            )}
          </>
        )}
      </dialog>
      <button
        type="button"
        onClick={(e) => {
          e.currentTarget.focus();
          odds.current?.showModal();
        }}
      >
        封入率
      </button>
      <dialog onKeyDown={cycleFocus} ref={odds} aria-label="封入率">
        <button className="dismiss" type="button" onClick={() => odds.current?.close()}>
          閉じる
        </button>
        <h2>封入率</h2>
        <table>
          <thead>
            <tr>
              <th>段</th>
              <th>1〜5 枚目</th>
              <th>6 枚目</th>
            </tr>
          </thead>
          <tbody>
            {tiers.map((tier) => (
              <tr key={tier}>
                <th style={{ color: colors[tier] }}>{labels[tier]}</th>
                <td>{rates[0][tier]}%</td>
                <td>{rates[1][tier]}%</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>この見本の値。実際の商品の値ではない</p>
      </dialog>
    </>
  );
}

function cycleFocus(event: React.KeyboardEvent<HTMLDialogElement>) {
  if (event.key !== "Tab") return;
  const buttons = Array.from(event.currentTarget.querySelectorAll("button"));
  const first = buttons[0],
    last = buttons.at(-1);
  if (event.target === (event.shiftKey ? first : last)) {
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  }
}

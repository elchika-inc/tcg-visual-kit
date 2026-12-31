import { useEffect, useRef, useState } from "react";
import "./board3d.css";
import { useSound } from "../pack-opening/sound/sound-port";
import { type BoardOptions, createBoardStage } from "./board-stage";

export function Board3d({ board, cards, shadows, foil, imageUrl, gallery }: BoardOptions) {
  const [inspecting, setInspecting] = useState(false);
  const sound = useSound();
  const badge = useRef<HTMLSpanElement>(null);
  const otherBadge = useRef<HTMLSpanElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<ReturnType<typeof createBoardStage> | null>(null);
  useEffect(() => {
    const root = host.current;
    const own = badge.current;
    const other = otherBadge.current;
    if (!root || !own || !other) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const canvas = document.createElement("canvas");
    canvas.style.cssText =
      "display:block;width:100%;flex:1;min-height:0;-webkit-touch-callout:none;user-select:none";
    root.append(canvas);
    const current = createBoardStage(
      canvas,
      { board, cards, shadows, foil, imageUrl, gallery },
      {
        reduced: () => motion.matches,
        sound: (name) => sound.play(name),
        unlock: () => sound.unlockFromGesture(),
        badge(opponent, x, y, bounds) {
          const label = opponent ? other : own;
          const covered =
            bounds &&
            x + label.offsetWidth / 2 >= ((1 + bounds.min.x) * canvas.clientWidth) / 2 &&
            x - label.offsetWidth / 2 <= ((1 + bounds.max.x) * canvas.clientWidth) / 2 &&
            y + label.offsetHeight / 2 >= ((1 - bounds.max.y) * canvas.clientHeight) / 2 &&
            y - label.offsetHeight / 2 <= ((1 - bounds.min.y) * canvas.clientHeight) / 2;
          label.style.visibility = covered ? "hidden" : "visible";
          const transform = `translate(${x}px,${y + canvas.offsetTop}px) translate(-50%,-50%)`;
          if (label.style.transform !== transform) label.style.transform = transform;
        },
        inspect(id) {
          if (id === undefined) delete root.dataset.inspect;
          else root.dataset.inspect = String(id);
          setInspecting(id !== undefined);
        },
        state(state, opponent, count) {
          own.textContent = String(count ?? state.deck.length);
          other.textContent = String(opponent.deck.length);
          root.dataset.opponentDeck = String(opponent.deck.length);
          root.dataset.opponentHand = String(opponent.hand.length);
          root.dataset.opponentDiscard = String(opponent.discard.length);
          root.dataset.opponentField = JSON.stringify(opponent.field);
          root.dataset.deck = String(state.deck.length);
          root.dataset.hand = String(state.hand.length);
          root.dataset.discard = String(state.discard.length);
          root.dataset.field = JSON.stringify(state.field);
        },
        settled(value) {
          if (root.dataset.settled !== String(value)) root.dataset.settled = String(value);
        },
        ready() {
          root.dataset.ready = "true";
        },
      },
    );
    stage.current = current;
    return () => {
      current.dispose();
      setInspecting(false);
      canvas.remove();
      for (const key of [
        "inspect",
        "ready",
        "settled",
        "hand",
        "deck",
        "field",
        "discard",
        "opponentDeck",
        "opponentHand",
        "opponentField",
        "opponentDiscard",
      ])
        delete root.dataset[key];
      stage.current = null;
    };
  }, [board, cards, shadows, foil, imageUrl, sound, gallery]);
  return (
    <div
      ref={host}
      inert={gallery?.freeze ? true : undefined}
      data-board={gallery ? "" : undefined}
      style={{
        display: "flex",
        flexDirection: "column",
        containerType: "size",
        position: "relative",
        height: gallery ? "100%" : "100dvh",
        overflow: "clip",
        background: "#090b19",
      }}
    >
      {[badge, otherBadge].map((ref) => (
        <span
          key={ref === badge ? "self" : "opponent"}
          ref={ref}
          hidden={!cards}
          style={{
            position: "absolute",
            filter: inspecting ? "brightness(38%)" : undefined,
            left: 0,
            top: 0,
            pointerEvents: "none",
            background: "#16132eef",
            border: "1px solid #b79bff",
            color: "#f1ecff",
            borderRadius: 20,
            padding: "1px 6px",
            fontSize: 14,
            fontWeight: 700,
          }}
        />
      ))}
      <div className="board3d-controls" style={{ pointerEvents: inspecting ? "none" : undefined }}>
        {["手前から", "真上から", "相手を動かす"].map((label, i) => (
          <button
            key={label}
            disabled={inspecting || (!cards && i === 2)}
            type="button"
            style={{
              background: "#201c3b",
              color: "#f1ecff",
              border: "1px solid #635690",
              borderRadius: 10,

              cursor: "pointer",
            }}
            onClick={() => (i === 2 ? stage.current?.moveOpponent() : stage.current?.look(i === 1))}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

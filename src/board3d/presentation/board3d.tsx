import { useEffect, useRef, useState } from "react";
import { cardsAt, primary, slotCards } from "../domain/board-state";
import "./board3d.css";
import { useSound } from "../../pack-opening/presentation/sound/sound-context";
import { type BoardOptions, createBoardStage } from "../infrastructure/board-stage";

export function Board3d({ board, setup, cards, shadows, foil, imageUrl, gallery }: BoardOptions) {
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
    const labels = {
      self: new Map<string, HTMLSpanElement>(),
      opponent: new Map<string, HTMLSpanElement>(),
    };
    function badgeFor(seat: "self" | "opponent", id: string) {
      const map = labels[seat];
      const existing = map.get(id);
      if (existing) return existing;
      const template = seat === "self" ? own : other;
      if (!template) throw new Error("枚数の札がありません");
      const label = map.size ? (template.cloneNode(false) as HTMLSpanElement) : template;
      if (label !== template) template.after(label);
      map.set(id, label);
      return label;
    }
    const canvas = document.createElement("canvas");
    canvas.style.cssText =
      "display:block;width:100%;flex:1;min-height:0;-webkit-touch-callout:none;user-select:none";
    root.append(canvas);
    const current = createBoardStage(
      canvas,
      { board, setup, cards, shadows, foil, imageUrl, gallery },
      {
        reduced: () => motion.matches,
        sound: (name) => sound.play(name),
        unlock: () => sound.unlockFromGesture(),
        badge(seat, id, x, y, bounds) {
          const label = badgeFor(seat, id);
          label.style.filter = root.dataset.inspect === undefined ? "" : "brightness(38%)";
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
        state(state, opponent, layout, count) {
          const self = layout.zones,
            otherZones = layout.opponent.zones;
          const main = primary(self, "stack").id;
          self
            .filter((z) => z.kind === "stack")
            .forEach((z) => {
              badgeFor("self", z.id).textContent = String(
                (z.id === main ? count : undefined) ?? cardsAt(state, z.id).length,
              );
            });
          otherZones
            .filter((z) => z.kind === "stack")
            .forEach((z) => {
              badgeFor("opponent", z.id).textContent = String(cardsAt(opponent, z.id).length);
            });
          root.dataset.zones = JSON.stringify({ self: state.zones, opponent: opponent.zones });
          root.dataset.opponentDeck = String(
            cardsAt(opponent, primary(otherZones, "stack").id).length,
          );
          root.dataset.opponentHand = String(opponent.hand.length);
          root.dataset.opponentDiscard = String(
            cardsAt(opponent, primary(otherZones, "pile").id).length,
          );
          root.dataset.opponentField = JSON.stringify(slotCards(opponent, otherZones));
          root.dataset.deck = String(cardsAt(state, main).length);
          root.dataset.hand = String(state.hand.length);
          root.dataset.discard = String(cardsAt(state, primary(self, "pile").id).length);
          root.dataset.field = JSON.stringify(slotCards(state, self));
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
      for (const map of Object.values(labels))
        Array.from(map.values())
          .slice(1)
          .forEach((label) => {
            label.remove();
          });
      for (const key of [
        "inspect",
        "ready",
        "zones",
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
  }, [board, setup, cards, shadows, foil, imageUrl, sound, gallery]);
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

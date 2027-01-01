import { useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "../../../shared/presentation/use-prefers-reduced-motion";
import type { Settings } from "../../domain/real-flow/motion";
import { counts, stage } from "../../infrastructure/real-flow/stage";

export function RealStage({
  count,
  stack,
  frame,
  after = "case",
  panel,
}: Settings & { panel?: { reduced: boolean; still: boolean } }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const preferred = usePrefersReducedMotion();
  const reduced = panel?.reduced ?? preferred;
  const still = panel?.still;
  const options = useRef({ still: false, reduced });
  useEffect(() => {
    if (still !== undefined) options.current.still = still;
  }, [still]);
  const [listed, setListed] = useState(false);
  const [reading, setReading] = useState("");
  useEffect(() => {
    options.current.reduced = reduced;
  }, [reduced]);
  useEffect(() => {
    if (!canvas.current) return;
    setListed(false);
    const dispose = stage(
      canvas.current,
      options.current,
      { count, stack, frame, after },
      setListed,
    );
    setReading(`作成 ${counts.created} / 破棄 ${counts.disposed}`);
    return dispose;
  }, [count, stack, frame, after]);
  return (
    <div
      data-backdrop={stack === "layers" ? "navy" : "white"}
      style={{
        position: "relative",
        fontSize: 13,
        color: stack === "layers" ? "#eef2ff" : "#172947",
      }}
    >
      <canvas
        ref={canvas}
        data-real-flow=""
        tabIndex={0}
        aria-label={
          after === "list"
            ? "天の稜線。クリック、Space、Enter、→ で袋を開き、カードを 1 枚ずつ送り、一覧に並べる。一覧では ← → で選び、Enter で大きく見る。Escape で戻る"
            : "天の稜線。クリック、Space、Enter で→ で袋を開き、めくり、ケースに入れる。ドラッグで回し、もう一度押すと袋に戻る"
        }
        style={{
          display: "block",
          width: "100%",
          height: panel ? "var(--stage-height)" : "100dvh",
          touchAction: "none",
        }}
      />
      {!panel && (
        <div style={{ position: "absolute", top: 8, left: 8, display: "flex", gap: 10 }}>
          <label>
            <input
              type="checkbox"
              onChange={(e) => {
                options.current.still = e.target.checked;
              }}
            />
            止めて見る
          </label>
          <label>
            <input
              type="checkbox"
              key={String(reduced)}
              defaultChecked={reduced}
              onChange={(e) => {
                options.current.reduced = e.target.checked;
              }}
            />
            動きを減らす
          </label>
        </div>
      )}
      <div
        className={panel ? "case-hint" : undefined}
        style={{
          position: "absolute",
          bottom: panel ? "var(--hint-bottom, 28px)" : 28,
          width: "100%",
          textAlign: "center",
          pointerEvents: "none",
        }}
      >
        {listed
          ? "カードを押す・← → と Enter で大きく見る　外を押す・Esc で最初へ"
          : "クリック・Space・Enter・→ で進む　ドラッグで開封・回転"}
      </div>
      <output style={{ position: "absolute", bottom: 6, left: 8 }}>{reading}</output>
    </div>
  );
}

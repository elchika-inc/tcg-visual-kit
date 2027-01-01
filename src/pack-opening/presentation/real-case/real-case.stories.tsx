import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useRef, useState } from "react";
import { cardName } from "../../../shared/domain/card-face";
import { usePrefersReducedMotion } from "../../../shared/presentation/use-prefers-reduced-motion";
import { counts, stage } from "../../infrastructure/real-case/stage";

function RealCase() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const reduced = usePrefersReducedMotion();
  const options = useRef({ still: false, reduced });
  const [reading, setReading] = useState("");
  useEffect(() => {
    options.current.reduced = reduced;
  }, [reduced]);
  useEffect(() => {
    if (!canvas.current) return;
    const dispose = stage(canvas.current, options.current);
    setReading(`作成 ${counts.created} / 破棄 ${counts.disposed}`);
    return dispose;
  }, []);
  return (
    <div style={{ position: "relative", fontSize: 13, color: "#172947" }}>
      <canvas
        ref={canvas}
        data-real-case=""
        tabIndex={0}
        aria-label={`${cardName}。クリック、Space、Enter でケースに入れる。ドラッグで回し、もう一度押すと束に戻る`}
        style={{ display: "block", width: "100%", height: "100dvh", touchAction: "none" }}
      />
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
      <div
        style={{
          position: "absolute",
          bottom: 28,
          width: "100%",
          textAlign: "center",
          pointerEvents: "none",
        }}
      >
        クリック・Space・Enter でケースに入れる／戻す　ドラッグで回す
      </div>
      <output style={{ position: "absolute", bottom: 6, left: 8 }}>{reading}</output>
    </div>
  );
}
export default {
  title: "パック開封/部品/ケース",
  id: "packopening-realcase",
  component: RealCase,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof RealCase>;
export const Case: StoryObj<typeof RealCase> = {};

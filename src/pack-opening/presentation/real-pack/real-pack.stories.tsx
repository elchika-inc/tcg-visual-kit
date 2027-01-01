import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "../../../shared/presentation/use-prefers-reduced-motion";
import { counts, stage } from "../../infrastructure/real-pack/stage";
import { createSoundEngine } from "../../infrastructure/sound/sound-engine";

function RealPack({ open = false }: { open?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const reduced = usePrefersReducedMotion();
  const options = useRef({ inside: false, still: false, reduced });
  const [reading, setReading] = useState("");
  useEffect(() => {
    options.current.reduced = reduced;
  }, [reduced]);
  useEffect(() => {
    if (!canvas.current) return;
    const audio = open ? createSoundEngine() : undefined;
    const hide = () => {
      if (document.hidden) audio?.hide();
    };
    document.addEventListener("visibilitychange", hide);
    const dispose = stage(canvas.current, options.current, audio);
    setReading(`作成 ${counts.created} / 破棄 ${counts.disposed}`);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      dispose();
      audio?.dispose();
    };
  }, [open]);
  return (
    <div style={{ position: "relative", fontSize: 13, color: "#172947" }}>
      <canvas
        ref={canvas}
        data-real-pack=""
        tabIndex={0}
        aria-label={
          open
            ? "天の稜線の袋。上の帯を横へ引き、束を上へ引く。クリック、スペース、Enter、右矢印でも進む"
            : "天の稜線の袋。押すかスペースキーでへこませる"
        }
        style={{ display: "block", width: "100%", height: "100dvh", touchAction: "none" }}
      />
      <div style={{ position: "absolute", top: 8, left: 8, display: "flex", gap: 10 }}>
        <label>
          <input
            type="checkbox"
            onChange={(e) => {
              options.current.inside = e.target.checked;
            }}
          />
          内側を見る
        </label>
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
      <output style={{ position: "absolute", bottom: 6, left: 8 }}>{reading}</output>
    </div>
  );
}
export default {
  title: "パック開封/部品/袋",
  id: "packopening-realpack",
  component: RealPack,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof RealPack>;
export const Sealed: StoryObj<typeof RealPack> = {};
export const Open: StoryObj<typeof RealPack> = { args: { open: true } };

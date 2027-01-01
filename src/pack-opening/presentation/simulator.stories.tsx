import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { usePrefersReducedMotion } from "../../shared/presentation/use-prefers-reduced-motion";
import type { Settings } from "../domain/real-flow/motion";
import { Choices } from "./choices";
import { RealStage } from "./real-flow/real-flow";
import "../../card-effects/presentation/simulator.css";
import "./simulator.css";

function Simulator() {
  const [real, setReal] = useState<Settings>({
    count: 11,
    stack: "block",
    frame: "detail",
    after: "list",
  });
  const [still, freeze] = useState(false);
  const preferred = usePrefersReducedMotion();
  const [reduced, setReduced] = useState(preferred);
  const [run, restart] = useState(0);
  return (
    <div className="shine-simulator" data-flow="real-flow">
      <div className="shine-stage" key={run}>
        <RealStage {...real} panel={{ still, reduced }} />
      </div>
      <section className="shine-panel" aria-label="パック開封の設定">
        <Choices<Settings["count"]>
          label="枚数"
          choices={[
            [5, "5"],
            [11, "11"],
          ]}
          value={real.count}
          change={(count) => setReal({ ...real, count })}
        />
        <Choices<Settings["stack"]>
          label="束"
          choices={[
            ["block", "厚い束"],
            ["layers", "重ねた束"],
          ]}
          value={real.stack}
          change={(stack) => setReal({ ...real, stack })}
        />
        <Choices<Settings["frame"]>
          label="枠"
          choices={[
            ["none", "なし"],
            ["detail", "あり"],
          ]}
          value={real.frame}
          change={(frame) => setReal({ ...real, frame })}
        />
        <Choices<NonNullable<Settings["after"]>>
          label="開けたあと"
          choices={[
            ["case", "束をめくってケースへ"],
            ["list", "1 枚ずつ送って一覧へ"],
          ]}
          value={real.after ?? "case"}
          change={(after) => setReal({ ...real, after })}
        />
        <label className="shine-toggle">
          止めて見る
          <input type="checkbox" checked={still} onChange={(e) => freeze(e.target.checked)} />
        </label>
        <label className="shine-toggle">
          動きを減らす
          <input type="checkbox" checked={reduced} onChange={(e) => setReduced(e.target.checked)} />
        </label>
        <button type="button" onClick={() => restart(run + 1)}>
          最初からやり直す
        </button>
      </section>
    </div>
  );
}
export default {
  title: "パック開封/シミュレーター",
  id: "packopening-simulator",
  parameters: { layout: "fullscreen" },
} satisfies Meta;
export const Preview: StoryObj = { render: () => <Simulator /> };

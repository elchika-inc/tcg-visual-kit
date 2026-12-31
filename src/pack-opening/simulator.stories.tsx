import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { usePrefersReducedMotion } from "../shared/use-prefers-reduced-motion";
import { BoxStage, type Controls } from "./box-flow/box-flow";
import { Choices } from "./choices";
import type { Settings } from "./real-flow/motion";
import { RealStage } from "./real-flow/real-flow";
import { current } from "./samples/sample-phases";
import { Demo, rows } from "./samples/samples";
import "../card-effects/simulator.css";
import "./simulator.css";

const flows = [
  ["samples", "袋を開ける"],
  ["real-flow", "袋からケースまで"],
  ["box-flow", "箱から一覧まで"],
] as const;
function Simulator() {
  const [flow, select] = useState<(typeof flows)[number][0]>("real-flow");
  const [sample, setSample] = useState(current);
  const [stopped, setStopped] = useState(false);
  const [real, setReal] = useState<Settings>({
    count: 11,
    depth: "solid",
    frame: "detail",
    after: "list",
  });
  const [still, freeze] = useState(false);
  const preferred = usePrefersReducedMotion();
  const [box, setBox] = useState<Controls>({
    seed: 1,
    level: "抽選",
    middle: false,
    sound: false,
    reduced: preferred,
  });
  const { reduced } = box;
  const [run, restart] = useState(0);
  const [target, mount] = useState<HTMLDivElement | null>(null);
  return (
    <div className="shine-simulator" data-flow={flow}>
      <div className="shine-stage" key={run}>
        {target &&
          (flow === "samples" ? (
            <Demo
              key={JSON.stringify(sample)}
              initial={sample}
              panel={{ target, reduced, stopped, setStopped }}
            />
          ) : flow === "real-flow" ? (
            <RealStage {...real} panel={{ still, reduced }} />
          ) : (
            <BoxStage opt={box} set={setBox} target={target} />
          ))}
      </div>
      <section className="shine-panel" aria-label="パック開封の設定">
        <Choices label="流れ" choices={flows} value={flow} change={select} />
        {flow === "samples" &&
          rows.map(({ key, label, choices }) => (
            <Choices<string>
              key={key}
              label={label}
              choices={choices}
              value={sample[key]}
              change={(v) => {
                setStopped(false);
                setSample({ ...sample, [key]: v });
              }}
            />
          ))}
        {flow === "real-flow" && (
          <>
            <Choices<Settings["count"]>
              label="枚数"
              choices={[
                [5, "5"],
                [11, "11"],
              ]}
              value={real.count}
              change={(count) => setReal({ ...real, count })}
            />
            <Choices<Settings["depth"]>
              label="厚み"
              choices={[
                ["none", "なし"],
                ["solid", "あり"],
              ]}
              value={real.depth}
              change={(depth) => setReal({ ...real, depth })}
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
          </>
        )}
        {/* 舞台の参照が必要な操作は、各見本からここへ描画する。 */}
        <div ref={mount} style={{ display: "contents" }} />
        <label className="shine-toggle">
          動きを減らす
          <input
            type="checkbox"
            checked={reduced}
            onChange={(e) => setBox({ ...box, reduced: e.target.checked })}
          />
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

import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "../../shared/presentation/use-prefers-reduced-motion";
import { createStage, getLiveStageCount } from "../infrastructure/card-stage";
import { createParallaxCard, type Options } from "../infrastructure/parallax-card";

type Args = Options & { reducedMotion?: boolean; fixedTime?: number };
const defaults: Args = {
  palette: "dusk",
  noParallax: false,
  noFoil: false,
  solo: 0,
  markOutside: false,
  noMargin: false,
};

function Parallax(args: Args) {
  const { palette, noParallax, noFoil, solo, markOutside, noMargin, fixedTime } = args;
  const host = useRef<HTMLDivElement>(null);
  const preference = usePrefersReducedMotion();
  const reduced = args.reducedMotion ?? preference;
  useEffect(() => {
    if (!host.current) return;
    const card = createParallaxCard({ palette, noParallax, noFoil, solo, markOutside, noMargin });
    return createStage(host.current, card, reduced, fixedTime);
  }, [palette, noParallax, noFoil, solo, markOutside, noMargin, reduced, fixedTime]);
  return (
    <div
      ref={host}
      style={{
        height: "100dvh",
        touchAction: "none",
        background: "radial-gradient(ellipse at 50% 40%, #fffaf4, #e2e6f2)",
      }}
    />
  );
}

function Closed({ count }: { count: number }) {
  const [live, setLive] = useState<number>();
  useEffect(() => {
    setLive(getLiveStageCount());
  }, []);
  return live === undefined ? null : (
    <output>
      {count} 回 / 生存 {live}
    </output>
  );
}

function Cycles() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (step === 20) return;
    const id = setTimeout(() => setStep(step + 1), 150);
    return () => clearTimeout(id);
  }, [step]);
  if (step % 2 === 0 && step < 20) return <Parallax {...defaults} />;
  return <Closed count={Math.ceil(step / 2)} />;
}

export default {
  title: "カード/奥行き",
  id: "cardeffects-parallax",
  parameters: { layout: "fullscreen" },
  args: defaults,
  argTypes: {
    palette: { name: "夕暮れ・極光", control: "select", options: ["dusk", "aurora"] },
    solo: { name: "層（0 は全層、1 が奥、4 が枠）", control: "select", options: [0, 1, 2, 3, 4] },
    noParallax: { name: "視差を切る", control: "boolean" },
    noFoil: { name: "箔を切る", control: "boolean" },
    markOutside: { name: "絵の外を塗る", control: "boolean" },
    noMargin: { name: "余白を 0 にする", control: "boolean" },
    reducedMotion: { name: "動きを減らす", control: "boolean" },
    fixedTime: { name: "時刻を固定（秒）", control: "number" },
  },
} satisfies Meta<Args>;
export const Card: StoryObj<Args> = {
  name: "星渡りの峠",
  render: (args) => <Parallax {...args} />,
};
export const Cleanup: StoryObj = { name: "10 回開閉", render: () => <Cycles /> };

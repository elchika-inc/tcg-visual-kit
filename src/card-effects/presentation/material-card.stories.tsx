import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { usePrefersReducedMotion } from "../../shared/presentation/use-prefers-reduced-motion";
import { findMaterial, materials } from "../domain/materials";
import { createStage, getLiveStageCount } from "../infrastructure/card-stage";
import { createMaterialCard } from "../infrastructure/material-card";

type Args = { initial: string; noBend: boolean; reducedMotion?: boolean; fixedTime?: number };
const defaults = { initial: materials[0].name, noBend: false };
const samples = {
  絹: "repeating-linear-gradient(125deg,#bac0d2,#fff 4px,#abd7ec 6px,#e5bbd8 9px)",
  粒: "radial-gradient(#fff 1px,transparent 2px) 0 0/5px 5px,linear-gradient(45deg,#7280ae,#e4c5ee)",
  格子: "repeating-conic-gradient(#fff 0 25%,#adcbd7 0 50%) 0 0/12px 12px",
  光条: "repeating-conic-gradient(#8698bf,#fff 9deg,#ffdaa8 15deg)",
  夜: "repeating-linear-gradient(45deg,#101633,#505186 7px,#0d1130 10px)",
  極光: "linear-gradient(130deg,#061d26 20%,#1dcead,#6362bf,#101633 80%)",
};
function selection(shine: (typeof materials)[number]["name"], noBend: boolean) {
  return {
    shine,
    art: "none",
    apply: "full",
    tint: "虹",
    sparkle: false,
    strength: 1,
    bend: !noBend,
  } as const;
}

function Materials({ initial, noBend, fixedTime, reducedMotion }: Args) {
  const root = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const card = useRef<ReturnType<typeof createMaterialCard> | null>(null);
  const [selected, setSelected] = useState(findMaterial(initial).name);
  const currentMaterial = useEffectEvent(() => selected);
  const preference = usePrefersReducedMotion();
  const reduced = reducedMotion ?? preference;
  useEffect(() => {
    if (!host.current || !root.current) return;
    const instance = createMaterialCard(selection(currentMaterial(), noBend), reduced);
    card.current = instance;
    return createStage(host.current, instance, reduced, fixedTime, root.current);
  }, [noBend, reduced, fixedTime]);

  function choose(name: typeof selected) {
    if (name === selected) return;
    setSelected(name);
    card.current?.select(selection(name, noBend));
  }

  return (
    <div
      ref={root}
      data-material={selected}
      style={{
        height: "100dvh",
        background: "radial-gradient(ellipse at 50% 38%,#252936,#080910 75%)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        ref={host}
        style={{ width: "100%", height: "min(100vw * 1.9, 100dvh - 110px)", touchAction: "none" }}
      />
      <div role="radiogroup" aria-label="光り方" style={{ display: "flex", gap: "min(2vw,18px)" }}>
        {materials.map(({ name }, index) => (
          <button
            key={name}
            type="button"
            role="radio"
            aria-checked={selected === name}
            tabIndex={selected === name ? 0 : -1}
            onClick={() => choose(name)}
            onKeyDown={(event) => {
              const keys = ["ArrowLeft", "ArrowUp", "ArrowDown", "ArrowRight"];
              const key = keys.indexOf(event.key);
              if (key < 0) return;
              event.preventDefault();
              const next = (index + (key < 2 ? -1 : 1) + materials.length) % materials.length;
              const button = event.currentTarget.parentElement?.querySelectorAll("button")[next];
              button?.focus();
              button?.click();
            }}
            style={{
              display: "grid",
              justifyItems: "center",
              gap: 6,
              color: selected === name ? "white" : "#bcc0d1",
              fontSize: 14,
              fontWeight: selected === name ? 700 : 400,
              width: "min(14vw,58px)",
              padding: 4,
              background: "transparent",
              border: 0,
              cursor: "pointer",
              outlineOffset: 2,
              borderRadius: 6,
            }}
          >
            <span
              style={{
                width: "min(10vw,40px)",
                aspectRatio: "1",
                borderRadius: "50%",
                background: samples[name],
                boxShadow:
                  selected === name
                    ? "0 0 0 3px #11131c,0 0 0 5px white"
                    : "inset 0 0 0 1px #ffffff40",
              }}
            />
            {name}
          </button>
        ))}
      </div>
    </div>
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
  if (step % 2 === 0 && step < 20) return <Materials {...defaults} />;
  return <Closed count={Math.ceil(step / 2)} />;
}

export default {
  title: "カード/光り方",
  id: "cardeffects-materials",
  parameters: { layout: "fullscreen" },
  args: defaults,
  argTypes: {
    initial: { name: "最初の光り方", control: "select", options: materials.map((m) => m.name) },
    noBend: { name: "たわみを切る", control: "boolean" },
    reducedMotion: { name: "動きを減らす", control: "boolean" },
    fixedTime: { name: "時刻を固定（秒）", control: "number" },
  },
} satisfies Meta<Args>;
export const Card: StoryObj<Args> = {
  name: "月華譜",
  render: (args) => <Materials key={args.initial} {...args} />,
};
export const Cleanup: StoryObj = { name: "10 回開閉", render: () => <Cycles /> };

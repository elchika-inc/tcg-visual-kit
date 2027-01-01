import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useMemo, useState } from "react";
import { NOOP_SOUND } from "../../pack-opening/application/sound/sound-port";
import { SoundContext } from "../../pack-opening/presentation/sound/sound-context";
import { useSoundEngine } from "../../pack-opening/presentation/sound/use-sound-engine";
import { cardFront } from "../../shared/domain/card-face";
import { type BoardOptions, getLiveStageCount } from "../infrastructure/board-stage";
import { Board3d } from "./board3d";

export const imageUrl: BoardOptions["imageUrl"] = (rarity) => cardFront(rarity);
export const defaults = { cards: true, shadows: true, foil: true };
function Closed({ count }: { count: number }) {
  const [live, setLive] = useState<number>();
  // 直前の盤面の effect が後始末を終えてから数える。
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
  if (step % 2 === 0 && step < 20) return <Board3d {...defaults} imageUrl={imageUrl} />;
  return <Closed count={Math.ceil(step / 2)} />;
}

function Audible(args: typeof defaults) {
  const { engine } = useSoundEngine();
  return (
    <SoundContext.Provider value={engine}>
      <Board3d {...args} imageUrl={imageUrl} />
    </SoundContext.Provider>
  );
}
function RecordSound() {
  const [names, setNames] = useState<string[]>([]);
  const recorder = useMemo(
    () => ({ ...NOOP_SOUND, play: (name: string) => setNames((old) => [...old, name]) }),
    [],
  );
  return (
    <SoundContext.Provider value={recorder}>
      <div data-sounds={names.join(",")}>
        <Board3d {...defaults} imageUrl={imageUrl} />
      </div>
    </SoundContext.Provider>
  );
}
export const Sounds: StoryObj = { name: "音の記録", render: () => <RecordSound /> };
export default {
  title: "盤面/テーブル",
  id: "board3d-table",
  excludeStories: ["imageUrl", "defaults"],
  parameters: {
    layout: "fullscreen",
    docs: {
      description: {
        story:
          "「相手を動かす」で引く・出す・寝かせる・捨てるを1手ずつ進めます。相手のカードからドラッグすると視点が回ります。自分の手札や場のカード、相手の場の表のカードを長押しすると大きく見られます。指を離してからタップするか、Esc で戻ります。",
      },
    },
  },
  args: defaults,
  argTypes: { foil: { name: "カードの光り方を出す" } },
} satisfies Meta<typeof defaults>;
export const Table: StoryObj<typeof defaults> = {
  name: "盤面",
  render: (args) => <Audible {...args} />,
};
export const Cleanup: StoryObj = { name: "10 回開閉", render: () => <Cycles /> };

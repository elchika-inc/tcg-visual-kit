import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import { BoxStage, type Controls } from "./box-flow";

function BoxFlow(props: Controls) {
  const [opt, set] = useState(props);
  useEffect(() => set(props), [props]);
  return <BoxStage opt={opt} set={set} />;
}
const meta = {
  title: "パック開封/箱から一覧まで",
  id: "packopening-boxflow",
  component: BoxFlow,
  parameters: { layout: "fullscreen" },
  args: { seed: 1, level: "抽選", middle: false, reduced: false, sound: false },
  argTypes: {
    seed: { name: "種", control: { type: "number", step: 1 } },
    level: { name: "最後のカードの段", options: ["抽選", 0, 1, 2, 3, 4], control: "select" },
    middle: {
      name: "途中にもレア",
      description: "あり（検査用。最後より良いカードが途中に出ることがある）",
    },
    reduced: { name: "動きを減らす" },
    sound: { name: "音" },
  },
} satisfies Meta<typeof BoxFlow>;
export default meta;
export const Preview: StoryObj<typeof meta> = {};

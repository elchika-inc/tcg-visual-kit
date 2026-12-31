import type { Meta, StoryObj } from "@storybook/react-vite";
import type { Settings } from "./motion";
import { RealStage } from "./real-flow";

function RealFlow(props: Settings) {
  return <RealStage {...props} />;
}
export default {
  title: "パック開封/袋からケースまで",
  id: "packopening-realflow",
  component: RealFlow,
  args: { count: 5, depth: "none", frame: "none" },
  argTypes: {
    count: { name: "枚数", control: "radio", options: [5, 11] },
    depth: {
      name: "厚み",
      control: { type: "radio", labels: { none: "なし", solid: "あり" } },
      options: ["none", "solid"],
    },
    frame: {
      name: "枠",
      control: { type: "radio", labels: { none: "なし", detail: "あり" } },
      options: ["none", "detail"],
    },
  },
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof RealFlow>;
export const Flow: StoryObj<typeof RealFlow> = {};
export const Full: StoryObj<typeof RealFlow> = {
  args: { count: 11, depth: "solid", frame: "detail" },
};
export const List: StoryObj<typeof RealFlow> = {
  name: "一覧まで",
  args: { count: 11, depth: "solid", frame: "detail", after: "list" },
  argTypes: {
    after: {
      name: "開けたあと",
      control: {
        type: "radio",
        labels: { case: "束をめくってケースへ", list: "1 枚ずつ送って一覧へ" },
      },
      options: ["case", "list"],
    },
  },
};

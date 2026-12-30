import type { Meta, StoryObj } from "@storybook/react-vite";
import { current } from "./sample-phases";
import { Demo } from "./samples";
export default {
  title: "パック開封/型を選んで試す",
  id: "packopening-samples",
  parameters: { layout: "fullscreen" },
} satisfies Meta;
export const Current: StoryObj = { name: "いまの型", render: () => <Demo initial={current} /> };
export const New: StoryObj = {
  name: "新しい型",
  render: () => <Demo initial={{ opening: "strip", delivery: "stack", finish: "resin" }} />,
};

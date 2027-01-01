import type { Preview } from "@storybook/react-vite";
import "./base.css";

const preview: Preview = {
  parameters: {
    options: {
      storySort: {
        order: [
          "カード",
          ["シミュレーター", "光り方", "奥行き", "層を作る"],
          "パック開封",
          ["シミュレーター", "袋からケースまで", "部品", ["袋", "ケース", "音"]],
          "盤面",
          ["シミュレーター", "テーブル", "HUD"],
        ],
      },
    },
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
  },
};

export default preview;

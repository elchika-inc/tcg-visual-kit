import type { Meta, StoryObj } from "@storybook/react-vite";
import type { SoundName } from "../../application/sound/sound-port";
import { useSoundEngine } from "./use-sound-engine";

function SoundDemo() {
  const { engine, muted, toggleMuted, audioState } = useSoundEngine();
  const names: SoundName[] = ["pop", "flip", "whoosh", "sting-r", "sting-sr", "sting-ur"];
  return (
    <div style={{ padding: 16, color: "#fff", background: "#1e1b4b", minHeight: 240 }}>
      <p data-audio-state={audioState}>
        AudioContext: {audioState}（最初のボタン押下で unlock）／ muted: {String(muted)}
      </p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {names.map((n) => (
          <button
            key={n}
            type="button"
            data-sound={n}
            onPointerDown={() => engine.unlockFromGesture()}
            onPointerUp={() => {
              engine.unlockFromGesture();
              engine.play(n);
            }}
          >
            {n}
          </button>
        ))}
        <button
          type="button"
          data-sound="rip"
          onPointerDown={() => {
            engine.unlockFromGesture();
            engine.ripStart();
            engine.ripUpdate(600);
          }}
          onPointerUp={() => engine.ripStop()}
        >
          rip（押している間）
        </button>
        <button type="button" data-mute onClick={toggleMuted}>
          {muted ? "ミュート解除" : "ミュート"}
        </button>
      </div>
    </div>
  );
}

const meta = {
  title: "パック開封/部品/音",
  id: "packopening-sound-soundengine",
  component: SoundDemo,
} satisfies Meta<typeof SoundDemo>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};

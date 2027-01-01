import { CanvasTexture, SRGBColorSpace } from "three";
import { cardName } from "../../../shared/domain/card-face";
import { crest } from "../real-pack/crest";

export function slabLabel({ name, rarity }: { name: string; rarity: string }) {
  return [name, `${rarity.toUpperCase()} ・ 封入済み`] as const;
}

const ink = "#060d1c",
  ice = "#50d2f2";
export function label(count: number, rarity: string, spacing = 1, name: string = cardName) {
  const canvas = document.createElement("canvas");
  canvas.width = 1350;
  canvas.height = 300;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("札を描けません");
  c.fillStyle = ink;
  c.fillRect(0, 0, 1350, 300);
  const foil = c.createLinearGradient(0, 28, 0, 254);
  ["#9bdcfb", "#fff2ce", "#ffffff", "#83a1bc", "#eaffff"].forEach((color, i) => {
    foil.addColorStop(i / 4, color);
  });
  crest(c, foil, 158, 150);
  c.fillStyle = ice;
  c.fillRect(321, 42, 6, 216);
  for (let i = 0; i < count; i++) {
    c.save();
    c.translate(452 + i * 186 * spacing, 112);
    c.scale(spacing, spacing);
    const metal = c.createLinearGradient(-38, -38, 38, 38);
    metal.addColorStop(0, "#708eaf");
    metal.addColorStop(0.45, "#fff8d6");
    metal.addColorStop(0.55, "#c3edff");
    metal.addColorStop(1, "#6083ad");
    c.fillStyle = i === count - 1 ? ice : metal;
    c.fill(new Path2D("M0 -72L56 0 0 72 -56 0Z"));
    c.fillStyle = ink;
    c.fillRect(-4, -44, 8, 88);
    c.restore();
  }
  const [title, caption] = slabLabel({ name, rarity });
  c.fillStyle = "#e1faff";
  c.font = "bold 48px sans-serif";
  c.fillText(title, 398, 260);
  c.textAlign = "right";
  c.fillText(caption, 1252, 260);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

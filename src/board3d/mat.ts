import * as THREE from "three";
import type { Layout } from "./board-layout";

export function labelPoint({ x, z, width, height, labelAt }: Layout["deck"], centerZ: number) {
  if (labelAt === "toward-center")
    return { x, z: z + (z < centerZ ? height / 2 + 0.36 : -height / 2 - 0.13) };
  return {
    x: x === 0 ? width / 2 + 0.68 : Math.sign(x) * (Math.abs(x) - width / 2 - 0.68),
    z: z + 0.1,
  };
}

export function createMat({ width, depth, centerZ, opponent, deck, discard, field }: Layout) {
  const canvas = document.createElement("canvas");
  canvas.width = width * 256;
  canvas.height = depth * 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("マットを描けません");
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.scale(256, 256);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 5);
  glow.addColorStop(0, "#443779");
  glow.addColorStop(1, "#121932");
  ctx.fillStyle = glow;
  ctx.fillRect(-width / 2, -depth / 2, width, depth);
  ctx.strokeStyle = "#9783eb";
  ctx.lineWidth = 0.012;
  ctx.strokeRect(-width / 2 + 0.12, -depth / 2 + 0.12, width - 0.24, depth - 0.24);
  ctx.translate(0, -centerZ);
  ctx.save();
  ctx.translate(0, 1.21);
  for (let i = 0; i < 16; i++) {
    ctx.rotate(Math.PI / 8);
    ctx.strokeStyle = "#baaaff55";
    ctx.strokeRect(-0.42, -0.42, 0.84, 0.84);
  }
  ctx.restore();
  ctx.fillStyle = "#e6d6ff";
  ctx.beginPath();
  ctx.moveTo(0, 0.88);
  ctx.lineTo(0.085, 1.14);
  ctx.lineTo(0.32, 1.21);
  ctx.lineTo(0.085, 1.28);
  ctx.lineTo(0, 1.54);
  ctx.lineTo(-0.085, 1.28);
  ctx.lineTo(-0.32, 1.21);
  ctx.lineTo(-0.085, 1.14);
  ctx.fill();
  ctx.font = "bold 80px sans-serif";
  ctx.textAlign = "center";
  for (const zone of [
    ...field,
    deck,
    discard,
    ...opponent.field,
    opponent.deck,
    opponent.discard,
  ]) {
    const { label, x, z, width: slotWidth, height: slotHeight } = zone;
    ctx.fillStyle = "#bcaaff27";
    ctx.beginPath();
    ctx.roundRect(x - slotWidth / 2, z - slotHeight / 2, slotWidth, slotHeight, 0.08);
    ctx.fill();
    ctx.setLineDash([0.065, 0.045]);
    ctx.stroke();
    ctx.fillStyle = "#ede5ff";
    if (!label) continue;
    const { x: labelX, z: labelZ } = labelPoint(zone, centerZ);
    ctx.save();
    ctx.scale(1 / 256, 1 / 256);
    ctx.fillText(label, labelX * 256, labelZ * 256);
    ctx.restore();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const side = new THREE.MeshStandardMaterial({ color: 0x524185 });
  const top = new THREE.MeshStandardMaterial({ map, roughness: 0.84 });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, 0.12, depth), [
    side,
    side,
    top,
    side,
    side,
    side,
  ]);
  mesh.position.set(0, -0.06, centerZ);
  mesh.receiveShadow = true;
  return {
    mesh,
    dispose() {
      mesh.geometry.dispose();
      side.dispose();
      top.dispose();
      map.dispose();
    },
  };
}

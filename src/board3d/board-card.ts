import * as THREE from "three";
import { createCardFace } from "../pack-opening/presentations/foil3d/card-mesh";
import { cardHeight } from "./board-layout";

function roundedCard() {
  const shape = new THREE.Shape();
  const r = 3 / 63;
  const x = 0.5 - r;
  const y = cardHeight / 2 - r;
  for (const [cx, cy, start] of [
    [x, y, 0],
    [-x, y, 1],
    [-x, -y, 2],
    [x, -y, 3],
  ] as const) {
    shape.absarc(cx, cy, r, (start * Math.PI) / 2, ((start + 1) * Math.PI) / 2, false);
  }
  shape.closePath();
  return shape;
}

export function createBack() {
  const canvas = document.createElement("canvas");
  canvas.width = 630;
  canvas.height = 880;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("裏面を描けません");
  ctx.fillStyle = "#141635";
  ctx.fillRect(0, 0, 630, 880);
  ctx.strokeStyle = "#b79bff";
  ctx.lineWidth = 6;
  ctx.strokeRect(28, 28, 574, 824);
  ctx.translate(315, 440);
  for (let i = 0; i < 24; i++) {
    ctx.rotate(Math.PI / 12);
    ctx.strokeStyle = i % 3 === 0 ? "#e6dcff" : "#7354ca";
    ctx.strokeRect(-165, -165, 330, 330);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshPhysicalMaterial({
    map,
    clearcoat: 1,
    clearcoatRoughness: 0.45,
    roughness: 0.56,
  });
}

export function createBoardCard(
  back: THREE.MeshPhysicalMaterial,
  rarity: Parameters<typeof createCardFace>[0]["rarity"],
  url: string,
) {
  const group = new THREE.Group();
  const shape = roundedCard();
  const body = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, { depth: 0.026, bevelEnabled: false }),
    new THREE.MeshStandardMaterial({ color: 0xfff9ec }),
  );
  body.position.z = -0.026;
  let layer = 0;
  body.castShadow = true;
  const face = createCardFace({ rarity }, url, false);
  face.mesh.position.z = 0.002;
  const reverse = new THREE.Mesh(new THREE.ShapeGeometry(shape), back);
  const { position, uv } = reverse.geometry.attributes;
  if (position && uv) {
    for (let i = 0; i < position.count; i++) {
      uv.setXY(i, position.getX(i) + 0.5, position.getY(i) / cardHeight + 0.5);
    }
  }
  reverse.rotation.y = Math.PI;
  reverse.position.z = -0.028;
  group.add(body, face.mesh, reverse);
  return {
    group,
    face,
    get artwork(): HTMLImageElement | undefined {
      if (face.status !== "ready") return undefined;
      const image = face.mesh.material.uniforms.art?.value.image;
      return image instanceof HTMLImageElement ? image : undefined;
    },
    setLayer(value: 0 | 1 | 2) {
      if (layer === value) return;
      layer = value;
      body.castShadow = layer === 0;
      group.traverse((node) => node.layers.set(layer));
    },
    dispose() {
      body.geometry.dispose();
      body.material.dispose();
      reverse.geometry.dispose();
      face.dispose();
    },
  };
}

export function createDeck(back: THREE.MeshPhysicalMaterial, count: number) {
  const depth = count * 0.012;
  const side = new THREE.MeshStandardMaterial({ color: 0xfaf4ff });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, cardHeight, depth), [
    side,
    side,
    side,
    side,
    back,
    side,
  ]);
  mesh.castShadow = true;
  return {
    mesh,
    depth,
    dispose() {
      mesh.geometry.dispose();
      side.dispose();
    },
  };
}

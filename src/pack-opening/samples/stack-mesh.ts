import * as THREE from "three";
import { pointerToLight, STATIC_LIGHT } from "../../shared/light";
import { type createCard, createCardFace } from "../presentations/foil3d/card-mesh";
import type { Point } from "../presentations/foil3d/cut";
import { cardHeight, flipPose, stackSlot } from "./stack";

// カードの角丸と同じ中心で、面の内側に細い帯を重ねる。
function outline(path: THREE.Path, inset: number) {
  const r = 3 / 63 - inset,
    x = 0.5 - 3 / 63,
    y = cardHeight / 2 - 3 / 63;
  const half = Math.PI / 2;
  path.absarc(x, y, r, 0, half, false);
  path.absarc(-x, y, r, half, 2 * half, false);
  path.absarc(-x, -y, r, 2 * half, 3 * half, false);
  path.absarc(x, -y, r, 3 * half, 4 * half, false);
  path.closePath();
}
function rim(index: number) {
  const shape = new THREE.Shape();
  outline(shape, 0);
  const hole = new THREE.Path();
  outline(hole, 0.012);
  shape.holes.push(hole);
  const geometry = new THREE.ShapeGeometry(shape);
  const points = geometry.getAttribute("position");
  const colors: number[] = [];
  for (let i = 0; i < points.count; i++) {
    const hue = index * 0.17 + (points.getX(i) + points.getY(i)) * 0.28;
    colors.push(...new THREE.Color().setHSL(hue, 0.94, 0.68, THREE.SRGBColorSpace).toArray());
  }
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true }),
  );
}

type DrawnCard = Parameters<typeof createCard>[0];
export function createStack(cards: DrawnCard[], imageUrl: (card: DrawnCard) => string) {
  const group = new THREE.Group();
  const layers = cards.map((drawn, index) => {
    const face = createCardFace(drawn, imageUrl(drawn));
    const edge = rim(index);
    edge.position.z = 0.001;
    face.mesh.add(edge);
    face.mesh.userData.cardId = drawn.id;
    group.add(face.mesh);
    return { face, edge };
  });
  function discard() {
    const layer = layers.shift();
    if (!layer) return;
    layer.face.mesh.removeFromParent();
    layer.face.dispose();
    layer.edge.geometry.dispose();
    layer.edge.material.dispose();
  }
  function draw(pointer: Point | undefined, turn: number, right: number, top: number) {
    const view = flipPose(turn, right, top);
    layers.forEach(({ face, edge }, i) => {
      const slot = stackSlot(i === 0 ? 0 : i - turn);
      face.mesh.position.set(slot.x, slot.y, slot.z);
      if (i !== 0) return;
      face.illuminate(
        pointer ? pointerToLight(pointer.x + 0.5, 0.5 - pointer.y / cardHeight) : STATIC_LIGHT,
      );
      face.mesh.position.x = view.x;
      face.mesh.position.y = view.y;
      face.mesh.rotation.z = view.angle;
      face.fade.value = view.fade;
      edge.material.opacity = view.fade;
    });
  }
  return {
    group,
    draw,
    discard,
    get topFace() {
      return layers[0]?.face;
    },
    get status() {
      if (layers.some(({ face }) => face.status === "error")) return "error";
      return layers.every(({ face }) => face.status === "ready") ? "ready" : "loading";
    },
    dispose() {
      while (layers.length) discard();
    },
  };
}

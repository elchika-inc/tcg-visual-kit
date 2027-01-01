import * as T from "three";
import type { CardRarity } from "../../../shared/domain/card";
import { cardFront } from "../../../shared/domain/card-face";
import { frame } from "../../domain/real-case/motion";
import { label } from "./label";

const rarities = ["ur", "sr", "r", "n", "sr"] as const;
function rim(inner: boolean) {
  const geometry = new T.ExtrudeGeometry(frame(inner), {
    depth: inner ? 0.104 : 0.16,
    bevelThickness: inner ? 0.008 : 0.028,
    bevelSize: inner ? 0.006 : 0.025,
    bevelSegments: 4,
    curveSegments: 14,
  }).center();
  const material = new T.MeshPhysicalMaterial({
    color: inner ? 0x8897ab : 0xd3dae5,
    transparent: true,
    opacity: inner ? 0.92 : 0.78,
    roughness: 0.16,
    metalness: inner ? 0.38 : 0.14,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    reflectivity: 0.95,
    envMapIntensity: 1.75,
  });
  return new T.Mesh(geometry, material);
}

export function housing(count: number = rarities.length, card?: { name: string; rarity: string }) {
  const group = new T.Group();
  const back = new T.Mesh(
    new T.BoxGeometry(2.18, 3.42, 0.018),
    new T.MeshStandardMaterial({ color: 0xc0c9d6, transparent: true, opacity: 0.7 }),
  );
  back.position.z = -0.076;
  const pane = new T.Mesh(
    new T.PlaneGeometry(2.14, 3.38),
    new T.MeshPhysicalMaterial({
      color: 0x667388,
      metalness: 1,
      blending: T.AdditiveBlending,
      transparent: true,
      opacity: 0.16,
      roughness: 0.025,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
      reflectivity: 1,
      envMapIntensity: 3,
      depthWrite: false,
    }),
  );
  pane.position.z = 0.11;
  pane.renderOrder = 3;
  const plate = new T.Mesh(
    new T.BoxGeometry(1.98, 0.44, 0.032),
    new T.MeshPhysicalMaterial({
      map: label(count, card?.rarity ?? rarities[0], count === 11 ? 0.4 : 1, card?.name),
      metalness: 0.2,
      roughness: 0.48,
      clearcoat: 0.18,
    }),
  );
  plate.position.set(0, 1.375, 0.015);
  const outer = rim(false);
  outer.renderOrder = 1;
  group.add(back, rim(true), outer, pane, plate);
  const pin = new T.Mesh(
    new T.CylinderGeometry(0.028, 0.028, 0.144, 32),
    new T.MeshStandardMaterial({
      color: 0x73849e,
      metalness: 0.8,
      roughness: 0.23,
      transparent: true,
      opacity: 0.9,
    }),
  );
  pin.rotation.x = Math.PI / 2;
  pin.renderOrder = 2;
  for (const x of [-1, 1])
    for (const y of [-1, 1]) {
      const stud = pin.clone();
      stud.position.set(x * 1.11, y * 1.73, 0.04);
      group.add(stud);
    }
  return group;
}

function card(rarity: CardRarity) {
  const map = new T.TextureLoader().load(cardFront(rarity));
  map.colorSpace = T.SRGBColorSpace;
  const outline = new T.Shape();
  const r = 0.08;
  for (let i = 0; i < 4; i++) {
    outline.absarc(
      i === 0 || i === 3 ? 0.95 - r : r - 0.95,
      i < 2 ? 1.35 - r : r - 1.35,
      r,
      (i * Math.PI) / 2,
      ((i + 1) * Math.PI) / 2,
      false,
    );
  }
  const geometry = new T.ShapeGeometry(outline);
  const position = geometry.getAttribute("position"),
    uv = geometry.getAttribute("uv");
  for (let i = 0; i < position.count; i++)
    uv.setXY(i, position.getX(i) / 1.9 + 0.5, position.getY(i) / 2.7 + 0.5);
  return new T.Mesh(geometry, new T.MeshBasicMaterial({ map, toneMapped: false }));
}

export function model() {
  const root = new T.Group(),
    slab = housing();
  const front = card(rarities[0]),
    rest = rarities.slice(1).map(card);
  root.add(slab, front, ...rest);
  return {
    root,
    slab,
    front,
    rest,
    dispose() {
      disposeGroup(root);
    },
  };
}

export function disposeGroup(root: T.Group) {
  const resources = new Set<T.BufferGeometry | T.Material | T.Texture>();
  root.traverse((mesh) => {
    if (!(mesh instanceof T.Mesh)) return;
    resources.add(mesh.geometry);
    resources.add(mesh.material);
    if (mesh.material.map) resources.add(mesh.material.map);
  });
  for (const resource of resources) resource.dispose();
}

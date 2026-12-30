import * as T from "three";
import { artwork, palette } from "../presentations/foil3d/story-art";
import type { Motion } from "./motion";

export function stack() {
  const group = new T.Group();
  const geometry = new T.PlaneGeometry(0.8, (0.8 * 880) / 630);
  const loader = new T.TextureLoader();
  const cards = (["sr", "ur", "n", "r", "sr"] as const).map((rarity, i) => {
    const map = loader.load(artwork(rarity.toUpperCase(), palette[rarity], 880));
    map.colorSpace = T.SRGBColorSpace;
    const material = new T.MeshBasicMaterial({ map, toneMapped: false });
    const card = new T.Mesh(geometry, material);
    card.position.z = (2 - i) * 0.005;
    group.add(card);
    return card;
  });
  function pose(s: Motion, bag: T.Group, distance: number) {
    poseStack(group, cards, s, bag, distance);
  }
  return {
    group,
    pose,
    dispose() {
      geometry.dispose();
      for (const card of cards) {
        card.material.map?.dispose();
        card.material.dispose();
      }
    },
  };
}

export function poseStack(
  group: T.Group,
  cards: T.Mesh[],
  s: Motion,
  bag: T.Group,
  distance: number,
) {
  const e = s.extract;
  const exit = T.MathUtils.smoothstep(e, 0.38, 0.94);
  const center = T.MathUtils.smoothstep(e, 0.72, 1);
  bag.position.y = -exit * distance * 0.44;
  bag.scale.setScalar(1 - center * 0.38);
  bag.visible = e < 0.96;
  group.visible = s.tear === 1;
  for (const [i, card] of cards.entries()) card.position.y = i * (0.003 + 0.013 * s.gape);
  group.position.y = T.MathUtils.lerp(-0.075 + 0.68 * Math.min(e, 0.46), -0.034, center);
  group.scale.setScalar(1 + center * 0.24);
  group.rotation.copy(bag.rotation);
}

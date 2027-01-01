import { DirectionalLight, Mesh, MeshPhysicalMaterial, PMREMGenerator } from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { label } from "../../pack-opening/infrastructure/real-case/label";
import { disposeGroup, housing } from "../../pack-opening/infrastructure/real-case/model";
import { cardName } from "../../shared/domain/card-face";
import type { SimulatorState } from "../application/simulator-state";
import type { SetCase } from "./card-stage";

export const caseScale = 1 / 1.9;
export const caseOffset = 0.26;

export function caseRarity(art: SimulatorState["art"]) {
  return art === "none" || art === "file" ? "n" : art;
}

export function connectCase(mount: SetCase) {
  let plate: MeshPhysicalMaterial | undefined;
  let rarity: ReturnType<typeof caseRarity> | undefined;
  return ({ cased, art }: SimulatorState) => {
    if (!cased) {
      if (plate) mount(null);
      plate = undefined;
      rarity = undefined;
      return;
    }
    const next = caseRarity(art);
    if (next === rarity) return;
    rarity = next;
    if (plate) {
      plate.map?.dispose();
      plate.map = label(1, next);
      return;
    }
    mount((scene, renderer, mesh) => {
      const slab = housing(1, { name: cardName, rarity: next });
      // housing の部品で絵を貼っているのは上の札だけ。
      for (const part of slab.children) {
        if (
          part instanceof Mesh &&
          part.material instanceof MeshPhysicalMaterial &&
          part.material.map
        ) {
          plate = part.material;
          break;
        }
      }
      slab.scale.setScalar(caseScale);
      // 札の下にカードを収め、カードの中心を軸にまとめて傾ける。
      slab.position.y = caseOffset * caseScale;
      mesh.add(slab);

      const room = new RoomEnvironment();
      const generator = new PMREMGenerator(renderer);
      const environment = generator.fromScene(room);
      generator.dispose();
      room.dispose();
      scene.environment = environment.texture;
      scene.environmentIntensity = 0.52;
      const light = new DirectionalLight(0xfff4eb, 1.35);
      light.position.set(-2, 3, 4);
      scene.add(light);

      return () => {
        mesh.remove(slab);
        disposeGroup(slab);
        scene.remove(light);
        scene.environment = null;
        scene.environmentIntensity = 1;
        environment.dispose();
      };
    });
  };
}

import { Group, MathUtils, type OrthographicCamera } from "three";
import { pointerToLight, STATIC_LIGHT } from "../../shared/light";
import type { createCard } from "../presentations/foil3d/card-mesh";
import type { Point } from "../presentations/foil3d/cut";
import { disposeGroup, housing } from "../real-case/model";
import { pose, tilt } from "../real-case/motion";
import { cardHeight } from "./stack";

// 見本のカード幅は 1。RealCase のカード幅 1.9 と外枠を同じ比率で縮める。
const unit = 0.49;

export function createResinCase(
  face: ReturnType<typeof createCard>,
  drawn: Parameters<typeof createCard>[0],
  count: number,
  camera: OrthographicCamera,
) {
  const group = new Group();
  const shell = housing(count, drawn);
  group.add(shell, face.mesh);
  face.fade.value = 1;
  return {
    group,
    draw(t: number, top: number, pointer: Point | undefined, reduced: boolean) {
      const at = pose(t, camera.right / top < 0.72, reduced);
      shell.position.set(0, at.y * unit, at.z * unit);
      shell.rotation.y = at.yaw;
      shell.scale.setScalar(at.scale * unit);
      const { card } = at;
      face.mesh.position.set(card.x * unit, card.y * unit, card.z * unit);
      face.mesh.scale.setScalar(
        MathUtils.lerp(1, 1.9 * card.scale * unit, MathUtils.smoothstep(at.p, 0, 0.55)),
      );
      face.illuminate(
        pointer ? pointerToLight(pointer.x + 0.5, 0.5 - pointer.y / cardHeight) : STATIC_LIGHT,
      );
      face.mesh.rotation.set(0, card.yaw, 0);
      const angle = t === 1 && pointer && !reduced ? tilt(-pointer.y, pointer.x) : { x: 0, y: 0 };
      group.rotation.set(angle.x, angle.y, 0);
    },
    dispose() {
      // カードは元の束または舞台が破棄する。
      disposeGroup(shell);
    },
  };
}

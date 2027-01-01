import { type Group, Matrix4, Vector3 } from "three";
import type { Run } from "../../application/staging/player";
import type { Pose } from "../../domain/staging/motion";
import { hitDirection, recoilAt } from "../../domain/staging/strike";

type Impact = { target: Group; age: number; direction: Vector3 };

// 盤面上の進行軸を基準に変形し、横向きのカードでも伸びる方向を保つ。
function stretchCard(group: Group, stretch: NonNullable<Pose["stretch"]>) {
  const { direction, forward, across } = stretch;
  const angle = Math.atan2(-direction.z, direction.x);
  group.updateMatrix();
  group.matrixAutoUpdate = false;
  const matrix = new Matrix4()
    .makeRotationY(angle)
    .scale(new Vector3(forward, 1, across))
    .multiply(new Matrix4().makeRotationY(-angle));
  group.matrix.premultiply(matrix).setPosition(group.position);
  group.matrixWorldNeedsUpdate = true;
}

export function createStrikeLayer(canvas: HTMLCanvasElement) {
  let enabled = false;
  let impact: Impact | undefined;
  let stretched: Group | undefined;
  let restore: (() => void) | undefined;
  return {
    begin(dt: number, preview: boolean, allowed: boolean) {
      enabled = allowed;
      // 着地前は攻撃のコマがある間だけ読み出す。中断された攻撃から反動を起こさない。
      if (!allowed || preview || (impact && impact.age < 0)) impact = undefined;
      if (impact) impact.age += dt;
      delete canvas.dataset.strike;
      delete canvas.dataset.recoil;
    },
    draw(run: Run, group: Group, pose: Pose, t: number, target: Group | undefined, push: boolean) {
      if (pose.stretch) {
        stretchCard(group, pose.stretch);
        stretched = group;
      }
      const seconds = t * run.motion.duration;
      canvas.dataset.strike = JSON.stringify({
        seconds,
        target: target && {
          p: target.position.toArray(),
          q: target.quaternion.toArray(),
          scale: target.scale.x,
        },
        scale: pose.scale,
        forward: pose.stretch?.forward ?? 1,
        across: pose.stretch?.across ?? 1,
      });
      const direction = hitDirection(run.to.position, run.view?.target);
      impact =
        enabled && push && target && direction
          ? { target, direction, age: seconds - run.motion.duration * run.motion.landing }
          : undefined;
    },
    react(light: (target: Group) => void) {
      if (!impact) return false;
      const { target, age, direction } = impact;
      const value = recoilAt(age, direction);
      if (!value) return false;
      canvas.dataset.recoil = JSON.stringify({ age, ...value });
      if (age > 0.285) {
        impact = undefined;
        return false;
      }
      if (age < 0) return false;
      const position = target.position.clone();
      const rotation = target.quaternion.clone();
      const scale = target.scale.clone();
      target.position.addScaledVector(direction, value.offset);
      target.rotateOnWorldAxis(new Vector3(0, 1, 0), value.angle);
      target.scale.multiplyScalar(value.scale);
      if (value.flash) light(target);
      restore = () => {
        target.position.copy(position);
        target.quaternion.copy(rotation);
        target.scale.copy(scale);
      };
      return true;
    },
    // 描画後に戻し、次の操作の始点に反動や変形を混ぜない。
    end() {
      restore?.();
      restore = undefined;
      if (stretched) stretched.matrixAutoUpdate = true;
      stretched = undefined;
    },
  };
}

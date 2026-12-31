import { type PerspectiveCamera, Quaternion, Vector3 } from "three";
import { cardHeight, type Layout, opponentHand } from "../board-layout";
import { isPose, poseAt, poseModes } from "./camera-pose";
export const originalCameraModes = ["なし", "寄る", "寄って揺れる", "傾く"] as const;
export const cameraModes = [...originalCameraModes, "衝撃", ...poseModes] as const;
export type CameraMode = (typeof cameraModes)[number];

export const cameraStrengths = ["弱", "中", "強"] as const;
export type CameraStrength = (typeof cameraStrengths)[number];

const limits = {
  弱: { zoom: 0.01, pan: 0.006, degrees: 0.5, shake: 0.003 },
  中: { zoom: 0.06, pan: 0.036, degrees: 2, shake: 0.008 },
  強: { zoom: 0.14, pan: 0.084, degrees: 4, shake: 0.015 },
};

export function cameraTiming(
  mode: CameraMode,
  { landing, duration }: { landing: number; duration: number },
  landingOnly: boolean,
) {
  // ドラッグ後の進みは着地から終了までを 0〜1 に引き伸ばした値。
  if ((mode === "衝撃" || isPose(mode)) && landingOnly)
    return { landing: 0, duration: duration * (1 - landing) };
  return { landing, duration };
}

const damping = 13;
const omega = Math.sqrt(420 - damping ** 2);
const peakTime = Math.atan(omega / damping) / omega;
function spring(seconds: number) {
  return Math.exp(-damping * seconds) * Math.sin(omega * seconds);
}

// 画面右・下を正とし、短辺に対するカメラの移動量を返す。
export function impactAt(
  t: number,
  landing: number,
  duration: number,
  strength: CameraStrength,
  dx = 0,
  dy = 1,
) {
  const seconds = (t - landing) * duration;
  if (!(t >= 0 && t < 1 && seconds >= 0 && Number.isFinite(seconds) && duration > 0))
    return { kickX: 0, kickY: 0, jitterX: 0, jitterY: 0, amplitude: 0 };
  const factor = strength === "弱" ? 1 : strength === "中" ? 2 : 4;
  const length = Math.hypot(dx, dy);
  const kick = (-0.003 * factor * spring(seconds)) / spring(peakTime);
  const amplitude = Math.max(0, 0.5 - 2.2 * seconds);
  const unit = 0.0035 * factor * amplitude;
  return {
    kickX: length && Number.isFinite(length) ? (kick * dx) / length : 0,
    kickY: length && Number.isFinite(length) ? (kick * dy) / length : kick,
    jitterX: (Math.sin(61 * seconds) + Math.sin(37 * seconds)) * unit,
    jitterY: (Math.sin(53 * seconds) + Math.cos(41 * seconds)) * unit,
    amplitude,
  };
}

export function offset(
  mode: CameraMode,
  t: number,
  landing: number,
  strength: CameraStrength = "弱",
) {
  const max = limits[strength];
  const amount = t > 0 && t < 1 ? Math.sin(Math.PI * t) ** 2 : 0;
  const u = (t - landing) / (1 - landing);
  const shake =
    mode === "寄って揺れる" && t > 0 && u >= 0 && u < 1
      ? max.shake * Math.cos(4 * Math.PI * u) * (1 - u) ** 2
      : 0;
  const push = mode === "寄る" || mode === "寄って揺れる" ? amount : 0;
  return {
    zoom: max.zoom * push,
    pan: max.pan * push,
    roll: mode === "傾く" ? (amount * Math.PI * max.degrees) / 180 : 0,
    shake,
  };
}

// 描画用の変換だけを戻す。行列は次の描画まで当たり判定に残す。
export function cameraRig(camera: PerspectiveCamera, target: Vector3) {
  const position = new Vector3(),
    rotation = new Quaternion(),
    focus = new Vector3();
  const corner = new Vector3();
  function fits({ width, depth, centerZ }: Layout) {
    camera.updateMatrixWorld();
    for (const x of [-width / 2, width / 2])
      for (const z of [centerZ - depth / 2, centerZ + depth / 2]) {
        corner.set(x, 0, z).project(camera);
        if (Math.max(Math.abs(corner.x), Math.abs(corner.y), Math.abs(corner.z)) > 1) return false;
      }
    return true;
  }
  const projected = new Vector3();
  function inside(center: Vector3) {
    projected.copy(center).project(camera);
    return Math.abs(projected.x) <= 1 && Math.abs(projected.y) <= 1;
  }
  function keepVisible(
    centers: readonly Vector3[],
    move: (ratio: number) => void,
    layout?: Layout,
  ) {
    camera.updateMatrixWorld();
    // 演出を足す前から画面外のカードは制約に含めない。
    const visible = centers.filter(inside);
    const withinFrame = () => (!layout || fits(layout)) && visible.every(inside);
    move(1);
    camera.updateMatrixWorld();
    if (withinFrame()) return 1;

    // 収まる側を残し、割合の誤差を 2^-20 以下にする。
    let low = 0;
    let high = 1;
    for (let i = 0; i < 20; i++) {
      const mid = (low + high) / 2;
      restore();
      move(mid);
      camera.updateMatrixWorld();
      if (withinFrame()) low = mid;
      else high = mid;
    }
    restore();
    move(low);
    return low;
  }
  function impact(
    t: number,
    landing: number,
    duration: number,
    strength: CameraStrength,
    point: Vector3,
    from?: Vector3,
  ) {
    if (!from) return impactAt(t, landing, duration, strength);
    camera.updateMatrixWorld();
    const start = focus.copy(from).project(camera);
    const end = projected.copy(point).project(camera);
    return impactAt(
      t,
      landing,
      duration,
      strength,
      (end.x - start.x) * camera.aspect,
      start.y - end.y,
    );
  }
  // 相手の手札は卓の奥端より先にある。枚数か奥端が変わったときに四隅を作り直す。
  let cachedEdge: number | undefined;
  let corners: Vector3[] = [];
  function handCorners(count: number, layout: Layout) {
    const edge = layout.centerZ - layout.depth / 2;
    if (cachedEdge === edge && corners.length === count * 4) return corners;
    cachedEdge = edge;
    corners = [];
    for (const { x, y, z, rotation } of opponentHand(count, layout)) {
      const sin = Math.sin(rotation);
      const cos = Math.cos(rotation);
      for (const dx of [-0.5, 0.5])
        for (const dy of [-cardHeight / 2, cardHeight / 2])
          corners.push(new Vector3(x + dx * cos - dy * sin, y, z - dx * sin - dy * cos));
    }
    return corners;
  }
  function applyPose(
    pose: ReturnType<typeof poseAt>,
    layout: Layout,
    centers: readonly Vector3[],
    handCount: number,
    peak?: ReturnType<typeof poseAt>,
  ) {
    const distance = position.distanceTo(target);
    const axis = new Vector3(1, 0, 0).applyQuaternion(rotation);
    function move(ratio: number, value = pose) {
      const angle = (value.tilt * ratio * Math.PI) / 180;
      camera.position
        .sub(target)
        .applyAxisAngle(axis, angle)
        .multiplyScalar(1 - value.zoom * ratio)
        .add(target);
      camera.rotateX(angle);
      const height =
        2 * distance * (1 - value.zoom * ratio) * Math.tan((camera.fov * Math.PI) / 360);
      camera.translateX(height * camera.aspect * value.x * ratio);
      camera.translateY(-height * value.y * ratio);
    }
    if (!(camera.aspect > 0 && Number.isFinite(camera.aspect))) return 0;
    if (peak) {
      const hand = opponentHand(handCount, layout).map(({ x, y, z }) => new Vector3(x, y, z));
      // 最大時の余白で全区間を縮め、入りと戻りの緩急を保つ。
      const ratio = keepVisible([...centers, ...hand], (amount) => move(amount, peak));
      restore();
      move(ratio);
      return ratio;
    }
    return keepVisible(handCorners(handCount, layout), move, layout);
  }
  function apply(
    mode: CameraMode,
    t: number,
    landing: number,
    point: Vector3,
    layout: Layout,
    strength: CameraStrength = "弱",
    centers: readonly Vector3[] = [],
    duration = 1,
    from?: Vector3,
    seconds = t * duration,
    handCount = 0,
  ) {
    position.copy(camera.position);
    rotation.copy(camera.quaternion);
    if (isPose(mode)) {
      const pose = poseAt(
        mode,
        seconds,
        landing * duration,
        duration,
        strength,
        point.x,
        point.z - layout.centerZ,
      );
      const peak =
        mode === "震える" || mode === "卓に着く"
          ? undefined
          : poseAt(
              mode,
              duration,
              landing * duration,
              duration,
              strength,
              point.x,
              point.z - layout.centerZ,
            );
      const ratio = applyPose(pose, layout, centers, handCount, peak);
      return {
        t,
        seconds,
        ratio,
        tilt: pose.tilt * ratio,
        zoom: pose.zoom * ratio,
        x: pose.x * ratio,
        y: pose.y * ratio,
      };
    }
    const { zoom, pan, roll, shake } = offset(mode, t, landing, strength);
    const hit = mode === "衝撃" ? impact(t, landing, duration, strength, point, from) : undefined;
    let applied = 1;
    function move(ratio: number) {
      applied = ratio;
      if (hit) {
        const short =
          2 *
          position.distanceTo(target) *
          Math.tan((camera.fov * Math.PI) / 360) *
          Math.min(1, camera.aspect);
        camera.translateX(short * (hit.kickX + hit.jitterX) * ratio);
        camera.translateY(-short * (hit.kickY + hit.jitterY) * ratio);
      }
      if (zoom) {
        const distance = position.distanceTo(target);
        camera.position.lerp(target, zoom * ratio);
        // 真上からでも画面の上下を保つように、注視点と視点を一緒にずらす。
        camera.position.addScaledVector(focus.subVectors(point, target), pan * ratio);
        const short =
          2 * distance * Math.tan((camera.fov * Math.PI) / 360) * Math.min(1, camera.aspect);
        camera.translateX(short * shake * ratio);
      }
      if (roll) camera.rotateZ(roll * ratio);
    }
    if (strength !== "弱") keepVisible(centers, move);
    else fitCorners();
    if (hit)
      return {
        seconds: (t - landing) * duration,
        kickX: hit.kickX * applied,
        kickY: hit.kickY * applied,
        jitterX: hit.jitterX * applied,
        jitterY: hit.jitterY * applied,
      };
    function fitCorners() {
      move(1);
      // 利用者が余白を狭めた場合は、四隅が収まるまで演出だけを半減する。
      for (let i = 0; i < 5; i++) {
        if (fits(layout)) return;
        applied *= 0.5;
        camera.position.lerp(position, 0.5);
        camera.quaternion.slerp(rotation, 0.5);
      }
      applied = 0;
      restore();
    }
  }
  function restore() {
    camera.position.copy(position);
    camera.quaternion.copy(rotation);
  }
  return { apply, restore };
}
export const cameraActions = ["play", "attack", "effect"] as const;

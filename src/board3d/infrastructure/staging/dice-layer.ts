import * as THREE from "three";
import { diceAt, edge, faceOrder, type rolls } from "../../domain/staging/dice";
import type { observeStage } from "./effect-layer";

type Stats = ReturnType<typeof observeStage>;
type Result = (typeof rolls)[number];

function faceMaterial(face: number, stats: Stats) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("サイコロの面を描けません");
  ctx.fillStyle = "#f3edca";
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = "#14121f";
  const dot = (x: number, y: number) => {
    ctx.beginPath();
    ctx.arc(x, y, 10, 0, 2 * Math.PI);
    ctx.fill();
  };
  if (face % 2) dot(64, 64);
  if (face >= 2) {
    dot(32, 32);
    dot(96, 96);
  }
  if (face >= 4) {
    dot(96, 32);
    dot(32, 96);
  }
  if (face === 6) {
    dot(32, 64);
    dot(96, 64);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshStandardMaterial({ map, transparent: true });
  if (stats) {
    stats.created.materials++;
    stats.created.textures++;
    material.addEventListener("dispose", () => stats.disposed.materials++);
    map.addEventListener("dispose", () => stats.disposed.textures++);
  }
  return material;
}

function makePair(scene: THREE.Scene, stats: Stats) {
  const geometry = new THREE.BoxGeometry(edge, edge, edge);
  if (stats) {
    stats.created.geometries++;
    geometry.addEventListener("dispose", () => stats.disposed.geometries++);
  }
  const materials = faceOrder.map((face) => faceMaterial(face, stats));
  const cubes = [new THREE.Mesh(geometry, materials), new THREE.Mesh(geometry, materials)] as const;
  scene.add(...cubes);
  return {
    cubes,
    materials,
    dispose() {
      scene.remove(...cubes);
      geometry.dispose();
      for (const material of materials) {
        material.map?.dispose();
        material.dispose();
      }
    },
  };
}

export function createDiceLayer(scene: THREE.Scene, canvas: HTMLCanvasElement, stats: Stats) {
  let active:
    | { pair: ReturnType<typeof makePair>; result: Result; reduced: boolean; age: number }
    | undefined;
  let label: HTMLDivElement | undefined;

  function hideLabel() {
    if (!label) return;
    label.remove();
    label = undefined;
    if (stats) stats.disposed.elements++;
  }
  function dispose() {
    hideLabel();
    active?.pair.dispose();
    delete canvas.dataset.dice;
    active = undefined;
  }
  function showLabel(text: string, camera: THREE.Camera) {
    if (!active) return;
    if (!label) {
      label = document.createElement("div");
      label.className = "dice-label";
      label.textContent = text;
      canvas.after(label);
      if (stats) stats.created.elements++;
    }
    const [left, right] = active.pair.cubes;
    const point = left.position.clone().lerp(right.position, 0.5);
    point.add(new THREE.Vector3(0, edge, 0).applyQuaternion(camera.quaternion)).project(camera);
    label.style.left = `${(1 + point.x) * 50}%`;
    label.style.top = `${canvas.offsetTop + ((1 - point.y) * canvas.clientHeight) / 2}px`;
  }
  return {
    start(result: Result, reduced: boolean) {
      if (active) return false;
      active = { pair: makePair(scene, stats), result, reduced, age: 0 };
      return true;
    },
    update(
      dt: number,
      reduced: boolean,
      inspecting: boolean,
      camera: THREE.Camera,
      centerZ: number,
    ) {
      if (!active) return;
      active.age += dt;
      const frame = diceAt(active.result, active.age, active.reduced);
      if (!frame || inspecting || (reduced && !active.reduced)) return dispose();
      // カメラの右方向を卓に投影し、反対側から見ても左が「あなた」になるようにする。
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
      const yaw = Math.atan2(-right.z, right.x);
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      for (const i of [0, 1] as const) {
        const cube = active.pair.cubes[i];
        const pose = frame.poses[i];
        cube.position.set(
          pose.x * cos + pose.offset * sin,
          pose.y,
          centerZ + pose.offset * cos - pose.x * sin,
        );
        cube.rotation.set(pose.pitch, yaw, pose.roll, "YXZ");
      }
      for (const material of active.pair.materials) material.opacity = frame.opacity;
      if (frame.label) showLabel(frame.label, camera);
      else hideLabel();
      canvas.dataset.dice = JSON.stringify({
        faces: active.result.faces,
        label: frame.label,
        age: active.age,
      });
      return `サイコロ:${active.age.toFixed(3)}`;
    },
    dispose,
  };
}

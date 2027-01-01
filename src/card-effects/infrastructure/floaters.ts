import * as THREE from "three";
import type { Floater } from "../application/simulator-state";
import { floaterPose } from "../domain/floater-motion";
import type { StageObject } from "./card-stage";

export const counts = { なし: 0, 紙片: 12, 輪: 8, 星: 16 } as const;

function star() {
  const shape = new THREE.Shape();
  shape.moveTo(0.038, 0);
  for (let i = 1; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    const radius = i % 2 === 0 ? 0.038 : 0.012;
    shape.lineTo(radius * Math.cos(angle), radius * Math.sin(angle));
  }
  return new THREE.ShapeGeometry(shape);
}

export function createFloaters(kind: Floater): StageObject | null {
  if (kind === "なし") return null;
  const geometry =
    kind === "紙片"
      ? new THREE.PlaneGeometry(0.038, 0.058)
      : kind === "輪"
        ? new THREE.RingGeometry(0.026, 0.034, 32)
        : star();
  const material = new THREE.MeshBasicMaterial({
    color: { 紙片: 0xffefd3, 輪: 0xffcf56, 星: 0xffffff }[kind],
    side: THREE.DoubleSide,
    // カードの深度はそのまま使い、星同士は光を重ねる。
    ...(kind === "星" && {
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.72,
    }),
  });
  const object = new THREE.Group();
  for (let i = 0; i < counts[kind]; i++) object.add(new THREE.Mesh(geometry, material));
  return {
    object,
    update(tilt, seconds, halfWidth, halfHeight) {
      object.children.forEach((mesh, index) => {
        const pose = floaterPose(index, seconds, tilt, halfWidth, halfHeight);
        mesh.position.set(pose.x, pose.y, pose.z);
        mesh.rotation.set(0, 0.65 * Math.sin(pose.rotation), pose.rotation);
      });
    },
    dispose() {
      object.clear();
      geometry.dispose();
      material.dispose();
    },
  };
}

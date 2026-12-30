import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { pointerToLight, STATIC_LIGHT } from "../../shared/light";
import type { createCard } from "../presentations/foil3d/card-mesh";
import type { Point } from "../presentations/foil3d/cut";
import { centerY, slabHeight, slabLabel, slabPose, slabTilt, slabWidth } from "./slab";
import { cardHeight } from "./stack";

function labelTexture(card: Parameters<typeof createCard>[0]) {
  const canvas = document.createElement("canvas");
  canvas.width = 1040;
  canvas.height = 180;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("札を描画できません");
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, 1040, 180);
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const [name, rarity] = slabLabel(card);
  ctx.font = "bold 76px sans-serif";
  ctx.fillText(name, 520, 52, 980);
  ctx.font = "56px sans-serif";
  ctx.fillText(rarity, 520, 132, 980);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function createSlab(
  face: ReturnType<typeof createCard>,
  drawn: Parameters<typeof createCard>[0],
) {
  const group = new THREE.Group();
  const shell = new THREE.Group();
  const back = new THREE.Mesh(
    new RoundedBoxGeometry(slabWidth, slabHeight, 0.08, 4, 0.04),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.32 }),
  );
  back.position.z = -0.055;
  const map = labelTexture(drawn);
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(1.04, 0.18),
    new THREE.MeshBasicMaterial({ map }),
  );
  label.position.set(0, slabHeight / 2 - 0.12, -0.01);
  // 用紙と背板はカードの奥を通し、手前の透明板にだけ反射を描く。
  const shine = { value: -1 };
  const glass = new THREE.Mesh(
    new RoundedBoxGeometry(slabWidth, slabHeight, 0.04, 4, 0.02),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { shine },
      vertexShader: `
        varying vec2 local;
        void main(){
          local=position.xy;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `
        varying vec2 local;
        uniform float shine;
        void main(){
          vec2 uv=local/vec2(${slabWidth},${slabHeight})+.5;
          float diagonal=(uv.x+uv.y)*.5;
          float reflection=.025+.055*smoothstep(.55,.9,diagonal);
          float band=1.-smoothstep(.0,.065,abs(diagonal-shine));
          gl_FragColor=vec4(1.,1.,1.,reflection+.6*band);
        }`,
    }),
  );
  glass.position.z = 0.03;
  glass.renderOrder = 2;
  shell.add(back, label, glass);
  group.add(shell, face.mesh);
  face.mesh.position.set(0, 0, 0);
  face.mesh.scale.setScalar(1);
  face.fade.value = 1;
  return {
    group,
    draw(t: number, top: number, pointer: Point | undefined, reduced: boolean) {
      const pose = slabPose(t, top, reduced);
      group.scale.setScalar(pose.scale);
      shell.position.y = centerY + pose.y;
      shine.value = pose.shine ?? -1;
      const tilt = slabTilt(t === 1 ? pointer : undefined, reduced);
      group.rotation.set(tilt.x, tilt.y, 0);
      face.illuminate(
        pointer ? pointerToLight(pointer.x + 0.5, 0.5 - pointer.y / cardHeight) : STATIC_LIGHT,
      );
      face.mesh.rotation.set(0, 0, 0);
    },
    dispose() {
      for (const part of [back, label, glass]) {
        part.geometry.dispose();
        part.material.dispose();
      }
      map.dispose();
    },
  };
}

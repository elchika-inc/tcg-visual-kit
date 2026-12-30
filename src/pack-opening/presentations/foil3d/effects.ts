import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import type { Cut, Point } from "./cut";

export function createEffects(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
) {
  const composer = new EffectComposer(renderer);
  const bloom = new UnrealBloomPass(renderer.getSize(new THREE.Vector2()), 0.26, 0.22, 0.77);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const count = 96;
  const positions = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  const sparks = new THREE.Points(
    new THREE.BufferGeometry().setAttribute("position", positions),
    new THREE.PointsMaterial({
      size: 3 * renderer.getPixelRatio(),
      sizeAttenuation: false,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const flakes = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.032, 0.015),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false }),
    36,
  );
  for (let i = 0; i < flakes.count; i++) {
    flakes.setColorAt(i, new THREE.Color([0xffdfa3, 0x99edff, 0xc0afff][i % 3]));
  }
  for (const mesh of [sparks, flakes]) {
    mesh.frustumCulled = false;
    mesh.visible = false;
    scene.add(mesh);
  }
  // 切った直後のフレームで粒のシェーダーを初めてコンパイルしないようにする。
  renderer.compile(scene, camera);
  const instance = new THREE.Object3D();
  const particles = Array.from({ length: count + flakes.count }, () => ({
    start: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    spin: 0,
  }));
  let started = 0;

  function update(now: number) {
    if (!sparks.visible) return;
    const t = Math.max(0, (now - started) / 760);
    if (t >= 1) {
      sparks.visible = flakes.visible = false;
      return;
    }
    sparks.material.opacity = (1 - t) ** 2;
    flakes.material.opacity = 1 - t * t;
    for (const [i, { start, velocity, spin }] of particles.entries()) {
      if (i === count && !flakes.visible) break;
      const p = instance.position.copy(start).addScaledVector(velocity, t);
      if (i < count) {
        positions.setXYZ(i, p.x, p.y - 0.42 * t * t, p.z);
      } else {
        p.y -= 2.1 * t * t;
        instance.rotation.set(spin * t, spin * t * 0.6, spin * (t + 1));
        instance.updateMatrix();
        flakes.setMatrixAt(i - count, instance.matrix);
      }
    }
    positions.needsUpdate = true;
    if (flakes.visible) flakes.instanceMatrix.needsUpdate = true;
  }

  return {
    cut(origin: Point, { direction, width }: Cut, rotation: THREE.Quaternion, now: number) {
      started = now;
      sparks.visible = flakes.visible = true;
      sparks.material.color.setRGB(4, 2.8, 1.6);
      for (const [i, particle] of particles.entries()) {
        // 端まで均等に散らし、袋の傾きを発生位置に反映する。
        const u = i < count ? i / (count - 1) : (i - count) / (flakes.count - 1);
        particle.start
          .set(origin.x + direction.x * width * u, origin.y + direction.y * width * u, 0)
          .applyQuaternion(rotation);
        particle.start.z = 0.42;
        particle.velocity.set(
          (u - 0.5) * 1.25 + Math.random() - 0.5,
          Math.random() * 1.65 - 0.55,
          0,
        );
        particle.spin = 8 + Math.random() * 18;
      }
    },
    reveal(rarity: "sr" | "ur", now: number) {
      started = now;
      sparks.visible = true;
      flakes.visible = false;
      if (rarity === "ur") sparks.material.color.setRGB(5, 2.6, 0.6);
      else sparks.material.color.setRGB(1.3, 3, 5);
      for (const { start, velocity } of particles) {
        const angle = Math.random() * 2 * Math.PI;
        velocity.set(Math.cos(angle), (Math.sin(angle) * 88) / 63, 0);
        start.copy(velocity).multiplyScalar(0.45);
        start.z = 0.42;
        velocity.multiplyScalar(0.4 + Math.random() * 0.7);
      }
    },
    resize(w: number, h: number) {
      composer.setSize(w, h);
    },
    render(now: number) {
      update(now);
      composer.render();
    },
    dispose() {
      for (const pass of composer.passes) pass.dispose();
      // three r180 の UnrealBloomPass.dispose は抽出用の材質を解放しない。
      bloom.materialHighPassFilter.dispose();
      composer.dispose();
      flakes.dispose();
      for (const mesh of [sparks, flakes]) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}

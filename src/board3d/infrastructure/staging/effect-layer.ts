import * as THREE from "three";
import {
  canFlash,
  type EffectMode,
  flashOpacity,
  flybyAt,
  lengths,
  particleAt,
  particleCount,
  parts,
  plateOpacity,
  progress,
  ringAt,
} from "../../domain/staging/effects";
import { lead } from "../../domain/staging/strike-effects";
import { createContactLayer } from "./contact-layer";
import { createSlashLayer } from "./slash-layer";
import type { StrikeContext } from "./strike-effects-layer";

function counts() {
  return { geometries: 0, materials: 0, textures: 0, elements: 0 };
}

// 検査側だけが記録を保持する。閉じた舞台への参照は渡さない。
export function observeStage() {
  const listener = (window as Window & { onBoardStage?: (stats: StageStats) => void }).onBoardStage;
  if (!listener) return;
  const stats = { created: counts(), disposed: counts(), frames: 0, closed: false };
  listener(stats);
  return stats;
}
type StageStats = {
  created: ReturnType<typeof counts>;
  disposed: ReturnType<typeof counts>;
  frames: number;
  closed: boolean;
};

function pool<T extends THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>>(
  scene: THREE.Scene,
  make: () => T,
) {
  const slots: { mesh: T; age: number }[] = [];
  return {
    start(point: THREE.Vector3, age: number) {
      const slot =
        slots.find((s) => !s.mesh.visible) ?? (slots.length === 4 ? slots[0] : undefined);
      const next = slot ?? { mesh: make(), age };
      if (slot) slots.splice(slots.indexOf(slot), 1);
      else scene.add(next.mesh);
      slots.push(next);
      next.age = age;
      next.mesh.position.set(point.x, 0.08, point.z);
      next.mesh.visible = true;
    },
    slots,
    update(part: "輪" | "粒", labels: string[], apply: (mesh: T, age: number) => void) {
      for (const { mesh, age } of slots) {
        if (!mesh.visible) continue;
        const t = progress(part, age);
        mesh.visible = t !== undefined;
        if (t === undefined) continue;
        apply(mesh, age);
        labels.push(`${part}:${t}`);
      }
    },
    dispose() {
      for (const { mesh } of slots) {
        scene.remove(mesh);
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}
export function createEffectLayer(scene: THREE.Scene, stats?: StageStats) {
  function track<T extends THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>>(mesh: T) {
    if (stats) {
      stats.created.geometries++;
      stats.created.materials++;
      mesh.geometry.addEventListener("dispose", () => stats.disposed.geometries++);
      mesh.material.addEventListener("dispose", () => stats.disposed.materials++);
    }
    return mesh;
  }
  const contacts = createContactLayer(scene, track, (texture) => {
    if (!stats) return;
    stats.created.textures++;
    texture.addEventListener("dispose", () => stats.disposed.textures++);
  });
  const slashes = createSlashLayer(scene, track);
  const style = { transparent: true, depthTest: false, depthWrite: false };
  const rings = pool(scene, () => {
    const ring = track(
      new THREE.Mesh(
        new THREE.RingGeometry(0.92, 1, 96),
        new THREE.MeshBasicMaterial({ ...style, color: 0xd5baff }),
      ),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.renderOrder = 100;
    return ring;
  });
  const particles = pool(scene, () => {
    const mesh = track(
      new THREE.InstancedMesh(
        new THREE.OctahedronGeometry(0.047),
        new THREE.MeshBasicMaterial({ ...style, color: 0xf7eaff }),
        particleCount,
      ),
    );
    mesh.renderOrder = 101;
    mesh.frustumCulled = false;
    return mesh;
  });
  const translation = new THREE.Matrix4();
  function moveParticles(mesh: THREE.InstancedMesh, age: number) {
    for (let i = 0; i < particleCount; i++) {
      const { x, y, z } = particleAt(i, age);
      mesh.setMatrixAt(i, translation.makeTranslation(x, y, z));
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  let white: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | undefined;
  let flashes: number[] = [];
  const peakAge = lengths.光 / 2;
  let peaks: number[] = [];
  // 速度を変えると山の間隔が縮む。山を越えたコマから実時間で1秒は枠を残す。
  function advanceFlashes(dt: number, allowed: boolean) {
    peaks = peaks.filter((time) => clock - time < 1);
    for (const age of flashes) {
      if (age < peakAge && (!allowed || age + dt >= peakAge)) peaks.push(clock);
    }
    flashes = allowed
      ? flashes.map((age) => age + dt).filter((age) => progress("光", age) !== undefined)
      : [];
  }
  let previous: number | undefined;
  let clock = 0;
  let preview = false;
  function startFlash(age: number) {
    const pending = flashes.filter((t) => t < peakAge).length;
    if (!preview && !canFlash(clock, previous, age, peaks.length + pending)) return;
    if (!preview) previous = clock;
    if (!white) {
      white = track(
        new THREE.Mesh(
          new THREE.PlaneGeometry(2, 2),
          new THREE.MeshBasicMaterial({ ...style, color: 0xffffff }),
        ),
      );
      white.position.z = -1;
    }
    flashes.push(age);
  }
  // 動作が続いているカードだけがそのコマの板を可視に戻す。
  const plates = new Map<number, THREE.Mesh<THREE.ShapeGeometry, THREE.MeshBasicMaterial>>();
  function releasePlate(id: number) {
    const mesh = plates.get(id);
    if (!mesh) return;
    scene.remove(mesh);
    mesh.geometry.dispose();
    mesh.material.dispose();
    plates.delete(id);
  }
  function makeFlyby() {
    return Array.from({ length: 7 }, (_, i) => {
      const geometry =
        i === 0
          ? new THREE.OctahedronGeometry(0.19)
          : new THREE.PlaneGeometry(0.21, 0.16 - 0.018 * i);
      const material = new THREE.MeshBasicMaterial({
        ...style,
        color: 0xf08a24,
        blending: THREE.AdditiveBlending,
        opacity: i === 0 ? 1 : 0.84 - 0.12 * i,
      });
      const mesh = track(new THREE.Mesh(geometry, material));
      mesh.name = i === 0 ? "飛来" : "飛来の尾";
      mesh.renderOrder = 102;
      scene.add(mesh);
      return mesh;
    });
  }
  const flights: { point: THREE.Vector3; age: number }[] = [];
  const trails: ReturnType<typeof makeFlyby>[] = [];
  function trimFlybys(count: number) {
    for (const pieces of trails.splice(count)) {
      for (const mesh of pieces) {
        scene.remove(mesh);
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    }
  }
  function updateFlybys(camera: THREE.PerspectiveCamera, labels: string[]) {
    // 連続した着地は別々に進める。停止画でも同じ組数なら描画用の物を再利用する。
    let count = 0;
    for (const flight of flights) {
      const pose = flybyAt(flight.point, camera, flight.age);
      if (!pose) continue;
      flights[count] = flight;
      const pieces = trails[count] ?? makeFlyby();
      trails[count] = pieces;
      count++;
      // カメラに正対させた板を、投影した進行方向に沿って後ろへ並べる。
      for (const [i, mesh] of pieces.entries()) {
        mesh.position.copy(pose.position);
        mesh.quaternion.copy(camera.quaternion);
        mesh.rotateZ(pose.angle);
        if (i) mesh.translateX(-0.21 * i);
      }
      labels.push(`飛来:${progress("飛来", flight.age)}`);
    }
    flights.length = count;
    if (trails.length > count) trimFlybys(count);
  }
  let enabled = false;
  return {
    begin(dt: number, clear: boolean, allowed: boolean, realSeconds: number) {
      enabled = allowed;
      const resetEffects = clear || !allowed;
      contacts.begin(dt, resetEffects);
      slashes.begin(dt, resetEffects);
      if (resetEffects) flights.length = 0;
      else for (const flight of flights) flight.age += dt;
      for (const mesh of plates.values()) mesh.visible = false;
      clock += realSeconds;
      preview = clear;
      if (preview) flashes = [];
      else advanceFlashes(dt, allowed);
      for (const slot of [...rings.slots, ...particles.slots]) {
        if (resetEffects) slot.mesh.visible = false;
        slot.age += dt;
      }
    },
    plate(id: number, group: THREE.Group, age: number) {
      const opacity = plateOpacity(age);
      if (!enabled || !opacity) return;
      let mesh = plates.get(id);
      if (!mesh) {
        // 裏面と同じ角丸の輪郭を使い、材質と寿命はカードから独立させる。
        const back = group.children.find(
          (o) => o instanceof THREE.Mesh && o.geometry instanceof THREE.ShapeGeometry,
        );
        if (!(back instanceof THREE.Mesh)) return;
        mesh = track(
          new THREE.Mesh<THREE.ShapeGeometry, THREE.MeshBasicMaterial>(
            back.geometry.clone(),
            new THREE.MeshBasicMaterial({ ...style, toneMapped: false }),
          ),
        );
        mesh.name = "光の板";
        mesh.renderOrder = 99;
        plates.set(id, mesh);
        scene.add(mesh);
      }
      mesh.visible = true;
      mesh.position.copy(group.position);
      mesh.quaternion.copy(group.quaternion);
      mesh.translateZ(0.002);
      mesh.material.opacity = opacity;
    },
    start(
      mode: EffectMode,
      point: THREE.Vector3,
      age: number,
      direction?: THREE.Vector3,
      rotation = 0,
      context?: StrikeContext,
    ) {
      if (!enabled) return;
      for (const part of parts(mode, context?.action, !!context?.origin)) {
        if (progress(part, part === "光の矢" ? age + lead : age) === undefined) continue;
        switch (part) {
          case "光の矢":
          case "破片":
          case "はがれる":
          case "打ち消し":
          case "縁を走る光":
          case "二重の輪":
          case "印":
          case "火花":
          case "縁から散る":
          case "立ちのぼる":
            contacts.start(part, point, age, rotation, context);
            break;
          case "紙片":
            slashes.start({ point, age, direction });
            break;
          case "飛来":
            flights.push({ point, age });
            break;
          case "光":
            startFlash(age);
            break;
          case "輪":
            rings.start(point, age);
            break;
          case "粒":
            particles.start(point, age);
            break;
        }
      }
    },
    update(camera: THREE.PerspectiveCamera, soft = false) {
      const labels: string[] = [];
      for (const [id, mesh] of plates) {
        if (!mesh.visible) releasePlate(id);
        else labels.push(`光の板:${mesh.material.opacity}`);
      }
      rings.update("輪", labels, (mesh, age) => {
        const { radius, opacity } = ringAt(age);
        mesh.scale.setScalar(radius);
        mesh.material.opacity = opacity;
      });
      particles.update("粒", labels, (mesh, age) => {
        moveParticles(mesh, age);
        mesh.material.opacity = particleAt(0, age).opacity;
      });
      updateFlybys(camera, labels);
      contacts.update(camera, labels, soft);
      slashes.update(camera, labels);
      if (white) white.material.opacity = flashOpacity(flashes);
      for (const age of flashes) labels.push(`光:${progress("光", age)}`);
      return labels.join(",");
    },
    drawFlash(renderer: THREE.WebGLRenderer, flat: THREE.OrthographicCamera) {
      if (!white?.material.opacity) return 0;
      renderer.render(white, flat);
      return white.material.opacity;
    },
    dispose() {
      for (const id of plates.keys()) releasePlate(id);
      contacts.dispose();
      slashes.dispose();
      trimFlybys(0);
      rings.dispose();
      for (const { mesh } of particles.slots) mesh.dispose();
      particles.dispose();
      white?.geometry.dispose();
      white?.material.dispose();
    },
  };
}

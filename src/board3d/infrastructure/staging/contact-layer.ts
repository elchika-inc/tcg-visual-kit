import * as THREE from "three";
import { cardHeight } from "../../domain/board-layout";
import {
  columnAt,
  doubleRingAt,
  light,
  orange,
  sealAt,
  showers,
  waveAt,
} from "../../domain/staging/contact";
import {
  type ContactMode,
  type Part,
  progress,
  type StrikeMode,
  strikeModes,
} from "../../domain/staging/effects";
import { lead } from "../../domain/staging/strike-effects";
import { type Shape, softTextures } from "./soft-textures";
import { drawStrike, type StrikeContext } from "./strike-effects-layer";

function isStrike(mode: ContactMode | StrikeMode): mode is StrikeMode {
  return strikeModes.some((name) => name === mode);
}
type Piece = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
type Track = (mesh: Piece) => Piece;
type Hit = StrikeContext & {
  mode: ContactMode | StrikeMode;
  point: THREE.Vector3;
  age: number;
  rotation: number;
};

// 頂点のアルファを補間し、画像を読み込まずに粒と柱の明暗を付ける。
function gradient(dot: boolean) {
  const geometry = new THREE.PlaneGeometry(1, 1, dot ? 20 : 2, dot ? 20 : 12);
  const pos = geometry.getAttribute("position");
  const colors = [];
  for (let i = 0; i < pos.count; i++) {
    const x = 2 * Math.abs(pos.getX(i)),
      y = pos.getY(i) + 0.5;
    const r = Math.hypot(x, 2 * y - 1);
    const alpha =
      r <= 0.2
        ? 1 - 2 * r
        : r <= 0.5
          ? 0.6 - ((r - 0.2) * 0.44) / 0.3
          : Math.max(0, 0.32 * (1 - r));
    colors.push(1, 1, 1, dot ? alpha : (1 - x) * (1 - y));
  }
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 4));
  return geometry;
}

function createGroup(scene: THREE.Scene, track: Track, textures: ReturnType<typeof softTextures>) {
  let soft = false;
  const root = new THREE.Group();
  scene.add(root);
  const pools = {
    softRing: [] as Piece[],
    softPlane: [] as Piece[],
    panel: [] as Piece[],
    ring: [] as Piece[],
    ray: [] as Piece[],
    dot: [] as Piece[],
    column: [] as Piece[],
  };
  const used = { softRing: 0, softPlane: 0, panel: 0, ring: 0, ray: 0, dot: 0, column: 0 };
  function geometryFor(kind: keyof typeof pools) {
    if (kind === "ring") return new THREE.RingGeometry(0.5, 1, 96);
    if (kind === "softRing") {
      const geometry = new THREE.RingGeometry(0.5, 1, 96);
      const uv = geometry.getAttribute("uv");
      // 内周から外周までを絵の高さに対応させる。
      for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5, i < uv.count / 2 ? 0 : 1);
      return geometry;
    }
    if (kind === "column" || kind === "dot") return gradient(kind === "dot");
    return new THREE.PlaneGeometry();
  }
  function piece(kind: keyof typeof pools, opacity: number, color: number): Piece {
    if (soft && (kind === "dot" || kind === "column")) return glow(kind, opacity, color);
    const index = used[kind]++;
    let mesh = pools[kind][index];
    if (!mesh) {
      const geometry = geometryFor(kind);
      mesh = track(
        new THREE.Mesh(
          geometry,
          new THREE.MeshBasicMaterial({
            transparent: true,
            depthTest: false,
            depthWrite: false,
            toneMapped: false,
            blending: THREE.AdditiveBlending,
            vertexColors: geometry.hasAttribute("color"),
          }),
        ),
      );
      mesh.renderOrder = 102;
      mesh.name = "着地の光";
      root.add(mesh);
      pools[kind].push(mesh);
    }
    mesh.visible = true;
    mesh.material.opacity = opacity;
    mesh.material.color.setHex(color);
    return mesh;
  }
  function glow(shape: Shape, opacity: number, color: number): Piece {
    const mesh = piece(shape === "ring" ? "softRing" : "softPlane", opacity, 0xffffff);
    mesh.material.map = textures.get(shape, color);
    mesh.position.set(0, 0, 0);
    mesh.rotation.set(0, 0, 0);
    return mesh;
  }
  function ring(radius: number, width: number, opacity: number, halo = opacity * 0.25) {
    const make = soft ? glow : piece;
    const outer = soft ? Math.min(radius, width * 5) : width * 2;
    const core = soft ? width : width * 0.5;
    for (const [mesh, half] of [
      [make("ring", halo, orange), outer],
      [make("ring", opacity, light), core],
    ] as const) {
      mesh.rotation.x = -Math.PI / 2;
      mesh.scale.setScalar(radius + half);
      // RingGeometry の内周だけを動かし、半径とは独立に線幅を保つ。
      const pos = mesh.geometry.getAttribute("position");
      const ratio = (radius - half) / (radius + half);
      const count = pos.count / 2;
      for (let i = 0; i < count; i++)
        pos.setXY(i, pos.getX(i + count) * ratio, pos.getY(i + count) * ratio);
      pos.needsUpdate = true;
    }
  }
  function doubleRing(age: number) {
    const state = doubleRingAt(age);
    if (state) ring(state.radius, state.width, state.opacity, state.glow);
  }
  function seal(age: number) {
    const state = sealAt(age);
    if (!state) return;
    const { radius, angle, opacity, inner } = state;
    ring(radius, 0.024, opacity);
    ring(radius * 0.62, 0.02, inner);
    for (let i = 0; i < 8; i++) {
      const a = angle + (i * Math.PI) / 4;
      ray(a, radius, inner);
    }
  }
  function ray(a: number, radius: number, inner: number) {
    function place(mesh: Piece, width: number) {
      mesh.rotation.set(-Math.PI / 2, 0, a);
      mesh.position.set(0.725 * radius * Math.cos(a), 0, -0.725 * radius * Math.sin(a));
      mesh.scale.set(0.55 * radius, width, 1);
    }
    if (soft) return place(glow("line", inner, orange), 0.2);
    place(piece("ray", inner * 0.25, orange), 0.08);
    place(piece("ray", inner, light), 0.02);
  }
  function shower(
    mode: keyof typeof showers,
    rotation: number,
    age: number,
    camera: THREE.PerspectiveCamera,
    labels: string[],
  ) {
    const { count, sample, part } = showers[mode];
    const diameter = part === "縁の粒" ? 2 : 1;
    if (part !== "火花") report(part, age, labels);
    for (let i = 0; i < count; i++) {
      const state = sample(i, age, rotation);
      if (!state) continue;
      const { x, y, z, opacity, size, color } = state;
      if (i === 0) labels.push(`先頭:${x}/${y}/${z}`);
      const mesh = piece("dot", opacity, color);
      mesh.position.set(x, y, z);
      mesh.quaternion.copy(camera.quaternion);
      mesh.scale.setScalar(diameter * size);
      if (part === "火花") {
        const halo = piece("dot", 0.18 * opacity, color);
        halo.position.copy(mesh.position);
        halo.quaternion.copy(camera.quaternion);
        halo.scale.setScalar(size * 2.8);
      }
    }
  }
  function landing(
    rising: boolean,
    age: number,
    labels: string[],
    camera: THREE.PerspectiveCamera,
  ) {
    const waves = rising ? (["外輪", "内輪"] as const) : (["縁の輪"] as const);
    for (const part of waves) {
      const wave = waveAt(part, age);
      if (!wave) continue;
      report(part, age, labels);
      ring(wave.radius, 0.03, wave.opacity);
    }
    const part = rising ? "上る柱" : "縁の柱";
    const alpha = columnAt(part, age);
    if (alpha === undefined) return;
    report(part, age, labels);
    if (soft) {
      const foot = glow("dot", alpha * 0.7, orange);
      foot.rotation.x = -Math.PI / 2;
      foot.scale.setScalar(1.15);
    }
    const beam = piece("column", alpha, orange);
    beam.scale.set(0.38, cardHeight, 1);
    beam.position.y = cardHeight / 2;
    beam.rotation.y = Math.atan2(
      camera.position.x - root.position.x,
      camera.position.z - root.position.z,
    );
  }
  return {
    hide() {
      root.visible = false;
    },
    draw(hit: Hit, camera: THREE.PerspectiveCamera, labels: string[], enabled: boolean) {
      soft = enabled;
      used.softPlane = used.softRing = 0;
      const { mode, point, age, rotation } = hit;
      root.visible = true;
      root.position.set(point.x, 0.08, point.z);
      for (const mesh of root.children) mesh.visible = false;
      used.panel = used.ring = used.ray = used.dot = used.column = 0;
      report(mode, effectAge(hit), labels);
      labels.push(`中心:${point.x}/${point.z}`);
      if (isStrike(mode)) {
        drawStrike(mode, hit, {
          piece,
          ring,
          camera,
          labels,
          report,
          glow: soft ? glow : undefined,
        });
        return;
      }
      if (mode === "印") return seal(age);
      if (mode === "二重の輪") return doubleRing(age);
      shower(mode, rotation, age, camera, labels);
      if (mode !== "火花") landing(mode === "立ちのぼる", age, labels, camera);
    },
    dispose() {
      scene.remove(root);
      for (const pool of Object.values(pools)) {
        for (const mesh of pool) {
          mesh.geometry.dispose();
          mesh.material.dispose();
        }
      }
    },
  };
}

function effectAge(hit: Hit) {
  return hit.mode === "光の矢" ? hit.age + lead : hit.age;
}
function report(part: Part, age: number, labels: string[]) {
  const p = progress(part, age);
  if (p !== undefined) labels.push(`${part}:${p}`);
}

export function createContactLayer(
  scene: THREE.Scene,
  track: Track,
  trackTexture: (texture: THREE.Texture) => void = () => {},
) {
  const textures = softTextures(trackTexture);
  const hits: Hit[] = [];
  const groups: ReturnType<typeof createGroup>[] = [];
  return {
    begin(dt: number, clear: boolean) {
      if (clear) hits.length = 0;
      else
        for (let i = hits.length - 1; i >= 0; i--) {
          const hit = hits[i];
          if (!hit) continue;
          // 命中前は動作から毎コマ受け取り直す。中断時に矢だけが進まないようにする。
          if (hit.age < 0) hits.splice(i, 1);
          else hit.age += dt;
        }
    },
    start(
      mode: ContactMode | StrikeMode,
      point: THREE.Vector3,
      age: number,
      rotation: number,
      context?: StrikeContext,
    ) {
      if (hits.length === 4) hits.shift();
      hits.push({ ...context, mode, point: point.clone(), age, rotation });
    },
    update(camera: THREE.PerspectiveCamera, labels: string[], soft = false) {
      let count = 0;
      for (const hit of hits) {
        if (progress(hit.mode, effectAge(hit)) === undefined) continue;
        hits[count] = hit;
        const group = groups[count] ?? createGroup(scene, track, textures);
        groups[count] = group;
        group.draw(hit, camera, labels, soft);
        count++;
      }
      hits.length = count;
      for (let i = count; i < groups.length; i++) groups[i]?.hide();
    },
    dispose() {
      for (const group of groups) group.dispose();
      textures.dispose();
    },
  };
}

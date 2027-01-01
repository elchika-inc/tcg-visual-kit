import * as THREE from "three";
import { type FoilLight, pointerToLight, STATIC_LIGHT } from "../../shared/domain/light";
import { pointerToTilt, type Tilt } from "../domain/tilt";

let live = 0;
export function getLiveStageCount() {
  return live;
}

type Card = {
  mesh: THREE.Mesh;
  animated?: boolean;
  transitioning?: boolean;
  setPixelWidth?: (pixels: number) => void;
  setRequestDraw?: (request: () => void) => void;
  status: "loading" | "ready" | "error";
  update: (tilt: Tilt, light: FoilLight, seconds: number) => void;
  dispose: () => void;
};

export type StageObject = {
  object: THREE.Object3D;
  update: (tilt: Tilt, seconds: number, halfWidth: number, halfHeight: number) => void;
  dispose: () => void;
};

export type MountCase = (
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  mesh: THREE.Mesh,
) => () => void;
export type SetCase = (mount: MountCase | null) => void;

function createShadow() {
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.46, 0.25),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `
        varying vec2 point;
        void main(){
          point = uv * 2. - 1.;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: `
        varying vec2 point;
        void main(){
          float shade = max(0., 1. - dot(point,point));
          gl_FragColor = vec4(.04,.06,.16,.29 * shade * shade);
          #include <colorspace_fragment>
        }`,
    }),
  );
  shadow.renderOrder = -1;
  return shadow;
}

export function createStage(
  host: HTMLElement,
  card: Card,
  reduced: boolean,
  fixedTime?: number,
  root = host,
  connect?: (replace: (next: StageObject | null) => void, setCase: SetCase) => void,
) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  host.append(renderer.domElement);
  live++;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20);
  const shadow = createShadow();
  scene.add(card.mesh, shadow);

  const start = performance.now();
  let last = start;
  let frame: number | undefined;
  function requestDraw() {
    delete root.dataset.settled;
    if (frame !== undefined) return;
    last = performance.now();
    frame = requestAnimationFrame(draw);
  }

  card.setRequestDraw?.(requestDraw);
  let extra: StageObject | null = null;
  let removeCase: (() => void) | undefined;
  function replace(next: StageObject | null) {
    if (extra) {
      scene.remove(extra.object);
      extra.dispose();
    }
    extra = next;
    if (extra) scene.add(extra.object);
    requestDraw();
  }
  let width = 1;
  let halfWidth = 0;
  let halfHeight = 0;
  function resize() {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    width = Math.min(w * 0.78, h * 0.53) * (removeCase ? 0.76 : 1);
    halfWidth = w / (2 * width);
    halfHeight = h / (2 * width);
    camera.aspect = w / h;
    camera.position.z = h / (2 * width * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    card.setPixelWidth?.(width * renderer.getPixelRatio());
    requestDraw();
  }
  connect?.(replace, (mount) => {
    removeCase?.();
    removeCase = mount?.(scene, renderer, card.mesh);
    shadow.visible = !removeCase;
    resize();
  });
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();

  const tilt = pointerToTilt(0.5, 0.5);
  const light = { ...STATIC_LIGHT };
  let target = tilt;
  let source = STATIC_LIGHT;
  function move(event: PointerEvent) {
    const rect = host.getBoundingClientRect();
    const x = 0.5 + (event.clientX - rect.left - rect.width / 2) / width;
    const y = 0.5 + (event.clientY - rect.top - rect.height / 2) / ((width * 88) / 63);
    // 傾きで判定が揺れないよう、正面時の枠を基準にする。丸い角の少し内側で最大にする。
    if (x < 0 || x > 1 || y < 0 || y > 1) {
      if (source !== STATIC_LIGHT) reset();
      return;
    }
    source = pointerToLight(0.5 + (x - 0.5) / 0.9, 0.5 + (y - 0.5) / 0.9);
    target = pointerToTilt(source.x, source.y);
    requestDraw();
  }
  function reset() {
    target = pointerToTilt(0.5, 0.5);
    source = STATIC_LIGHT;
    requestDraw();
  }
  host.addEventListener("pointermove", move);
  host.addEventListener("pointerdown", move);
  host.addEventListener("pointerleave", reset);
  host.addEventListener("pointercancel", reset);

  function shouldAnimate() {
    return !reduced && fixedTime === undefined && (extra !== null || card.animated);
  }

  function settled() {
    return (
      !card.transitioning &&
      tilt.x === target.x &&
      tilt.y === target.y &&
      light.x === source.x &&
      light.y === source.y &&
      light.intensity === source.intensity
    );
  }

  function update(now: number) {
    const dt = Math.max(0, now - last) / 1000;
    last = now;
    function approach(value: number, goal: number) {
      if (reduced || Math.abs(goal - value) < 0.0001) return goal;
      return THREE.MathUtils.damp(value, goal, 14, dt);
    }
    tilt.x = approach(tilt.x, target.x);
    tilt.y = approach(tilt.y, target.y);
    light.x = approach(light.x, source.x);
    light.y = approach(light.y, source.y);
    light.intensity = approach(light.intensity, source.intensity);
    card.mesh.rotation.set(tilt.y, tilt.x, 0);
    shadow.position.set(-tilt.x * 0.23, -0.79 + tilt.y * 0.07, -0.36);
    const seconds = reduced ? 0 : (fixedTime ?? (now - start) / 1000) % 60;
    card.update(tilt, light, seconds);
    extra?.update(reduced ? { x: 0, y: 0 } : tilt, seconds, halfWidth, halfHeight);
  }

  const error = document.createElement("p");
  function draw(now: number) {
    if (card.status === "error") {
      root.dataset.ready = "error";
      error.textContent = "カードの絵を読み込めませんでした。";
      renderer.domElement.replaceWith(error);
      return;
    }
    update(now);
    if (card.status === "ready") {
      renderer.render(scene, camera);
      if (!root.dataset.ready) root.dataset.ready = "true";
      const still = settled();
      if (still && !root.dataset.loading && !root.dataset.settled) root.dataset.settled = "true";
      if (!shouldAnimate() && still) {
        frame = undefined;
        return;
      }
    }
    frame = requestAnimationFrame(draw);
  }

  return () => {
    if (frame !== undefined) cancelAnimationFrame(frame);
    observer.disconnect();
    host.removeEventListener("pointermove", move);
    host.removeEventListener("pointerdown", move);
    host.removeEventListener("pointerleave", reset);
    host.removeEventListener("pointercancel", reset);
    delete root.dataset.ready;
    delete root.dataset.settled;
    error.remove();
    removeCase?.();
    card.dispose();
    extra?.dispose();
    shadow.geometry.dispose();
    shadow.material.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
    live--;
  };
}

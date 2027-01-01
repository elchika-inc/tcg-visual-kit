import * as THREE from "three";
import { light } from "../../domain/staging/contact";
import { arrowHead, arrowLight, column, hill, spot, stripe } from "../../domain/staging/soft-light";

// u は左から右、v は下から上。中央の細い芯と外側の光を同じ絵に焼き込む。
const shapes = {
  ring: (_u: number, v: number) => hill(2 * v - 1),
  dot: (u: number, v: number) => spot(2 * u - 1, 2 * v - 1),
  column: (u: number, v: number) => column(2 * u - 1, v),
  edge: (_u: number, v: number) => stripe(2 * v - 1),
  line: (u: number, v: number) => {
    const taper = hill(Math.max(0, Math.abs(2 * u - 1) - 0.6) / 0.4);
    return taper * stripe((2 * v - 1) / (0.25 + 0.75 * taper));
  },
  shaft: (u: number, v: number) => arrowLight(u) * stripe(2 * v - 1),
  head: (u: number, v: number) => arrowHead(u, 2 * v - 1, false),
  joined: (u: number, v: number) => arrowHead(u, 2 * v - 1, true),
  arm: (u: number, v: number) => hill(u) * stripe((2 * v - 1) / (1 - 0.95 * u)),
};
export type Shape = keyof typeof shapes;

function createTexture(shape: Shape, color: number) {
  const halo = new THREE.Color(color);
  const core = new THREE.Color(light);
  const pixel = new THREE.Color();
  const size = 129;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("光の絵を作れません");
  const image = context.createImageData(size, size);
  const pixels = image.data;
  for (let i = 0; i < size * size; i++) {
    const u = (i % size) / (size - 1);
    const v = 1 - Math.floor(i / size) / (size - 1);
    const alpha = shapes[shape](u, v);
    pixel.copy(halo);
    if (shape !== "ring") pixel.lerp(core, Math.min(1, alpha ** 2));
    pixels[4 * i] = Math.round(pixel.r * 255);
    pixels[4 * i + 1] = Math.round(pixel.g * 255);
    pixels[4 * i + 2] = Math.round(pixel.b * 255);
    pixels[4 * i + 3] = Math.round(255 * alpha);
  }
  context.putImageData(image, 0, 0);
  const map = new THREE.CanvasTexture(canvas);
  map.generateMipmaps = false;
  map.magFilter = map.minFilter = THREE.LinearFilter;
  return map;
}

export function softTextures(track: (texture: THREE.Texture) => void) {
  const maps = new Map<string, THREE.Texture>();
  return {
    get(shape: Shape, color: number) {
      const key = `${shape}:${color}`;
      let map = maps.get(key);
      if (!map) {
        map = createTexture(shape, color);
        track(map);
        maps.set(key, map);
      }
      return map;
    },
    dispose() {
      for (const map of maps.values()) map.dispose();
      maps.clear();
    },
  };
}

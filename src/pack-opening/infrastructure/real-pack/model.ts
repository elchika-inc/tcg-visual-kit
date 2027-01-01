import * as T from "three";
import { foilNormals, outsideNormals, size } from "../../domain/real-pack/normals";
import { columns, type State, vertex } from "../../domain/real-pack/shape";
import type { Strip } from "../../domain/real-pack/strip";
import { h, print, width } from "./print";

function texture(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("印刷用の canvas を作れません");
  paint(c);
  const map = new T.CanvasTexture(canvas);
  map.anisotropy = 8;
  return map;
}

function normal(w: number, h: number, data: Uint8ClampedArray) {
  return texture(w, h, (c) => {
    const image = c.createImageData(w, h);
    image.data.set(data);
    c.putImageData(image, 0, 0);
  });
}

export function model(state: State, clearance = 0) {
  const group = new T.Group();
  const map = texture(width, h, print);
  map.colorSpace = T.SRGBColorSpace;
  const outside = normal(width, h, outsideNormals(width, h));
  const foil = normal(size, size, foilNormals());
  foil.wrapS = foil.wrapT = T.RepeatWrapping;
  const finish = {
    normalMap: outside,
    normalScale: new T.Vector2(0.7, 0.7),
    metalness: 0.15,
    roughness: 0.25,
    clearcoat: 0.5,
    clearcoatRoughness: 0.18,
  };
  const front = new T.MeshPhysicalMaterial({ ...finish, map });
  const back = new T.MeshPhysicalMaterial({ ...finish, color: 0xf1f4ff, side: T.BackSide });
  const silver = new T.MeshStandardMaterial({
    metalness: 0.96,
    roughness: 0.16,
    envMapIntensity: 2,
    normalMap: foil,
    normalScale: new T.Vector2(1.1, 1.1),
  });
  const lining = silver.clone();
  lining.side = T.BackSide;

  // 束を見せる間だけ、左右と底の接着部を残して内寸を確保する。
  function panelDepth(p: ReturnType<typeof vertex>, side: 1 | -1, band: boolean) {
    if (!clearance || state.tear !== 1 || band) return p.z;
    const edge = Math.min(p.u, 1 - p.u, p.v);
    const limit = clearance * T.MathUtils.smoothstep(edge, 0, 0.07);
    return side * Math.max(side * p.z, limit);
  }

  function panel(side: 1 | -1, band: boolean) {
    const rows = band ? 8 : 44;
    const geometry = new T.PlaneGeometry(1, 1, columns, rows);
    const position = geometry.getAttribute("position");
    const uv = geometry.getAttribute("uv");
    function update(initial = false, strip?: Strip) {
      for (let i = 0; i < position.count; i++) {
        if (strip) {
          const v = strip.position(i % (columns + 1), rows - Math.floor(i / (columns + 1)), side);
          position.setXYZ(i, v.x, v.y, v.z);
          continue;
        }
        const p = vertex(
          i % (columns + 1),
          rows - Math.floor(i / (columns + 1)),
          band,
          side,
          state,
        );
        position.setXYZ(i, p.x, p.y, panelDepth(p, side, band));
        if (initial) uv.setXY(i, p.u, p.v);
      }
      position.needsUpdate = true;
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
    }
    update(true);
    const mesh = new T.Mesh(geometry, side === 1 ? front : back);
    mesh.add(new T.Mesh(geometry, side === 1 ? lining : silver));
    group.add(mesh);
    return { mesh, update };
  }
  const face = panel(1, false),
    rear = panel(-1, false);
  const bands = [panel(1, true), panel(-1, true)];
  const panels = [face, rear, ...bands];
  // へこみで接点がシール帯に移動しないように、押す前の面で判定する。
  const target = new T.Mesh(face.mesh.geometry.clone(), front);
  target.visible = false;
  group.add(target);
  return {
    group,
    face: face.mesh,
    target,
    updateBand(strip: Strip, visible: boolean) {
      for (const band of bands) {
        band.mesh.visible = visible;
        if (visible) band.update(false, strip);
      }
    },
    update() {
      face.update();
      rear.update();
    },
    dispose() {
      target.geometry.dispose();
      for (const p of panels) p.mesh.geometry.dispose();
      for (const resource of [front, back, silver, lining, map, outside, foil]) resource.dispose();
    },
  };
}

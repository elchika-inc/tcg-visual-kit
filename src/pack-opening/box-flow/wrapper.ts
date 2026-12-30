import * as T from "three";
import { cutSegment, type Point } from "../presentations/foil3d/cut-segment";
import { createPack } from "../presentations/foil3d/pack-mesh";
import { h, print, width } from "../real-pack/print";
import { clamp, random } from "./motion";

export const vertical = cutSegment({ x: 0.425, y: 1 }, { x: 0.425, y: -1 });
type Line = NonNullable<typeof vertical>;
export function wrapper(scene: T.Scene) {
  const texture = document.createElement("canvas");
  texture.width = width;
  texture.height = h;
  const ctx = texture.getContext("2d");
  if (!ctx) throw new Error("袋の印刷に失敗しました");
  print(ctx);
  const pack = createPack(texture.toDataURL());
  const { bag, scrap } = pack;
  const edge = new T.Mesh(
    new T.PlaneGeometry(0.006, 1.9),
    new T.MeshBasicMaterial({ color: new T.Color(1, 2, 3) }),
  );
  edge.position.set(-0.59, 0, 0.02);
  bag.add(edge);
  const flakes = new T.InstancedMesh(
    new T.PlaneGeometry(0.029, 0.014),
    new T.MeshBasicMaterial({ side: T.DoubleSide, transparent: true }),
    100,
  );
  flakes.frustumCulled = false;
  const chip = new T.Object3D();
  for (let i = 0; i < flakes.count; i++)
    flakes.setColorAt(i, new T.Color(i % 2 ? 0x76eaff : 0xffde87));
  scene.add(bag, scrap, flakes);
  const curl = { value: 0 };
  for (const child of scrap.children) {
    if (!(child instanceof T.Mesh)) continue;
    const mat: T.MeshPhysicalMaterial = child.material;
    const compile = mat.onBeforeCompile.bind(mat);
    mat.customProgramCacheKey = () => "箱の切れ端";
    mat.onBeforeCompile = (shader, renderer) => {
      compile(shader, renderer);
      shader.uniforms.curl = curl;
      shader.vertexShader =
        "uniform float curl;\n" +
        shader.vertexShader.replace(
          "sheet=position.xy;",
          "sheet=position.xy; transformed.z+=curl*(sin(position.y*6.+position.x*5.)+.4*cos(position.y*10.));",
        );
    };
  }
  function scatter({ origin, cut }: Line, t: number) {
    flakes.visible = t >= 0 && t < 1;
    if (!flakes.visible) return;
    flakes.material.opacity = 1 - t * t;
    for (let i = 0; i < flakes.count; i++) {
      const d = random(i) * cut.width;
      chip.position.set(
        origin.x + d * cut.direction.x + t * (random(i + 150) - 0.5) * 2,
        origin.y + d * cut.direction.y + random(i + 300) * t - 2 * t * t,
        0.4,
      );
      chip.rotation.set(t * i, t * (i + 3), i + t * 8);
      chip.updateMatrix();
      flakes.setMatrixAt(i, chip.matrix);
    }
    flakes.instanceMatrix.needsUpdate = true;
  }
  let previous: Line | null = null;
  function update(line: Line | null, t: number, pull: number, tilt: Point) {
    bag.visible = true;
    edge.visible = !!line;
    bag.rotation.set(tilt.y, tilt.x, 0);
    if (previous !== line) {
      pack.cut(
        line
          ? [line.cut]
          : [{ normal: { x: 0, y: 1 }, offset: 2, width: 1, direction: { x: 1, y: 0 } }],
      );
      previous = line;
    }
    bag.position.set(0, 0, 0);
    flakes.visible = scrap.visible = false;
    if (!line) return { x: 0, y: 0 };
    pack.fly(line.cut, clamp(t / 0.82));
    curl.value = 0.14 * clamp(t * 3);
    scatter(line, t);
    const { normal, offset } = line.cut;
    const move = (0.32 + offset) * clamp(t * 5) + pull * 0.8;
    const retreat = move * 0.48 + clamp((pull - 0.65) / 0.35) * 2.8;
    bag.position.set(-normal.x * retreat, -normal.y * retreat, 0);
    const shift = move * 0.52 * (1 - clamp((pull - 0.68) / 0.32));
    return { x: normal.x * shift, y: normal.y * shift };
  }
  return {
    update,
    hide() {
      bag.visible = scrap.visible = flakes.visible = false;
    },
    dispose() {
      pack.dispose();
      flakes.dispose();
      for (const mesh of [edge, flakes]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}

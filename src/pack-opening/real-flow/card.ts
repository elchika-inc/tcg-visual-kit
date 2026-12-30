import * as T from "three";
import { frameShader, noiseShader } from "../../card-effects/material-card";
import { frameTier, frameWeights } from "../../card-effects/materials";
import { rimShader, rimWeights, ringPitchMm } from "../../card-effects/rim";
import { artwork, palette } from "../presentations/foil3d/story-art";
import { thickness, width } from "./motion";

type Rarity = keyof typeof palette;
const frames = { n: "鋼", r: "割れた箔", sr: "クロム", ur: "金" } as const;
const edges = { n: 0xe2e5ed, r: 0x9bd5ff, sr: 0xffc24d, ur: 0xffdafa };
const height = (width * 88) / 63;

function plate(front: T.ShaderMaterial, rarity: Rarity) {
  const shape = new T.Shape();
  const radius = (width * 3) / 63;
  const x = width / 2 - radius,
    y = height / 2 - radius;
  for (const [i, [cx, cy]] of (
    [
      [x, y],
      [-x, y],
      [-x, -y],
      [x, -y],
    ] as const
  ).entries()) {
    shape.absarc(cx, cy, radius, (i * Math.PI) / 2, ((i + 1) * Math.PI) / 2, false);
  }
  const geometry = new T.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  // 表の位置を平面と揃え、厚みは奥へ出す。
  geometry.translate(0, 0, -thickness);
  const position = geometry.getAttribute("position"),
    uv = geometry.getAttribute("uv");
  for (let i = 0; i < position.count; i++)
    uv.setXY(i, position.getX(i) / width + 0.5, position.getY(i) / height + 0.5);
  // ExtrudeGeometry の最初のグループには裏、表の順で同数の頂点が入る。
  const [caps, sides] = geometry.groups;
  if (!caps || !sides) throw new Error("カードの面がありません");
  geometry.clearGroups();
  geometry.addGroup(0, caps.count / 2, 0);
  geometry.addGroup(caps.count / 2, caps.count / 2, 1);
  geometry.addGroup(sides.start, sides.count, 2);
  const back = new T.MeshBasicMaterial({ color: 0x152137 });
  const edge = new T.MeshStandardMaterial({
    color: edges[rarity],
    metalness: 0.65,
    roughness: 0.27,
  });
  return new T.Mesh(geometry, [back, front, edge]);
}

function detailUniforms(rarity: Rarity) {
  const weights = frameWeights(frames[rarity]);
  return {
    frameWeights: {
      value: new T.Vector4(weights.paper, weights.steel, weights.shards, weights.chrome),
    },
    goldFrame: { value: weights.goldFrame },
    tier: { value: frameTier({ ...weights, frameDetail: 1 }) },
    frameOnly: { value: 0 },
    stoneType: { value: 0 },
    stoneCut: { value: 0 },
    frameDetail: { value: 1 },
  };
}

export function card(
  rarity: Rarity,
  solid: boolean,
  detail: boolean,
  seconds: T.IUniform<number>,
  reducedMotion: T.IUniform<boolean>,
) {
  const art = new T.TextureLoader().load(artwork(rarity.toUpperCase(), palette[rarity], 880));
  art.colorSpace = T.SRGBColorSpace;
  const rim = rimWeights(rarity === "ur" ? "細い箔（特別）" : "細い箔");
  const light = new T.Vector2();
  const brightness = { value: 1 },
    pitch = { value: 0.55 };
  const material = new T.ShaderMaterial({
    uniforms: {
      art: { value: art },
      foilRim: { value: rim.foil },
      rimRings: { value: rim.rings },
      ringPitch: pitch,
      light: { value: light },
      brightness,
      ...(detail ? { ...detailUniforms(rarity), seconds, reducedMotion } : {}),
    },
    vertexShader: `varying vec2 coord;
void main(){coord=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 coord;
uniform sampler2D art;
uniform vec2 light;
uniform float brightness;
const float tau=6.2831853;
float stripe(float phase){return cos(phase)*(1.-smoothstep(.9,3.14,fwidth(phase)));}
${
  detail
    ? `uniform float seconds;
 // 簡易枠だけが使う視線。
 const vec3 eye=vec3(0.,0.,1.);
 ${noiseShader}
 ${frameShader}`
    : ""
}
${rimShader}
void main(){
 vec2 mm=(coord-.5)*vec2(63.,88.);
 if(length(max(abs(mm)-vec2(28.5,41.),0.))>3.) discard;
 vec3 color=texture2D(art,coord).rgb;
 ${detail ? "color=framed(color,mm,light,vec2(0.));" : ""}
 if(foilRim) color=applyRim(color,mm,light);
 gl_FragColor=vec4(color*brightness,1.);
 #include <colorspace_fragment>
}`,
    toneMapped: false,
  });
  const mesh = solid
    ? plate(material, rarity)
    : new T.Mesh(new T.PlaneGeometry(width, height), material);
  return {
    mesh,
    brightness,
    update(rotation: T.Euler, gain: number, pixels: number) {
      light.set(rotation.y + mesh.rotation.y, -rotation.x).multiplyScalar(gain);
      pitch.value = ringPitchMm(pixels);
    },
    dispose() {
      art.dispose();
      if (Array.isArray(mesh.material)) for (const m of mesh.material) m.dispose();
      else mesh.material.dispose();
      mesh.geometry.dispose();
    },
  };
}

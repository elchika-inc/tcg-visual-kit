import * as T from "three";
import { frameTier, frameWeights } from "../../../card-effects/domain/materials";
import { ringLightShader, ringPitchMm } from "../../../card-effects/domain/ring-light";
import { frameShader, noiseShader } from "../../../card-effects/infrastructure/material-card";
import type { CardRarity } from "../../../shared/domain/card";
import { cardFront } from "../../../shared/domain/card-face";
import { type Stack, thickness, width } from "../../domain/real-flow/motion";

type Rarity = CardRarity;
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
  const back = new T.MeshBasicMaterial({ color: 0x18233f });
  const edge = new T.MeshStandardMaterial({
    color: edges[rarity],
    metalness: 0.65,
    roughness: 0.27,
  });
  return new T.Mesh(geometry, [back, front, edge]);
}

function detailUniforms(rarity: Rarity, detail: boolean) {
  const weights = frameWeights(detail ? frames[rarity] : "虹の箔");
  return {
    frameWeights: {
      value: new T.Vector4(weights.paper, weights.steel, weights.shards, weights.chrome),
    },
    goldFrame: { value: weights.goldFrame },
    foilFrame: { value: weights.foilFrame },
    tier: { value: frameTier(weights) },
    frameOnly: { value: 0 },
    stoneType: { value: 0 },
    stoneCut: { value: 0 },
  };
}

// カードの角丸と同じ中心で、面の内側に細い帯を重ねる。
function outline(path: T.Path, inset: number) {
  const r = (3 / 63) * width - inset,
    x = width / 2 - (3 / 63) * width,
    y = height / 2 - (3 / 63) * width;
  const half = Math.PI / 2;
  path.absarc(x, y, r, 0, half, false);
  path.absarc(-x, y, r, half, 2 * half, false);
  path.absarc(-x, -y, r, 2 * half, 3 * half, false);
  path.absarc(x, -y, r, 3 * half, 4 * half, false);
  path.closePath();
}
function rim(index: number) {
  const shape = new T.Shape();
  outline(shape, 0);
  const hole = new T.Path();
  outline(hole, 0.012 * width);
  shape.holes.push(hole);
  const geometry = new T.ShapeGeometry(shape);
  const points = geometry.getAttribute("position");
  const colors: number[] = [];
  for (let i = 0; i < points.count; i++) {
    const hue = index * 0.17 + (points.getX(i) / width + points.getY(i) / width) * 0.28;
    colors.push(...new T.Color().setHSL(hue, 0.94, 0.68, T.SRGBColorSpace).toArray());
  }
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  return new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({ vertexColors: true, transparent: true, toneMapped: false }),
  );
}

export function card(
  rarity: Rarity,
  stack: Stack,
  detail: boolean,
  seconds: T.IUniform<number>,
  reducedMotion: T.IUniform<boolean>,
  index: number,
) {
  const art = new T.TextureLoader().load(cardFront(rarity));
  art.colorSpace = T.SRGBColorSpace;
  const light = new T.Vector2();
  const brightness = { value: 1 },
    pitch = { value: 0.55 };
  const material = new T.ShaderMaterial({
    uniforms: {
      art: { value: art },
      ringAmount: { value: Number(rarity === "ur") },
      ringPitch: pitch,
      light: { value: light },
      brightness,
      ...detailUniforms(rarity, detail),
      seconds,
      reducedMotion,
    },
    vertexShader: `varying vec2 coord;
void main(){coord=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 coord;
uniform sampler2D art;
uniform vec2 light;
uniform float brightness;
const float tau=6.2831853;
float stripe(float phase){return cos(phase)*(1.-smoothstep(.9,3.14,fwidth(phase)));}
uniform float seconds;
uniform float ringAmount;
${noiseShader}
${frameShader}
${ringLightShader}
void main(){
 vec2 mm=(coord-.5)*vec2(63.,88.);
 if(length(max(abs(mm)-vec2(28.5,41.),0.))>3.) discard;
 vec3 color=texture2D(art,coord).rgb;
 color=framed(color,mm,light);
 vec2 q=abs(mm)-vec2(28.5,41.);
 float edge=3.-length(max(q,0.))-min(max(q.x,q.y),0.);
 float inside=smoothstep(1.28-.5*fwidth(edge),1.28+.5*fwidth(edge),edge);
 vec4 glow=ringGlow(mm,light,ringAmount);
 float headroom=1.-clamp(dot(color,vec3(.2126,.7152,.0722)),0.,1.);
 color=mix(color,color+glow.a*glow.rgb*headroom,inside);
 gl_FragColor=vec4(color*brightness,1.);
 #include <colorspace_fragment>
}`,
    toneMapped: false,
  });
  const mesh =
    stack === "block"
      ? plate(material, rarity)
      : new T.Mesh(new T.PlaneGeometry(width, height), material);
  const band = stack === "layers" ? rim(index) : undefined;
  if (band) {
    band.position.z = 0.001;
    mesh.add(band);
  }
  return {
    mesh,
    setRim(value: number) {
      if (!band) return;
      band.material.opacity = T.MathUtils.clamp(value, 0, 1);
      band.visible = band.material.opacity > 0;
    },
    brightness,
    update(rotation: T.Euler, gain: number, pixels: number) {
      light.set(rotation.y + mesh.rotation.y, -rotation.x).multiplyScalar(gain);
      pitch.value = ringPitchMm(pixels);
    },
    dispose() {
      band?.geometry.dispose();
      band?.material.dispose();
      art.dispose();
      if (Array.isArray(mesh.material)) for (const m of mesh.material) m.dispose();
      else mesh.material.dispose();
      mesh.geometry.dispose();
    },
  };
}

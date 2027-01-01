import * as THREE from "three";
import type { FoilLight } from "../../shared/domain/light";
import { layers, type Palette } from "../domain/parallax-art";
import { DEPTHS, layerOffset, MARGIN, type Tilt } from "../domain/tilt";

type Artwork = HTMLCanvasElement | string;

export type Options = {
  artwork?: readonly [Artwork, Artwork, Artwork, Artwork];
  palette: Palette;
  noParallax: boolean;
  noFoil: boolean;
  solo: number;
  markOutside: boolean;
  noMargin: boolean;
};

const vertexShader = `
  varying vec2 face;
  varying vec3 eye;
  void main(){
    face = uv;
    vec4 p = modelViewMatrix * vec4(position, 1.);
    eye = normalize(-p.xyz) * normalMatrix;
    gl_Position = projectionMatrix * p;
  }`;

const fragmentShader = `
  varying vec2 face;
  varying vec3 eye;
  uniform sampler2D art[4];
  uniform vec2 offset[4];
  uniform vec3 lightInput;
  uniform float margin;
  uniform int solo;
  uniform bool markOutside;
  uniform bool noFoil;

  vec3 spectrum(float phase){
    return .5 + .5*cos(6.28318*(phase+vec3(0.,.33,.67)));
  }
  vec3 reflection(vec2 p){
    vec2 lamp = vec2(lightInput.x, 1.-lightInput.y);
    float t = dot(p-lamp,vec2(.8,.56)) + dot(eye.xy,vec2(.72,.45));
    float band = pow(.5+.5*cos(10.*t),5.);
    vec2 cell = floor(p*vec2(175.,244.));
    float grain = fract(sin(dot(cell,vec2(4.37,8.23)))*4217.);
    float spark = smoothstep(.964,1.,grain)*pow(.5+.5*cos(grain*153.+t*24.),8.);
    return lightInput.z*(spectrum(t*2.3)*(.07+.49*band)+spark);
  }

  bool outside = false;
  vec3 ink = vec3(0.);
  void overlay(sampler2D image, vec2 shift, float foil, int layer){
    if(solo != 0 && solo != layer) return;
    vec2 p = .5 + (face-.5-shift)/(1.+2.*margin);
    outside = outside || any(greaterThan(abs(p-.5),vec2(.5)));
    vec4 sampleInk = texture2D(image,p);
    // 絵は透明度を掛けて読み込んでいる。反射にも同じ透明度を一度だけ掛ける。
    vec3 shine = noFoil ? vec3(0.) : reflection(p)*foil*sampleInk.a;
    ink = sampleInk.rgb + shine + ink*(1.-sampleInk.a);
  }

  void main(){
    vec2 corner = abs(face-.5)*vec2(63.,88.) - vec2(28.5,41.);
    float edge = 3.-length(max(corner,0.));
    if(edge<0.) discard;
    overlay(art[0],offset[0],.46,1);
    overlay(art[1],offset[1],.83,2);
    overlay(art[2],offset[2],.22,3);
    overlay(art[3],offset[3],.09,4);
    if(edge<.52) ink = .22+.78*spectrum(face.x+face.y+eye.x-eye.y);
    if(markOutside && outside) ink = vec3(0.,1.,0.);
    gl_FragColor = vec4(ink,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export function createParallaxCard(options: Options) {
  const loader = new THREE.TextureLoader();
  let loaded = 0;
  let failed = false;
  function load(url: Artwork) {
    if (typeof url !== "string") {
      loaded++;
      return new THREE.CanvasTexture(url);
    }
    return loader.load(
      url,
      () => {
        loaded++;
      },
      undefined,
      () => {
        failed = true;
      },
    );
  }
  const textures = (options.artwork ?? layers(options.palette)).map((image) => {
    const texture = load(image);
    texture.premultiplyAlpha = true;
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  });
  const offsets = DEPTHS.map((depth) => ({ depth, shift: new THREE.Vector2() }));
  const lightInput = new THREE.Vector3();
  const material = new THREE.ShaderMaterial({
    transparent: false,
    vertexShader,
    fragmentShader,
    uniforms: {
      art: { value: textures },
      lightInput: { value: lightInput },
      offset: { value: offsets.map((layer) => layer.shift) },
      margin: { value: options.noMargin ? 0 : MARGIN },
      solo: { value: options.solo },
      noFoil: { value: options.noFoil },
      markOutside: { value: options.markOutside },
    },
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 88 / 63), material);
  return {
    mesh,
    get status(): "loading" | "ready" | "error" {
      if (failed) return "error";
      return loaded === textures.length ? "ready" : "loading";
    },
    update(tilt: Tilt, light: FoilLight) {
      lightInput.set(light.x, light.y, light.intensity);
      offsets.forEach(({ depth, shift }) => {
        const { x, y } = layerOffset(tilt, options.noParallax ? 0 : depth);
        // UV の縦軸は上向き。
        shift.set(x, -y);
      });
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
      for (const texture of textures) texture.dispose();
    },
  };
}

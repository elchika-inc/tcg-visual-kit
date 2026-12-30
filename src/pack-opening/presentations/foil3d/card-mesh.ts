import * as THREE from "three";
import { type CardFoilOverrides, type DrawnCard, resolveFoilSpec } from "../../../shared/card";
import { type FoilLight, STATIC_LIGHT } from "../../../shared/light";

const vertexShader = `
  varying vec2 face;
  varying vec3 eye;
  void main(){
    face=uv;
    vec4 p=modelViewMatrix*vec4(position,1.);
    eye=normalize(-p.xyz)*normalMatrix;
    gl_Position=projectionMatrix*p;
  }
`;

const fragmentShader = `
  varying vec2 face;
  varying vec3 eye;
  uniform sampler2D art;
  uniform vec3 lightInput;
  uniform float fade;
  uniform float foil;
  uniform float gold;
  uniform float spark;
  void main(){
    vec2 corner=abs(face-.5)*vec2(63.,88.)-vec2(28.5,41.);
    if(length(max(corner,0.))>3.) discard;
    vec3 ink=texture2D(art,face).rgb;
    float value=dot(ink,vec3(.213,.715,.072));
    vec2 source=vec2(lightInput.x,1.-lightInput.y);
    float slope=dot(eye.xy,vec2(.7,.48));
    float u=dot(face-source,vec2(.78,.55))+slope;
    vec3 spectrum=.5+.5*cos(6.283*(u*2.4+vec3(0.,.33,.67)));
    float band=pow(.5+.5*cos(u*10.),4.);
    float grooves=.5+.5*sin(560.*u);
    float grain=fract(sin(dot(floor(face*vec2(150.,210.)),vec2(7.3,31.7)))*43758.);
    float glints=smoothstep(.966,1.,grain)*pow(.5+.5*sin(grain*300.+u*19.),8.);
    vec3 reflection=spectrum*(.13+.62*band+.13*grooves);
    reflection+=spark*glints*2.;
    reflection+=gold*vec3(1.,.56,.09)*pow(.5+.5*cos(u*15.+face.y*4.),10.);
    vec3 color=ink+lightInput.z*(.075*band+foil*reflection*(.23+sqrt(value)));
    gl_FragColor=vec4(color,fade);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createCardFace(card: CardFoilOverrides, url: string, toneMapped = true) {
  const spec = resolveFoilSpec(card);
  let status: "loading" | "ready" | "error" = "loading";
  const art = new THREE.TextureLoader().load(
    url,
    () => {
      status = "ready";
    },
    undefined,
    () => {
      status = "error";
    },
  );
  art.colorSpace = THREE.SRGBColorSpace;
  const lightInput = new THREE.Vector3();
  const fade = { value: 1 };
  const material = new THREE.ShaderMaterial({
    toneMapped,
    vertexShader,
    fragmentShader,
    transparent: true,
    uniforms: {
      fade,
      art: { value: art },
      lightInput: { value: lightInput },
      foil: { value: spec.pattern === "none" ? 0 : spec.tint === "silver" ? 0.34 : 0.86 },
      spark: { value: spec.textured ? 1 : spec.pattern === "cosmos" ? 0.65 : 0 },
      gold: { value: spec.tint === "gold" ? 1 : 0 },
    },
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 88 / 63), material);
  function illuminate({ x, y, intensity }: FoilLight) {
    lightInput.set(x, y, intensity);
  }
  illuminate(STATIC_LIGHT);
  return {
    mesh,
    fade,
    rarity: card.rarity,
    get status() {
      return status;
    },
    illuminate,
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
      art.dispose();
    },
  };
}

export function createCard(card: DrawnCard, url: string) {
  const face = createCardFace(card, url);
  const setLight = face.illuminate;
  function illuminate(light: FoilLight) {
    setLight(light);
    face.mesh.rotation.set((light.y - 0.5) * 0.34, (light.x - 0.5) * 0.42, 0);
  }
  illuminate(STATIC_LIGHT);
  face.illuminate = illuminate;
  return face;
}

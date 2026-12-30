import * as T from "three";
import { artwork, palette } from "../presentations/foil3d/story-art";
import {
  burst,
  clamp,
  duration,
  type lights,
  random,
  ratio,
  spark,
  strength,
  type Tier,
} from "./motion";

export const labels = ["N", "R", "SR", "UR", "EX"] as const;
export const colors = ["#edf6ff", "#99dcff", "#ffd77a", "#ffa2d8", "#ff990e"] as const;
export function deck(scene: T.Scene) {
  const loader = new T.TextureLoader();
  const arts = [
    palette.n,
    palette.r,
    palette.sr,
    palette.ur,
    ["#341c16", "#ce771c", "#fff999"],
  ].map((p, i) => {
    const map = loader.load(artwork(labels[i] ?? "", p, 880));
    map.colorSpace = T.SRGBColorSpace;
    return map;
  });
  const geometry = new T.PlaneGeometry(1, ratio, 36, 2);
  const cards = Array.from({ length: 6 }, () => {
    const u = {
      art: { value: arts[0] },
      foil: { value: 0 },
      tier: { value: 0 },
      tilt: { value: 0 },
      bend: { value: 0 },
      white: { value: 0 },
      brightness: { value: 1 },
    };
    const material = new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: u,
      vertexShader: `varying vec2 face;
 uniform float bend;
 void main(){
 face=uv;
 vec3 p=position;
 p.z+=bend*p.x*p.x;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`,
      fragmentShader: `varying vec2 face;
 uniform sampler2D art;
 uniform float tilt,foil,tier,white,brightness;
 void main(){
 vec2 p=(face-.5)*vec2(1.,1.3968);
 if(length(max(abs(p)-vec2(.456,.654),0.))>.044) discard;
 float border=max(abs(p.x),abs(p.y)-.198);
 vec3 ink=texture2D(art,face).rgb;
 float a=dot(p,vec2(.84,.52))+tilt;
 vec3 rainbow=.5+.5*cos(a*15.+vec3(0.,2.,4.));
 float grain=fract(sin(dot(floor(face*vec2(185.,260.)),vec2(27.1,78.2)))*43758.);
 float glitter=smoothstep(.945,1.,grain)*pow(.5+.5*cos(grain*271.+a*26.),8.);
 if(tier!=3.) ink+=foil*glitter*rainbow*1.25;
 if(tier>=3.) ink+=foil*rainbow*.29*pow(.5+.5*cos(a*12.),5.);
 if(border>.48) ink=mix(ink,vec3(.74,.72,.59),.55);
 if(!gl_FrontFacing){
 float r=length(p),theta=atan(p.y,p.x);
 float crest=abs(r-.2-.05*cos(8.*theta));
 float lines=cos(95.*r+sin(theta*12.)*2.);
 ink=vec3(.008,.023,.09)+vec3(.03,.07,.16)*(.5+.5*lines);
 if(crest<.009||abs(r-.32)<.006||abs(border-.457)<.004) ink=vec3(.99,.68,.24);
 }
 gl_FragColor=vec4(mix(ink,vec3(1.),white)*brightness,1.);
 }`,
    });
    const mesh = new T.Mesh(geometry, material);
    scene.add(mesh);
    return {
      mesh,
      u,
      set(level: Tier, gain: number) {
        u.art.value = arts[level];
        u.tier.value = level;
        u.foil.value = ([0, 0.22, 0.62, 1, 1.2] as const)[level] * gain;
      },
    };
  });
  return {
    cards,
    dispose() {
      for (const a of arts) a.dispose();
      geometry.dispose();
      for (const c of cards) c.mesh.material.dispose();
    },
  };
}
type Light = ReturnType<typeof lights>;
export function glow(scene: T.Scene) {
  const u = {
    t: { value: 0 },
    tint: { value: new T.Color() },
    rays: { value: 0 },
    halo: { value: 0 },
    spread: { value: 0 },
    edge: { value: 0 },
    flash: { value: 0 },
    rings: { value: new T.Vector2() },
    gain: { value: 0 },
  };
  const geometry = new T.PlaneGeometry(8, 8);
  const layers = [false, true].map((front) => {
    const material = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: u,
      vertexShader: `varying vec2 p;
 void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 p;
 uniform float t,rays,halo,spread,edge,flash,gain;
 uniform vec2 rings;
 uniform vec3 tint;
 float ring(float a,float r){
 float d=abs(r-1.+.8*a);
 return a*(exp(-d*180.)+exp(-d*34.)*.32);
 }
 void main(){
 float r=length(p);
 float angle=atan(p.y,p.x)+t*.084;
 vec3 c;
 if(${front}){
 c=tint*gain*(ring(rings.x,r)+ring(rings.y,r));
 c+=flash*(tint+.25)*(exp(-abs(p.y)*64.-abs(p.x)*1.7)+.36*exp(-r*7.));
 }else{
 float spokes=pow(.5+.5*sin(angle*37.+2.*cos(angle*11.)),5.);
 spokes+=.65*pow(.5+.5*cos(angle*21.),11.);
 float light=spokes*rays*exp(-r/(.22+spread))*1.65;
 vec3 arc=(.5+.5*cos(angle*3.+vec3(0.,2.,4.)))*.16*exp(-abs(r-.9)*72.)*rays;
 float d=max(0.,length(max(abs(p)-vec2(.456,.654),0.))-.044);
 c=tint*(light+halo*exp(-r*r*.8)+edge*exp(-d*19.)*(1.+.15*sin(t*77.)))+arc;
 c=1.-exp(-c);
 }
 gl_FragColor=vec4(c,1.);
 }`,
    });
    const plane = new T.Mesh(geometry, material);
    plane.position.z = front ? 0.8 : -0.5;
    scene.add(plane);
    return plane;
  });
  return {
    update(f: Light, t: number, level: Tier) {
      for (const k of ["rays", "halo", "spread", "edge", "flash", "gain"] as const)
        u[k].value = f[k];
      u.t.value = t;
      u.tint.value.set(colors[level]);
      u.rings.value.set(f.ring, f.second);
    },
    dispose() {
      geometry.dispose();
      for (const l of layers) l.material.dispose();
    },
  };
}
export function particles(scene: T.Scene) {
  const positions = new T.BufferAttribute(new Float32Array(700 * 3), 3);
  const shades = new T.BufferAttribute(new Float32Array(700 * 3), 3);
  const geometry = new T.BufferGeometry()
    .setAttribute("position", positions)
    .setAttribute("color", shades);
  const material = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    vertexColors: true,
    vertexShader: `varying vec3 rgb;void main(){rgb=color;gl_PointSize=7.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 rgb;void main(){gl_FragColor=vec4(rgb,1.-smoothstep(.05,.5,length(gl_PointCoord-.5)));}`,
  });
  const points = new T.Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);
  const tint = new T.Color(),
    white = new T.Color(1, 1, 1);
  let n = 0;
  function add(i: number, level: Tier, x: number, y: number, z: number, alpha: number) {
    if (alpha <= 0 || n >= 700) return;
    if (level === 3) tint.setHSL(random(i), 0.92, 0.64);
    else tint.set(colors[level]).lerp(white, random(i));
    positions.setXYZ(n, x, y, z);
    shades.setXYZ(n, tint.r * alpha, tint.g * alpha, tint.b * alpha);
    n++;
  }
  function scatter(count: number, offset: number, level: Tier, t: number, gain: number) {
    if (t < 0) return;
    for (let j = 0; j < count; j++) {
      const i = j + offset,
        p = spark(i, t, level);
      add(i, level, p.x, p.y, p.z, p.alpha * gain * 2);
    }
  }
  return {
    update(level: Tier, t: number, reduced: boolean, gain: number, middle: boolean) {
      n = 0;
      const age = t - (middle ? 0 : duration[level]),
        s = strength[level];
      const { first, second } = burst(level, reduced, middle);
      scatter(first, 0, level, age, gain);
      scatter(second, first, level, age - 0.32, gain);
      const live = n;
      if (!middle && s >= 1) {
        for (let i = 0; i < Math.min(160, t * s * 70); i++) {
          const a = random(i) * 6.28,
            r = age < 0 ? 1.9 - 1.46 * ((t - i / (70 * s)) % 1) : 0.6 + age * (0.3 + random(i));
          add(i, level, Math.cos(a) * r, Math.sin(a) * r, 0.25, gain * (1 - clamp(age / 2)) * 0.75);
        }
      }
      geometry.setDrawRange(0, n);
      positions.needsUpdate = shades.needsUpdate = true;
      return live;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

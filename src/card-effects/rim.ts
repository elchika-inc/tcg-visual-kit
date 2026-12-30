export const rims = ["なし", "細い箔", "細い箔（特別）"] as const;
export type Rim = (typeof rims)[number];

export function findRim(name: string): Rim {
  return rims.find((rim) => rim === name) ?? rims[0];
}

export function rimWeights(rim: Rim = "なし") {
  return { foil: Number(rim !== "なし"), rings: Number(rim === "細い箔（特別）") };
}

// 正面で最低5画素を確保し、縮小時に縞のちらつき防止処理で輪が消えるのを防ぐ。
export function ringPitchMm(pixelWidth: number) {
  return Math.max(0.55, (5 * 63) / pixelWidth);
}

export const rimWidths = { outer: 0.5, gap: 0.3, inner: 0.3, outline: 0.18 } as const;

const { outer, gap, inner, outline } = rimWidths;
export const rimShader = `
 uniform float ringPitch;
 uniform bool foilRim, rimRings;

 vec3 applyRim(vec3 color, vec2 mm, vec2 light){
   // 角の円弧と直辺のどちらでも、外周からの距離を mm で測る。
   vec2 q=abs(mm)-vec2(28.5,41.);
   float edge=3.-length(max(q,0.))-min(max(q.x,q.y),0.);
   float aa=.5*fwidth(edge);
   const vec4 ends=vec4(${outer},${outer + gap},${outer + gap + inner},${outer + gap + inner + outline});
   vec4 bands=smoothstep(ends-aa,ends+aa,vec4(edge));
   float metal=1.-bands.x+bands.y-bands.z;

   float v=dot(mm,vec2(.016,.011))+dot(light,vec2(.85,.24));
   vec3 rainbow=.5+.5*cos(tau*(v+light.y*.35+vec3(0.,.333,.667)));
   float glint=exp(-520.*(v-.19)*(v-.19));
   vec3 foil=.17+.51*rainbow+.08*stripe(tau*42.*v)+.95*glint;
   vec3 rim=mix(vec3(.009,.011,.022),foil,metal);

   float glow=.055*glint;
   if(rimRings){
     float phase=tau*length(mm-vec2(-8.,9.))/ringPitch;
     float ridge=pow(max(0.,stripe(phase)),2.);
     glow+=.16*ridge*exp(-48.*(v+.12)*(v+.12));
   }
   float headroom=1.-clamp(dot(color,vec3(.2126,.7152,.0722)),0.,1.);
   return mix(rim,color+glow*rainbow*headroom,bands.w);
 }
`;

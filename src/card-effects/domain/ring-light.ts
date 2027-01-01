// 正面で最低5画素を確保し、縮小時に縞のちらつき防止処理で輪が消えるのを防ぐ。
export function ringPitchMm(pixelWidth: number) {
  return Math.max(0.55, (5 * 63) / pixelWidth);
}

export const ringLightShader = `
 uniform float ringPitch;

 vec4 ringGlow(vec2 mm,vec2 light,float rings){
   float v=dot(mm,vec2(.016,.011))+dot(light,vec2(.85,.24));
   vec3 rainbow=.5+.5*cos(tau*(v+light.y*.35+vec3(0.,.333,.667)));
   float glint=exp(-520.*(v-.19)*(v-.19));
   float phase=tau*length(mm-vec2(-8.,9.))/ringPitch;
   float ridge=pow(max(0.,stripe(phase)),2.);
   float glow=.055*glint+rings*.16*ridge*exp(-48.*(v+.12)*(v+.12));
   return vec4(rainbow,glow);
 }
`;

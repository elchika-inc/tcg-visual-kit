import * as THREE from "three";

// 左右の端で茎の位置と接線が合う、半周期ずつ反転した帯。
export function makeVine() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("唐草の描画領域を作れません");
  ctx.fillStyle = "black";
  ctx.fillRect(0, 0, 512, 192);
  ctx.translate(0, 96);
  ctx.lineCap = "round";
  ctx.fillStyle = "white";
  for (let i = 0; i < 2; i++) {
    ctx.beginPath();
    ctx.moveTo(-1, 0);
    ctx.bezierCurveTo(105, -70, 151, -70, 257, 0);
    ctx.moveTo(26, -16);
    ctx.bezierCurveTo(108, -61, 191, 62, 104, 55);
    ctx.bezierCurveTo(53, 51, 86, -10, 108, 20);
    for (const width of [18, 12, 6]) {
      ctx.lineWidth = width;
      ctx.strokeStyle = width === 18 ? "#666" : width === 12 ? "#bbb" : "white";
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(137, -26);
    ctx.quadraticCurveTo(190, -39, 221, 28);
    ctx.quadraticCurveTo(180, 21, 137, -26);
    ctx.fill();
    ctx.translate(256, 0);
    ctx.scale(1, -1);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

export const extraFrameShader = `
 uniform vec4 extraWeights;
 uniform float archWeight;
 uniform sampler2D vineMap;

 vec3 woodSurface(vec2 p,vec2 d,float e,vec2 light,float px){
   bool side=d.x<d.y;
   vec2 uv=side ? vec2(p.y,d.x) : vec2(p.x,d.y);
   float knot=length(vec2((mod(uv.x+12.,26.)-13.)*.32,uv.y-2.3));
   float grain=uv.y+.7*noiseAt(uv*vec2(.16,.4))+1.6*exp(-knot*knot);
   float rings=sin(12.*grain)*(1.-smoothstep(.11,.32,px));
   float tint=.43+.38*noiseAt(uv*vec2(.32,3.))+.18*rings-.5*exp(-4.*knot*knot);
   vec3 wood=mix(vec3(.062,.014,.004),vec3(.51,.195,.046),tint);
   float edge=side ? sign(p.x)*light.x : sign(p.y)*light.y;
   wood*=1.-(.32+edge)*smoothstep(3.5,4.4,e);
   wood*=1.-.58*coverage(abs(d.x-d.y)*.707-.065,px);
   return wood+.075*studio(light-p/68.,.32);
 }

 vec3 marbleSurface(vec2 p,vec2 dir,float px){
   float cloud=noiseAt(.15*p);
   float vein=p.x+.64*p.y+6.*cloud+2.*noiseAt(.45*p)+.7*noiseAt(1.4*p);
   float dist=abs(mod(vein,10.)-5.);
   float ink=.28*exp(-1.7*dist)+.34*coverage(dist-.12,px*3.);
   return vec3(.87,.91,.96)*(.62+.26*cloud-ink)+.38*studio(dir,.17);
 }

 vec3 neonSurface(vec3 art,float w,vec2 dir,float px){
   float tube=abs(w-1.45);
   vec3 base=mix(art,vec3(.006,.009,.025)+.046*studio(dir,.13),coverage(-w,px));
   vec3 glow=vec3(.01,.56,1.)*(.7*exp(-tube*.83)+2.*exp(-tube*3.));
   return base+glow+vec3(1.2)*coverage(tube-.19,px);
 }

 // 直線を整数周期、四隅の四分円を半周期でつなぐ。
 vec3 vineSurface(vec2 p,float e,vec2 dir,float px){
   vec2 q=abs(p)-vec2(25.5,38.);
   float t;
   if(q.x<0.) t=2.*abs(p.x)/25.5;
   else if(q.y<0.) t=5.5-3.*abs(p.y)/38.;
   else t=2.+atan(q.x,q.y+.0001)/3.141593;
   if(p.x*p.y<0.) t=-t;
   vec2 uv=vec2(t,e/4.5);
   float lod=max(0.,log2(42.*px));
   float h=textureLod(vineMap,uv,lod).r;
   vec3 stepUV=vec3(.018,.048,0.);
   vec2 slope=vec2(textureLod(vineMap,uv-stepUV.xz,lod).r-textureLod(vineMap,uv+stepUV.xz,lod).r,
                   textureLod(vineMap,uv-stepUV.zy,lod).r-textureLod(vineMap,uv+stepUV.zy,lod).r);
   vec2 n=normalize(max(q,vec2(.001))*sign(p));
   vec2 relief=vec2(n.y,-n.x)*slope.x-n*slope.y;
   float rail=coverage(abs(abs(e-2.25)-1.87)-.14,px);
   vec3 metal=mix(vec3(.018,.09,.086),vec3(.83,.51,.16),max(h,rail));
   return metal*(.48+1.7*studio(dir+relief*.85,.095));
 }

 vec3 archFrame(vec3 art,vec2 p,vec2 dir,float px){
   vec2 v=p-vec2(0.,12.);
   float radius=length(vec2(v.x,max(v.y,0.)));
   float w=max(radius-27.,-p.y-39.5);
   if(w< -px) return art;
   float row=floor(p.y/6.);
   vec2 block=vec2(p.x+6.*row,p.y);
   vec2 joint=vec2(6.,3.)-abs(mod(block,vec2(12.,6.))-vec2(6.,3.));
   float seam=min(joint.x,joint.y);
   float stone=randomCell(floor(block/vec2(12.,6.)));
   // くさび石の帯の内外で、同じ円弧と下端から目地までの距離を測る。
   float border=max(w-4.25,-v.y);
   if(border<.5+px){
     float angle=atan(max(v.y,0.),v.x)*15./3.141593;
     float radial=(.5-abs(fract(angle)-.5))*5.65;
     float wedge=coverage(border,px);
     seam=min(abs(border),mix(seam,radial,wedge));
     stone=mix(stone,.3+.7*randomCell(vec2(floor(angle),1.)),wedge);
   }
   float grit=(noiseAt(4.*p)-.5)*(1.-smoothstep(.12,.4,px));
   float shade=.44+.28*stone+.19*grit+.32*studio(dir,.36);
   shade*=1.-.78*coverage(seam-.13,px);
   shade+=.21*coverage(abs(seam-.27)-.09,px);
   shade*=.54+.46*smoothstep(0.,.65,w);
   return mix(art,vec3(.62,.49,.35)*shade,coverage(-w,px));
 }

 vec3 extraFrames(vec3 art,vec2 p,vec2 light){
   float px=max(fwidth(p.x),fwidth(p.y));
   vec2 dir=light*1.5-p/70.;
   vec3 delta=vec3(0.);
   if(archWeight>0.) delta+=archWeight*(archFrame(art,p,dir,px)-art);
   vec2 d=halfCard-abs(p);
   if(min(d.x,d.y)>12.) return delta;
   float e=-roundedBox(-d,6.);
   float w=4.5-e;
   if(extraWeights.z>0.) delta+=extraWeights.z*(neonSurface(art,w,dir,px)-art);
   if(w< -px) return delta;
   vec3 rim=vec3(0.);
   if(extraWeights.x>0.) rim+=extraWeights.x*(woodSurface(p,d,e,light,px)-art);
   if(extraWeights.y>0.) rim+=extraWeights.y*(marbleSurface(p,dir,px)-art);
   if(extraWeights.w>0.) rim+=extraWeights.w*(vineSurface(p,e,dir,px)-art);
   return delta+coverage(-w,px)*rim;
 }
`;

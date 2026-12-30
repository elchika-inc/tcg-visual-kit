import * as THREE from "three";
import type { FoilLight } from "../shared/light";
import { extraFrameShader, makeVine } from "./extra-frames";
import { frameDetailShader } from "./frame-detail";
import {
  filterWeights,
  findShine,
  frameTier,
  frameWeights,
  gemSettings,
  interpolate,
  type LinearShine,
  type ShineSettings,
} from "./materials";
import { type Rim, rimShader, rimWeights, ringPitchMm } from "./rim";
import { MAX_TILT, type Tilt } from "./tilt";

const vertexShader = `
 #ifdef SIMULATOR
 varying vec3 eye;
 #endif
 uniform vec2 bend;
 varying vec2 coord;
 varying vec3 face;
 void main(){
   coord=uv;
   // z = ax² + by² の勾配から、面の向きを求める。
   vec3 p=position;
   p.z=dot(bend,p.xy*p.xy);
   face=normalMatrix*vec3(-2.0*bend*p.xy,1.);
   #ifdef SIMULATOR
   vec4 viewPosition=modelViewMatrix*vec4(p,1.);
   eye=normalize(-viewPosition.xyz)*normalMatrix;
   #endif
   gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }
`;

export const noiseShader = `
 float randomCell(vec2 cell){
   vec3 v=fract(cell.xyx*vec3(.1031,.11369,.13787));
   v+=dot(v,v.yzx+19.19);
   return fract((v.x+v.y)*v.z);
 }
 float noiseAt(vec2 p){
   vec2 i=floor(p), f=fract(p);
   f=f*f*(3.-2.*f);
   return mix(mix(randomCell(i),randomCell(i+vec2(1,0)),f.x),
              mix(randomCell(i+vec2(0,1)),randomCell(i+1.),f.x),f.y);
 }
`;

export const frameShader = `
 uniform int stoneType;
 uniform int stoneCut;
 uniform vec4 frameWeights;
 uniform float goldFrame;
 uniform int frameOnly;

 vec3 frameColor(vec3 rgb){
   return sRGBTransferEOTF(vec4(rgb/255.,1.)).rgb;
 }

 vec3 paperFrame(vec2 mm, float e){
   if(e>=3.6 && e<3.9) return frameColor(vec3(42.,38.,34.));
   float fibers=noiseAt(mm*vec2(3.,16.))+noiseAt(mm*vec2(11.,5.))-1.;
   return frameColor(vec3(236.,228.,210.))*(1.+.04*fibers);
 }

 vec3 steelFrame(vec2 mm, vec2 outward, vec2 incident){
   vec2 tangent=outward.yx;
   float hair=noiseAt(vec2(dot(mm,outward)*9.,17.));
   float along=dot(mm/63.-incident,tangent);
   float reflection=exp(-48.*along*along)+.36*exp(-180.*pow(abs(along+.29),2.));
   return frameColor(vec3(142.,148.,156.))*(.42+.48*hair+2.4*reflection);
 }

 vec3 shardFrame(vec2 mm, vec2 incident){
   // 近い順に2点を残す。距離の差が小さいほど欠片の境目に近い。
   vec2 grid=mm/2.2;
   float first=10., second=10.;
   vec2 nearest=vec2(0.);
   for(int y=-1;y<=1;y++){
     for(int x=-1;x<=1;x++){
       vec2 cell=floor(grid)+vec2(float(x),float(y));
       vec2 seed=cell+.2+.6*vec2(randomCell(cell),randomCell(cell+43.));
       float d=length(grid-seed);
       if(d<first){
         second=first;
         first=d;
         nearest=cell;
       } else second=min(d,second);
     }
   }
   float angle=tau*randomCell(nearest+12.);
   float phase=angle+8.*dot(incident,vec2(cos(angle),sin(angle)));
   vec3 rainbow=.5+.5*cos(phase+tau*vec3(0.,.67,.34));
   vec3 silverBase=frameColor(vec3(188.,196.,210.));
   return (.28*silverBase+.83*rainbow)*(.34+.66*smoothstep(0.,.075,second-first));
 }

 vec3 chromeFrame(vec2 mm, float e, vec2 incident){
   vec2 offset=mm-incident*50.;
   float horizon=offset.y+.35*offset.x;
   float sky=smoothstep(-.12,.12,horizon);
   vec3 mirror=frameColor(vec3(12.,13.,18.));
   if(e>=3. && e<3.8){
     vec2 spot=mm-vec2(48.*incident.x,40.6+.6*incident.y);
     return frameColor(vec3(193.,18.,31.))+vec3(exp(-dot(spot,spot)/8.));
   }
   return mirror+mix(vec3(.012,.018,.032),vec3(.64,.76,.91),sky);
 }

 vec3 stoneColor(){
   if(stoneType==1) return frameColor(vec3(16.,63.,202.));
   if(stoneType==2) return frameColor(vec3(8.,167.,103.));
   if(stoneType==3) return frameColor(vec3(225.,234.,246.));
   if(stoneType==4) return frameColor(vec3(251.,231.,206.));
   return frameColor(vec3(193.,18.,31.));
 }

 vec3 gemstone(vec2 point, vec2 incident){
   vec2 center=.48*incident+vec2(-.22,.24);
   vec2 spot=point-center;
   float crescent=smoothstep(.88,1.,length(point-center*.65));
   return stoneColor()*(1.-.78*crescent)+vec3(1.2*exp(-dot(spot,spot)*32.));
 }

 vec3 engravedFrame(vec2 mm, vec2 outward, vec2 incident){
   vec2 point=(abs(mm)-vec2(29.,41.5))/1.6;
   if(length(point)<=1.) return gemstone(point*sign(mm),incident);

   vec2 along=outward.yx;
   vec2 diagonal=vec2(dot(mm,along+outward),dot(mm,along-outward));
   vec2 groove=fract(diagonal/2.4+.5)-.5;
   vec2 wall=sign(groove)*(1.-smoothstep(.04,.13,abs(groove)));
   vec2 slope=wall.x*(along+outward)+wall.y*(along-outward);
   float cut=max(abs(wall.x),abs(wall.y));
   float gleam=.5+.5*cos(dot(mm/63.-incident,vec2(12.,9.)));
   float shade=.68+.74*gleam-.36*cut+dot(slope,incident+vec2(-.22,.32));
   return frameColor(vec3(212.,164.,55.))*max(.16,shade);
 }

 ${frameDetailShader}

 vec3 simpleFrame(vec3 color,vec2 mm,float e,vec2 light,vec2 normalXY,float opacity){
   vec2 q=abs(mm)-vec2(28.5,41.);
   if(e>=4.5) return color;

   vec2 outward=q.x>q.y ? vec2(sign(mm.x),0.) : vec2(0.,sign(mm.y));
   vec2 incident=light+.5*(eye.xy-normalXY);
   vec3 rim=vec3(0.);
   if(frameWeights.x>0.) rim+=frameWeights.x*paperFrame(mm,e);
   if(frameWeights.y>0.) rim+=frameWeights.y*steelFrame(mm,outward,incident);
   if(frameWeights.z>0.) rim+=frameWeights.z*shardFrame(mm,incident);
   if(frameWeights.w>0.) rim+=frameWeights.w*chromeFrame(mm,e,incident);
   if(goldFrame>0.) rim+=goldFrame*engravedFrame(mm,outward,incident);
   // 内側へ下る斜面は、光に向いた側を明るくする。
   if(e>=4.) rim*=clamp(.78-dot(outward,incident),.25,1.5);
   return color*max(0.,1.-opacity)+rim;
 }

 vec3 framed(vec3 color, vec2 mm, vec2 light, vec2 normalXY){
   if(frameOnly!=0) color=vec3(frameOnly==1 ? 0. : 1.);
   float opacity=dot(frameWeights,vec4(1.))+goldFrame;
   if(opacity==0.) return color;

   // 角の円弧から、直線部分の内側まで連続する距離。
   vec2 q=abs(mm)-vec2(28.5,41.);
   float e=3.-length(max(q,0.))-min(max(q.x,q.y),0.);
   if(tier>=0){
     vec3 detailed=detailedFrame(color,mm,e,light,opacity);
     if(frameDetail>=1.) return detailed;
     return mix(simpleFrame(color,mm,e,light,normalXY,opacity),detailed,frameDetail);
   }
   return simpleFrame(color,mm,e,light,normalXY,opacity);
 }

 #ifdef EXTRA_FRAMES
 ${extraFrameShader}
 #endif

`;

// マスの位置は切り替え中も板に固定する。密度を補間すると乱数の種まで変わる。
const extraShineShader = `
 uniform float ripple, scales, hairline, stars, watermark;
 uniform sampler2D crest;

 vec3 rings(vec2 q, vec2 shift){
   float radius=length(q)-dot(shift,vec2(.54,-.38));
   // 輪は、同心円の細い線の束と、ゆるい明暗の波で作る。太い輪の縁は出さない。
   float x=radius*${findShine("波紋").scale.toFixed(1)};
   float grain=noiseAt(vec2(x,7.))-.5;
   float streak=stripe(tau*x)*(.3+.4*grain)+grain*(1.-smoothstep(.3,.8,fwidth(x)));
   float swell=.5+.5*cos(tau*4.*radius);
   vec3 color=.5+.5*cos(tau*(radius*3.+vec3(.12,.42,.72)));
   return (.08+color)*(.26+.34*swell)*(.9+streak);
 }

 vec3 scaleFaces(vec2 p, vec2 shift){
   // 互いに半歩ずれた二つの格子から、近い中心を選ぶ。
   vec2 grid=p*${findShine("うろこ").scale.toFixed(1)};
   vec2 pitch=vec2(1.,sqrt(3.));
   vec2 a=mod(grid,pitch)-.5*pitch;
   vec2 b=mod(grid+.5*pitch,pitch)-.5*pitch;
   vec2 local=dot(a,a)<dot(b,b) ? a : b;
   float angle=tau*randomCell(floor(2.*(grid-local)/pitch+.5));
   vec2 axis=vec2(cos(angle),sin(angle));
   float facetLight=.5+.5*cos(angle+14.*dot(shift,axis)+2.*dot(local,axis));
   vec2 v=abs(local);
   float edge=max(v.x,dot(v,vec2(.5,.8660254)));
   float blur=max(.005,.5*fwidth(grid.x));
   float bevel=1.-smoothstep(.46-blur,.46+blur,edge);
   // 色は淡く、光る面は少なくして、下の絵が読めるようにする。
   vec3 color=mix(vec3(.55),.5+.5*cos(angle+8.*shift.x+tau*vec3(.0,.67,.34)),.5);
   float glint=facetLight*facetLight;
   return (.08+color)*(.04+.5*glint*glint)*(.55+.45*bevel);
 }

 vec3 brushed(vec2 p, vec2 shift, vec3 spectrum){
   float x=p.x*${findShine("ヘアライン").scale.toFixed(1)};
   float grain=noiseAt(vec2(x,3.))-.5;
   float streak=stripe(tau*x)*(.36+.44*grain)+grain*(1.-smoothstep(.3,.8,fwidth(x)));
   float offset=p.x-1.8*shift.x+.28*shift.y;
   float highlight=exp(-46.*offset*offset);
   return (vec3(.82,.9,1.)+.12*spectrum)*(.17+.72*highlight)*(.9+streak);
 }

 vec3 nightSky(vec2 p, vec2 shift){
   vec2 grid=p*${findShine("星空").scale.toFixed(1)};
   vec2 cell=floor(grid);
   float seed=randomCell(cell);
   vec2 center=.23+.54*vec2(randomCell(cell+12.),randomCell(cell+37.));
   float distanceToStar=length(fract(grid)-center);
   float radius=.045+.09*randomCell(cell+26.);
   float pixel=max(.001,max(fwidth(grid.x),fwidth(grid.y)));
   float star=1.-smoothstep(radius-.55*pixel,radius+.55*pixel,distanceToStar);
   float flash=.5+.5*cos(seed*81.+dot(shift,vec2(34.,23.)));
   float power=step(.45,seed)*(.48+2.*flash)*min(1.,radius/pixel);
   return mix(vec3(.42,.72,1.),vec3(1.,.83,.48),seed)*power*star;
 }

 vec3 hiddenCrest(vec2 light, float gloss, vec3 spectrum){
   float visibility=smoothstep(.04,.38,length(light));
   float mask=texture2D(crest,coord*vec2(${findShine("透かし").scale.toFixed(1)},8.)).a;
   return (.28+spectrum)*gloss*(.09+2.6*visibility*mask);
 }
`;

const fragmentShader = `
 #ifdef SIMULATOR
 varying vec3 eye;
 uniform sampler2D art;
 uniform vec4 filterWeights;
 uniform float filterHue;

 vec3 keepHue(vec3 picture, vec3 gray){
   float high=max(picture.r,max(picture.g,picture.b));
   float range=high-min(picture.r,min(picture.g,picture.b));
   if(range<.04) return gray;
   float sector;
   if(high==picture.r) sector=(picture.g-picture.b)/range;
   else if(high==picture.g) sector=2.+(picture.b-picture.r)/range;
   else sector=4.+(picture.r-picture.g)/range;
   float distanceDeg=abs(mod(sector*60.-filterHue+180.,360.)-180.);
   return mix(picture,gray,smoothstep(25.,45.,distanceDeg));
 }

 vec3 brightInk(vec3 paper){
   // HSV の6区間を、各成分の頂点からの距離で表す。
   vec3 sector=mod(filterHue/60.+vec3(0.,4.,2.),6.);
   vec3 pure=clamp(abs(sector-3.)-1.,0.,1.);
   return mix(.15+.85*pure,paper,.5);
 }

 float dotCoverage(vec2 mm, float y){
   // 板に固定した升の中心を原点にする。距離と半径は升の一辺を1として測る。
   vec2 grid=vec2(mm.x+mm.y,mm.y-mm.x)/(sqrt(2.)*1.1);
   float radius=.5*sqrt(max(0.,1.-y))*1.1;
   float edge=length(fract(grid+.5)-.5)-radius;
   float blur=max(.5*fwidth(edge),.00001);
   return y>=1. ? 0. : 1.-smoothstep(-blur,blur,edge);
 }

 vec3 filteredPicture(vec3 picture, vec2 mm){
   float total=dot(filterWeights,vec4(1.));
   if(total==0.) return picture;
   vec3 dark=sRGBTransferEOTF(vec4(20.,18.,31.,255.)/255.).rgb;
   vec3 paper=sRGBTransferEOTF(vec4(244.,239.,230.,255.)/255.).rgb;
   float y=dot(picture,vec3(.2126,.7152,.0722));
   vec3 gray=vec3(y);
   vec3 result=picture*max(0.,1.-total)+gray*filterWeights.x;
   if(filterWeights.y>0.) result+=filterWeights.y*keepHue(picture,gray);
   if(filterWeights.z>0.) result+=filterWeights.z*mix(dark,brightInk(paper),y);
   if(filterWeights.w>0.) result+=filterWeights.w*mix(paper,dark,dotCoverage(mm,y));
   return result;
 }
 uniform bool hasArt, artOnly;
 uniform float bandWeight, full, gold, silver, sparkle, strength;
 #endif
 uniform sampler2D stamp;
 uniform vec3 base, lightInput;
 uniform vec4 weights;
 uniform float ink, density, speed, rainbowWidth, seconds;
 varying vec2 coord;
 varying vec3 face;
 const float tau=6.2831853;

${noiseShader}
 float stripe(float phase){
   return cos(phase)*(1.-smoothstep(.9,3.14,fwidth(phase)));
 }

 #ifdef SIMULATOR
 ${extraShineShader}
 ${frameShader}
 ${rimShader}
 #endif

 void main(){
   vec2 mm=(coord-.5)*vec2(63.,88.);
   vec2 corner=max(abs(mm)-vec2(28.5,41.),0.);
   if(length(corner)>3.) discard;
   vec2 p=mm/63.;
   vec2 light=(lightInput.xy-.5)*vec2(1.,-1.);
   vec2 normalXY=normalize(face).xy;
   float t=tau*seconds/60.;
   vec2 flow=speed*vec2(cos(t),sin(t));
   vec2 shift=.28*light+.18*normalXY+.055*flow;
   vec2 q=p-shift;
   float sweep=dot(p-1.7*shift,vec2(.86,.52));
   float gloss=exp(-14.*sweep*sweep)*(.45+.55*lightInput.z);

   float wave=noiseAt(q*2.3+4.)+.32*noiseAt(q*5.3+7.);
   float thread=dot(q,vec2(.69,.39))+.42*wave;
   float silk=stripe(tau*density*thread);
   float fleck=randomCell(floor(p*max(108.,density)));
   float grain=cos(tau*(fleck+dot(shift,vec2(2.,3.))));

   vec2 diamond=vec2(p.x+p.y,p.x-p.y)*density;
   float angle=tau*randomCell(floor(diamond));
   vec2 facet=vec2(cos(angle),sin(angle));
   float lattice=cos(3.*dot(facet,p-3.*shift)+angle);
   vec2 radial=q-vec2(-.08,.06);
   float theta=atan(radial.y,radial.x+1e-6);
   float rays=stripe(theta*density+flow.x+16.*shift.y)
             *.72+.28*stripe(theta*floor(density*.37)+flow.y);

   float relief=dot(weights,vec4(silk,grain,lattice,rays));
   float hue=dot(weights,vec4(thread,fleck,lattice*.25,sin(3.*theta)*.28))
             +.25*sweep+.12*flow.y;
   vec3 spectrum=.5+.5*cos(tau*(hue/rainbowWidth+vec3(.0,.67,.34)));
   float shine=.5+.5*relief;
   float brightness=.28+.42*shine+.32*gloss;
   #ifdef SIMULATOR
   // 開封時の帯と同じ向きの視線、溝、分光。絵と地は線形 RGB で合成する。
   vec2 source=vec2(lightInput.x,1.-lightInput.y);
   float u=dot(coord-source,vec2(.78,.55))+dot(eye.xy,vec2(.7,.48));
   float band=pow(.5+.5*cos(u*10.),4.);
   float grooves=.5+.5*sin(10.*density*u);
   vec3 ribbon=.5+.5*cos(6.283*(u*2.4+vec3(0.,.33,.67)));
   vec3 reflection=spectrum*(.08+.7*shine*shine)*(.42+gloss)*mix(1.,.32,ink);
   reflection+=mix(.28,.055,ink)*gloss+weights.y*pow(max(0.,grain),18.)*.54;
   reflection=mix(reflection,lightInput.z*(ribbon*(.13+.62*band+.13*grooves)+.075*band),bandWeight);
   float extra=ripple+scales+hairline+stars+watermark;
   if(extra>0.){
     reflection*=max(0.,1.-extra);
     if(ripple>0.) reflection+=ripple*rings(q,shift);
     if(scales>0.) reflection+=scales*scaleFaces(p,shift);
     if(hairline>0.) reflection+=hairline*brushed(p,shift,spectrum);
     if(stars>0.) reflection+=stars*nightSky(p,shift);
     if(watermark>0.) reflection+=watermark*hiddenCrest(light,gloss,spectrum);
   }
   float seed=randomCell(floor(coord*vec2(150.,210.)));
   reflection+=sparkle*2.*smoothstep(.966,1.,seed)*pow(.5+.5*sin(seed*300.+u*19.),8.);
   vec3 luma=vec3(.213,.715,.072);
   float energy=dot(reflection,luma);
   reflection=reflection*(1.-gold-silver)+energy*(gold*vec3(1.6,1.,.28)+silver);
   vec3 picture=vec3(0.);
   if(hasArt && (full<1. || artOnly)) picture=texture2D(art,coord).rgb;
   // 箔の強さは元の絵の明るさで決まる。
   vec3 filtered=filteredPicture(picture,mm);
   vec3 overlay=filtered+strength*reflection*(.23+sqrt(dot(picture,luma)));
   vec3 surface=mix(base,base*brightness+reflection,strength);
   vec3 color=full==1. ? surface : mix(overlay,surface,full);
   if(!hasArt) color=mix(color,vec3(ink),texture2D(stamp,coord).a);
   // 網点の丸めを変えないよう、枠の座標は独立に求める。
   #ifdef EXTRA_FRAMES
   vec2 framePoint=coord*vec2(63.,88.)-vec2(31.5,44.);
   vec3 artBase=frameOnly==0 ? color : vec3(frameOnly==1 ? 0. : 1.);
   // それぞれの枠が絵に加える差を、重み付きで一度ずつ足す。
   color=framed(color,framePoint,light,normalXY)+extraFrames(artBase,framePoint,light);
   #else
   color=framed(color,coord*vec2(63.,88.)-vec2(31.5,44.),light,normalXY);
   #endif
   if(foilRim && frameOnly==0) color=applyRim(color,mm,light);
   if(artOnly && hasArt) color=picture;
   gl_FragColor=vec4(color,1.);
   #else
   vec3 color=base*brightness+mix(.28,.055,ink)*gloss;
   color+=spectrum*(.08+.7*shine*shine)*(.42+gloss)*mix(1.,.32,ink);
   color+=weights.y*pow(max(0.,grain),18.)*.54;
   gl_FragColor=vec4(mix(color,vec3(ink),texture2D(stamp,coord).a),1.);
   #endif
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }
`;

// 透かし用に、中空のひし形を四つ組み合わせた紋を繰り返す。
function makeCrest() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("透かしの描画に失敗しました");
  ctx.translate(128, 128);
  ctx.lineWidth = 11;
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(33, -57);
    ctx.lineTo(0, -105);
    ctx.lineTo(-33, -57);
    ctx.closePath();
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

// 八方に開く花と、月の満ち欠けを表す印。
function makeStamp() {
  const canvas = document.createElement("canvas");
  canvas.width = 1260;
  canvas.height = 1760;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("印の描画に失敗しました");
  ctx.scale(2, 2);
  ctx.translate(315, 440);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-284, -409, 568, 818, 18);
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.font = "bold 30px serif";
  ctx.fillText("月　　華　　譜", 0, -330);
  ctx.font = "bold 22px serif";
  ctx.fillText("第 一 集　 ／　 八 葉", 0, 356);
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(0, -22);
    ctx.bezierCurveTo(-8, -76, -84, -99, 0, -187);
    ctx.bezierCurveTo(84, -99, 8, -76, 0, -22);
    ctx.moveTo(0, -68);
    ctx.quadraticCurveTo(29, -114, 0, -155);
    ctx.quadraticCurveTo(-29, -114, 0, -68);
    ctx.fill("evenodd");
    ctx.beginPath();
    ctx.arc(0, -214, 5, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 196, 0, 2 * Math.PI);
  ctx.stroke();
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.arc(i * 36, 286, 9, 0, 2 * Math.PI);
    ctx.stroke();
    if (Math.abs(i) === 2) continue;
    if (i !== 0) {
      ctx.beginPath();
      ctx.arc(i * 36, 286, 9, -Math.PI / 2, Math.PI / 2, i < 0);
    }
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function linearShine(settings: ShineSettings): LinearShine {
  const { base, name: _name, ...pattern } = findShine(settings.shine);
  const { r, g, b } = new THREE.Color(base);
  return {
    ...pattern,
    ...gemSettings(settings),
    ...frameWeights(settings.frame ?? "なし"),
    ...filterWeights(settings.filter ?? "なし"),
    hue: settings.hue ?? 0,
    r,
    g,
    b,
    full: Number(settings.apply === "full"),
    gold: Number(settings.tint === "金"),
    silver: Number(settings.tint === "銀"),
    sparkle: Number(settings.sparkle),
    strength: settings.strength,
    frameDetail: Number(settings.frameDetail === "作りこみ"),
    bend: Number(settings.bend),
  };
}

type Selection = ShineSettings & { art: string; rim?: Rim; cased?: boolean };
type Samples = {
  urls: Record<string, string>;
  artOnly: boolean;
  frameOnly?: "black" | "white";
  fixedLight?: FoilLight;
};

function extraWeight(m: LinearShine) {
  return m.ripple + m.scales + m.hairline + m.stars + m.watermark;
}

function isAnimated(current: LinearShine, hasArt: boolean, artOnly?: boolean) {
  // 帯の反射は視線と光源だけで決まる。全面の地の明暗は時刻でも変わる。
  if (artOnly && hasArt) return false;
  if (current.frameDetail > 0 && current.goldFrame > 0) return true;
  return current.strength > 0 && (current.band < 1 || current.full > 0);
}

export function createMaterialCard(initial: Selection, reduced: boolean, samples?: Samples) {
  let status: "loading" | "ready" | "error" = samples ? "loading" : "ready";
  const textures = new Map<string, THREE.Texture>();
  if (samples) {
    const loader = new THREE.TextureLoader();
    const entries = Object.entries(samples.urls);
    let remaining = entries.length;
    for (const [key, url] of entries) {
      const texture = loader.load(
        url,
        () => {
          if (--remaining === 0) status = "ready";
        },
        undefined,
        () => {
          status = "error";
        },
      );
      texture.colorSpace = THREE.SRGBColorSpace;
      textures.set(key, texture);
    }
  }
  let selectedArt = initial.art;
  const stamp = makeStamp();
  const rim = rimWeights(initial.rim);
  const uniforms = {
    ringPitch: { value: 0.55 },
    foilRim: { value: rim.foil },
    rimRings: { value: rim.rings },
    stamp: { value: stamp },
    crest: { value: samples ? makeCrest() : null },
    ripple: { value: 0 },
    scales: { value: 0 },
    hairline: { value: 0 },
    stars: { value: 0 },
    watermark: { value: 0 },
    art: { value: textures.get(selectedArt) ?? null },
    hasArt: { value: false },
    artOnly: { value: samples?.artOnly ?? false },
    frameOnly: {
      value: samples?.frameOnly === "black" ? 1 : samples?.frameOnly === "white" ? 2 : 0,
    },
    frameWeights: { value: new THREE.Vector4() },
    goldFrame: { value: 0 },
    extraWeights: { value: new THREE.Vector4() },
    archWeight: { value: 0 },
    vineMap: { value: samples ? makeVine() : null },
    tier: { value: -1 },
    stoneType: { value: 0 },
    stoneCut: { value: 0 },
    frameDetail: { value: 0 },
    reducedMotion: { value: reduced },
    full: { value: 1 },
    gold: { value: 0 },
    silver: { value: 0 },
    sparkle: { value: 0 },
    strength: { value: 1 },
    bandWeight: { value: 0 },
    filterWeights: { value: new THREE.Vector4() },
    filterHue: { value: 0 },
    base: { value: new THREE.Color() },
    ink: { value: 0 },
    weights: { value: new THREE.Vector4() },
    density: { value: 0 },
    speed: { value: 0 },
    rainbowWidth: { value: 0 },
    seconds: { value: 0 },
    lightInput: { value: new THREE.Vector3() },
    bend: { value: new THREE.Vector2() },
  };
  const geometry = new THREE.PlaneGeometry(1, 88 / 63, 24, 32);
  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    defines: samples ? { SIMULATOR: 1 } : {},
  });
  function updateFrames(m: LinearShine) {
    uniforms.frameWeights.value.set(m.paper, m.steel, m.shards, m.chrome);
    uniforms.goldFrame.value = m.goldFrame;
    // 追加枠の重みがゼロなら元のプログラムを使い、演算の丸めも維持する。
    const extra = m.wood + m.marble + m.neon + m.vine + m.arch > 0;
    if (extra !== Boolean(material.defines.EXTRA_FRAMES)) {
      if (extra) material.defines.EXTRA_FRAMES = 1;
      else delete material.defines.EXTRA_FRAMES;
      material.needsUpdate = true;
    }
    uniforms.extraWeights.value.set(m.wood, m.marble, m.neon, m.vine);
    uniforms.archWeight.value = m.arch;
    uniforms.tier.value = frameTier(m);
    uniforms.frameDetail.value = m.frameDetail;
  }
  let cased = initial.cased;
  let current = linearShine(initial);
  let from = current;
  let target = current;
  let start = 0;
  let requestDraw: () => void;
  return {
    mesh: new THREE.Mesh(geometry, material),
    get animated() {
      return isAnimated(current, uniforms.hasArt.value, samples?.artOnly);
    },
    get status() {
      return status;
    },
    transitioning: false,
    setPixelWidth(pixels: number) {
      uniforms.ringPitch.value = ringPitchMm(pixels);
    },
    setRequestDraw(request: () => void) {
      requestDraw = request;
    },
    requestDraw() {
      requestDraw();
    },
    setImage(canvas: HTMLCanvasElement) {
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      textures.get("file")?.dispose();
      textures.set("file", texture);
    },
    select(next: Selection) {
      const weights = rimWeights(next.rim);
      uniforms.foilRim.value = weights.foil;
      uniforms.rimRings.value = weights.rings;
      cased = next.cased;
      selectedArt = next.art;
      from = current;
      target = linearShine(next);
      // 新しい模様は固有の密度で描き、切り替え中も既存側の縞やマスを伸縮させない。
      if (extraWeight(target) > 0) {
        target.scale = from.scale;
      } else if (extraWeight(from) === 1) {
        from = { ...from, scale: target.scale };
      }
      start = performance.now();
      this.transitioning = true;
      requestDraw();
    },
    update(tilt: Tilt, light: FoilLight, seconds: number) {
      // 固定時刻でも設定の補間は進める。
      if (this.transitioning) {
        const ratio = reduced ? 1 : (performance.now() - start) / 320;
        current = interpolate(from, target, ratio);
        this.transitioning = ratio < 1;
      }
      const m = current;
      // 全面に移りきるまでは直前の絵を下地に残す。
      if (textures.has(selectedArt) || m.full === 1) {
        uniforms.art.value = textures.get(selectedArt) ?? null;
        if (selectedArt !== "file" && textures.has("file")) {
          textures.get("file")?.dispose();
          textures.delete("file");
        }
      }
      uniforms.hasArt.value = uniforms.art.value !== null;
      uniforms.full.value = m.full;
      uniforms.gold.value = m.gold;
      uniforms.silver.value = m.silver;
      uniforms.sparkle.value = m.sparkle;
      uniforms.strength.value = m.strength;
      uniforms.bandWeight.value = m.band;
      uniforms.ripple.value = m.ripple;
      uniforms.scales.value = m.scales;
      uniforms.hairline.value = m.hairline;
      uniforms.stars.value = m.stars;
      uniforms.watermark.value = m.watermark;
      uniforms.filterWeights.value.set(m.monochrome, m.selective, m.duotone, m.halftone);
      updateFrames(m);
      uniforms.stoneType.value = m.stone;
      uniforms.stoneCut.value = m.cut;
      uniforms.filterHue.value = m.hue;
      uniforms.base.value.setRGB(m.r, m.g, m.b);
      uniforms.ink.value = m.ink;
      uniforms.weights.value.set(m.silk, m.grain, m.lattice, m.rays);
      uniforms.density.value = m.scale;
      uniforms.speed.value = m.speed;
      uniforms.rainbowWidth.value = m.width;
      uniforms.seconds.value = seconds;
      const source = samples?.fixedLight ?? light;
      uniforms.lightInput.value.set(source.x, source.y, source.intensity);
      uniforms.bend.value
        .set(tilt.x, -tilt.y)
        .multiplyScalar(Number(!cased) * m.bend * (0.21 / MAX_TILT));
    },
    dispose() {
      for (const texture of textures.values()) texture.dispose();
      stamp.dispose();
      uniforms.crest.value?.dispose();
      uniforms.vineMap.value?.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}

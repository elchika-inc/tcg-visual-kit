export const doubleLine = { outer: 0.5, gap: 0.3, inner: 0.3, outline: 0.18 } as const;
const { outer, gap, inner, outline } = doubleLine;

// 座標と距離は mm。原点はカード中央、上が +Y。色は線形 RGB で合成する。
export const frameDetailShader = `
 uniform int tier;
 uniform bool reducedMotion;
 const vec2 halfCard=vec2(31.5,44.);
 const float widths[6]=float[6](1.9,2.3,2.6,3.2,3.7,${outer + gap + inner + outline});

 float roundedBox(vec2 q,float radius){
   q+=radius;
   return length(max(q,0.))+min(max(q.x,q.y),0.)-radius;
 }

 // 窓内が負。切り抜き、彫り、落ち影は同じ輪郭を参照する。
 float windowDistance(vec2 p){
   vec2 corner=abs(p)-halfCard+widths[tier];
   if(tier==5) return roundedBox(corner,1.72);
   if(tier<2) return roundedBox(corner,tier==0 ? 1.3 : .8);
   float w=max(corner.x,corner.y);
   if(tier<4) w=max(w,(corner.x+corner.y+(tier==2 ? 3. : 6.))*.707107);
   if(tier>=3){
     float label=min(corner.y+1.6,(corner.y+18.9-abs(p.x))*.707107);
     w=max(w,label);
   }
   if(tier==4){
     w=max(w,5.-length(corner));
     w=max(w,6.-length(vec2(corner.x-4.5,p.y)));
   }
   return w;
 }

 float groove(float w){
   if(tier==5) return 1.;
   return tier==3 ? abs(w-1.4)-.6 : abs(w-1.2)-.425;
 }

 float alongEdge(vec2 p){
   vec2 d=halfCard-abs(p);
   return d.x<d.y ? p.y : p.x;
 }

 float relief(vec2 p,float e,float w){
   if(tier==5) return 0.;
   float bevel=.45+.1*float(tier-2);
   float h=.28*smoothstep(0.,bevel,min(e,w));
   if(tier<3) return h;
   float g=groove(w);
   h-=.085*(1.-smoothstep(-.12,.12,g));
   if(tier==4){
     float flatPart=smoothstep(bevel,bevel+.1,min(e,w))*smoothstep(.08,.2,g);
     h+=.009*flatPart*sin(23.*w+1.8*sin(2.6*alongEdge(p)));
   }
   return h;
 }

 vec2 slope(vec2 p,float e,float w,float px){
   float h=relief(p,e,w);
   vec2 x=p+vec2(px,0.), y=p+vec2(0.,px);
   float hx=relief(x,-roundedBox(abs(x)-halfCard,3.),windowDistance(x));
   float hy=relief(y,-roundedBox(abs(y)-halfCard,3.),windowDistance(y));
   return (h-vec2(hx,hy))/px;
 }

 float panel(float x,float center,float radius,float blur){
   return 1.-smoothstep(radius-blur,radius+blur,abs(x-center));
 }
 float studio(vec2 dir,float blur){
   float axis=dot(dir,vec2(.86,.51));
   float fill=.09+.21*smoothstep(-1.,1.,dir.y);
   return clamp(fill+.88*panel(axis,-.24,.104,blur)
     +.68*panel(axis,.14,.028,blur)
     +.56*panel(axis,.59,.073,blur)
     +.75*panel(axis,-.91,.055,blur)
     +.48*panel(dir.y,.48,.056,blur),0.,1.);
 }

 float coverage(float d,float px){
   return 1.-smoothstep(-.5*px,.5*px,d);
 }
 vec3 paperSurface(vec2 p,float e,float w,float px){
   float grain=noiseAt(p*vec2(.6,15.))+noiseAt(12.*p)-1.;
   vec3 paper=frameColor(vec3(236.,228.,210.))*(1.+.09*grain)*mix(.68,1.,smoothstep(0.,.3,e));
   return mix(paper,frameColor(vec3(42.,38.,34.)),coverage(abs(w-.26)-.075,px));
 }

 vec3 brushedSurface(vec2 p,float e,float w,vec2 dir,float px){
   vec2 d=halfCard-abs(p);
   vec2 n=d.x<d.y ? vec2(sign(p.x),0.) : vec2(0.,sign(p.y));
   vec2 uv=vec2(alongEdge(p),e);
   float hair=noiseAt(uv*vec2(.12,16.))+noiseAt(uv*vec2(.42,9.))-1.;
   float shine=studio(dir+n*(.22*hair+.7*(1.-smoothstep(0.,.42,e))),.19);
   vec3 steel=frameColor(vec3(142.,148.,156.))*(.32+2.4*shine+.19*hair);
   return steel*(1.-.85*coverage(min(w-.105,abs(w-.63)-.074),px));
 }

 vec3 brokenFoil(vec2 p,float w,vec2 dir,vec2 normal,float shine,float px){
   vec2 grid=mat2(.92,.39,-.39,.92)*p/1.75;
   float seed=randomCell(floor(grid)+step(1.,dot(fract(grid),vec2(1.)))*37.);
   float phase=dot(dir,vec2(7.,4.))+tau*seed;
   vec3 rainbow=.5+.5*cos(phase+tau*vec3(0.,.67,.34));
   vec3 silver=frameColor(vec3(188.,196.,210.));
   float flash=pow(max(0.,cos(phase*2.)),48.);
   vec3 foil=mix(silver,rainbow,.69)*(.68+.31*sin(phase*1.3))+flash*.68;
   vec3 edge=silver*(.21+1.58*shine);
   return mix(foil,edge,smoothstep(.03,.16,length(normal)))*(1.-.8*coverage(abs(w-.66)-.07,px));
 }

 vec3 gilt(float shine){
   vec3 gold=frameColor(vec3(212.,164.,55.));
   return mix(gold*mix(.16,1.37,smoothstep(.02,.72,shine)),mix(gold,vec3(1.),.78),smoothstep(.68,1.,shine));
 }

 vec3 enamelMetal(vec2 p,float w,vec2 dir,float shine,bool gold,float px){
   float g=groove(w);
   float reflection=studio(dir,.032);
   vec3 ruby=frameColor(vec3(193.,18.,31.));
   vec3 metal, enamel;
   if(gold){
     metal=gilt(shine);
     float angle=atan(p.y,p.x)-tau*seconds/10.;
     float pulse=pow(abs(cos(angle)),100.);
     enamel=ruby*.32+vec3(1.,.49,.11)*pulse;
     metal+=vec3(.32,.12,.02)*pulse*exp(-max(g,0.)*3.);
   }else{
     metal=mix(frameColor(vec3(12.,13.,18.)),vec3(.86,.91,1.),pow(shine,3.));
     metal+=.009*(1.+cos(8.*dir.x+vec3(0.,2.,4.)));
     float lines=sin(19.*alongEdge(p)+4.*sin(6.*(w-1.4)));
     enamel=ruby*(.61+.23*lines);
   }
   enamel+=vec3(.78*pow(reflection,7.));
   vec3 rail=gold ? gilt(.64+.36*shine) : vec3(.46,.53,.61)+.38*shine;
   return mix(mix(metal,enamel,coverage(g,px)),rail,coverage(abs(g)-.08,px));
 }

 float glint(vec2 p){
   vec2 q=p*p;
   return exp(-dot(q,vec2(1.4,130.)))+exp(-dot(q,vec2(130.,1.4)))+exp(-22.*dot(p,p));
 }

 vec3 setStone(vec3 base,vec2 p,vec2 dir,vec2 light,float px){
   bool corner=abs(p.y)>20.;
   vec2 center=corner ? halfCard-3.7 : vec2(28.9,0.);
   vec2 v=p-mix(-center,center,step(vec2(0.),p));
   float r=corner ? 1.8 : .9;
   // 同じ距離を石の縁、爪、落ち影に使う。角形の対角は円より長い。
   vec2 a=abs(v);
   if(max(a.x,a.y)>r+.75) return base;
   float d=length(v);
   float sector=0., facet=1., line=0.;
   vec2 tilt=vec2(0.);
   if(stoneCut==1){
     // 縦長の八角形。最も近い辺と段で反射の向きを決める。
     vec2 side=a/vec2(.82,1.);
     float bevel=(a.x+a.y)/1.55;
     d=max(max(side.x,side.y),bevel);
     vec2 n=bevel==d ? vec2(.7071) : (side.x>side.y ? vec2(1.,0.) : vec2(0.,1.));
     n*=sign(v);
     float band=(d/r-.34)/.22;
     float level=clamp(floor(band)+1.,0.,3.);
     tilt=n*level*.32;
     sector=dot(n,vec2(3.,7.))+level*17.;
     facet=step(.5,level);
     line=coverage(abs(band-clamp(floor(band+.5),0.,2.))*.22*r-.032,px);
   }else if(stoneCut==2){
     // 正方形の対角で折り、各辺の中点からも三角に分ける。
     d=max(a.x,a.y)/.9;
     vec2 q=vec2(max(a.x,a.y),min(a.x,a.y));
     float fold=q.x+q.y-.9*r;
     vec2 slope=fold>0. ? vec2(.89,.34) : vec2(.3,-.23);
     tilt=sign(v)*(a.x>a.y ? slope : slope.yx);
     sector=dot(tilt,vec2(9.,13.));
     line=coverage(min(q.x-q.y,abs(fold))*.7071-.034,px);
   }else if(stoneCut==4){
     // 内側は頂点に集まり、外側は半扇ずらして谷を挟む。
     float wedge=atan(v.y,v.x+1.e-6)*12./tau;
     float ridge=d*(1.+1.08*abs(fract(wedge)-.5))-.79*r;
     float outer=step(0.,ridge);
     sector=floor(wedge+.5*outer)+.5*(1.-outer);
     float angle=sector*tau/12.;
     tilt=vec2(cos(angle),sin(angle))*(.38+.55*outer);
     line=coverage(abs(ridge)*.45-.026,px);
   }else if(stoneCut==0){
     sector=floor(atan(v.y,v.x+1.e-6)*8./tau+.5);
     float angle=sector*tau/8.;
     facet=smoothstep(-px*.5,px*.5,d-.5*r);
     tilt=vec2(cos(angle),sin(angle))*.61*facet;
     line=coverage(abs(d-.5*r)-.046,px);
   }
   if(d>r+.75) return base;
   float shine=studio(dir+tilt,stoneType==2 ? .13 : .045);
   if(stoneCut==3){
     // 磨いた半球に映る光源は一つ。扇ごとの火は出さない。
     vec2 spot=v/r+.46*dir;
     shine=.15+.24*sqrt(max(0.,1.-dot(v,v)/(r*r)))+.61*exp(-12.*dot(spot,spot));
     facet=0.;
   }
   vec3 gem=stoneColor()*(.4+1.4*shine)+.42*pow(shine,5.);
   float threshold=.87;
   if(stoneType==1) threshold=.96;
   if(stoneType==2){
     float mist=noiseAt(vec2(v.x+v.y*.6,v.y)*vec2(8.,1.6)/r);
     gem+=vec3(.07,.17,.12)*smoothstep(.48,.91,mist);
   }
   if(stoneType==3){
     gem=stoneColor()*(.025+1.28*smoothstep(.21,.85,shine));
     threshold=.55;
   }
   if(stoneType==4){
     float patchHue=noiseAt(v*3.8/r);
     vec3 play=.5+.5*cos(tau*(patchHue+dot(light,vec2(.51,.32)))+vec3(0.,2.,4.));
     gem=stoneColor()*(.42+.43*shine)+.44*play+.28*pow(shine,5.);
     threshold=1.;
   }
   float fire=randomCell(vec2(sector,floor(dot(light,vec2(13.,7.)))));
   gem+=facet*step(threshold,fire)*(.39+.39*cos(tau*fire*7.+vec3(0.,2.,4.)));
   gem*=1.-.64*line;
   gem*=1.-.74*smoothstep(.8*r,r,d);
   base*=mix(.19,1.,smoothstep(r+.12,r+.7,d));
   base=mix(base,gilt(.32+.66*studio(dir+v/r,.08)),coverage(abs(d-r-.16)-.115,px));
   base=mix(base,gem,coverage(d-r,px));
   if(corner && !reducedMotion){
     float phase=dot(sign(p),vec2(.8,1.55))+dot(light,vec2(4.,3.));
     float mask=stoneCut==1 || stoneCut==2 ? coverage(d-r,px) : 1.;
     base+=mask*glint(v-vec2(-.48,.53))*pow(max(0.,cos(tau*seconds/4.+phase)),26.);
   }
   return base;
 }

 vec3 marks(vec3 base,vec2 p,float px){
   float halfSpan=.78*float(tier);
   vec2 q=vec2(p.x,p.y+44.-(tier>=3 ? 1.54 : widths[tier]*.5));
   if(abs(q.x)>halfSpan+1. || abs(q.y)>1.) return base;
   if(tier==2) base=mix(base,vec3(.012),coverage(roundedBox(abs(q)-vec2(halfSpan+.78,.66),.24),px));
   q.x-=clamp(floor((q.x+halfSpan)/1.56+.5)*1.56-halfSpan,-halfSpan,halfSpan);
   float d=(abs(q.x)+abs(q.y)-(tier>=3 ? .55 : .4))*.707107;
   float opacity=dot(frameWeights,vec4(1.))+goldFrame+foilFrame;
   vec3 ink=tier<2 ? mix(frameColor(vec3(42.,38.,34.)),vec3(.95),(frameWeights.w+goldFrame)/opacity) : vec3(.95);
   if(tier>=3){
     base*=1.-.86*coverage(d-.14,px);
     ink=mix(vec3(.25,.19,.13),vec3(1.,.97,.86),coverage(q.x-q.y,px));
   }
   return mix(base,ink,coverage(d,px));
 }

 vec3 foilSurface(vec2 p,vec2 light){
   float v=dot(p,vec2(.016,.011))+dot(light,vec2(.85,.24));
   vec3 rainbow=.5+.5*cos(tau*(v+light.y*.35+vec3(0.,.333,.667)));
   float glint=exp(-520.*(v-.19)*(v-.19));
   return .17+.51*rainbow+.08*stripe(tau*42.*v)+.95*glint;
 }

 vec3 detailedFrame(vec3 art,vec2 p,float e,vec2 light,float opacity){
   float px=max(fwidth(p.x),fwidth(p.y));
   float aa=.5*fwidth(e);
   const vec3 ends=vec3(${outer},${outer + gap},${outer + gap + inner});
   vec3 lines=smoothstep(ends-aa,ends+aa,vec3(e));
   float metal=1.-lines.x+lines.y-lines.z;
   // 縞の微分は、画素ごとに処理が分かれる前に求める。
   vec3 foil=vec3(0.);
   if(foilFrame>0.) foil=foilSurface(p,light);
   if(e>13.) return art;
   float w=windowDistance(p);
   if(w< -4.) return art;
   vec3 picture=art;
   if(tier>0 && tier<5 && w<px){
     float offset=.4+.36*float(tier-1);
     float shifted=windowDistance(p+offset*(vec2(-1.,1.)+.46*light));
     picture*=1.-.56*smoothstep(-offset,offset,shifted);
     if(tier>=3){
       vec3 glow=tier==3 ? vec3(.024,.002,.003) : vec3(.026,.013,.003);
       picture+=glow*exp(1.5*min(0.,w));
     }
   }
   vec3 rim=vec3(0.);
   if(w> -px){
     vec2 dir=-p/72.+light*vec2(1.43,-1.13);
     if(frameWeights.x>0.) rim+=frameWeights.x*paperSurface(p,e,w,px);
     if(frameWeights.y>0.) rim+=frameWeights.y*brushedSurface(p,e,w,dir,px);
     if(frameWeights.z+frameWeights.w+goldFrame>0.){
       vec2 n=slope(p,e,w,px);
       float shine=studio(dir+1.54*n,.026);
       if(frameWeights.z>0.) rim+=frameWeights.z*brokenFoil(p,w,dir,n,shine,px);
       if(frameWeights.w>0.) rim+=frameWeights.w*enamelMetal(p,w,dir,shine,false,px);
       if(goldFrame>0.) rim+=goldFrame*enamelMetal(p,w,dir,shine,true,px);
     }
     rim+=foilFrame*foil;
     rim/=opacity;
     if(tier==4) rim=setStone(rim,p,dir,light,px);
     if(tier==5) rim=mix(vec3(.009,.011,.022),rim,metal);
     else rim=marks(rim,p,px);
     rim*=opacity;
   }
   return art*(1.-opacity)+mix(picture*opacity,rim,coverage(-w,px));
 }
`;

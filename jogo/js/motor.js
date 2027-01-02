// Motor grafico: materiais com luz pre-calculada (path tracing), lanterna com sombra, reflexo no piso e pos-processamento.
import * as THREE from 'three';
import {RUGA_V,RUGA_F} from './rugas.js';
const V2=THREE.Vector2,V3=THREE.Vector3,V4=THREE.Vector4;
// o three so esconde com 'false'; 0 e undefined continuavam desenhando
for(const c of [THREE.Object3D,THREE.Material]) Object.defineProperty(c.prototype,'visible',{configurable:true,get(){return this._vis!==false;},set(v){this._vis=!!v;}});
export const U={ // uniformes compartilhados por todos os materiais
  uT:{value:0},uSuj:{value:null},uLig:{value:new V4(0,0,0,0)},uCeu:{value:new V2(1,1)},uSD:{value:new V2(1,1)},uSE:{value:new V2(1,1)},
  uLp:{value:new V3},uLd:{value:new V3(0,0,-1)},uLc:{value:new THREE.Color(1,.95,.86)},uLi:{value:0},uSm:{value:null},uSmM:{value:new THREE.Matrix4},uSr:{value:1/512},
  uPp:{value:new V3},uPc:{value:new THREE.Color(0,0,0)},uFog:{value:new THREE.Color(.010,.014,.015)},uFd:{value:.018},uRef:{value:null},uTela:{value:new V2(1,1)},uMolh:{value:1},uSF:{value:new V2(1,1)},uSG:{value:new V2(1,1)},uSH:{value:new V2(1,1)},uSI:{value:new V2(1,1)},uSJ:{value:new V2(1,1)},uSK:{value:new V2(1,1)},uSL:{value:new V2(1,1)},uDet:{value:null},uRas:{value:null},uRaO:{value:new V4(0,0,1,-99)},uRaT:{value:1/2048}
};
const SALAS={K:{min:new V3(-22,-.5,-.5),max:new V3(38,13,30),pos:new V3(8.5,1.7,7)},L:{min:new V3(3.6,-6,-7.4),max:new V3(12.4,5.2,-.1),pos:new V3(8,1.7,-4.2)},H:{min:new V3(118.5,-4.9,-6.3),max:new V3(138,3.2,0),pos:new V3(134.6,1.7,-2.5)},I:{min:new V3(107.5,-4.8,-8.3),max:new V3(119,-.8,1.7),pos:new V3(115.4,-3.1,-3.3)},J:{min:new V3(100,-9,-53),max:new V3(168,10,-6.5),pos:new V3(134,-1.5,-18)},G:{min:new V3(82.3,-1.6,-41.7),max:new V3(112,6.3,-22.3),pos:new V3(103.4,1.7,-32)},F:{min:new V3(58,-.6,-41),max:new V3(82,6.5,-17),pos:new V3(67.5,2.0,-30)},A:{min:new V3(0,0,-16),max:new V3(18,5,0),pos:new V3(9.5,1.9,-10.9)},B:{min:new V3(26,0,-16),max:new V3(56,8,0),pos:new V3(38,2.2,-8)},D:{min:new V3(18.6,-.75,-15.8),max:new V3(25.5,4.2,-9.8),pos:new V3(23,1.3,-12.6)},E:{min:new V3(18.6,0,-6.2),max:new V3(25.5,3.3,-.2),pos:new V3(21.8,1.6,-3.2)},C:{min:new V3(56,0,-16),max:new V3(80,6,0),pos:new V3(68.5,1.8,-7.4)}};
const VERT=`
attribute vec2 uv1;
#ifdef TOM
attribute float tom; varying float vT;
#endif
varying vec3 vP; varying vec3 vN; varying vec2 vU; varying vec2 vL; varying float vA;
#ifdef RUGAS
${RUGA_V}
#endif
uniform sampler2D uSuj; uniform float uT;
#include <common>
#include <skinning_pars_vertex>
#ifdef MONSTRO
uniform float uForma,uMolha,uCai;
#ifdef GARRA
uniform float uGr;
#endif
#ifdef USE_SKINNING
uniform vec2 uBra; uniform float uAf,uMt;
#endif
#endif
void main(){ vec3 transformed=position; vec3 objectNormal=normal; vU=uv; vL=uv1; vA=1.;
#ifdef RUGAS
 vRg=position;
#endif
#ifdef TOM
 vT=tom;
#endif
#ifdef USE_SKINNING
 #include <skinbase_vertex>
 #include <skinnormal_vertex>
 #include <skinning_vertex>
#endif
#ifdef GARRA
 vec4 rg=textureLod(uSuj,position.xz*5.+position.y*7.,0.); transformed+=objectNormal*(.0030+.0085*(rg.r-.42)+.0012*sin(uT*4.+rg.g*25.)); transformed*=.25+.75*uGr; transformed.y-=(1.-uGr)*.03; vA=1.-uGr;
#elif defined(MONSTRO)
 vec4 rr=textureLod(uSuj,position.xz*.35+position.y*.21,0.);
 float h=clamp(transformed.y/2.4,0.,1.);
 float k=smoothstep(0.,1.,clamp(uForma*1.75-h*.75+(rr.r-.5)*.25,0.,1.));
 vec3 ob=transformed;
#ifdef USE_SKINNING
 if(uBra.x+uBra.y>0.){ vec4 eD=step(4.5,skinIndex)*step(skinIndex,vec4(7.5)),eE=step(7.5,skinIndex)*step(skinIndex,vec4(10.5)),mD=step(5.5,skinIndex)*eD,mE=step(8.5,skinIndex)*eE; float wD=dot(mD,skinWeight),wE=dot(mE,skinWeight); k=max(k,smoothstep(.25,.95,wD)*uBra.x); k=max(k,smoothstep(.25,.95,wE)*uBra.y); }
 ob=vec3(position.x,transformed.y,position.z*.8);
#endif
 vec3 mt=vec3(transformed.x*1.35,.05+.34*exp(-dot(transformed.xz,transformed.xz)*.9)*(.6+.5*rr.g)*(.35+h*.4),transformed.z*1.2);
#ifdef USE_SKINNING
 if(uAf>0.||uBra.x>0.) mt=vec3(ob.x*1.25,uAf+.02+uMt*.62*exp(-dot(position.xz*vec2(1.,.9),position.xz*vec2(1.,.9))*1.5)*(.72+.45*rr.g)*(.35+.65*clamp(position.y/2.2,0.,1.)),ob.z*1.35);
#endif
 transformed=mix(mt,transformed,k);
 float q=smoothstep(0.,1.,clamp(uCai*1.7-(1.-h)*.7+(rr.b-.5)*.2,0.,1.));
 transformed=mix(transformed,vec3(transformed.x*1.3,.03+.13*rr.g*h,transformed.z*1.25),q);
 #ifndef SOLTO
 transformed+=objectNormal*(sin(uT*2.1+position.y*7.)*.006+(rr.r-.5)*.018*sin(uT*5.+rr.g*20.));
 #endif
 vA=max(1.-k,q);
#endif
 vec4 w=modelMatrix*vec4(transformed,1.); vP=w.xyz; vN=normalize(mat3(modelMatrix)*objectNormal);
 gl_Position=projectionMatrix*viewMatrix*w; }`;
export const LUZ=`
uniform vec3 uLp,uLd,uLc,uPp,uPc,uFog; uniform float uLi,uFd,uT,uSr; uniform sampler2D uSuj; uniform mat4 uSmM;
#ifdef SOMBRA
uniform highp sampler2D uSm;
float sombra(vec3 p,vec3 n){ float ds=distance(p,uLp); vec4 q=uSmM*vec4(p+n*(.003+.0032*ds),1.); vec3 s=q.xyz/q.w*.5+.5; if(s.x<0.||s.x>1.||s.y<0.||s.y>1.) return 1.; float z=s.z-(.006+.0022*q.w)*.1206/(q.w*q.w); float r=0.;
 #if SOMBRA>1
 float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))*6.283; float c=cos(a),e=sin(a); mat2 m=mat2(c,e,-e,c);
 for(int i=0;i<6;i++){ float f=float(i); vec2 o=m*vec2(cos(f*2.4),sin(f*2.4))*sqrt((f+.5)/6.)*2.6*uSr; r+=step(z,textureLod(uSm,s.xy+o,0.).r);} return r/6.;
 #else
 vec2 o=vec2(.7,-.7)*uSr; r=step(z,textureLod(uSm,s.xy+o.xx,0.).r)+step(z,textureLod(uSm,s.xy+o.xy,0.).r)+step(z,textureLod(uSm,s.xy+o.yx,0.).r)+step(z,textureLod(uSm,s.xy+o.yy,0.).r); return r*.25;
 #endif
}
#else
float sombra(vec3 p,vec3 n){return 1.;}
#endif
float gSh=1.;
vec3 lanterna(vec3 p,vec3 n,vec3 v,vec3 alb,float ro,vec3 f0){ if(uLi<=0.) return vec3(0.); vec3 l=uLp-p; float d=length(l); l/=d; float c=dot(-l,uLd); if(c<.72) return vec3(0.);
 float an=acos(min(c,1.)); float pf=smoothstep(.62,.30,an)*.34+smoothstep(.34,.05,an)*.66+.10*smoothstep(.035,.0,abs(an-.36)); 
 vec3 e=abs(uLd.y)<.95?normalize(cross(uLd,vec3(0.,1.,0.))):vec3(1.,0.,0.); vec2 q=vec2(dot(-l,e),dot(-l,cross(e,uLd))); pf*=.78+.44*textureLod(uSuj,q*.55+.31,2.).r;
 float nl=max(dot(n,l),0.); float at=uLi*pf/(1.+d*d*.16)*(1.-.5*exp(-d*.85)); if(nl*at<.0004) return vec3(0.); vec3 h=normalize(l+v); float nh=max(dot(n,h),0.),a=max(ro*ro,.012),a2=a*a; float D=a2/(3.1416*pow(nh*nh*(a2-1.)+1.,2.)); float nv=max(dot(n,v),.05);
 float G=.25/mix(nl*nv+.02,1.,.5*ro); vec3 F=f0+(1.-f0)*pow(1.-max(dot(h,v),0.),5.); return (alb+min(D*G,14.)*F)*nl*at*uLc*sombra(p,n)*gSh; }
vec3 ponto(vec3 p,vec3 n,vec3 alb){ vec3 l=uPp-p; float d2=dot(l,l); return alb*uPc*max(dot(n,l)/sqrt(d2)*.7+.3,0.)/(.15+d2); }
vec3 neblina(vec3 c,vec3 p){ float d=distance(p,cameraPosition); float f=1.-exp(-d*uFd*(1.+.8*exp(-max(p.y,0.)*.9))); return mix(c,uFog,f); }`;
const FRAG=`
precision highp float; varying vec3 vP; varying vec3 vN; varying vec2 vU; varying vec2 vL; varying float vA;
uniform sampler2D uC,uN,uLa,uLc2,uEa,uEc,uRef; uniform vec4 uLig; uniform vec2 uCeu,uTela,uSL; uniform float uMet,uRo,uNf,uPiso,uMolh; uniform vec3 uBm,uBx,uBp,uTin;
#ifdef RELEVO
uniform sampler2D uH; uniform float uFu;
#endif
${LUZ}
#ifdef MONSTRO
uniform float uMolha; uniform vec3 uAmb;
#endif
#ifdef RUGAS
${RUGA_F}
#endif
#ifdef TOM
varying float vT;
#endif
#ifdef FIO
uniform sampler2D uEm; uniform float uK,uRep;
#endif
#ifdef PERTO
uniform sampler2D uDet;
#endif
#ifdef POEIRA
uniform float uPo;
#endif
#ifdef RASTRO
uniform sampler2D uRas; uniform vec4 uRaO; uniform float uRaT;
#endif
#ifdef BRASA
uniform vec3 uBrasa;
#endif
vec2 eq(vec3 d){ return vec2(atan(d.x,-d.z)*.15915494+.5,acos(clamp(d.y,-1.,1.))*.31830989); }
vec3 dec(vec3 c,float m){ return pow(c,vec3(2.2))*m; }
#if defined(MONSTRO)&&!defined(SOLTO)&&!defined(GARRA)
uniform float uAf;
#define CORTA if(uAf>0.&&vA>.16&&vP.y>.36+.34*fract(sin(dot(floor(vP*26.),vec3(12.9,78.2,37.7)))*43758.5)*(1.3-vA)) discard;
#else
#define CORTA
#endif
void main(){ CORTA
 vec3 N=normalize(vN); vec2 U0=vU;
 vec3 dp1=dFdx(vP),dp2=dFdy(vP); vec2 du1=dFdx(vU),du2=dFdy(vU); vec3 p2=cross(dp2,N),p1=cross(N,dp1); vec3 Tg=p2*du1.x+p1*du2.x,Bt=p2*du1.y+p1*du2.y; float im=inversesqrt(max(max(dot(Tg,Tg),dot(Bt,Bt)),1e-12));
 float cav=1.;
#ifdef RELEVO
 { // a parede tem fundo de verdade: o olho desce ate a altura do pixel, e o relevo faz sombra da lanterna nele mesmo
  vec3 Ve=cameraPosition-vP; float dV=length(Ve); Ve/=dV; float fd=uFu*smoothstep(8.,2.5,dV);
  float k=sqrt(abs(du1.x*du2.y-du1.y*du2.x)/max(length(cross(dp1,dp2)),1e-9)); float lo=max(0.,log2(max(max(length(du1),length(du2)),1e-6)*512.));
  vec3 T1=Tg*im,B1=Bt*im; float cav0=textureLod(uH,vU,lo).r;
  if(fd>.0002&&lo<4.){ float vz=max(dot(Ve,N),.22); vec2 st=-vec2(dot(Ve,T1),dot(Ve,B1))/vz*fd*k/float(PASSOS); float di=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))); float ca=0.,hh=1.-cav0,ha=hh,la_=0.; vec2 uv=vU;
   for(int i=0;i<PASSOS;i++){ if(ca>=hh) break; ha=hh; la_=ca; uv+=st; ca+=1./float(PASSOS); hh=1.-textureLod(uH,uv,lo).r; }
   float q=clamp((ha-la_)/max((ha-la_)+(ca-hh),1e-4),0.,1.); U0=uv-st*(1.-q); if(ca==0.) U0=vU; cav0=textureLod(uH,U0,lo).r;
   if(uLi>0.){ vec3 l=normalize(uLp-vP); float lz=max(dot(l,N),.16); vec2 sl=vec2(dot(l,T1),dot(l,B1))/lz*fd*k; float s=0.; for(int i=0;i<4;i++){ float t=(float(i)+.35+di*.8)/4.6; s=max(s,(textureLod(uH,U0+sl*t*(1.-cav0),lo).r-mix(cav0,1.,t))*(1.3-t)); } gSh=1.-clamp(s*5.,0.,.86); } }
  cav=mix(.60,1.06,smoothstep(0.,.6,cav0)); }
#endif
#ifdef RELEVO
 vec4 tc=textureGrad(uC,U0,du1,du2); vec3 nr=textureGrad(uN,U0,du1,du2).xyz;
#else
 vec4 tc=texture2D(uC,U0); vec3 nr=texture2D(uN,U0).xyz;
#endif
 vec3 alb=tc.rgb*uTin; float ro=clamp(nr.z*uRo,.05,1.),me=uMet;
#ifdef FIO
 vec3 fe=texture2D(uEm,U0).rgb; me=max(me,fe.r);
#endif

#ifdef PERTO
 { float dC=distance(cameraPosition,vP),kp=smoothstep(2.6,.5,dC); if(kp>.01){ // de perto entram poros, riscos e graos; de longe nao custa nada
   vec3 d1=textureGrad(uDet,U0*3.7+.13,du1*3.7,du2*3.7).xyz,d2=textureGrad(uDet,U0*11.3,du1*11.3,du2*11.3).xyz; float k2=kp*smoothstep(1.3,.35,dC); float lm=dot(alb,vec3(.33));
   nr.xy+=(d1.xy-.5)*kp*.75+(d2.xy-.5)*k2*.8; alb*=1.+(d1.z-.5)*kp*.85+(d2.z-.5)*k2*.75; ro=clamp(ro+(.5-d1.z)*kp*.35,.05,1.); } }
#endif
#ifdef TOM
 { vec3 tj=texture2D(uSuj,U0*.33).rgb; float tq=clamp(vT*mix(.55,1.2,tj.r),0.,1.15); alb*=mix(vec3(.10,.075,.07),vec3(1.),tq)*mix(vec3(.78,.86,.66),vec3(1.),smoothstep(.25,.6,tj.b)); ro=clamp(ro*mix(1.25,.9,tj.g),.08,1.); }
#endif
 vec2 nx=(nr.xy*2.-1.)*uNf; vec3 n=normalize(N+Tg*im*nx.x-Bt*im*nx.y);
#ifdef RUGAS
 { float sr; n=enruga(vP,n,sr); alb*=sr; }
#endif
#ifndef MONSTRO
 vec3 aN=abs(N); vec2 g=aN.y>.6?vP.xz:(aN.x>aN.z?vP.zy:vP.xy); vec3 sj=texture2D(uSuj,g*.11).rgb; vec3 sk=texture2D(uSuj,g*.43+.37).rgb;
 alb*=mix(.66,1.12,sj.r)*mix(.86,1.08,sk.g); ro=clamp(ro+(sj.g-.5)*.28,.06,1.);
 if(uPiso<.5) alb*=mix(.62,1.,smoothstep(-.02,.5,vP.y+(sk.r-.5)*.4));
#ifdef POEIRA
 { // quase cem anos parado: o po assenta no que olha para cima, junta nos cantos e falha onde alguem encostou
  float ch=smoothstep(.03,.10,abs(vP.y)),q=smoothstep(.25,.92,N.y)*mix(.50,.86,ch); q*=.52+.62*smoothstep(.18,.72,sj.g*.55+sk.r*.6); q+=(1.-abs(N.y))*.10*smoothstep(.45,.8,sk.b); q=clamp(q*uPo,0.,.9); float gr=texture2D(uSuj,g*2.9+.11).r;
  alb=mix(alb,vec3(.205,.175,.135)*(.72+.5*gr),q); ro=mix(ro,.96,q); me*=1.-q; n=normalize(mix(n,N,q*.55)); }
#endif
 float poca=0.; if(uPiso>.5){ poca=smoothstep(.60,.70,texture2D(uSuj,vP.xz*.052+.13).r*.8+sk.r*.2)*uMolh; alb*=1.-.45*poca; ro=mix(ro*.72,.17,poca); n=normalize(mix(n,N,poca*.93)); }
#ifdef RASTRO
 if(vP.y<uRaO.w){ vec2 rq=(vP.xz-uRaO.xy)*uRaO.z; vec4 ra=textureLod(uRas,rq,0.); float e=uRaT*2.; vec4 a1=textureLod(uRas,rq+vec2(e,0.),0.),a2=textureLod(uRas,rq-vec2(e,0.),0.),a3=textureLod(uRas,rq+vec2(0.,e),0.),a4=textureLod(uRas,rq-vec2(0.,e),0.); float ob=(ra.b*2.+a1.b+a2.b+a3.b+a4.b)/6.; if(ob>.01){ float pe=max(0.,1.-N.y); // parede e quina: so escorridos
   float y0=smoothstep(uRaO.w,uRaO.w*.3,vP.y+(sk.r-.5)*.3)*mix(1.,.55+.8*sk.g,pe),hh=(ra.r*2.+a1.r+a2.r+a3.r+a4.r)/6.; float fi=smoothstep(0.,.55,ob*y0)*(.72+.5*(sk.g-.3)); // pelicula: tinge e molha o piso, que continua aparecendo
   float rk=smoothstep(.18,.95,ob*y0*(.72+.5*hh)*(.82+.36*sj.g)-(cav-.85)*.5); alb*=mix(vec3(1.),vec3(.36,.25,.18),clamp(fi,0.,1.)); ro=mix(ro,.30,fi*.8);
   n=normalize(mix(n,N,rk*(.62+.36*hh))-vec3(a1.r-a2.r,0.,a3.r-a4.r)*rk*1.3*(1.-pe)); vec3 ch=mix(vec3(.0135,.0066,.0040),vec3(.034,.0150,.0078),ra.r); ch=mix(ch,vec3(.170,.066,.013),smoothstep(.12,.65,ra.g)); ch=mix(ch,vec3(.14,.080,.036)*(.5+.7*sk.g),smoothstep(.4,.8,ra.a)); alb=mix(alb,ch,rk); ro=mix(ro,mix(.15+.10*sk.r,.8,smoothstep(.4,.7,ra.a)),rk); me*=1.-rk; cav=mix(cav,1.,rk); } }
#endif
 float sa=mix(mix(mix(uLig.x,uLig.y,smoothstep(7.,13.,vP.x)),uLig.z,smoothstep(16.6,22.6,vP.x)),uLig.w,smoothstep(23.5,28.5,vP.x)); float sc=mix(uCeu.x,uCeu.y,smoothstep(23.5,28.5,vP.x));

#ifdef PROPRIA
 sa=uSL.x; sc=uSL.y;
#endif
 vec3 la=dec(texture2D(uLa,vL).rgb,6.)*sa, lc=dec(texture2D(uLc2,vL).rgb,8.)*sc;
 vec3 dm=normalize((uBm+uBx)*.5+vec3(0.,1.5,0.)-vP); float bp=clamp(1.+dot(n-N,dm)*1.5,.25,1.8); vec3 luz=(la+lc)*bp+vec3(.0085,.0125,.015)*(.7+.3*n.y)*(uCeu.x>1.5?0.:1.); luz*=cav;
#else
 float sa=mix(uLig.z,uLig.w,smoothstep(23.5,28.5,vP.x)),sc=mix(uCeu.x,uCeu.y,smoothstep(23.5,28.5,vP.x));
#ifdef PROPRIA
 sa=uSL.x; sc=uSL.y;
#endif
 vec3 luz=uAmb*(.45+.55*n.y)*(.5+.5*smoothstep(0.,1.2,vP.y)); ro=mix(ro,.2,uMolha); alb*=mix(1.,.42,uMolha); 
#endif
 vec3 v=normalize(cameraPosition-vP); vec3 f0=mix(vec3(.04),alb,me); vec3 dif=alb*(1.-me*.92); float nv=max(dot(n,v),0.);
 vec3 r=reflect(-v,n); vec3 a=(uBx-vP)/r,b=(uBm-vP)/r; vec3 mx=max(a,b); float ds=min(min(mx.x,mx.y),mx.z); vec3 rd=normalize(vP+r*max(ds,0.)-uBp); vec2 e=eq(rd); float lod=ro*6.2;
 vec3 F=f0+(max(vec3(1.-ro),f0)-f0)*pow(1.-nv,5.); float lu=dot(luz,vec3(.33)); float oc=clamp(lu*7.+.12,0.,1.);
 vec3 en=dec(textureLod(uEa,e,lod).rgb,6.)*sa+dec(textureLod(uEc,e,lod).rgb,8.)*sc;
#ifdef REFLEXO
 if(uPiso>.5&&N.y>.9){ vec2 s=gl_FragCoord.xy/uTela; vec3 rf=textureLod(uRef,vec2(s.x,s.y)+n.xz*vec2(.05,-.05),ro*4.2).rgb; en=mix(en,rf,smoothstep(.75,.3,ro)); }
#endif
 if(uPiso>.5){ float le=dot(en,vec3(.33)); en=mix(vec3(le)*vec3(1.05,1.,.9),en,.45)/(1.+le*.35); } float fo=1.-ro*.55; vec3 c=dif*luz+en*F*fo*oc*1.6;
 c+=lanterna(vP,n,v,dif,ro,f0)+ponto(vP,n,dif);
#ifdef MONSTRO
 c+=dif*vA*.0;
 #ifdef BRASA
 c+=uBrasa*(.10+1.6*pow(tc.r,1.6))*exp(-vU.y*1.15);
 #endif
#endif
#ifdef FIO
 { float s=vU.y/uRep,on=smoothstep(0.,.012,uK-s),fr=exp(-max(uK-s,0.)*14.)*step(uK,1.3); float t=.72+.28*sin(uT*7.+s*90.)*sin(uT*3.1-s*41.); c+=vec3(.10,.48,1.)*pow(fe.g,1.3)*on*(3.2*t+9.*fr)+vec3(.55,.75,1.)*smoothstep(.72,1.,fe.g)*on*(.7*t+3.*fr); }
#endif
 gl_FragColor=vec4(neblina(c,vP),1.); }`;
const cache={},tl=new THREE.TextureLoader();
export const Q={tex:1024,aniso:4};
export function textura(url,{cor=true,rep=true,mip=true,tam=0}={}){ const k=url+tam; return cache[k]??=(async()=>{ let im; const r=await fetch(url); if(!r.ok) throw Error('nao achei '+url); const bl=await r.blob(); im=await createImageBitmap(bl,{premultiplyAlpha:'none',colorSpaceConversion:'none'}); const lim=tam||4096; if(im.width>lim){ const n=await createImageBitmap(im,{resizeWidth:lim,resizeHeight:Math.round(im.height*lim/im.width),resizeQuality:'high',premultiplyAlpha:'none'}); im.close(); im=n; }
  const t=new THREE.Texture(im); t.flipY=false; t.colorSpace=cor?THREE.SRGBColorSpace:THREE.NoColorSpace; if(rep) t.wrapS=t.wrapT=THREE.RepeatWrapping; t.generateMipmaps=mip; t.minFilter=mip?THREE.LinearMipmapLinearFilter:THREE.LinearFilter; t.anisotropy=Q.aniso; t.needsUpdate=true; return t; })(); }
const METAL={ferrugem:.3,chapazul:.3,portaverde:.2,canogel:.30,canogel30:.35,chapateto:.22,chapaverde:.12,moldura:.30,latao:.58,ferro:.6,xadrez:.65,zinco:.55,aco:.25},RUG={melado:.4,ferrugem:.95,chapazul:.85,portaverde:.85,asfalto:.95,cabo:.85,couromala:.8,couromala30:.62,esmcofre:.8,esmcofre30:.55,canogel:.75,canogel30:.6,hexa:.62,chapateto:.9,chapaverde:.8,concretoform:1,azulejolongo:.72,paine_a:.8,paine_b:.7,paine_c:.8,paine_d:.8,globo:.75,nogueira:.62,couroverde:.72,courovinho:.72,lencol:1,nobre:.72,parquete:.66,couro:.72,moldura:.8,chiclete:.62,ladrilho:.66,zinco:.8,aco:.85,latao:.72,azulejo:.8,azulvinho:.8,terrazzo:.62,terracreme:.62,terrazzoalto:.62,marmore:.7,tampo:.55,granito:.6,vermelho:.8,turquesa:.85,vinho:.8,xadrez:.85};
// fundo do relevo em metros; 0 = liso
const FUNDO={melado:0,casca:0,gramado:0,vidraca:0,chapazul:0,portaverde:0,ferrugem:0,asfalto:0,globo:0,couromala:0,couromala30:0,esmcofre:0,esmcofre30:0,canogel:0,canogel30:0,cabo:0,hexa:.003,chapateto:.008,chapaverde:0,concretoform:.010,azulejolongo:.006,paine_a:.010,paine_b:.008,paine_c:.012,paine_d:.010,nogueira:0,couroverde:0,courovinho:0,lencol:0,reboco:.020,tijolo:.022,azulejo:.008,azulvinho:.008,azulcreme:.008,azulverde:.008,concreto:.011,madeira:.008,terrazzoalto:0,terrazzo:0,terracreme:0,ladrilho:.004,tampo:0,marmore:0,marfim:0,latao:0,folha:0,folhaseca:0,borracha:0,granito:0,terra:.03,calcada:.014,cacau:.03,juta:.006,tapete:.005,papelao:.004,zinco:0,aco:0,palha:0,cordao:0,tabua:.007,trapo:0,wafer:.012,camadas:.006,petroleo:0,parquete:0,nobre:0,couro:0,moldura:0,papelparede:.003,rocha:.03};
export const mats=[];
const comum=['uT','uSuj','uLig','uCeu','uLp','uLd','uLc','uLi','uSm','uSmM','uSr','uPp','uPc','uFog','uFd','uRef','uTela','uMolh','uDet','uRas','uRaO','uRaT'];
export function uber(o){ const s=SALAS[o.sala||'B'],un={uC:{value:o.c},uN:{value:o.n},uLa:{value:o.la},uLc2:{value:o.lc},uEa:{value:o.ea},uEc:{value:o.ec},uMet:{value:o.met||0},uRo:{value:o.ro||1},uNf:{value:o.nf??1},uPiso:{value:o.piso?1:0},uBm:{value:s.min},uBx:{value:s.max},uBp:{value:s.pos},uTin:{value:new THREE.Color(1,1,1)}}; const po='HI'.includes(o.sala)&&!o.def?.MONSTRO; if(po) un.uPo={value:(o.sala==='H'?.68:.5)*(o.nome?.startsWith('art_')?.35:1)}; if(o.h){ un.uH={value:o.h}; un.uFu={value:o.fu}; } for(const k of comum) un[k]=U[k]; const pr='DEFGHIJKL'.includes(o.sala); if(pr) un.uSL=U['uS'+o.sala]; Object.assign(un,o.un||{}); const m=new THREE.ShaderMaterial({uniforms:un,vertexShader:VERT,fragmentShader:FRAG,defines:{...(o.def||{}),...(pr?{PROPRIA:'1'}:{}),...(po?{POEIRA:'1'}:{}),...(Q.perto===false?{}:{PERTO:'1'}),...(o.sala==='F'&&!o.def?.MONSTRO?{RASTRO:'1'}:{})}}); m.name=o.nome||''; mats.push(m); return m; }
const FR_LAMP=`precision highp float; varying vec3 vP; varying vec3 vN; varying vec2 vU; varying vec2 vL; varying float vA; uniform vec4 uLig; uniform vec2 uCeu,uSL; uniform float uVid; ${LUZ}
void main(){ float sa=vP.x<18.15?mix(uLig.x,uLig.y,smoothstep(7.,13.,vP.x)):(vP.x<26.05?uLig.z:uLig.w);
#ifdef PROPRIA
 sa=uSL.x;
#endif
 vec3 v=normalize(cameraPosition-vP); float f=abs(dot(normalize(vN),v)); vec3 c;
 if(uVid>.5){ float s=textureLod(uSuj,vP.xy*.3,1.).r; float g=textureLod(uSuj,vP.xy*.9+.4,0.).g; c=vec3(.055,.12,.15)*uCeu.y*(.35+1.1*s)*(.6+.6*g)*smoothstep(2.6,6.8,vP.y+s); } else c=mix(vec3(.011,.011,.010),vec3(6.5,3.6,1.35)*(.35+.9*f*f),clamp(sa,0.,1.4));
 c+=lanterna(vP,normalize(vN),v,vec3(.06),.15,vec3(.05)); gl_FragColor=vec4(neblina(c,vP),1.);} `;
function lampada(vid,nome){ const un={uVid:{value:vid?1:0}},pr='DEFGHIJKL'.includes(nome); for(const k of comum) un[k]=U[k]; if(pr) un.uSL=U['uS'+nome]; const m=new THREE.ShaderMaterial({uniforms:un,vertexShader:VERT,fragmentShader:FR_LAMP,defines:pr?{PROPRIA:'1'}:{}}); mats.push(m); return m; }
export async function sala(gltf,nome,opv={}){ const P='assets/',L=n=>textura(P+'luz/'+n+'.jpg',{cor:false,rep:false,mip:false,tam:Q.luz||2048}); const E=n=>textura(P+'luz/'+n+'.jpg',{cor:false,rep:false}).then(t=>{t.wrapS=THREE.RepeatWrapping;return t;});
  const [la,lc,ea,ec]=await Promise.all([L(nome+'_lamp'),L(nome+'_ceu'),E('env_'+nome+'_lamp'),E('env_'+nome+'_ceu')]); la.anisotropy=lc.anisotropy=2; const liso=await textura(P+'tex/liso.png',{cor:false}); const feito={}; const ps=[];
  gltf.scene.traverse(o=>{ if(!o.isMesh) return; const n=o.material.name.replace(/\.\d+$/,''); o.matrixAutoUpdate=true; ps.push((async()=>{ if(!feito[n]) feito[n]=(async()=>{ if(n==='lampada'||n==='vidro') return n==='vidro'&&opv.vidro?opv.vidro:lampada(n==='vidro',nome); const art=n.startsWith('art_'); const fu=art?0:FUNDO[n]??.004; const [c,nn,h]=await Promise.all([textura(P+(art?'art/'+n.slice(4):'tex/'+n+'_c')+'.jpg',{tam:n==='globo'?2048:Q.tex}),art?liso:textura(P+'tex/'+n+'_n.jpg',{cor:false,tam:Q.tex}),fu?textura(P+'tex/'+n+'_h.jpg',{cor:false}):null]); return uber({sala:nome,c,n:nn,h,fu,la,lc,ea,ec,met:METAL[n],ro:RUG[n],piso:n==='terrazzo'||n==='terracreme'||n==='ladrilho',nome:n}); })(); o.material=await feito[n]; })()); });
  await Promise.all(ps); return {la,lc,ea,ec,liso}; }
// ---------------------------------------------------------------- renderizador + pos
const TV=`varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }`;
const passe=(f,un)=>new THREE.ShaderMaterial({vertexShader:TV,fragmentShader:'precision highp float; varying vec2 u; '+f,uniforms:un,depthTest:false,depthWrite:false});
// corpo que muda de forma (po, derretendo) precisa da mesma conta na sombra; o que ainda nao existe nao faz sombra
const SB=new WeakMap(),sombraDe=m=>{ let s=SB.get(m); if(!s){ s=new THREE.ShaderMaterial({uniforms:m.uniforms,vertexShader:VERT,fragmentShader:'varying float vA; varying vec3 vP; void main(){ if(vA>.4&&vP.y>.3) discard; gl_FragColor=vec4(0.); }',defines:m.defines,side:THREE.DoubleSide,colorWrite:false}); s.allowOverride=false; SB.set(m,s); } return s; };
export class Motor{
  constructor(cv){ this.r=new THREE.WebGLRenderer({canvas:cv,antialias:false,alpha:false,powerPreference:'high-performance',stencil:false,depth:false}); this.r.outputColorSpace=THREE.LinearSRGBColorSpace; this.r.toneMapping=THREE.NoToneMapping; this.r.autoClear=false; this.r.info.autoReset=false; this.r.shadowMap.type=THREE.PCFSoftShadowMap; const gl=this.gl=this.r.getContext(); this.hf=!!gl.getExtension('EXT_color_buffer_float')||!!gl.getExtension('EXT_color_buffer_half_float');
    this.cam=new THREE.PerspectiveCamera(62,16/9,.05,120); this.cena=new THREE.Scene(); this.maoCena=new THREE.Scene(); this.maoCam=new THREE.PerspectiveCamera(44,1,.02,6); this.maoMundo=new THREE.PerspectiveCamera; this.maoMundo.layers.set(1); this.tri=new THREE.Mesh(new THREE.PlaneGeometry(2,2)); this.tri.frustumCulled=false; this.ps=new THREE.Scene(); this.ps.add(this.tri); this.pc=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
    this.sc=new THREE.PerspectiveCamera(72,1,.12,26); this.dm=new THREE.MeshBasicMaterial({colorWrite:false}); this.pos={exp:1,preto:0,dano:0,abb:0,tom:1,sat:1,branco:0,brilho:1}; this.cfg={esc:1,aa:'msaa2',sombra:1,reflexo:0,bloom:1,grao:1,vinheta:1,abb:1,sharp:0};
    const t=v=>({value:v}); this.mB=passe(`uniform sampler2D a; uniform vec2 p; uniform float lim; void main(){ vec3 c=(texture2D(a,u+p*vec2(-1.,-1.)).rgb+texture2D(a,u+p*vec2(1.,-1.)).rgb+texture2D(a,u+p*vec2(-1.,1.)).rgb+texture2D(a,u+p).rgb)*.25; if(lim>0.){ c=min(c,vec3(12.)); float l=max(c.r,max(c.g,c.b)); c*=max(l-lim,0.)/max(l,1e-4); } gl_FragColor=vec4(c,1.); }`,{a:t(null),p:t(new V2),lim:t(0)});
    this.mE=passe(`uniform sampler2D a,b; uniform float dt; void main(){ float s=0.,w=0.; for(int y=0;y<7;y++) for(int x=0;x<9;x++){ vec2 q=(vec2(float(x),float(y))+.5)/vec2(9.,7.); float k=1.3-length(q-.5); s+=k*log(.004+dot(texture2D(a,q).rgb,vec3(.3,.59,.11))); w+=k; } float e=clamp(pow(.030/exp(s/w),.22),.80,1.32),o=texture2D(b,vec2(.5)).r; if(o<.1) o=e; gl_FragColor=vec4(mix(o,e,1.-exp(-dt*(e<o?2.6:.9))),0.,0.,1.); }`,{a:t(null),b:t(null),dt:t(.016)});
    this.mR=passe(`uniform sampler2D a; uniform float px; void main(){ vec3 c=vec3(0.); float w=0.; for(int i=-10;i<=10;i++){ float f=float(i),k=exp(-abs(f)*.20); vec3 q=texture2D(a,u+vec2(f*px*2.6,0.)).rgb; c+=max(q-1.1,0.)*k; w+=k; } gl_FragColor=vec4(min(c/w,vec3(2.))*vec3(.45,.75,1.),1.); }`,{a:t(null),px:t(0)});
    this.calor=[]; this.E=[0,1].map(()=>this.alvo(1,1,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter})); this.ei=0;
    this.mU=passe(`uniform sampler2D a,b; uniform vec2 p; void main(){ vec3 c=texture2D(a,u).rgb*4.; c+=(texture2D(a,u+vec2(p.x,0.)).rgb+texture2D(a,u-vec2(p.x,0.)).rgb+texture2D(a,u+vec2(0.,p.y)).rgb+texture2D(a,u-vec2(0.,p.y)).rgb)*2.; c+=texture2D(a,u+p).rgb+texture2D(a,u-p).rgb+texture2D(a,u+vec2(p.x,-p.y)).rgb+texture2D(a,u+vec2(-p.x,p.y)).rgb; gl_FragColor=vec4(texture2D(b,u).rgb+c/16.*.85,1.); }`,{a:t(null),b:t(null),p:t(new V2)});
    this.mF=passe(`uniform sampler2D a,b; uniform float velho,exp_,preto,dano,abb,tom,sat,branco,t,grao,vin,blo,brilho; uniform vec2 px; uniform sampler2D ae,ri; uniform float adapta,risco; uniform vec4 calor[2];
      // curva AgX (aprox. de Benjamin Wrensch, MIT): luz forte perde cor aos poucos em vez de estourar. Ja com o contraste do jogo
      vec3 agx(vec3 v){ v=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104)*v; v=clamp((log2(max(v,1e-7))+12.47393)/16.5,0.,1.); vec3 x2=v*v,x4=x2*x2; v=15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232; v=pow(max(v,0.),vec3(1.22)); float l=dot(v,vec3(.2126,.7152,.0722)); v=l+1.3*(v-l); v=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116)*v; return pow(max(v,0.),vec3(2.2)); }
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      void main(){ vec2 d=u-.5; float r2=dot(d,d); vec3 c; vec2 uq=u; for(int i=0;i<2;i++) if(calor[i].w>0.){ vec2 q=(u-calor[i].xy)*vec2(px.y/px.x,1.)/calor[i].z; q.y=q.y>0.?q.y*.45:q.y*1.6; float k=calor[i].w*exp(-dot(q,q)*2.2); uq+=px*k*vec2(sin(u.y*95.-t*7.+sin(u.x*40.+t*3.)),.6*sin(u.x*70.+u.y*60.-t*9.)); }
        if(abb>0.){ vec2 o=d*r2*abb; c=vec3(texture2D(a,uq+o).r,texture2D(a,uq).g,texture2D(a,uq-o).b); } else c=texture2D(a,uq).rgb; c+=texture2D(b,uq).rgb*blo; if(risco>0.) c+=texture2D(ri,u).rgb*risco; if(adapta>0.) c*=mix(1.,texture2D(ae,vec2(.5)).r,adapta);
        c*=exp_; vec3 k=mix(clamp(c,0.,1.),agx(c*1.38),tom); float l=dot(k,vec3(.3,.59,.11)); k=mix(vec3(l),k,sat); k=pow(max(k,0.),vec3(.4545)); 
        if(velho>0.){ float y=dot(k,vec3(.3,.59,.11)); k=mix(k,mix(vec3(y),vec3(y)*vec3(1.16,.98,.70)+vec3(.05,.025,.0),.62),velho); } if(tom>.5){ k=k*vec3(1.02,1.,.97)+vec3(.004,.009,.011)*(1.-l); }
        k*=1.-vin*smoothstep(.12,.62,r2)*.85; k=mix(k,vec3(.32,.02,.015)*(.4+l),dano*smoothstep(.05,.45,r2)); k=pow(k,vec3(1./brilho)); k=mix(k,vec3(1.),branco); k*=1.-preto;
        k+=(h(gl_FragCoord.xy+fract(t)*517.)-.5)*(grao*(.055-.03*l)+.004); gl_FragColor=vec4(k,1.); }`,{a:t(null),b:t(null),velho:t(0),exp_:t(1),preto:t(0),dano:t(0),abb:t(0),tom:t(1),sat:t(1),branco:t(0),t:t(0),grao:t(1),vin:t(1),blo:t(.5),brilho:t(1),px:t(new V2),ae:t(null),ri:t(null),adapta:t(0),risco:t(0),calor:t([new V4,new V4])});
    this.mX=passe(`uniform sampler2D a; uniform vec2 px; uniform float fx,sh; float L(vec3 c){return dot(c,vec3(.299,.587,.114));} void main(){ vec3 m=texture2D(a,u).rgb; vec3 o=m; if(fx>.5){ float nw=L(texture2D(a,u+px*vec2(-1.,-1.)).rgb),ne=L(texture2D(a,u+px*vec2(1.,-1.)).rgb),sw=L(texture2D(a,u+px*vec2(-1.,1.)).rgb),se=L(texture2D(a,u+px).rgb),mm=L(m); float mi=min(mm,min(min(nw,ne),min(sw,se))),ma=max(mm,max(max(nw,ne),max(sw,se))); if(ma-mi>max(.03,ma*.1)){ vec2 d=vec2(-((nw+ne)-(sw+se)),(nw+sw)-(ne+se)); float rd=max((nw+ne+sw+se)*.03125,.0078); float ri=1./(min(abs(d.x),abs(d.y))+rd); d=clamp(d*ri,-8.,8.)*px; vec3 A=.5*(texture2D(a,u+d*(1./3.-.5)).rgb+texture2D(a,u+d*(2./3.-.5)).rgb); vec3 B=A*.5+.25*(texture2D(a,u-d*.5).rgb+texture2D(a,u+d*.5).rgb); float lb=L(B); o=(lb<mi||lb>ma)?A:B; } }
      if(sh>0.){ vec3 b=(texture2D(a,u+vec2(px.x,0.)).rgb+texture2D(a,u-vec2(px.x,0.)).rgb+texture2D(a,u+vec2(0.,px.y)).rgb+texture2D(a,u-vec2(0.,px.y)).rgb)*.25; o+=(o-b)*sh; } gl_FragColor=vec4(o,1.); }`,{a:t(null),px:t(new V2),fx:t(1),sh:t(0)});
    this.preparaRefl(); this.din=1; this.monta(); }
  preparaRefl(){ this.rc=new THREE.PerspectiveCamera; this.cortes=[new THREE.Plane(new V3(0,1,0),.01)]; }
  alvo(w,h,o={}){ return new THREE.WebGLRenderTarget(Math.max(2,w|0),Math.max(2,h|0),{type:this.hf?THREE.HalfFloatType:THREE.UnsignedByteType,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,depthBuffer:false,stencilBuffer:false,...o}); }
  monta(){ for(const k of ['A','L','S','R','Ri']) if(this[k]) this[k].dispose(); (this.D||[]).forEach(x=>x.dispose()); (this.Up||[]).forEach(x=>x.dispose()); const cv=this.r.domElement,c=this.cfg; const dpr=Math.min(window.devicePixelRatio||1,c.dprMax||2); const cw=innerWidth*dpr,ch=innerHeight*dpr; this.r.setPixelRatio(1); this.r.setSize(Math.round(cw),Math.round(ch),false); cv.style.width=innerWidth+'px'; cv.style.height=innerHeight+'px';
    const e=c.esc*this.din; const w=this.w=Math.round(cw*e),h=this.h=Math.round(ch*e); const am={msaa2:2,msaa4:4,msaa8:8}[c.aa]||0; const mx=this.gl.getParameter(this.gl.MAX_SAMPLES)||0; this.A=this.alvo(w,h,{depthBuffer:true,samples:Math.min(am,mx)}); this.L=new THREE.WebGLRenderTarget(w,h,{depthBuffer:false}); this.D=[];this.Up=[]; let a=w/2,b=h/2; for(let i=0;i<(c.bloom?5:0);i++){ this.D.push(this.alvo(a,b)); if(i<4) this.Up.push(this.alvo(a,b)); a/=2;b/=2; }
    this.Ri=this.D[2]?this.alvo(this.D[2].width,this.D[2].height):null;
    const st=c.sombra>1?1024:512; if(c.sombra){ this.S=new THREE.WebGLRenderTarget(st,st,{depthTexture:new THREE.DepthTexture(st,st,THREE.UnsignedIntType)}); this.S.depthTexture.minFilter=this.S.depthTexture.magFilter=THREE.NearestFilter; U.uSm.value=this.S.depthTexture; U.uSr.value=1/st; } else {this.S=null;}
    if(c.reflexo){ this.R=this.alvo(w*(c.reflexo>1?.75:.5),h*(c.reflexo>1?.75:.5),{depthBuffer:true,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter}); U.uRef.value=this.R.texture; } else this.R=null;
    for(const m of mats){ if(m.fragmentShader===undefined) continue; const d=m.defines||(m.defines={}); const s=c.sombra?String(c.sombra):undefined,r=(c.reflexo&&m.uniforms.uPiso?.value)?'1':undefined,pq=c.relevo&&m.uniforms.uH?String([0,8,18][c.relevo]):undefined; if(d.PASSOS!==pq){ if(pq){ d.PASSOS=pq;d.RELEVO='1'; } else { delete d.PASSOS;delete d.RELEVO; } m.needsUpdate=true; } if(d.SOMBRA!==s||d.REFLEXO!==r){ if(s) d.SOMBRA=s; else delete d.SOMBRA; if(r) d.REFLEXO=r; else delete d.REFLEXO; m.needsUpdate=true; } }
    U.uTela.value.set(w,h); this.cam.aspect=w/h; this.cam.updateProjectionMatrix(); this.maoCam.aspect=w/h; this.maoCam.updateProjectionMatrix(); }
  q(m,alvo){ this.tri.material=m; this.r.setRenderTarget(alvo); this.r.render(this.ps,this.pc); }
  desenha(t){ const r=this.r,c=this.cfg,p=this.pos; this.rastro?.grava(r); r.info.reset(); this.cam.updateMatrixWorld();
    if(this.S&&U.uLi.value>0&&!this.semSombra){ const s=this.sc; s.position.copy(U.uLp.value); s.up.set(0,1,0); s.lookAt(U.uLp.value.clone().add(U.uLd.value)); s.updateMatrixWorld(); U.uSmM.value.multiplyMatrices(s.projectionMatrix,s.matrixWorldInverse); r.setRenderTarget(this.S); r.clear(true,true,false); const vis=[]; const tr=[]; this.cena.traverse(o=>{ if(o.userData.semSombra&&o.visible){ o.visible=false; vis.push(o); } else if(o.isMesh&&o.material.defines?.MONSTRO){ tr.push(o,o.material); o.material=sombraDe(o.material); } }); this.cena.overrideMaterial=this.dm; const au=r.shadowMap.enabled; r.shadowMap.enabled=false; r.render(this.cena,s); r.shadowMap.enabled=au; this.cena.overrideMaterial=null; for(const o of vis) o.visible=true; for(let i=0;i<tr.length;i+=2) tr[i].material=tr[i+1]; }
    if(this.R&&!this.semReflexo&&this.cam.position.y>.02){ const k=this.rc,a=this.cam; k.copy(a,false); k.matrixAutoUpdate=false; const m=new THREE.Matrix4().makeScale(1,-1,1); k.matrixWorld.multiplyMatrices(m,a.matrixWorld); k.matrixWorldInverse.copy(k.matrixWorld).invert(); 
      // espelha: usa projecao com X invertido para manter a orientacao das faces e reamostra com u invertido
      const pm=a.projectionMatrix.clone(); const pl=new THREE.Plane(new V3(0,1,0),-.015).applyMatrix4(k.matrixWorldInverse); const cp=new V4(pl.normal.x,pl.normal.y,pl.normal.z,pl.constant),e=pm.elements; const qv=new V4((Math.sign(cp.x)+e[8])/e[0],(Math.sign(cp.y)+e[9])/e[5],-1,(1+e[10])/e[14]); cp.multiplyScalar(2/cp.dot(qv)); e[2]=cp.x;e[6]=cp.y;e[10]=cp.z+1;e[14]=cp.w; k.projectionMatrix.copy(pm); k.projectionMatrixInverse.copy(pm).invert(); k.matrixWorldAutoUpdate=false;
      const vis=[]; this.cena.traverse(o=>{ if((o.userData.semReflexo||o.userData.piso)&&o.visible){ o.visible=false; vis.push(o); } }); const li=U.uLi.value; const old=U.uRef.value; U.uRef.value=null; this.inverte(true); r.setRenderTarget(this.R); r.setClearColor(0,1); r.clear(); r.render(this.cena,k); this.inverte(false); U.uRef.value=old; for(const o of vis) o.visible=true; }
    r.setRenderTarget(this.A); r.setClearColor(this.fundo||0,1); r.clear(true,true,false); r.render(this.cena,this.cam); if(this.maoCena.children.length&&!this.semMao){ const w=this.maoMundo; w.projectionMatrix.copy(this.cam.projectionMatrix); w.projectionMatrixInverse.copy(this.cam.projectionMatrixInverse); r.render(this.maoCena,w); r.clearDepth(); r.render(this.maoCena,this.maoCam); }
    let bl=null; if(this.D.length){ let s=this.A; this.D.forEach((d,i)=>{ const u=this.mB.uniforms; u.a.value=s.texture; u.p.value.set(.5/s.width,.5/s.height); u.lim.value=i===0?.55:0; this.q(this.mB,d); s=d; }); for(let i=3;i>=0;i--){ const u=this.mU.uniforms; u.a.value=s.texture; u.b.value=this.D[i].texture; u.p.value.set(1/s.width,1/s.height); this.q(this.mU,this.Up[i]); s=this.Up[i]; } bl=s.texture; }
    const f=this.mF.uniforms; f.px.value.set(1/this.w,1/this.h);
    { const dt=Math.min(.1,Math.max(0,t-(this.tA??t))); this.tA=t; const a=this.E[this.ei],b=this.E[this.ei^=1],e=this.mE.uniforms; e.a.value=this.A.texture; e.b.value=a.texture; e.dt.value=dt; this.q(this.mE,b); f.ae.value=b.texture; f.adapta.value=p.adapta??1; if(this.Ri&&bl){ const u=this.mR.uniforms; u.a.value=this.D[1].texture; u.px.value=1/this.D[1].width; this.q(this.mR,this.Ri); f.ri.value=this.Ri.texture; f.risco.value=.55*(p.risco??1); } else f.risco.value=0;
     const C=f.calor.value; for(let i=0;i<2;i++){ const q=this.calor[i],o=C[i]; o.w=0; if(!q||!(q.f>0)) continue; const v=new V3(...q.p).applyMatrix4(this.cam.matrixWorldInverse),z=-v.z; if(z<.3||z>12) continue; v.applyMatrix4(this.cam.projectionMatrix); o.set(v.x*.5+.5,v.y*.5+.5,Math.min(.6,q.r/z*.8),q.f*Math.min(3.2,4/z)*this.h/540); } }
    f.a.value=this.A.texture; f.b.value=bl; f.blo.value=bl?.16*(p.bloom??1):0; f.exp_.value=p.exp; f.velho.value=p.velho||0; f.preto.value=p.preto; f.dano.value=p.dano; f.abb.value=c.abb?(.002+p.abb*.3):0; f.tom.value=p.tom; f.sat.value=p.sat; f.branco.value=p.branco; f.t.value=t; f.grao.value=c.grao*(p.grao??1); f.vin.value=c.vinheta*(p.vin??1); f.brilho.value=p.brilho;
    const fx=c.aa==='fxaa',sh=c.sharp||(c.esc*this.din<.9?.18:0); this.q(this.mF,this.L); const x=this.mX.uniforms; x.a.value=this.L.texture; x.px.value.set(1/this.w,1/this.h); x.fx.value=fx?1:0; x.sh.value=sh; this.q(this.mX,null); }
  inverte(on){ // reflexo inverte a ordem dos vertices: troca o lado desenhado
    this.cena.traverse(o=>{ if(o.isMesh){ const m=o.material; if(Array.isArray(m)) return; if(on){ if(m.side===THREE.FrontSide){ m.side=THREE.BackSide; m.userData.inv=1; } } else if(m.userData.inv){ m.side=THREE.FrontSide; m.userData.inv=0; } } }); }
}

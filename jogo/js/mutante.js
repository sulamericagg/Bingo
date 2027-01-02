// A metade que virou chocolate e gosma: presa nos mesmos ossos do Victor, cresce em tempo real de dentro da roupa, pulsa, e os fios pendem sempre para baixo.
import * as THREE from 'three'; import {U,Q,LUZ,textura,mats} from './motor.js'; import {amb} from './efeitos.js'; import {RUGA_V,RUGA_F} from './rugas.js';
const VT=`varying vec3 vP,vN; varying vec2 vU; varying float vA;
#ifdef RUGAS
${RUGA_V}
#endif
#if TIPO==1
attribute vec4 color;
#endif
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
void main(){ vec3 objectNormal=normal;
#include <morphnormal_vertex>
#include <skinbase_vertex>
#include <skinnormal_vertex>
 vec3 transformed=position;
#include <morphtarget_vertex>
#ifdef RUGAS
 vRg=transformed;
#endif
#include <skinning_vertex>
 vec4 w=modelMatrix*vec4(transformed,1.); vP=w.xyz; vN=mat3(modelMatrix)*objectNormal; vU=uv;
#if TIPO==1
 vA=color.a;
#else
 vA=1.;
#endif
 gl_Position=projectionMatrix*viewMatrix*w; }`;
// TIPO 0 carne de chocolate, 1 gosma, 2 vidro com liquido, 3 latao
const FT=`precision highp float; varying vec3 vP,vN; varying vec2 vU; varying float vA; uniform sampler2D uC,uN,uR,uE,uEa,uEc; uniform vec3 uAm; uniform vec2 uSL; uniform float uPul; ${LUZ}
#ifdef RUGAS
${RUGA_F}
#endif
vec2 eq(vec3 d){ return vec2(atan(d.x,-d.z)*.15915494+.5,acos(clamp(d.y,-1.,1.))*.31830989); }
vec3 amb_(vec3 r,float ro){ vec2 e=eq(r); return pow(textureLod(uEa,e,ro*6.2).rgb,vec3(2.2))*6.*uSL.x+pow(textureLod(uEc,e,ro*6.2).rgb,vec3(2.2))*8.*uSL.y; }
void main(){
#ifdef PROF
 if(vA<.3) discard; gl_FragColor=vec4(0.); return;
#else
 vec3 N=normalize(vN),v=normalize(cameraPosition-vP); if(!gl_FrontFacing) N=-N; vec3 n=N;
 #if TIPO==2
 vec3 alb=vec3(.27,.44,.015); float ro=.07;
 #else
 vec3 dp1=dFdx(vP),dp2=dFdy(vP); vec2 d1=dFdx(vU),d2=dFdy(vU); vec3 p2=cross(dp2,N),p1=cross(N,dp1),T=p2*d1.x+p1*d2.x,B=p2*d1.y+p1*d2.y; float im=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-12)); vec2 nx=texture2D(uN,vU).xy*2.-1.; n=normalize(N+T*im*nx.x-B*im*nx.y);
 vec3 alb=texture2D(uC,vU).rgb;
  #if TIPO==1
 alb=pow(alb,vec3(1.25))*vec3(.40,.72,.42);
  #else
 alb*=vec3(.66,.58,.54);
   #ifdef RUGAS
 { float sr; n=enruga(vP,n,sr); alb*=sr; }
   #endif
  #endif
 float ro=clamp(texture2D(uR,vU).g,.08,1.);
 #endif
 vec3 f0=vec3(.045);
 #if TIPO==3
 f0=alb; alb*=.05;
 #endif
 float nv=max(dot(n,v),0.); vec3 am=uAm*(.45+.55*n.y)*(.5+.5*smoothstep(0.,1.2,vP.y)),r=reflect(-v,n); float oc=clamp(dot(am,vec3(.33))*7.+.15,0.,1.); vec3 F=f0+(max(vec3(1.-ro),f0)-f0)*pow(1.-nv,5.);
 vec3 dif=alb*am+ponto(vP,n,alb)+lanterna(vP,n,v,alb,1.,vec3(0.)),esp=lanterna(vP,n,v,vec3(0.),ro,f0)+amb_(r,ro)*F*oc+length(ponto(vP,normalize(r+n*.2),vec3(.5)))*F*.7;
 #if TIPO==0
 float em=dot(texture2D(uE,vU).rgb,vec3(.333)),on=.55+.45*sin(uT*2.1-vP.y*5.+vP.x*3.); vec3 c=dif+esp+vec3(.60,.72,.035)*em*(.10+.20*on+.9*uPul);
 gl_FragColor=vec4(neblina(c,vP),1.);
 #elif TIPO==3
 gl_FragColor=vec4(neblina(dif+esp,vP),1.);
 #else
 // a luz atravessa: por tras dela acende por dentro, na beirada fica mais grossa
 float fr=pow(1.-max(dot(N,v),0.),2.); vec3 tr=lanterna(vP,-N,v,alb,1.,vec3(0.))+ponto(vP,-N,alb); dif=dif*mix(1.2,.75,fr)+tr*.55+alb*(uAm*.6+uPul*.35+.004);
  #if TIPO==2
 float bo=pow(.5+.5*sin(vP.y*130.-uT*1.7+sin(vP.x*90.+vP.z*70.)*2.),14.); dif=dif*mix(.45,1.5,fr)+alb*(.010+.10*uPul+.05*bo+.10*pow(fr,3.)); esp+=vec3(.5,.6,.4)*pow(fr,4.)*(uAm*3.+.01); float a=mix(.55,.95,fr);
  #else
 float a=mix(.74,.95,fr)*vA; esp*=smoothstep(0.,.35,vA);
  #endif
 float be=clamp(max(esp.r,esp.g)*.9,0.,1.),a2=a+(1.-a)*be; gl_FragColor=vec4(neblina((dif*a+esp)/max(a2,.001),vP),a2);
 #endif
#endif
}`;
const TP={mut_carne:0,mut_gosma:1,mut_vidro:2,mut_latao:3},qa=new THREE.Quaternion;
export class Mutante{
 constructor(){ this.k=0; this.p=0; this.pul={value:0}; this.ms=[]; this.fios=[]; }
 // os: ossos do corpo por nome
 async carrega(c,s,sala,os,pai,ru){ const lo=Q.tex<=512,f=await c.glb(lo?'victor_mutante_lod.glb':'victor_mutante.glb'),tam=Math.min(2048,Q.tex*2),T=(k,cor)=>textura('assets/modelos/victor_mutante_'+k+'.jpg',{cor,rep:false,tam}); const [C,N,R,E]=await Promise.all([T('c',true),T('n',false),T('r',false),T('e',false)]);
  const un={uC:{value:C},uN:{value:N},uR:{value:R},uE:{value:E},uEa:{value:s.ea},uEc:{value:s.ec},uAm:{value:amb},uSL:U['uS'+sala]||{value:new THREE.Vector2(1,1)},uPul:this.pul}; for(const k of ['uT','uSuj','uLp','uLd','uLc','uLi','uSm','uSmM','uSr','uPp','uPc','uFog','uFd']) un[k]=U[k];
  const faz=(t,prof)=>{ const m=new THREE.ShaderMaterial({uniforms:un,vertexShader:VT,fragmentShader:FT,defines:{TIPO:t,...(prof?{PROF:'1'}:{})},transparent:t===1||t===2,colorWrite:!prof,depthWrite:t!==2&&(t!==1||!!prof)}); mats.push(m); return m; },F={}; for(const k in TP) F[k]=faz(TP[k]); if(ru) ru.veste(F.mut_carne); const prof=faz(1,true);
  this.cena=f.scene; f.scene.traverse(o=>{ if(o.isMesh) this.ms.push(o); });
  const meus=[]; f.scene.traverse(o=>{ if(o.isBone) meus.push(o); }); for(const o of meus) if(o.name.startsWith('mut_')&&os[o.parent?.name]) os[o.parent.name].add(o); for(const o of meus) if(o.name.startsWith('mut_fio')){ o.userData.p0=o.position.clone(); this.fios.push(o); }
  for(const o of [...this.ms]){ o.skeleton=new THREE.Skeleton(o.skeleton.bones.map(b=>os[b.name]||b),o.skeleton.boneInverses); const n=o.material.name; o.material=F[n]; o.frustumCulled=false; o.userData.semReflexo=true; o.renderOrder=n==='mut_gosma'?2:n==='mut_vidro'?1:0; if(n==='mut_gosma'){ o.userData.semSombra=true; const d=new THREE.SkinnedMesh(o.geometry,prof); d.bind(o.skeleton,o.bindMatrix); d.frustumCulled=false; d.renderOrder=1.5; d.morphTargetInfluences=o.morphTargetInfluences; d.userData.semSombra=d.userData.semReflexo=true; o.parent.add(d); } if(n==='mut_vidro') o.userData.semSombra=true; }
  pai.add(f.scene); this.poe(0); return this; }
 poe(k,p=0){ this.k=k; this.p=p; this.cena.visible=k>.002; for(const m of this.ms){ m.morphTargetInfluences[0]=k; m.morphTargetInfluences[1]=p; } }
 passo(){ if(!this.cena.visible) return; for(const o of this.fios){ o.parent.updateWorldMatrix(true,false); o.parent.getWorldQuaternion(qa); o.quaternion.copy(qa.invert()); const e=o.userData.encolhido,a=o.userData.p0; if(e) o.position.set(a.x+e[0]*(1-this.k),a.y+e[1]*(1-this.k),a.z+e[2]*(1-this.k)); } }
}

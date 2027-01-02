// Pele, olho, cabelo, boca e gel de gente, com a mesma luz do resto do jogo. E o rosto: piscada, olhar, emocao e boca que acompanha a voz.
import * as THREE from 'three'; import {U,Q,LUZ,textura,mats} from './motor.js'; import {amb} from './efeitos.js'; import * as S from './som.js'; import {RUGA_V,ROSTO_F,rugasRosto,expressao} from './rugas.js';
const VT=`varying vec3 vP,vN; varying vec2 vU;
#ifdef EXPRESSA
${RUGA_V}
#endif
#ifdef DOBRA
attribute vec2 dob; uniform mat4 uM0,uM1;
#endif
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
void main(){ vec3 objectNormal=normal;
#include <morphnormal_vertex>
#include <skinbase_vertex>
#include <skinnormal_vertex>
 vec3 transformed=position;
#ifdef EXPRESSA
 vRg=position;
#endif
#include <morphtarget_vertex>
#include <skinning_vertex>
#ifdef DOBRA
 { mat4 m=uM0*dob.x+uM1*dob.y+mat4(1.)*(1.-dob.x-dob.y); transformed=(m*vec4(transformed,1.)).xyz; objectNormal=mat3(m)*objectNormal; }
#endif
 vec4 w=modelMatrix*vec4(transformed,1.); vP=w.xyz; vN=mat3(modelMatrix)*objectNormal; vU=uv; gl_Position=projectionMatrix*viewMatrix*w; }`;
const FT=`precision highp float; varying vec3 vP,vN; varying vec2 vU; uniform sampler2D uC,uN,uR,uEa,uEc; uniform vec3 uAm; uniform vec2 uSL; uniform float uMo,uBo,uGo,uCa; ${LUZ}
#ifdef EXPRESSA
${ROSTO_F}
#endif
vec2 eq(vec3 d){ return vec2(atan(d.x,-d.z)*.15915494+.5,acos(clamp(d.y,-1.,1.))*.31830989); }
vec3 amb_(vec3 r,float ro){ vec2 e=eq(r); return pow(textureLod(uEa,e,ro*6.2).rgb,vec3(2.2))*6.*uSL.x+pow(textureLod(uEc,e,ro*6.2).rgb,vec3(2.2))*8.*uSL.y; }
void main(){ vec3 N=normalize(vN),v=normalize(cameraPosition-vP),n=N; if(!gl_FrontFacing){ N=-N; n=N; }
#if TIPO==4
 vec3 r=reflect(-v,n); float f=.04+.96*pow(1.-max(dot(n,v),0.),5.); vec3 s=lanterna(vP,n,v,vec3(0.),.12,vec3(.05))+amb_(r,.1)*f; float a=clamp(.16+max(s.r,max(s.g,s.b))+f*.3,0.,.92); gl_FragColor=vec4(neblina(vec3(.12,.16,.035)*(uAm*3.+.02)+s,vP),a); return;
#else
 vec4 tc=texture2D(uC,vU);
 #if TIPO==1
 if(tc.a<.3) discard;
 #endif
 vec3 alb=tc.rgb*mix(vec3(1.),vec3(.66,.80,.42),uGo*(.35+.65*smoothstep(.3,.6,texture2D(uSuj,vU*2.3).r))); float ro=.45,f0=.035,br=0.;
 #if TIPO==0 && defined(ROSTO)
 { // rosto da capa: orbita preta e funda, boca preta, pele sem sangue
  vec2 q=vec2(abs(vU.x-.3975)-.083,vU.y-.690); q=mat2(.95,.30,-.30,.95)*q; float o=length(q/vec2(.060,.034)+.10*(texture2D(uSuj,vU*3.).rg-.5)); br=(1.-smoothstep(.55,1.15,o)); br=max(br,step(.79,vU.x)*step(.30,vU.y)*step(vU.y,.525)); br*=uCa; float l=dot(alb,vec3(.3,.55,.15)); alb=mix(alb,mix(vec3(l),alb,.5)*vec3(.92,.86,.94),uCa*.8); alb*=1.-.985*br; }
 #endif

 #if TIPO<2
 vec3 dp1=dFdx(vP),dp2=dFdy(vP); vec2 d1=dFdx(vU),d2=dFdy(vU); vec3 p2=cross(dp2,N),p1=cross(N,dp1),T=p2*d1.x+p1*d2.x,B=p2*d1.y+p1*d2.y; float im=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-12)); vec2 nx=texture2D(uN,vU).xy*2.-1.; n=normalize(N+T*im*nx.x-B*im*nx.y);
 #endif
 #ifdef EXPRESSA
 { float sr; n=expressa(vP,n,sr); alb*=mix(vec3(1.),vec3(sr*1.02,sr*.97,sr*.95),step(sr,.999)); }
 #endif
 #if TIPO==0
 ro=clamp(texture2D(uR,vU).g,.12,1.); ro=mix(ro,ro*.72,uMo); ro=mix(ro,.2,uGo*.8); f0=.03;
 #elif TIPO==1
 ro=.34; f0=.03;
 #elif TIPO==2
 ro=.5;
 #else
 ro=.3; alb*=uBo;
 #endif
 #if TIPO==3
 alb*=1.-uCa; f0*=1.-uCa; ro=mix(ro,1.,uCa);
 #endif
 vec3 am=uAm*(.45+.55*n.y)*(.5+.5*smoothstep(0.,1.2,vP.y)); vec3 r=reflect(-v,n); float nv=max(dot(n,v),0.),oc=clamp(dot(am,vec3(.33))*7.+.12,0.,1.); vec3 F=f0+(max(vec3(1.-ro),vec3(f0))-f0)*pow(1.-nv,5.);
 vec3 c=alb*am+ponto(vP,n,alb);
 #if TIPO==0
 // a luz entra na pele e sai avermelhada: o vermelho usa a normal amaciada, e a borda da sombra fica quente
 vec3 l=normalize(uLp-vP),nm=normalize(N+l*.38); c+=alb*am*vec3(.22,.05,.02)*(1.-nv); 
 c+=lanterna(vP,n,v,alb*vec3(.66,.88,.94),ro,vec3(f0))+lanterna(vP,nm,v,alb*vec3(.34,.12,.06),1.,vec3(0.));
 c+=amb_(r,ro)*F*oc*.9; c*=1.-.97*br;
 #elif TIPO==2
 c+=lanterna(vP,n,v,alb,.5,vec3(.02)); c+=lanterna(vP,N,v,vec3(0.),.13,vec3(.05)); c+=amb_(reflect(-v,N),.06)*(.03+.6*pow(1.-nv,5.))*1.2;
 c*=mix(.45,1.,smoothstep(.15,.75,nv)); // a palpebra faz sombra na borda do olho
 { float o=length(vU-.5); c=mix(c,vec3(.0012),uCa); c+=uCa*(vec3(3.2,.16,.06)*smoothstep(.022,.008,o)+vec3(.10,.003,.002)*exp(-o*o*420.))*(.85+.15*sin(uT*9.)*sin(uT*3.7)); }
 #else
 c+=lanterna(vP,n,v,alb,ro,vec3(f0)); c+=amb_(r,ro)*F*oc*.7;
 #endif
 gl_FragColor=vec4(neblina(c,vP),1.);
#endif
}`;
const liso=()=>textura('assets/tex/liso.png',{cor:false});
// nome do material no arquivo -> tipo e texturas
const MAPA=(p,seco)=>({pele:[0,p+'rosto_cor_'+(seco?'seco':'molhado')+'.jpg',p+'rosto_normal.jpg',p+'rosto_rug_'+(seco?'seco':'molhado')+'.jpg'],fios:[1,p+'cabelo_cor.png',p+'cabelo_normal.jpg'],pelos:[1,p+'cabelo_cor.png'],olho:[2,p+'olho_cor.jpg'],dentes:[3,p+'dentes_cor.jpg'],lingua:[3,p+'lingua_cor.jpg'],gel:[4],pele_mao:[0,p+'mao_cor.jpg',p+'mao_normal.jpg',p+'mao_rug.jpg']});
// O pescoco nao gira inteiro com a cabeca: embaixo ele e do peito, no meio do pescoco, em cima da cabeca. E a base afina para caber dentro da gola.
// y0 altura onde a pele ja e so do peito; yf e yt onde ja e so da cabeca, na frente e na nuca (no espaco da cabeca)
export function dobra(cena,raizOsso,{y0=.03,yf=.078,yt=.125,eixo=-.005}={}){ const un={uM0:{value:new THREE.Matrix4},uM1:{value:new THREE.Matrix4}},sm=(a,b,x)=>{ x=Math.min(1,Math.max(0,(x-a)/(b-a))); return x*x*(3-2*x); }; cena.updateMatrixWorld(true); const inv=cena.matrixWorld.clone().invert(); cena.traverse(o=>{ if(!o.isMesh||/olho|dentes|lingua/.test(o.name)||/^(olho|dentes|lingua)$/.test(o.material.name)) return; const M=inv.clone().multiply(o.matrixWorld),p=o.geometry.attributes.position,d=new Float32Array(p.count*2),v=new THREE.Vector3; for(let i=0;i<p.count;i++){ v.fromBufferAttribute(p,i).applyMatrix4(M); const f=sm(-.03,.05,v.z),t=(v.y-y0)/((yt+(yf-yt)*f)-y0),b=1-sm(0,.55,t),c=sm(.45,1,t); d[i*2]=b; d[i*2+1]=1-b-c; if(v.y<yt){ const k=(1-sm(y0+.005,yf+.01,v.y))*(.13-.10*f)+(1-f)*.06*(1-sm(y0+.03,yt,v.y)); v.x*=1-k; v.z=eixo+(v.z-eixo)*(1-k); v.applyMatrix4(M.clone().invert()); p.setXYZ(i,v.x,v.y,v.z); } } p.needsUpdate=true; o.geometry.setAttribute('dob',new THREE.BufferAttribute(d,2)); }); const B=raizOsso.map(b=>({b,i:b.matrixWorld.clone().invert().multiply(cena.matrixWorld)})); un.passo=()=>{ const h=cena.matrixWorld.clone().invert(); B.forEach((q,k)=>un[k?'uM1':'uM0'].value.copy(h).multiply(q.b.matrixWorld).multiply(q.i)); }; return un; }
export async function veste(cena,quem,s,sala,{dob=null,seco=false,boca={value:.35},gosma={value:0},capa={value:0},rugas=null,molhado={value:seco?0:1}}={}){ const M=MAPA('assets/modelos/'+quem+'_',seco),tam=Math.min(2048,Q.tex*2),T=(f,cor)=>f?textura(f,{cor,rep:false,tam}):liso(),feito={},L=[]; cena.traverse(o=>{ if(o.isMesh) L.push(o); });
 await Promise.all(L.map(async o=>{ const n=o.material.name.replace(/\.\d+$/,''),d=M[n],db=dob&&!!o.geometry.attributes.dob; if(!d) return; if(n==='gel'&&seco){ o.visible=false; return; }
  o.material=await (feito[n+db]??=(async()=>{ const [c,nn,r]=await Promise.all([T(d[1],true),T(d[2],false),T(d[3],false)]); const un={uC:{value:c},uN:{value:nn},uR:{value:r},uEa:{value:s.ea},uEc:{value:s.ec},uAm:{value:amb},uSL:U['uS'+sala]||{value:new THREE.Vector2(1,1)},uMo:molhado,uBo:boca,uGo:gosma,uCa:capa}; for(const k of ['uT','uSuj','uLp','uLd','uLc','uLi','uSm','uSmM','uSr','uPp','uPc','uFog','uFd']) un[k]=U[k]; if(rugas&&n==='pele') un.uRf=rugas; if(db){ un.uM0=dob.uM0; un.uM1=dob.uM1; }
   const m=new THREE.ShaderMaterial({uniforms:un,vertexShader:VT,fragmentShader:FT,defines:{TIPO:d[0],...(db?{DOBRA:'1'}:{}),...(n==='pele'?{ROSTO:'1'}:{}),...(rugas&&n==='pele'?{EXPRESSA:'1'}:{})},side:d[0]===1?THREE.DoubleSide:THREE.FrontSide,transparent:d[0]===4,depthWrite:d[0]!==4}); mats.push(m); return m; })()); o.frustumCulled=false; o.userData.semReflexo=true; if(n==='gel'||n==='pelos') o.userData.semSombra=true; })); }
// boca por letra: abre, estica, bico
const LETRA={a:[1,.15,0],á:[1,.15,0],ã:[.8,.1,0],e:[.55,.5,0],é:[.7,.5,0],ê:[.5,.45,0],i:[.3,.7,0],í:[.3,.7,0],o:[.6,0,.6],ó:[.75,0,.5],ô:[.5,0,.7],õ:[.5,0,.6],u:[.25,0,1],ú:[.25,0,1],m:[0,0,0,1],b:[0,0,0,1],p:[0,0,0,1],f:[.12,.2,0,.4],v:[.12,.2,0,.4],s:[.12,.45,0],z:[.12,.45,0],x:[.18,.1,.4],r:[.3,.2,.1],l:[.35,.2,0],t:[.2,.3,0],d:[.25,.25,0],n:[.25,.25,0],' ':[.08,0,0]};
export class Rosto{
 constructor(cena,quem){ this.quem=quem; this.m=[]; this.w={}; this.humor={}; this.boca={value:.35}; this.capa={value:0}; this.rugas=rugasRosto(); this.dentro=[]; { const f=this.fundo=new THREE.Mesh(new THREE.SphereGeometry(1,14,10),new THREE.MeshBasicMaterial({color:0x000000})); f.scale.set(.046,.058,.036); f.position.set(0,.082,.030); f.visible=false; f.userData.semSombra=f.userData.semReflexo=true; cena.add(f); } cena.traverse(o=>{ if(/^(dentes|lingua)/.test(o.name)) this.dentro.push(o); }); this.pis=2; this.pt=-9; this.sx=this.sy=0; this.st=0; this.olhos=[]; this.alvo=null; cena.traverse(o=>{ if(o.morphTargetDictionary) this.m.push(o); if(/^olho_[ed]$/.test(o.name)) this.olhos.push(o); }); }
 sente(h){ this.humor=h; }
 passo(dt,T){ const a={...this.humor},vz=S.voz; 
  if(vz.quem===this.quem&&T>=vz.ini&&T<vz.ini+vz.dur){ const k=(T-vz.ini)/vz.dur,x=vz.txt,i=k*x.length,L=j=>LETRA[x[Math.min(x.length-1,Math.max(0,j|0))]]||LETRA[' '],p=L(i),q=L(i+1),f=i%1,am=Math.min(1,.25+1.1*(vz.env?.[Math.min(vz.env.length-1,((T-vz.ini)*50)|0)]??.6)),m=j=>((p[j]||0)*(1-f)+(q[j]||0)*f); a.jawOpen=Math.max(a.jawOpen||0,m(0)*.62*am); a.mouthStretchLeft=a.mouthStretchRight=m(1)*.5*am; a.mouthPucker=m(2)*.75; a.mouthClose=m(3)*.5; a.browInnerUp=(a.browInnerUp||0)+.18*am; }
  if(T>this.pis){ this.pt=T; this.pis=T+1.6+Math.random()*3.6; } const b=T-this.pt,pi=b<.07?b/.07:b<.2?1-(b-.07)/.13:0; if(!(a.grito>.3)) a.eyeBlinkLeft=a.eyeBlinkRight=Math.max(a.eyeBlinkLeft||0,pi);
  // rosto da capa: o sorriso fica aberto sempre e respira; as outras formas quase somem para nao brigar com ele
  const cp=this.capa.value; for(const o of this.dentro) o.visible=cp<.5; this.fundo.visible=cp>=.5; if(cp>0){ for(const k in a) a[k]*=1-cp*(k==='jawOpen'?.55:k.startsWith('brow')?.7:1); a.capa=cp*(.90+.06*Math.sin(T*1.7)+.08*Math.min(1,(this.humor.grito||0)+(a.jawOpen||0)*2)); }
  const r=1-Math.exp(-dt*16); for(const k in a) this.w[k]??=0; for(const k in this.w){ const v=a[k]||0,f=k.startsWith('eyeBlink')?1:r; this.w[k]+=(v-this.w[k])*f; } for(const o of this.m){ const d=o.morphTargetDictionary,i=o.morphTargetInfluences; for(const k in this.w) if(d[k]!==undefined) i[d[k]]=this.w[k]; } expressao(this.rugas,this.w,this.capa.value);
  this.boca.value=.22+.55*Math.min(1,(this.w.jawOpen||0)+(this.w.grito||0));
  // olhar: pulos pequenos, ou mira em um ponto do mundo
  if(T>this.st){ this.st=T+.25+Math.random()*1.4; this.sx=(Math.random()-.5)*.10; this.sy=(Math.random()-.5)*.05; } for(const o of this.olhos){ let x=this.sx,y=this.sy; if(this.alvo){ const p=o.parent.worldToLocal(new THREE.Vector3(...this.alvo)).sub(o.position); x+=Math.max(-.55,Math.min(.55,Math.atan2(p.x,p.z))); y+=Math.max(-.35,Math.min(.35,-Math.atan2(p.y,Math.hypot(p.x,p.z)))); } o.rotation.y+=(x-o.rotation.y)*Math.min(1,dt*22); o.rotation.x+=(y-o.rotation.x)*Math.min(1,dt*22); } }
}

// Rio de chocolate com cafe. Uma conta so de onda, escrita uma vez e usada na CPU (barco boia nela) e no vertex shader (o que se ve).
// Coordenadas do three: X leste, Z sul, Y altura. Nada e lido de volta da placa de video.
import * as THREE from 'three'; import {U,LUZ,mats} from './motor.js'; import {amb} from './efeitos.js';
const V4=THREE.Vector4,V3=THREE.Vector3;
// direcao (graus), comprimento (m), altura (m), aperto da crista, fase. O liquido e grosso: anda a 62% da velocidade da agua
export const ONDAS=[[18,10.5,.085,.55,0],[-41,6.3,.058,.60,1.7],[73,3.9,.034,.62,4.1],[-128,2.3,.017,.60,2.6]].map(([g,L,A,Q,f])=>{ const k=6.28318/L,a=g*Math.PI/180; return {x:Math.cos(a),z:Math.sin(a),k,A,w:Math.sqrt(9.8*k)*.62,Q:Q/(k*A*4)*.55,f}; });
// estado que muda a cada quadro: mar (forca), bicho (x,z,altura,raio), rumo do bicho, aneis de pancada (x,z,hora,forca)
export const E={mar:1,bi:new V4(0,0,0,1),br:new THREE.Vector2(1,0),an:[new V4(0,0,-99,0),new V4(0,0,-99,0)]}; let proxAn=0;
export const anel=(x,z,t,f)=>{ E.an[proxAn].set(x,z,t,f); proxAn^=1; };
const extra=(x,z,t)=>{ let h=0; const b=E.bi; if(b.z){ const dx=x-b.x,dz=z-b.y,u=(dx*E.br.x+dz*E.br.y)/b.w,v=(-dx*E.br.y+dz*E.br.x)/b.w,g=u+1.9; h+=b.z*(Math.exp(-(u*u*.42+v*v))-.38*Math.exp(-(g*g*.7+v*v*1.3))); } for(const a of E.an){ const q=t-a.z; if(q>=4||q<0||!a.w) continue; const r=Math.hypot(x-a.x,z-a.y)-4.2*q; h+=a.w*Math.exp(-r*r*.55-q*1.15)*Math.cos(r*1.9); } return h; };
/** altura da agua no ponto do mundo (x,z), ja desfeito o passeio horizontal das ondas */
export function altura(x,z,t){ let X=x,Z=z; for(let n=0;n<3;n++){ let dx=0,dz=0; for(const o of ONDAS){ const s=Math.sin(o.k*(o.x*X+o.z*Z)-o.w*t+o.f)*o.Q*o.A*E.mar; dx-=o.x*s;dz-=o.z*s; } X=x-dx;Z=z-dz; } let h=0; for(const o of ONDAS) h+=o.A*E.mar*Math.cos(o.k*(o.x*X+o.z*Z)-o.w*t+o.f); return h+extra(x,z,t); }
const f=v=>v.toFixed(5),GL=`uniform float uMar,uT; uniform vec4 uBi,uAn[2]; uniform vec2 uBr;
float extra(vec2 p){ float h=0.; if(uBi.z!=0.){ vec2 d=p-uBi.xy; float u=dot(d,uBr)/uBi.w,v=(-d.x*uBr.y+d.y*uBr.x)/uBi.w,g=u+1.9; h+=uBi.z*(exp(-(u*u*.42+v*v))-.38*exp(-(g*g*.7+v*v*1.3))); } for(int i=0;i<2;i++){ vec4 a=uAn[i]; float q=uT-a.z; if(q>=4.||q<0.) continue; float r=distance(p,a.xy)-4.2*q; h+=a.w*exp(-r*r*.55-q*1.15)*cos(r*1.9); } return h; }
vec3 onda(vec2 p,out vec3 n,out float jac){ vec3 d=vec3(0.); vec3 q=vec3(0.,1.,0.); jac=1.; float c,s,a;
${ONDAS.map(o=>` a=${f(o.k)}*dot(vec2(${f(o.x)},${f(o.z)}),p)-${f(o.w)}*uT+${f(o.f)}; c=cos(a)*${f(o.A)}*uMar; s=sin(a)*${f(o.A)}*uMar; d+=vec3(${f(-o.x*o.Q)}*s,c,${f(-o.z*o.Q)}*s); q+=vec3(${f(o.x*o.k)}*s,${f(-o.Q*o.k)}*c,${f(o.z*o.k)}*s); jac-=${f(o.Q*o.k)}*c;`).join('\n')}
 vec2 w=p+d.xz; float h=extra(w),e=.18; q.xz-=vec2(extra(w+vec2(e,0.))-h,extra(w+vec2(0.,e))-h)/e; d.y+=h; n=q; return d; }`;
/** malha em roda: muitos triangulos perto do barco, poucos longe */
function roda(n,aneis,r0,r1){ const p=[0,0,0],ix=[]; for(let i=0;i<aneis;i++){ const r=r0*Math.pow(r1/r0,i/(aneis-1)); for(let k=0;k<n;k++){ const a=(k+(i&1)*.5)/n*6.28318; p.push(r*Math.cos(a),0,r*Math.sin(a)); } } for(let k=0;k<n;k++) ix.push(0,1+(k+1)%n,1+k); for(let i=0;i<aneis-1;i++) for(let k=0;k<n;k++){ const a=1+i*n+k,b=1+i*n+(k+1)%n,c=a+n,d=b+n; if(i&1) ix.push(a,b,c,b,d,c); else ix.push(a,b,d,a,d,c); } const g=new THREE.BufferGeometry; g.setAttribute('position',new THREE.Float32BufferAttribute(p,3)); g.setIndex(ix); return g; }
/** nivel: altura media; margem: textura com a distancia ate a parede (r, 0..1 = 0..4 m), caixa dela em caixa=[x0,z0,lx,lz]; normal: textura lado a lado; luz: {ea,ec,bm,bx,bp,sl} da sala */
export class Agua{
 constructor({nivel,margem,caixa,normal,sala,lamp=[],casco=[1.02,2.25],n=96,aneis=46,raio=75}){ const L=Math.max(1,Math.min(6,lamp.length)); this.todas=lamp; this.nivel=nivel;
  const un=this.un={uT:U.uT,uSuj:U.uSuj,uLp:U.uLp,uLd:U.uLd,uLc:U.uLc,uLi:U.uLi,uSm:U.uSm,uSmM:U.uSmM,uSr:U.uSr,uPp:U.uPp,uPc:U.uPc,uFog:U.uFog,uFd:U.uFd,uAm:{value:amb},uMar:{value:1},uBi:{value:E.bi},uBr:{value:E.br},uAn:{value:E.an},uM:{value:margem},uMc:{value:new V4(...caixa)},uN:{value:normal},uBa:{value:new V4(0,0,0,1)},uBv:{value:0},uCa:{value:new THREE.Vector2(...casco)},uLam:{value:Array.from({length:L},()=>new V3(0,99,0))},uLco:{value:Array.from({length:L},()=>new V3)},uEsp:{value:Array.from({length:6},()=>new V4(0,0,0,0))},uEa:{value:sala.ea},uEc:{value:sala.ec},uBm:{value:sala.bm},uBx:{value:sala.bx},uBp:{value:sala.bp},uSl:sala.sl};
  this.m=new THREE.ShaderMaterial({uniforms:un,defines:{NL:L},vertexShader:`varying vec3 vP,vN; varying float vJ,vH; ${GL} void main(){ vec4 w=modelMatrix*vec4(position,1.); vec3 n; float j; vec3 d=onda(w.xz,n,j); w.xyz+=d; vP=w.xyz; vN=n; vJ=j; vH=d.y; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader:`precision highp float; varying vec3 vP,vN; varying float vJ,vH; uniform sampler2D uM,uN,uEa,uEc; uniform vec4 uMc,uBa,uBi,uEsp[6]; uniform vec2 uBr,uCa,uSl; uniform float uBv; uniform vec3 uAm,uLam[NL],uLco[NL],uBm,uBx,uBp; ${LUZ}
  vec2 eq(vec3 d){ return vec2(atan(d.x,-d.z)*.15915494+.5,acos(clamp(d.y,-1.,1.))*.31830989); } vec3 dec(vec3 c,float m){ return pow(c,vec3(2.2))*m; }
  void main(){ vec2 p=vP.xz,d=p-uBa.xy,q=vec2(d.y*uBa.z-d.x*uBa.w,d.x*uBa.z+d.y*uBa.w); // q: x para boreste, y para a proa
   float pr=clamp(q.y/uCa.y,-1.,1.),lar=uCa.x*(pr>0.?sqrt(max(0.,1.-pr*pr*pr)):1.-.10*pr*pr),fo=abs(q.x)-lar,fy=abs(q.y)-uCa.y,casco=max(fo,fy); if(casco<-.10) discard; // dentro do barco nao tem rio
   float mar=texture2D(uM,(p-uMc.xy)/uMc.zw).r*4.; float dist=distance(vP,cameraPosition),lg=smoothstep(34.,6.,dist);
   // duas peles de onda miuda correndo em sentidos diferentes
   vec2 a=texture2D(uN,p*.115+vec2(uT*.021,uT*.009)).xy-.5,b=texture2D(uN,p*.37+vec2(-uT*.026,uT*.034)+a*.06).xy-.5; vec2 mi=a*1.05+b*.75*lg;
   // rastro em V do barco e do bicho
   float tr=-q.y-uCa.y*.35,v1=abs(abs(q.x)-(.65+tr*.34)),ra=step(0.,tr)*exp(-tr*.16)*uBv; float esteira=ra*exp(-v1*v1*5.); mi.x+=esteira*.55*sign(q.x)*sin(v1*9.-uT*5.); float mexe=ra*smoothstep(.9+tr*.2,0.,abs(q.x))*(.5+.5*a.x); mi+=b*mexe*1.6;
   vec2 db=p-uBi.xy; float bu=dot(db,uBr)/uBi.w,bv=(-db.x*uBr.y+db.y*uBr.x)/uBi.w,bt=-bu-.2,bi=smoothstep(0.,.25,abs(uBi.z))*step(0.,bt)*exp(-bt*.35)*exp(-pow(abs(bv)-(.55+bt*.33),2.)*9.); mi+=vec2(-uBr.y,uBr.x)*bi*.35*sign(bv);
   vec3 N=normalize(normalize(vN)+vec3(mi.x,0.,mi.y)*mix(.30,.62,lg)),v=normalize(cameraPosition-vP);
   // espuma: onda apertada, parede, casco, rastro, coisas boiando
   float es=texture2D(uSuj,p*.16+vec2(uT*.012,-uT*.008)).g,ef=texture2D(uSuj,p*.55-vec2(uT*.02,uT*.013)).r,ren=es*.55+ef*.55; float es0=smoothstep(.62,.30,vJ)*.75; es0+=smoothstep(.55+.35*es,.0,mar)*.85; es0+=smoothstep(.34,.0,casco)*(.35+.65*uBv)*.8; es0+=esteira*.75+mexe*.42+bi*.8; for(int i=0;i<6;i++){ vec4 o=uEsp[i]; if(o.w>0.){ float r=distance(p,o.xy)-o.z; es0+=smoothstep(.42,.0,r)*smoothstep(-.35,-.02,r)*o.w; } }
   float esp=smoothstep(.52,.86,ren*.78+es0*.52)*clamp(es0*1.5,0.,1.); esp=max(esp,.35*smoothstep(.80,.95,es*.75+ef*.35)*lg);
   vec3 alb=mix(vec3(.040,.0135,.0060),vec3(.185,.095,.048),esp*.9); float ro=mix(.17,.62,esp);
   float nv=max(dot(N,v),0.),F=.035+.72*pow(1.-nv,5.); vec3 r=reflect(-v,N); r.y=abs(r.y); vec3 A=(uBx-vP)/r,B=(uBm-vP)/r,mx=max(A,B); float ds=min(min(mx.x,mx.y),mx.z); vec3 rd=normalize(vP+r*max(ds,0.)-uBp); float lod=ro*6.;
   vec3 en=dec(textureLod(uEa,eq(rd),lod).rgb,6.)*uSl.x+dec(textureLod(uEc,eq(rd),lod).rgb,8.)*uSl.y; en=mix(en,uAm*.9,.18);
   vec3 c=alb*uAm*(1.15+.55*N.y); // luz da sala
   float cr=smoothstep(.10,.34,vH)*(1.-esp); c+=vec3(.30,.085,.022)*cr*(.25+.75*pow(1.-nv,2.))*(dot(uAm,vec3(.33))*1.3+.02); // so a crista fina deixa passar luz
   for(int i=0;i<NL;i++){ vec3 l=uLam[i]-vP; float d2=dot(l,l),dl=sqrt(d2); l/=dl; vec3 h=normalize(l+v); float nh=max(dot(N,h),0.),nl=max(dot(N,l),0.),a2=pow(ro*ro+.006,2.),D=a2/(3.1416*pow(nh*nh*(a2-1.)+1.,2.)),at=1./(1.+d2*.045); c+=uLco[i]*at*(alb*nl+min(D*.25,26.)*(.035+.965*pow(1.-max(dot(h,v),0.),5.))*nl); }
   c+=en*F*(1.-esp*.6)*1.35+lanterna(vP,N,v,alb,ro,vec3(.035))+ponto(vP,N,alb*1.6); { vec3 l=uPp-vP; float d2=dot(l,l); l/=sqrt(d2); vec3 h=normalize(l+v); float nh=max(dot(N,h),0.); c+=uPc*min(pow(nh,70.)*5.,8.)*F*2./(.6+d2*.25); }
   gl_FragColor=vec4(neblina(c,vP),1.); }`}); mats.push(this.m); this.o=new THREE.Mesh(roda(n,aneis,.55,raio),this.m); this.o.frustumCulled=false; this.o.userData.semSombra=this.o.userData.semReflexo=true; this.o.position.y=nivel; }
 /** x,z: barco; rumo: angulo da proa (0 = norte, cresce para leste); vel 0..1 */
 atual(x,z,rumo,vel,forca=1){ const u=this.un; u.uMar.value=E.mar; this.o.position.set(x,this.nivel,z); u.uBa.value.set(x,z,Math.sin(rumo),-Math.cos(rumo)); u.uBv.value=vel; if(!this.todas.length) return; const l=this.todas.map(p=>[(p[0]-x)**2+(p[2]-z)**2,p]).sort((a,b)=>a[0]-b[0]); u.uLam.value.forEach((v,i)=>{ const p=l[i]?.[1]; if(p){ v.set(p[0],p[1],p[2]); const k=forca*(p[6]??1); u.uLco.value[i].set(p[3]*k,p[4]*k,p[5]*k); } }); }
}

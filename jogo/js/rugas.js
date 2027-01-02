// Dobras que nascem sozinhas onde a roupa (ou a pele) aperta. Serve para qualquer boneco com ossos.
// Cada junta compara a pose de agora com a pose de descanso: descobre quanto dobrou e PARA QUE LADO, e o material desenha o leque de dobras ali, so no lado de dentro.
// Nao mexe na malha e nao usa textura extra: esquerda, direita, frente e costas saem da mesma conta.
import * as THREE from 'three';
const V=THREE.Vector3;
export const RUGA_V='varying vec3 vRg;';
export const RUGA_F=`varying vec3 vRg; uniform vec4 uRj[NR],uRe[NR],uRi[NR];
float ruga(vec3 p){ float h=0.; for(int i=0;i<NR;i++){ float k=uRi[i].w; if(k<.015) continue; vec3 d=p-uRj[i].xyz; float R=uRj[i].w,q=1.-dot(d,d)/(R*R); if(q<=0.) continue; vec3 e=uRe[i].xyz,b=uRi[i].xyz,g=cross(e,b); float t=dot(d,e),x=dot(d,b),y=dot(d,g),l=length(vec2(x,y))+1e-4,f=float(i)*1.9,ph,m;
  if(uRe[i].w<.5){ float c=x/l; ph=atan(t,R*.26*(1.42-c))*8.5+sin(y/R*5.+f)*.9+sin(t/R*7.+y/R*3.+f*2.)*.45; m=q*mix(.10,1.,smoothstep(-.35,.85,c))*smoothstep(1.25,.75,abs(t)/R+.15*sin(y/R*9.+f)); }
  else { ph=atan(t,x)*7.+sin(length(vec2(t,x))/R*6.+f)*.8+y/R*2.; m=q*q*smoothstep(.16,.50,1.-q)*1.25; }
  float w=.5+.5*cos(ph); h+=k*m*(w*w*(1.5-.5*w)-.28)*R; } return h*.060; }
// p da malha em repouso, P no mundo, n normal. devolve a normal dobrada; s escurece o fundo da dobra
vec3 enruga(vec3 P,vec3 n,out float s){ vec3 dx=dFdx(vRg),dy=dFdy(vRg); float h=ruga(vRg),hx=ruga(vRg+dx)-h,hy=ruga(vRg+dy)-h; vec3 sx=dFdx(P),sy=dFdy(P),r1=cross(sy,n),r2=cross(n,sx); float D=dot(sx,r1); s=1.-clamp(-h*95.,0.,.42)+clamp(h*22.,0.,.10); vec3 g=(hx*r1+hy*r2)*sign(D); float a=abs(D); float lg=length(g); g*=min(1.,a*1.6/max(lg,1e-12)); return normalize(a*n-g); }
`;
// juntas: [pai, osso, filho, raio, tipo(0 leque na dobra, 1 raios de tensao), forca, angulo em que comeca]
export class Rugas{
 constructor(esq,os,J){ this.os=os; J=J.filter(j=>os[j[0]]&&os[j[1]]&&os[j[2]]); this.n=J.length; const idx=b=>esq.bones.indexOf(b),M=b=>{ const i=idx(b); return i<0?null:esq.boneInverses[i].clone().invert(); }; this.L=[];
  this.un={uRj:{value:[]},uRe:{value:[]},uRi:{value:[]}};
  for(const [p,o,f,R,tp=0,fo=1,a0=.10] of J){ const mp=M(os[p]),mo=M(os[o]),mf=M(os[f]); if(!mp||!mo||!mf){ this.n--; continue; } const c=new V().setFromMatrixPosition(mo),e=new V().setFromMatrixPosition(mf).sub(c).normalize(); this.un.uRj.value.push(new THREE.Vector4(c.x,c.y,c.z,R)); this.un.uRe.value.push(new THREE.Vector4(e.x,e.y,e.z,tp)); this.un.uRi.value.push(new THREE.Vector4(0,0,1,0)); this.L.push({p:os[p],o:os[o],f:os[f],q:new THREE.Quaternion().setFromRotationMatrix(mp),e,fo,a0}); }
  this.def={RUGAS:'1',NR:String(Math.max(1,this.n))}; }
 // liga num material que ja conhece RUGAS
 veste(m){ Object.assign(m.uniforms,this.un); Object.assign(m.defines,this.def); m.needsUpdate=true; return m; }
 passo(dt=.016){ const a=this.a??=new V,b=this.b??=new V,q=this.q??=new THREE.Quaternion,I=this.un.uRi.value,k1=1-Math.exp(-dt*14); this.L.forEach((j,i)=>{ a.setFromMatrixPosition(j.o.matrixWorld); b.setFromMatrixPosition(j.f.matrixWorld).sub(a).normalize(); b.applyQuaternion(j.p.getWorldQuaternion(q).invert()).applyQuaternion(j.q); const c=Math.min(1,Math.max(-1,b.dot(j.e))),g=Math.acos(c),k=Math.min(1,Math.max(0,(g-j.a0)/1.25)),al=j.fo*k*(2-k); b.addScaledVector(j.e,-c); const u=I[i]; if(b.lengthSq()>1e-5){ b.normalize(); u.x+=(b.x-u.x)*k1;u.y+=(b.y-u.y)*k1;u.z+=(b.z-u.z)*k1; const l=Math.hypot(u.x,u.y,u.z)||1; u.x/=l;u.y/=l;u.z/=l; } u.w+=(al-u.w)*k1; }); }
}
// gente: cotovelos, ombros, joelhos, quadril, cintura, pescoco, punhos e peito do pe
export const GENTE=[]; for(const s of ['_e','_d']) GENTE.push(['braco'+s,'antebraco'+s,'mao'+s,.150,0,1.9],['peito','braco'+s,'antebraco'+s,.165,0,1.7],['peito','braco'+s,'antebraco'+s,.27,1,1.5],['coxa'+s,'canela'+s,'pe'+s,.175,0,1.1],['quadril','coxa'+s,'canela'+s,.190,0,1]); GENTE.push(['quadril','coluna2','peito',.215,0,1.6,.05],['coluna2','peito','pescoco',.24,0,1.5,.05]);
// Rugas de expressao. Cada uma entra com a forma do rosto que a provoca; lado esquerdo e direito separados.
// uRf: testa, glabela esq/dir, pe de galinha esq/dir, bigode chines esq/dir, queixo, nariz
export const ROSTO_F=`varying vec3 vRg; uniform float uRf[9];
float gs(float x,float s){ return exp(-x*x/(s*s)); }
float rugaR(vec3 p){ if(p.z<.02) return 0.; float l=p.x>0.?1.:0.,x=abs(p.x),y=p.y,h=0.; float gl=mix(uRf[2],uRf[1],l),pg=mix(uRf[4],uRf[3],l),bc=mix(uRf[6],uRf[5],l);
 if(uRf[0]>.01&&y>.195){ float v=y+1.6*x*x-.0016*sin(p.x*95.+1.)-.0010*sin(p.x*210.+y*300.); float m=smoothstep(.198,.206,y)*smoothstep(.243,.228,y)*smoothstep(.060,.032,x); float w=.5+.5*cos((v-.2075)*6.2832/.0092); h-=uRf[0]*m*pow(w,5.)*.00125*(.75+.25*sin(p.x*60.+y*900.)); h+=uRf[0]*m*.00030; }
 if(gl>.01){ float m=gs(y-.191+.003*l,.0115)*smoothstep(.019,.012,x); float v=x-.0042-.14*(y-.187)-.0006*sin(y*420.+l*2.); h-=gl*m*(gs(v,.0014)+.30*gs(v-.0066,.0011)*smoothstep(.200,.190,y))*.0014; h+=gl*gs(y-.190,.010)*gs(x-.0165,.006)*.0009; }
 if(pg>.01){ vec2 d=vec2(x-.0455,y-.1705); float r=length(d),a=atan(d.y,d.x); float m=smoothstep(.003,.009,r)*smoothstep(.030,.012,r)*smoothstep(1.15,.55,abs(a+.05)); h-=pg*m*pow(.5+.5*cos(a*9.5+sin(r*260.)*.35),4.)*.00105; }
 if(pg>.01){ vec2 d=vec2(x-.032,y-.1565-.22*abs(x-.032)); h-=pg*gs(d.y,.0013)*smoothstep(.016,.004,abs(d.x))*.0007; }
 if(bc>.01){ float t=clamp((.1265-y)/.040,0.,1.),c=.0205+.0165*t+.0045*sin(t*3.1416); float d=x-c,m=smoothstep(.1325,.124,y)*smoothstep(.074,.090,y); h+=bc*m*(-gs(d,.0019)*.0021+gs(d-.0062,.0052)*.0013); float d2=x-c-.0115-.004*t; h-=bc*bc*m*gs(d2,.0015)*.0009*smoothstep(.2,.55,t); }
 if(uRf[7]>.01){ float m=gs(y-.060,.012)*gs(x,.017); h-=uRf[7]*m*(.5+.5*sin(p.x*900.+sin(y*700.)*1.4))*(.5+.5*sin(y*980.+sin(p.x*620.+2.)*1.6))*.0011; h-=uRf[7]*gs(y-.0755-2.2*x*x,.0016)*smoothstep(.024,.010,x)*.0013; }
 if(uRf[8]>.01){ float m=gs(y-.160,.011)*smoothstep(.0155,.008,x)*smoothstep(.001,.005,x); h-=uRf[8]*m*pow(.5+.5*cos((y+x*.55)*6.2832/.0058),3.)*.0008; }
 return h; }
vec3 expressa(vec3 P,vec3 n,out float s){ vec3 dx=dFdx(vRg),dy=dFdy(vRg); float h=rugaR(vRg),hx=rugaR(vRg+dx)-h,hy=rugaR(vRg+dy)-h; vec3 sx=dFdx(P),sy=dFdy(P),r1=cross(sy,n),r2=cross(n,sx); float D=dot(sx,r1),a=abs(D); s=1.-clamp(-h*330.,0.,.45); vec3 g=(hx*r1+hy*r2)*sign(D); g*=min(1.,a*1.5/max(length(g),1e-14)); return normalize(a*n-g); }
`;
export const rugasRosto=()=>({value:new Array(9).fill(0)});
// w: pesos das formas do rosto
export function expressao(v,w,capa=0){ const g=k=>w[k]||0,c=x=>Math.min(1,Math.max(0,x)),gr=g('grito'),ch=g('choro'); const a=[c(g('browInnerUp')*1.2+ch*.7+gr*.35),0,0,0,0,0,0,c((g('mouthFrownLeft')+g('mouthFrownRight'))*.55+ch*.8+g('mouthPucker')*.5+g('mouthClose')*.35),c((g('noseSneerLeft')+g('noseSneerRight'))*.6+gr*.5+capa*.5)]; ['Left','Right'].forEach((l,i)=>{ a[1+i]=c(g('browDown'+l)*1.2+gr*.55+ch*.35+capa*.5); a[3+i]=c(g('cheekSquint'+l)*1.1+g('eyeBlink'+l)*.28+gr*.55+ch*.5+capa*.7); a[5+i]=c(g('mouthStretch'+l)*.9+g('noseSneer'+l)*.9+g('cheekSquint'+l)*.45+gr*.7+ch*.6+g('mouthFrown'+l)*.35); }); for(let i=0;i<9;i++) v.value[i]=a[i]; }

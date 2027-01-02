// Braco e perna que nao atravessam o cenario: cada pedaco do membro e testado contra os obstaculos da sala; se for entrar, o membro recolhe para junto do corpo e cai ao lado dele.
// Serve para qualquer corpo com ossos braco/antebraco/mao e coxa/canela/pe.
import * as THREE from 'three';
const V=THREE.Vector3,Q=THREE.Quaternion,a=new V,b=new V,d=new V,q=new Q,p=new Q;
const gira=(o,g)=>{ o.parent.getWorldQuaternion(p); o.quaternion.premultiply(p.clone().invert().multiply(g).multiply(p)); o.updateWorldMatrix(false,true); };
export class Esbarra{
 // obst: [{x,y,r,z1}] ou [{x0,y0,x1,y1,z1}] na planta; grosso(lado,parte): raio do membro; ponta: quanto a mao passa do pulso
 constructor(os,obst,{grosso=()=>.06,ponta=.17}={}){ this.ob=obst; this.M=[]; const poe=(o,f,parte,l,x)=>os[o+l]&&os[f+l]&&this.M.push({o:os[o+l],f:os[f+l],r:()=>grosso(l,parte),x,k:1}); for(const l of ['e','d']){ poe('coxa_','canela_','perna',l,0); poe('canela_','pe_','perna',l,0); poe('braco_','antebraco_','braco',l,0); poe('antebraco_','mao_','braco',l,ponta); } this.perto=[]; this.ox=this.oy=0; }
 dentro(x,y,z,r){ for(const c of this.perto){ if(z>c.z1+r) continue; if(c.r!==undefined){ const u=x-c.x,v=y-c.y,s=c.r+r; if(u*u+v*v<s*s) return true; } else if(x>c.x0-r&&x<c.x1+r&&y>c.y0-r&&y<c.y1+r) return true; } return false; }
 // quantos pontos de uma pose [frente,esquerda,altura,raio] batem, com o corpo em x,y olhando para ang (graus)
 bate(x,y,z,ang,pose){ const s=Math.sin(ang*Math.PI/180),c=-Math.cos(ang*Math.PI/180); this.perto=this.ob.filter(o=>o.r!==undefined?Math.hypot(o.x-x,o.y-y)<1.6+o.r:x>o.x0-1.6&&x<o.x1+1.6&&y>o.y0-1.6&&y<o.y1+1.6); let n=0; for(const [f,l,h,r] of pose) if(this.dentro(x+s*f-c*l,y+c*f+s*l,z+h,r)) n++; return n; }
 // primeiro ponto do membro que entra em algo, de 0 a 1; 1 se passa livre
 livre(m,A=a,B=b){ m.o.getWorldPosition(A); m.f.getWorldPosition(B); const L=A.distanceTo(B); if(m.x) B.addScaledVector(d.copy(B).sub(A).divideScalar(L||1),m.x); const r=m.r(),n=7; for(let i=1;i<=n;i++){ const t=i/n; if(this.dentro(A.x+(B.x-A.x)*t,-(A.z+(B.z-A.z)*t),A.y+(B.y-A.y)*t,r)) return (i-1)/n; } return 1; }
 // o quadril saiu da vaga do corpo (tropeco, pancada): traz o corpo inteiro de volta
 corpo(dt,x,y,raiz){ let ox=0,oy=0,m=0; for(const M of this.M){ if(M.o.name.slice(0,4)!=='coxa') continue; M.o.getWorldPosition(a); const X=a.x,Y=-a.z,r=M.r()+.05; if(!this.dentro(X,Y,a.y,r)) continue; let t=0; for(let i=9;i>0;i--) if(!this.dentro(x+(X-x)*i/10,y+(Y-y)*i/10,a.y,r)){ t=i/10; break; } const dx=(x-X)*(1-t),dy=(y-Y)*(1-t),l=dx*dx+dy*dy; if(l>m){ m=l;ox=dx;oy=dy; } } const k=1-Math.exp(-dt*(m>this.ox**2+this.oy**2?30:4)); this.ox+=(ox-this.ox)*k; this.oy+=(oy-this.oy)*k; if(Math.abs(this.ox)+Math.abs(this.oy)>.002){ raiz.position.x+=this.ox; raiz.position.z-=this.oy; raiz.updateMatrixWorld(true); } }
 passo(dt,x,y,raiz){ this.perto=this.ob.filter(c=>c.r!==undefined?Math.hypot(c.x-x,c.y-y)<1.3+c.r:x>c.x0-1.3&&x<c.x1+1.3&&y>c.y0-1.3&&y<c.y1+1.3); if(raiz) this.corpo(dt,x,y,raiz); if(!this.perto.length&&this.M.every(m=>m.k>.999)) return;
  for(const m of this.M){ const t=this.livre(m),L=a.distanceTo(b),h=Math.hypot(b.x-a.x,b.z-a.z),quer=t<1?t*h/L:1; m.k+=(quer-m.k)*(1-Math.exp(-dt*(quer<m.k?34:5))); const h1=Math.min(h,m.k*L); if(h-h1<.004) continue;
   d.set((b.x-a.x)*h1/h,-Math.sqrt(Math.max(0,L*L-h1*h1)),(b.z-a.z)*h1/h).normalize();
   // o ombro esta por cima do obstaculo: caido ele ainda bate, entao vira para o lado do corpo
   const r=m.r(),bate=()=>{ for(let i=1;i<=7;i++){ const e=L*i/7; if(this.dentro(a.x+d.x*e,-(a.z+d.z*e),a.y+d.y*e,r)) return true; } return false; }; m.v??=0; const dd=d.clone(); let v=0; if(t<1&&bate()){ const X=x-a.x,Z=-y-a.z,H=Math.hypot(X,Z)||1; v=1; for(const f of [.35,.6,.85]){ d.set(X/H*f,-Math.sqrt(1-f*f),Z/H*f); m.f0=f; if(!bate()) break; } } m.v+=(v-m.v)*(1-Math.exp(-dt*(v?34:5))); d.copy(dd); if(m.v>.01){ const X=x-a.x,Z=-y-a.z,H=Math.hypot(X,Z)||1,f=m.f0||.6; d.lerp(dd.set(X/H*f,-Math.sqrt(1-f*f),Z/H*f),m.v).normalize(); } q.setFromUnitVectors(b.clone().sub(a).normalize(),d); gira(m.o,q); } }
}

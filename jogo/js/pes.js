// Pe que se adapta ao chao: cada perna acha a altura do piso embaixo dela, o quadril desce o que faltar e o pe acompanha a inclinacao. Serve para qualquer corpo com coxa, canela e pe.
import * as THREE from 'three';
const V=THREE.Vector3,Q=THREE.Quaternion,a=new V,b=new V,c=new V,d=new V,n=new V,q=new Q,p=new Q,UP=new V(0,1,0);
// gira o osso no mundo por q
const gira=(o,q)=>{ o.parent.getWorldQuaternion(p); o.quaternion.premultiply(p.clone().invert().multiply(q).multiply(p)); o.updateWorldMatrix(false,true); };
export class Pes{
 // os: ossos por nome; chao(x,y,z): altura do piso na planta; max: degrau maior que isto e ignorado
 constructor(os,chao,{max=.45}={}){ this.os=os; this.chao=chao; this.max=max; this.q=0; this.peso=1; this.L=['e','d'].map(k=>({coxa:os['coxa_'+k],canela:os['canela_'+k],pe:os['pe_'+k],h:0,nx:0,ny:0})); }
 // base: altura do piso em que a animacao foi feita
 passo(dt,base){ const w=this.peso; if(w<=.001) return; const r=Math.min(1,dt*11); let desce=0; const H=(x,y)=>{ const h=this.chao(x,y,base)-base; return Math.abs(h)>this.max?0:h; };
  for(const L of this.L){ L.pe.getWorldPosition(a); const x=a.x,y=-a.z,e=.09,h=H(x,y); L.h+=(h-L.h)*r; const ix=Math.max(-.5,Math.min(.5,(H(x+e,y)-H(x-e,y))/(2*e))),iy=Math.max(-.5,Math.min(.5,(H(x,y+e)-H(x,y-e))/(2*e))); L.nx+=(ix-L.nx)*r; L.ny+=(iy-L.ny)*r; desce=Math.min(desce,L.h); }
  this.q+=(desce-this.q)*r; const qu=this.os.quadril; qu.getWorldPosition(a); a.y+=this.q*w; qu.parent.worldToLocal(a); qu.position.copy(a); qu.updateWorldMatrix(false,true);
  for(const L of this.L){ const sobe=(L.h-this.q)*w; L.pe.getWorldQuaternion(q); const q0=q.clone(); if(Math.abs(sobe)>.0005){
    L.coxa.getWorldPosition(a); L.canela.getWorldPosition(b); L.pe.getWorldPosition(c); d.copy(c); d.y+=sobe; const l1=a.distanceTo(b),l2=b.distanceTo(c),al=Math.min(a.distanceTo(d),(l1+l2)*.9995);
    // dobra o joelho no plano em que ele ja dobra
    n.copy(b).sub(a).cross(c.clone().sub(b)); if(n.lengthSq()<1e-6) n.set(1,0,0).applyQuaternion(L.coxa.getWorldQuaternion(q)); n.normalize(); const ac=x=>Math.acos(Math.max(-1,Math.min(1,x))),j0=b.clone().sub(a).angleTo(c.clone().sub(b)),j1=Math.PI-ac((l1*l1+l2*l2-al*al)/(2*l1*l2)); gira(L.canela,q.setFromAxisAngle(n,j1-j0)); L.pe.getWorldPosition(c); gira(L.coxa,q.setFromUnitVectors(c.sub(a).normalize(),d.sub(a).normalize())); }
   n.set(-L.nx,1,L.ny).normalize(); q.setFromUnitVectors(UP,n).slerp(new Q,1-w).multiply(q0); L.pe.parent.getWorldQuaternion(p); L.pe.quaternion.copy(p.invert().multiply(q)); L.pe.updateWorldMatrix(false,true); } }
}

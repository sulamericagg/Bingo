// O celular como camera. Tres jeitos, escolhidos sozinho e ditos com franqueza:
//   arcore: anda de verdade (posicao e giro); giro: o celular vira a camera e a alavanca anda; toque: so dedo.
import * as THREE from 'three'; import {cl} from './toca_cena.js';
const Qt=THREE.Quaternion,V=THREE.Vector3,G=Math.PI/180,Y=new V(0,1,0); export const nativo=()=>globalThis.EstudioNativo||null;
export const LENTES=[['Aberta',63],['Normal',46],['Perto',28],['Detalhe',16]];
const guinada=q=>{ const f=new V(0,0,-1).applyQuaternion(q); if(Math.abs(f.y)>.985){ const u=new V(0,f.y>0?-1:1,0).applyQuaternion(q); return Math.atan2(-u.x,-u.z); } return Math.atan2(-f.x,-f.z); };
export class Celular{
  constructor(ao){ this.ao=ao; this.modo='toque'; this.pos=new V(0,1.6,0); this.rumo=0; this.incl=0; this.fov=46; this.escala=1; this.suave=.35; this.al={x:0,y:0,z:0}; this.q0=0; this.p0=new V; this.qs=new Qt; this.ps=new V; this.q=new Qt; this.p=new V; this.ori=e=>{ if(e.alpha===null||e.beta===null) return; const o=(screen.orientation?.angle||0)*G; this.qs.setFromEuler(new THREE.Euler(e.beta*G,e.alpha*G,-e.gamma*G,'YXZ')).multiply(new Qt(-Math.SQRT1_2,0,0,Math.SQRT1_2)).multiply(new Qt().setFromAxisAngle(new V(0,0,1),-o)); this.tG=performance.now(); if(this.modo==='toque'&&this.ligado&&!this.soToque){ this.modo='giro'; this.centra(); this.ao?.(); } }; }
  liga(){ if(this.ligado) return; this.ligado=true; this.modo='toque'; addEventListener('deviceorientation',this.ori); this.tentaAR(); }
  desliga(){ this.ligado=false; removeEventListener('deviceorientation',this.ori); try{ nativo()?.arDesliga(); }catch{} this.ar=false; }
  // estado vindo do Android: nao, falta, sem_permissao, abrindo, procurando, ok, erro
  tentaAR(){ const n=nativo(); this.arTxt='nao'; if(!n||this.semAR) return; try{ this.arTxt=n.arLiga(); this.ar=['abrindo','procurando','ok'].includes(this.arTxt); }catch{ this.ar=false; } this.ao?.(); }
  leAR(){ try{ const s=nativo().arPose().split(','); const e=s[0]; if(e!==this.arTxt){ this.arTxt=e; if(['nao','falta','erro','sem_permissao'].includes(e)) this.ar=false; this.ao?.(); } if(e==='ok'){ const v=s.slice(1).map(Number); if(v.length===7&&v.every(isFinite)){ this.ps.set(v[0],v[1],v[2]); this.qs.set(v[3],v[4],v[5],v[6]); if(this.modo!=='arcore'){ this.modo='arcore'; this.centra(); this.ao?.(); } } } else if(this.modo==='arcore'&&!this.ar){ this.modo=this.tG?'giro':'toque'; this.centra(); } }catch{ this.ar=false; } }
  get rastreando(){ return this.modo!=='arcore'||this.arTxt==='ok'; }
  // a frente do celular agora passa a ser a frente da cena
  centra(){ if(this.modo!=='toque') this.q0=guinada(this.qs); this.p0.copy(this.ps); if(this.ini){ this.pos.copy(this.ini.pos); this.rumo=this.ini.rumo; this.incl=0; } this.junto=true; }
  comeca(x,y,z,a,fov){ this.ini={pos:new V(x,z,-y),rumo:-a}; if(fov) this.fov=fov; this.centra(); }
  daqui(p,q,fov){ this.ini={pos:p.clone(),rumo:guinada(q)}; if(fov) this.fov=fov; this.centra(); }
  olha(dx,dy){ const k=.0042*this.fov/46; this.rumo+=dx*k; if(this.modo==='toque') this.incl=cl(this.incl+dy*k,-1.45,1.45); }
  passo(dt){ if(this.ar) this.leAR(); const gr=new Qt().setFromAxisAngle(Y,this.modo==='toque'?this.rumo:this.rumo-this.q0); const q=this.modo==='toque'?gr.clone().multiply(new Qt().setFromAxisAngle(new V(1,0,0),this.incl)):gr.clone().multiply(this.qs); const a=this.al; if(a.x||a.y||a.z){ const w=guinada(q),v=1.7*this.escala*dt; this.pos.x+=(a.x*Math.cos(w)-a.y*Math.sin(w))*v; this.pos.z+=(-a.x*Math.sin(w)-a.y*Math.cos(w))*v; this.pos.y=cl(this.pos.y+a.z*v*.7,-2,20); } const p=this.pos.clone(); if(this.modo==='arcore') p.add(this.ps.clone().sub(this.p0).multiplyScalar(this.escala).applyQuaternion(gr)); if(this.junto){ this.junto=false; this.q.copy(q); this.p.copy(p); } else { const k=1-Math.exp(-dt/(.012+.09*this.suave)); this.q.slerp(q,k); this.p.lerp(p,k); } }
  amostra(){ const r=v=>+v.toFixed(5); return {p:[r(this.p.x),r(-this.p.z),r(this.p.y)],q:this.q.toArray().map(r),fov:+this.fov.toFixed(3)}; }
}

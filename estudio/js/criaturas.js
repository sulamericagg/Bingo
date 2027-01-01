// As criaturas que ja existem no jogo, presas a linha do tempo em vez da inteligencia delas.
import * as THREE from 'three'; import {U,Q,textura} from '../jogo/js/motor.js'; import {CRIATURAS} from './elenco.js'; import {cl} from './toca_cena.js';
const V=THREE.Vector3; const A='assets/'; let liso;
const luz=async n=>{ liso??=await textura(A+'tex/liso.png',{cor:false}); const e=k=>textura(A+'luz/env_'+n+'_'+k+'.jpg',{cor:false,rep:false}).catch(()=>liso); const [ea,ec]=await Promise.all([e('lamp'),e('ceu')]); return {la:liso,lc:liso,ea,ec,liso}; };
const longe={x:-999,y:-999,z:0,alt:1.6,barulho:0};
class Bicho{ constructor(q){ this.quem=q; this.def=CRIATURAS[q]; this.g=new THREE.Group; this.u=null; this.criatura=true; } rosto(){} veste(){} despe(){} cabecaGravada(){} 
  poe(c,t){ const dt=this.u===null?9:t-this.u,pulou=dt<0||dt>.4||this.ux===undefined||Math.hypot(c.x-this.ux,c.y-this.uy)>.9; const d=cl(dt,0,.05); const v=!pulou&&dt>0?Math.hypot(c.x-this.ux,c.y-this.uy)/Math.max(dt,.001):0; this.u=t; this.ux=c.x;this.uy=c.y; this.corpo=c; this.move(c,d,v,pulou); }
  ponto(n){ const c=this.corpo; return new V(c.x,c.z+(n==='topo'?this.alt+.25:this.alt*.6),-c.y); } solta(){ this.g.removeFromParent(); } }
class Cacau extends Bicho{ alt=2.1; async abre(){ const {Monstro}=await import('../jogo/js/monstro.js'); const m=this.m=new Monstro; await m.carrega(await luz('B')); m.est='estudio'; m.forma=1; m.g.visible=true; this.g.add(m.g); m.un.uForma.value=1; m.un.uCai.value=0; return this; }
  move(c,dt,v,p){ const m=this.m; m.x=c.x;m.y=c.y;m.dir=c.a;m.v=v; m.g.position.set(c.x,c.z,-c.y); m.g.rotation.y=-c.a; m.g.updateMatrixWorld(true); if(p) m.assenta(); m.anda(dt||.001,U.uT.value); m.un.uAmb.value.setRGB(.3,.26,.2); } }
class Chiclete extends Bicho{ alt=1.9; async abre(){ const {Polvo}=await import('../jogo/js/polvo.js'); const m=this.m=new Polvo; await m.carrega(await luz('C')); this.g.add(m.raiz); return this; }
  move(c,dt,v,p){ const m=this.m,z=c.z+1.25; if(p){ m.poe(c.x,c.y,z,'fuga'); for(let i=0;i<25;i++) this.passo(c,z,.04); } this.passo(c,z,dt); }
  passo(c,z,dt){ const m=this.m,d=Math.max(dt,.001); m.est='fuga'; m.inv=0; m.vx=cl((c.x-m.x)/d,-4,4);m.vy=cl((c.y-m.y)/d,-4,4);m.vz=0; m.x=c.x-m.vx*dt;m.y=c.y-m.vy*dt;m.z=z; m.dir=c.a; m.amb.setRGB(.26,.2,.17); m.atual(dt,longe); } }
class Wafer extends Bicho{ alt=1.5; async abre(){ const {Cobra}=await import('../jogo/js/cobra.js'); this.m=await new Cobra().carrega(await luz('F'),'F'); this.g.add(this.m.raiz); return this; }
  move(c,dt,v,p){ const m=this.m,r=Math.PI-c.a; if(p){ m.deita(c.x,-c.y,r); m.rumo=r; m.vel=0; m.ergue=.6; m.erg=.6; m.atual(.6); } else { const n=new V(c.x,c.z,-c.y); if(n.distanceTo(m.cab)>.004){ m.avanca(n); m.fase+=v*dt*2.1; } m.dir=m.rumo=r; m.vel=v; m.ergue=v>.2?.25:.6; } m.amb?.setRGB(.2,.16,.12); m.atual(dt); } }
const C={monstro:Cacau,polvo:Chiclete,cobra:Wafer}; export const criaBicho=q=>new C[CRIATURAS[q].tipo](q).abre();

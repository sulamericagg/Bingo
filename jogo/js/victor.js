// Victor Blackwood: corpo com ossos, cabeca e maos encaixadas quando existirem, animacoes com mistura, gravata com peso e gosma que escorre pela roupa.
import * as THREE from 'three'; import {U,Q,textura} from './motor.js'; import * as X from './efeitos.js'; import {P3} from './mundo.js'; import {veste,dobra,Rosto} from './pele.js';
const V=THREE.Vector3,G2=Math.PI/180,ex=(k,dt)=>1-Math.exp(-dt*k),existe=async f=>{ try{ return (await fetch('assets/modelos/'+f,{method:'HEAD'})).ok; }catch{ return false; } };
export class Victor{
 constructor(){ this.raiz=new THREE.Group; this.raiz.visible=false; this.gel={value:0}; this.mut={value:0}; this.ac={}; this.at=null; this.x=this.y=this.z=0; this.ang=0; this.os={}; this.gv=[new V,new V]; this.vel=new V; this.ant=new V; this.olho=null; this.peca={}; }
 async carrega(c,s,sala){ const lo=Q.tex<=512,t=Math.min(2048,Q.tex*2),f=await c.glb(lo?'victor_lod.glb':'victor.glb'),T=(n,cor)=>textura('assets/modelos/victor_'+n+'.jpg',{cor,rep:false,tam:t}); this.f=f; f.scene.traverse(o=>{ if(o.isBone) this.os[o.name]=o; }); const L=[]; f.scene.traverse(o=>{ if(o.isSkinnedMesh) L.push(o); });
  for(const o of L){ const cam=o.name==='camisa'||o.name.endsWith('_c'),m=await X.solto(o.geometry,T(cam?'camisa_c':'pecas_c',true),T(cam?'camisa_n':'pecas_n',false),s,{sala,met:o.name==='metal'?1:0,lado:cam?THREE.DoubleSide:THREE.FrontSide}); o.material=m.material; o.frustumCulled=false; o.userData.semReflexo=true; this.peca[o.name]=o; }
  this.raiz.add(f.scene); this.mx=new THREE.AnimationMixer(f.scene); for(const a of f.animations){ const k=this.ac[a.name]=this.mx.clipAction(a); k.clampWhenFinished=true; }
  // cabeca e maos vem de outros arquivos, com os mesmos encaixes do esqueleto
  for(const [arq,osso,no] of [['victor_cabeca','cabeca',[0,1.553,-.002]],['victor_mao_e','mao_e',null],['victor_mao_d','mao_d',null]]){ const n=arq+(lo&&osso==='cabeca'?'_lod':'')+'.glb'; if(!await existe(n)) continue; const h=await c.glb(n); this.peca[arq]=h.scene; const b=this.os[osso]; f.scene.updateMatrixWorld(true);  if(no){ h.scene.position.set(...no); f.scene.add(h.scene); h.scene.updateMatrixWorld(true); this.dob=dobra(h.scene,[this.os.peito,this.os.pescoco]); this.rosto=new Rosto(h.scene,'fundador'); b.attach(h.scene); } else b.add(h.scene); await veste(h.scene,'victor',s,sala,no?{boca:this.rosto.boca,dob:this.dob,gosma:this.gel}:{gosma:this.gel}); }
  this.raiz.updateMatrixWorld(true); return this; }
 // v 0 limpo, 1 saiu de dentro da gosma
 mela(v){ this.gel.value=v; for(const k in this.peca){ const u=this.peca[k].material?.uniforms; if(u?.uMolha){ u.uMolha.value=v*.55; u.uTin.value.set(1-.20*v,1-.07*v,1-.34*v); } } }
 poe(x,y,z,ang=this.ang){ this.x=x;this.y=y;this.z=z;this.ang=ang; return this; } // planta em metros, angulo em graus: 0 olha para -y, 90 para +x, 180 para +y
 toca(n,{mix=.25,laco=false,vel=1,de=0}={}){ const k=this.ac[n]; if(!k) return; k.reset(); k.setLoop(laco?THREE.LoopRepeat:THREE.LoopOnce,Infinity); k.time=de; k.timeScale=vel; k.setEffectiveWeight(1); k.play(); if(this.at&&this.at!==k){ mix?this.at.crossFadeTo(k,mix,false):this.at.stop(); } this.at=k; this.nome=n; return k.getClip().duration; }
 // leva a raiz de um ponto a outro em d segundos, sem parar a animacao
 leva(a,d){ this.cam={de:[this.x,this.y,this.z,this.ang],a:[...a],d,t:0}; }
 osso(n,o=new V){ return this.os[n].getWorldPosition(o); }
 passo(dt){ if(!this.raiz.visible) return; const c=this.cam; if(c){ c.t+=dt; const k=Math.min(1,c.t/c.d),q=k*k*(3-2*k),L=i=>c.de[i]+((c.a[i]??c.de[i])-c.de[i])*(c.reto?k:q); this.x=L(0);this.y=L(1);this.z=L(2);this.ang=L(3); if(k>=1) this.cam=null; }
  this.raiz.position.set(...P3(this.x,this.y,this.z)); this.raiz.rotation.y=this.ang*G2+Math.PI*0; this.mx.update(dt); this.extra?.(dt);
  // gravata: dois pesos presos ao peito, com a inercia do corpo
  const p=this.os.peito; if(p&&dt>0){ this.raiz.updateMatrixWorld(true); const w=p.getWorldPosition(new V); const ac=w.clone().sub(this.ant).divideScalar(Math.max(dt,1/120)).sub(this.vel); this.vel.add(ac.clone().multiplyScalar(ex(14,dt))); this.ant.copy(w); const q=p.getWorldQuaternion(new THREE.Quaternion).invert(),fo=new V(0,-9.8,0).addScaledVector(ac.clampLength(0,4),-1.2).applyQuaternion(q); for(let i=0;i<2;i++){ const b=this.os['gravata'+(i+1)],g=this.gv[i],ax=Math.atan2(-fo.z,-fo.y),az=Math.atan2(fo.x,-fo.y); const fr=i?.45:.65,vx=Math.min(.04,Math.max(-1.1,ax))*fr*-1,vz=Math.min(.6,Math.max(-.6,az))*fr; g.x+=(vx-g.x)*ex(i?5:8,dt); g.z+=(vz-g.z)*ex(i?5:8,dt); b.rotation.x+=g.x*.6; b.rotation.z+=g.z*.6; } }
  this.raiz.updateMatrixWorld(true); this.dob?.passo(); this.rosto?.passo(dt,U.uT.value); }
}

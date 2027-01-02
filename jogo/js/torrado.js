// O bicho do cafe: tambor de torra rachado com massa dentro. (prototipo em blocos)
import * as THREE from 'three'; import {P3} from './mundo.js';
const V=THREE.Vector3,cl=(x,a=0,b=1)=>Math.min(Math.max(x,a),b);
export const VALV=[[-.78,1.42,.35],[.78,1.42,.35],[0,1.78,.10]]; // direita, altura, frente
export class Torrado{
 constructor(){ this.raiz=new THREE.Group; this.x=this.y=0;this.z=-9;this.dir=0;this.rola=0;this.emp=0;this.boca=0;this.brasa=.4;this.valv=[0,0,0];this.braco='nada';this.ph=0; }
 async carrega(){ const mk=(g,c,e)=>{ const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:c})); if(e) this.raiz.add(m); return m; }; const q=mk(new THREE.CylinderGeometry(1.25,1.25,2.6,20).rotateX(Math.PI/2),0x3a2418,1); q.position.y=.35; for(const z of [-1,0,1]){ const t=mk(new THREE.TorusGeometry(1.27,.06,8,24),0x6a5038,1); t.position.set(0,.35,z); } this.bo=mk(new THREE.CircleGeometry(.95,24).rotateY(Math.PI),0xff6a10,1); this.bo.position.set(0,.35,-1.32); this.vm=VALV.map(([x,y,z])=>{ const m=mk(new THREE.CylinderGeometry(.13,.16,.5,10),0xb08a3c,1); m.position.set(x,y,-z); return m; }); return this; }
 valvula(i,o=new V){ return this.raiz.localToWorld(o.set(VALV[i][0],VALV[i][1]+.2,-VALV[i][2])); }
 atual(dt){ this.ph+=dt; this.raiz.position.set(...P3(this.x,this.y,this.z)); this.raiz.rotation.set(this.emp,-this.dir,this.rola,'YXZ'); this.bo.scale.setScalar(.25+.75*this.boca); this.vm?.forEach((m,i)=>m.material.color.set([0xb08a3c,0xffd060,0xffffff][this.valv[i]])); this.raiz.updateMatrixWorld(true); }
}

// Capitulo 6: cafe. Torrefacao, e a perseguicao de barco no rio subterraneo.
import * as THREE from 'three'; import {U,Q} from './motor.js'; import * as M from './mundo.js'; import {P3} from './mundo.js'; import * as S from './som.js'; import * as H from './hud.js'; import * as X from './efeitos.js'; import {op} from './opcoes.js'; import {rio} from './rio.js';
const V=THREE.Vector3,cl=(x,a,b)=>Math.min(Math.max(x,a),b),PI=Math.PI;
export const CP6={rio:{x:162,y:-35,a:PI/2},rio2:{x:162,y:-35,a:PI/2},rio3:{x:162,y:-35,a:PI/2}}; const ORD=Object.keys(CP6);
let R=null,nele=0; M.altura[6]=(x,y,z)=>nele&&R?R.altZ():0;
export async function cria(c){ const {j,obje,salva,fala}=c; let g=c.g(),T=0; const G=new THREE.Group; c.ok();
 const um=(r,gg,b)=>{ const t=new THREE.DataTexture(new Uint8Array([r,gg,b,255]),1,1); t.needsUpdate=true; return t; },sala={ea:um(70,52,38),ec:um(40,46,52),bm:new THREE.Vector3(126,-3.2,24),bx:new THREE.Vector3(206,7,76),bp:new THREE.Vector3(168,-1.2,38),sl:U.uSR},cena=new THREE.Group;
 const lamp=[]; for(let s=0;s<150;s+=17) lamp.push([s,3.6]);
 R=await rio(c,{G,sala,lamp:[]}); { const l=lamp.map(([s])=>{ const [x,y]=R.L.ponto(s,2.4); return [x,2.2,-y,2.2,1.25,.5]; }); R.agua.todas=l; }
 // paredes de teste
 { const p=[],ix=[],N=R.L.N; for(const sg of [1,-1]){ const o=p.length/3; for(let i=0;i<=N;i++){ const s=R.L.S[i%N],[x,y]=R.L.ponto(s,sg*R.L.em(s).w); p.push(x,-4,-y,x,4,-y); if(i<N){ const a=o+i*2; ix.push(a,a+1,a+2,a+1,a+3,a+2); } } } const q=new THREE.BufferGeometry; q.setAttribute('position',new THREE.Float32BufferAttribute(p,3)); q.setIndex(ix); q.computeVertexNormals(); cena.add(new THREE.Mesh(q,new THREE.MeshBasicMaterial({color:0x2a221c,side:THREE.DoubleSide}))); } G.add(cena); c.ok();
 R.aoVolta=v=>{ R.segue(v); salva(['rio','rio2','rio3'][v]); }; R.aoFraco=()=>obje('');R.aoAlvo=()=>{ obje('Prenda o arpão na argola da comporta'); }; { const m=new THREE.Mesh(new THREE.TorusGeometry(.28,.06,8,20),new THREE.MeshBasicMaterial({color:0xffc040})); m.position.copy(R.comporta); G.add(m); } R.aoFim=()=>{ g.fim=1; g.acabou=1; c.preto(); };
 function monta(cp){ g=c.g(); T=c.T(); M.usa(6); nele=1; Object.assign(g,{temCam:1,bilhete:1,pass:1,nucleo:1,lanca:1,prT:-9,fim:0,acabou:0}); j.preso=2; H.mira.on=1; j.lant=false; R.comeca(ORD.indexOf(cp)); obje('Acerte a válvula acesa com o arpão'); S.musica('fuga',.5,1); }
 function passo(dt){ T=c.T(); j.preso=2; R.passo(dt); if(R.b.raiz.visible){ U.uPp.value.set(...P3(R.b.x+Math.sin(R.b.dir)*1.5,R.b.y+Math.cos(R.b.dir)*1.5,R.b.z+.5)); const k=R.b.boca*R.b.brasa; U.uPc.value.setRGB(1.6*k,.55*k,.10*k); } }
 const luzes=()=>{ U.uSR.value.set(1,1); X.amb.setRGB(.17,.12,.08); };
 return {G,velhos:[],sala:cena,soltos:[],mon:{get x(){return R.b.x;},get y(){return R.b.y;},get z(){return R.b.z;},est:'rio'},oc:new THREE.Group,gente:[],monta,passo,luzes,camera:R.camera,marcas:()=>[],mapa:()=>({}),inv:()=>[],mata:async()=>{ await c.espera(1.6); },dicaMorte:'Saia da frente dos pilares e guarde o arpão para quando a válvula acender.',semLant:()=>1,vistas:[[162,-35,1.57]],R}; }

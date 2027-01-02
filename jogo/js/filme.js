// Cinema: a camera sai da cabeca dele, com cortes, e volta. Usado por todos os capitulos.
import {P3} from './mundo.js'; import * as H from './hud.js'; import {op} from './opcoes.js';
const sm=x=>{x=Math.min(Math.max(x,0),1);return x*x*(3-2*x);};
export function cinema(c){ const g=()=>c.g();
 function filme(pl){ const q=c.seq(); return new Promise(r=>{ const d=pl.reduce((a,p)=>a+p.d,0); g().filme={pl,t:c.T(),i:-1,d,r}; c.larga(); H.J.classList.add('cine','filme'); const b=document.getElementById('ci_pula'); b.hidden=false; b.onclick=()=>{ const f=g().filme; if(f&&q===c.seq()) f.pula=1; }; }); }
 function corta(){ const f=g().filme; if(!f) return; g().filme=null; c.solta(); f.r(); }
 const P=(p,k)=>typeof p==='function'?p(k):p,mix=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k);
 function camera(cam){ const f=g().filme; if(!f) return false; const T=c.T(); let t=T-f.t; if(f.pula||t>=f.d){ for(const p of f.pl) if(!p.foi){ p.foi=1; p.ini?.(); } corta(); return false; } let i=0; while(t>=f.pl[i].d) t-=f.pl[i++].d; for(let n=0;n<=i;n++) if(!f.pl[n].foi){ f.pl[n].foi=1; f.pl[n].ini?.(); } const p=f.pl[i],k=sm(t/p.d)*.5+t/p.d*.5,a=p.a2?mix(P(p.a,k),P(p.a2,k),k):P(p.a,k),b=p.b2?mix(P(p.b,k),P(p.b2,k),k):P(p.b,k); const w=.004; f.rente=p.rente; f.lp=p.lp; cam.position.set(...P3(a[0]+Math.sin(T*1.1)*w,a[1]+Math.sin(T*1.4)*w,a[2]+Math.sin(T*1.7)*w)); cam.up.set(0,1,0); cam.lookAt(...P3(...b)); const tr=c.tremor()**2*op.tremor/100; cam.rotateX(Math.sin(T*47)*.03*tr); cam.rotateZ(Math.sin(T*53)*.02*tr); if(cam.fov!==(p.fov||48)){ cam.fov=p.fov||48; cam.updateProjectionMatrix(); } cam.updateMatrixWorld(); f.luz=p.luz||0; return true; }
 return {filme,corta,camera,luz:()=>g().filme?.luz||0}; }

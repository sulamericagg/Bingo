// Braco que anda sozinho: procura onde agarrar no cenario de verdade (raio contra a sala), prende, estica, solta e procura de novo.
// E goma: para soltar demora. A ponta fica colada, o braco estica e afina, a cola sobe em fios e so entao estala.
// Nao tem animacao gravada. Serve para qualquer criatura: quem usa so informa a raiz do braco e para onde o corpo quer ir.
import * as THREE from 'three';
const V=THREE.Vector3,cl=(x,a,b)=>Math.min(Math.max(x,a),b),sm=x=>{x=cl(x,0,1);return x*x*(3-2*x);},a=new V,b=new V,c=new V,rnd=()=>Math.random()*2-1;
export class Braco{
  constructor({alc=2.7,ideal=1.55,rap=.24}={}){ this.alc=alc;this.ideal=ideal;this.rap=rap; this.p=new V;this.pa=new V;this.n=new V(0,1,0);this.o=new V;this.d=new V;this.dn=new V;this.zera(); }
  zera(){ this.st='livre';this.t=0;this.idade=0;this.esp=Math.random()*.15;this.m=null;this.ms=1e9;this.k=0;this.ck=Math.random()*.3; }
  get preso(){ return this.st==='preso'; }
  nota(h,dir,mv,outros){ let s=Math.abs(h.d-this.ideal)*.55-dir.dot(mv)*.55; for(const q of outros) if(q!==this&&q.st!=='livre'){ const e=(q.st==='vai'?q.d:q.p).distanceTo(h.p); if(e<.7) s+=(.7-e)*1.6; } return s; }
  sonda(raiz,pref,mv,raio,outros,esp=.75){ a.copy(pref).addScaledVector(mv,.55).add(b.set(rnd()*esp,rnd()*esp,rnd()*esp)).normalize(); const h=raio.atira(raiz,a,this.alc*.96); if(!h||h.d<.45) return; const s=this.nota(h,a,mv,outros); if(s<this.ms){ this.ms=s;this.m=h; } }
  // ja nasce agarrado
  gruda(raiz,pref,mv,raio,outros){ this.zera(); for(let i=0;i<14;i++) this.sonda(raiz,pref,mv,raio,outros); if(this.m){ this.p.copy(this.m.p);this.n.copy(this.m.n);this.st='preso';this.k=1;this.idade=Math.random()*2; } this.m=null;this.ms=1e9; }
  solta(){ if(this.st==='livre') return; this.st='livre';this.esp=.05+Math.random()*.12;this.m=null;this.ms=1e9; }
  // comeca a descolar; quanto mais depressa o corpo anda, menos a cola aguenta
  larga(mv){ if(this.st==='vai') return this.solta(); if(this.st!=='preso') return; this.st='cola';this.t=0;this.pa.copy(this.p);this.dur=(.62-.38*Math.min(1,mv.length()))*(.75+.5*Math.random()); }
  // raiz e ponta: mundo. mv: para onde o corpo vai (tamanho 0..1). pode: se e hora de trocar de apoio
  passo(dt,raiz,ponta,pref,mv,raio,outros,pode,quer=true){ if(!quer){ if(this.st==='livre') return null; this.larga(mv); if(this.st==='livre') return null; } const D=this.p.distanceTo(raiz); this.k+=((this.st==='livre'?0:1)-this.k)*(1-Math.exp(-dt*(this.st==='livre'?9:16)));
    if(this.st==='livre'){ this.esp-=dt; for(let i=0;i<2;i++) this.sonda(raiz,pref,mv,raio,outros); if(this.esp<=0&&this.m){ this.o.copy(ponta);this.d.copy(this.m.p);this.dn.copy(this.m.n);this.t=0;this.st='vai';this.m=null;this.ms=1e9; } return null; }
    if(this.st==='vai'){ this.t=Math.min(1,this.t+dt/(this.rap*(.7+.3*this.o.distanceTo(this.d)))); const k=sm(this.t); this.p.copy(this.o).lerp(this.d,k).addScaledVector(this.dn,Math.sin(Math.PI*k)*.34); this.n.lerp(this.dn,k).normalize(); if(this.t>=1){ this.p.copy(this.d);this.n.copy(this.dn);this.st='preso';this.idade=0; return 'agarrou'; } if(this.d.distanceTo(raiz)>this.alc*1.15) this.solta(); return null; }
    if(this.st==='cola'){ const De=this.pa.distanceTo(raiz); this.t+=dt/this.dur*(De>this.alc?1+2.5*(De/this.alc-1):1); const k=Math.min(1,this.t),f=k*k*k; c.copy(raiz).sub(this.pa).divideScalar(De||1); this.p.copy(this.pa).addScaledVector(this.n,.01+.07*k*k+.16*f).addScaledVector(c,f*.22*De); if(k>=1||De>this.alc*1.5){ this.est=De; this.solta(); return 'estalou'; } return null; }
    this.idade+=dt; c.copy(this.p).sub(raiz).divideScalar(D||1); const tras=mv.lengthSq()>.01&&c.dot(mv)/mv.length()<-.35&&D>this.ideal*.7;
    if((this.ck-=dt)<0){ this.ck=.25+Math.random()*.1; const h=raio.atira(raiz,c,D-.12); this.tapado=!!h; } // passou alguma coisa no meio do braco: larga, nao atravessa
    if(this.tapado){ this.tapado=0; this.est=D; this.solta(); return 'estalou'; } if(D>this.alc){ this.larga(mv); return 'rompeu'; }
    if(pode&&(tras||this.idade>3.5&&Math.random()<dt*.35)){ this.larga(mv); return 'largou'; } return null; }
}

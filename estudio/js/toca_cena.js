// Toca uma cena do ChoccoFun Estudio. Nao importa nada: serve no Estudio e no jogo.
// Coordenadas da planta, iguais as do jogo: x leste, y norte, z altura, em metros. Giro "a": 0 olha o norte, cresce para o leste.
// Rotacoes da camera e dos ossos sao quaternions [x,y,z,w] no espaco do three (x leste, y altura, z sul).
export const cl=(x,a,b)=>Math.min(b,Math.max(a,x)), mix=(a,b,k)=>a+(b-a)*k, sm=x=>{x=cl(x,0,1);return x*x*(3-2*x);};
const dif=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a)); export const giro=(a,b,k)=>a+dif(a,b)*k;
export const slerp=(a,b,k)=>{ let c=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3],s=1; if(c<0){c=-c;s=-1;} let p,q; if(c>.9995){p=1-k;q=k;} else { const o=Math.acos(c),i=Math.sin(o); p=Math.sin((1-k)*o)/i;q=Math.sin(k*o)/i; } q*=s; const r=[a[0]*p+b[0]*q,a[1]*p+b[1]*q,a[2]*p+b[2]*q,a[3]*p+b[3]*q],n=Math.hypot(...r)||1; return r.map(v=>v/n); };
export const qmul=(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];
// graus em x, y, z -> quaternion (ordem XYZ do three)
export const euler=(x=0,y=0,z=0)=>{ const g=Math.PI/360,a=Math.sin(x*g),A=Math.cos(x*g),b=Math.sin(y*g),B=Math.cos(y*g),c=Math.sin(z*g),C=Math.cos(z*g); return [a*B*C+A*b*c,A*b*C-a*B*c,A*B*c+a*b*C,A*B*C-a*b*c]; };
const ID=[0,0,0,1];

// ---------------------------------------------------------------- camera
// amostra: [t, x,y,z, qx,qy,qz,qw, fov]. "suave" 0..1 tira o tremor sem atrasar o movimento.
const cacheS=new WeakMap;
export function suaviza(am,s){ if(!(s>0)||am.length<3) return am; let c=cacheS.get(am); if(!c) cacheS.set(am,c={}); const ch=s.toFixed(2); if(c[ch]) return c[ch]; const sg=.03+s*.32,R=sg*2.4,o=[]; let i0=0;
  for(let i=0;i<am.length;i++){ const t=am[i][0],r=Math.min(R,t-am[0][0]+1e-6,am.at(-1)[0]-t+1e-6); while(am[i0][0]<t-R) i0++; let w=0; const a=[0,0,0,0,0,0,0,0,0],q0=am[i]; for(let j=i0;j<am.length&&am[j][0]<=t+r;j++){ const b=am[j],d=b[0]-t; if(d<-r) continue; const k=Math.exp(-d*d/(2*sg*sg)); w+=k; const g=b[4]*q0[4]+b[5]*q0[5]+b[6]*q0[6]+b[7]*q0[7]<0?-k:k; for(let n=1;n<4;n++) a[n]+=b[n]*k; for(let n=4;n<8;n++) a[n]+=b[n]*g; a[8]+=b[8]*k; } for(let n=1;n<9;n++) a[n]/=w; const n=Math.hypot(a[4],a[5],a[6],a[7])||1; for(let m=4;m<8;m++) a[m]/=n; a[0]=t; o.push(a); }
  return c[ch]=o; }
const acha=(l,t)=>{ let a=0,b=l.length-1; while(a<b){ const m=(a+b+1)>>1; if((l[m][0]??l[m].t)<=t) a=m; else b=m-1; } return a; };
export function amostra(am,t){ if(!am?.length) return null; const i=acha(am,t),a=am[i],b=am[i+1]; if(!b||t<=a[0]) return {p:[a[1],a[2],a[3]],q:a.slice(4,8),fov:a[8]}; const k=cl((t-a[0])/Math.max(1e-6,b[0]-a[0]),0,1); return {p:[mix(a[1],b[1],k),mix(a[2],b[2],k),mix(a[3],b[3],k)],q:slerp(a.slice(4,8),b.slice(4,8),k),fov:mix(a[8],b[8],k)}; }
export const noTempo=(l,t)=>l.find(p=>t>=p.ini&&t<p.ini+p.dur)||null;

// ---------------------------------------------------------------- corpo
// quadro: {t,x,y,z,a,jeito,pose:{q:{osso:[..]},qd:[dx,dy,dz],mE,mD},olhar:[x,y,z]|null}. "jeito" diz como se chega ATE ele:
// suave, andar, correr, seco (fica parado e troca de uma vez)
const PASSO={andar:1.35,correr:2.3}; const PARADO={q:{},qd:[0,0,0],mE:'solta',mD:'solta'};
export function corpoEm(ch,t){ if(!ch?.length) return null; const i=acha(ch,t),a=ch[i],b=ch[i+1],pa=a.pose||PARADO; const fixo={x:a.x,y:a.y,z:a.z||0,a:a.a||0,q:pa.q||{},qd:pa.qd||[0,0,0],mE:pa.mE||'solta',mD:pa.mD||'solta',olhar:a.olhar||null,vOlhar:a.olhar?1:0,passo:null,v:0}; if(!b||t<=a.t||b.jeito==='seco') return fixo;
  const d=b.t-a.t,u=cl((t-a.t)/d,0,1),L=Math.hypot(b.x-a.x,b.y-a.y),pb=b.pose||PARADO,anda=(b.jeito==='andar'||b.jeito==='correr')&&L>.15; let k=anda?u:sm(u),kp=sm(u); const r={...fixo};
  if(anda){ const s=Math.min(.25,.35/d); k=u<s?u*u/(2*s*(1-s)):u>1-s?1-(1-u)*(1-u)/(2*s*(1-s)):(u-s/2)/(1-s); const rumo=Math.atan2(b.x-a.x,b.y-a.y),ent=Math.min(.3,.35/d); r.a=u<ent?giro(a.a||0,rumo,sm(u/ent)):u>1-ent?giro(rumo,b.a||0,sm((u-1+ent)/ent)):rumo; const f=sm(Math.min(u,1-u)*d/.3); r.passo={tipo:b.jeito,fase:L*k/PASSO[b.jeito],f}; r.v=L/d; kp=cl((u-.5)*3+.5,0,1); kp=sm(kp); } else r.a=giro(a.a||0,b.a||0,k);
  r.x=mix(a.x,b.x,k);r.y=mix(a.y,b.y,k);r.z=mix(a.z||0,b.z||0,k); r.q={}; for(const o of new Set([...Object.keys(pa.q||{}),...Object.keys(pb.q||{})])) r.q[o]=slerp(pa.q[o]||ID,pb.q[o]||ID,kp); const A=pa.qd||[0,0,0],B=pb.qd||[0,0,0]; r.qd=A.map((v,n)=>mix(v,B[n],kp)); if(kp>.5){ r.mE=pb.mE||'solta';r.mD=pb.mD||'solta'; }
  if(a.olhar&&b.olhar){ r.olhar=a.olhar.map((v,n)=>mix(v,b.olhar[n],kp)); r.vOlhar=1; } else if(a.olhar||b.olhar){ r.olhar=a.olhar||b.olhar; r.vOlhar=a.olhar?1-kp:kp; }
  if(r.passo) r.q=passada(r.q,r.passo,r.qd); return r; }
// passada pronta por cima da pose: pernas, balanco dos bracos e sobe e desce do quadril
export function passada(q,{tipo,fase,f},qd){ const c=tipo==='correr',p=fase*2*Math.PI,s=Math.sin(p),o={...q},G=(n,x,y=0,z=0,forca=f)=>{o[n]=slerp(o[n]||ID,euler(x,y,z),forca);}; const P=(w)=>{ const e=Math.sin(w),j=Math.max(0,Math.sin(w+1.9)); return [-(c?42:25)*e-(c?10:0),(c?22:5)+(c?85:52)*j,(c?6:0)+12*Math.sin(w+.6)]; }; const [a1,a2,a3]=P(p),[b1,b2,b3]=P(p+Math.PI); G('coxaE',a1);G('canelaE',a2);G('peE',a3);G('coxaD',b1);G('canelaD',b2);G('peD',b3);
  const br=c?38:22,co=c?-85:-14; G('bracoE',br*s,0,6,f*.85);G('bracoD',-br*s,0,-6,f*.85);G('antebracoE',co-8*s,0,0,f*.85);G('antebracoD',co+8*s,0,0,f*.85); G('coluna',c?12:3,0,0,f*.7);G('peito',0,(c?9:5)*s,0,f*.7); qd[1]+=f*((c?-.05:-.022)+(c?.045:.018)*Math.cos(2*p)); return o; }

// ---------------------------------------------------------------- rosto
// captura.rosto: {canais:[nomes],t:[..],b:[[..]..],r:[[qx,qy,qz,qw]..],p:[[x,y,z]..]}; captura.volume: {fps,v:[0..1]}
export function rostoEm(c,t){ if(!c) return null; t-=(c.ajuste||0)/1000; const r=c.rosto; if(r?.t?.length){ let a=0,b=r.t.length-1; while(a<b){ const m=(a+b+1)>>1; if(r.t[m]<=t) a=m; else b=m-1; } const n=Math.min(a+1,r.t.length-1),k=n>a?cl((t-r.t[a])/(r.t[n]-r.t[a]),0,1):0,o={}; r.canais.forEach((c_,i)=>o[c_]=mix(r.b[a][i],r.b[n][i],k)); return {b:o,cabeca:slerp(r.r[a],r.r[n],k),quadro:a+(k>.5&&n>a?1:0)}; }
  if(c.volume){ const i=Math.max(0,Math.floor(t*c.volume.fps)),v=c.volume.v[i]||0; return {b:{jawOpen:Math.min(.75,v*1.1),mouthFunnel:v*.25},cabeca:ID,quadro:-1}; } return null; }

// ---------------------------------------------------------------- acontecimentos
// {id,t,dur,acao,texto,pos:[x,y,z],alvo,para:[x,y,z],som,forca}
export function efeitosEm(ev,t){ const r={abre:{},move:{},luz:1,treme:0,fumaca:[],textos:[]}; for(const e of [...ev].sort((a,b)=>a.t-b.t)){ const u=t-e.t,d=Math.max(.05,e.dur||1); if(u<0) continue; const k=sm(u/d); switch(e.acao){ case 'abre': if(e.alvo) r.abre[e.alvo]=mix(r.abre[e.alvo]||0,1,k); break; case 'fecha': if(e.alvo) r.abre[e.alvo]=mix(r.abre[e.alvo]??1,0,k); break; case 'apaga': r.luz=mix(r.luz,0,cl(u/Math.min(d,.25),0,1)); break; case 'acende': r.luz=mix(r.luz,1,cl(u/Math.min(d,.25),0,1)*(u<.5&&Math.sin(u*70)>.2?.4:1)); break; case 'pisca': if(u<d) r.luz*=Math.sin(u*31)*Math.sin(u*17.3)>.1?.15:1; break; case 'treme': if(u<d) r.treme=Math.max(r.treme,(e.forca||.5)*(1-u/d)); break; case 'fumaca': if(u<d+4) r.fumaca.push({id:e.id,pos:e.pos||[0,0,0],idade:u,dur:d,forca:e.forca||.5}); break; case 'move': if(e.alvo&&e.para) r.move[e.alvo]={para:e.para,k}; break; } if(u<Math.max(d,1.6)) r.textos.push(e); } return r; }

// ---------------------------------------------------------------- cena inteira
export const duracao=c=>Math.max(0,...[...(c.planos||[]),...(c.falas||[]),...(c.legendas||[])].map(p=>p.ini+p.dur),...(c.eventos||[]).map(e=>e.t+(e.dur||0)),...(c.elenco||[]).flatMap(a=>(a.chaves||[]).map(k=>k.t)));
/* Uso no jogo, com o que sai de tools/cena_importa.py:
     const cena=await (await fetch('assets/cenas/minha/cena.json')).json();
     const tc=new TocaCena(cena,{ator:a=>({poe(corpo){},rosto(r){}}), legenda:(quem,texto,dur)=>H.legenda(nome(quem),texto,dur), toca:(f,desde)=>{}, evento:e=>{}, efeitos:r=>{}});
     a cada quadro:  if(!tc.passo(dt,mo.cam)) acabou();
   A "camera" e uma PerspectiveCamera do three. Nada aqui cria objeto: quem desenha e o jogo. */
export class TocaCena{
  constructor(cena,o={}){ this.c=cena; this.o=o; this.t=0; this.dur=cena.dur??duracao(cena); this.at=(cena.elenco||[]).map(a=>({a,v:o.ator?.(a)})); this.foi=new Set; }
  vai(t){ this.t=t; this.foi.clear(); for(const l of ['falas','legendas','eventos']) for(const e of this.c[l]||[]) if((e.ini??e.t)<t) this.foi.add(e.id); }
  passo(dt,cam){ this.t+=dt; const t=this.t,c=this.c,o=this.o,novo=(l,f)=>{ for(const e of l||[]) if((e.ini??e.t)<=t&&!this.foi.has(e.id)){ this.foi.add(e.id); f?.(e); } }; novo(c.falas,f=>o.toca?.(f,t-f.ini)); novo(c.legendas,l=>o.legenda?.(l.quem,l.texto,l.dur)); novo(c.eventos,o.evento);
    for(const {a,v} of this.at) if(v){ v.poe?.(corpoEm(a.chaves,t),t); const f=(c.falas||[]).find(f=>f.ator===a.id&&t>=f.ini&&t<f.ini+f.dur); v.rosto?.(f&&c.capturas?.[f.captura]?rostoEm(c.capturas[f.captura],t-f.ini+(f.entra||0)):null); }
    const e=efeitosEm(c.eventos||[],t); o.efeitos?.(e); if(cam) this.camera(cam,t,e.treme); return t<this.dur; }
  camera(cam,t=this.t,treme=0){ const p=noTempo(this.c.planos||[],t)||this.ult||this.c.planos?.[0]; if(!p?.camera) return null; this.ult=p; const s=amostra(p.camera,cl(t-p.ini,0,p.dur)); if(!s) return null; cam.position.set(s.p[0],s.p[2],-s.p[1]); cam.quaternion.set(...s.q); if(treme){ cam.rotateX(Math.sin(t*47)*.03*treme); cam.rotateZ(Math.sin(t*53)*.02*treme); } if(Math.abs(cam.fov-s.fov)>.01){ cam.fov=s.fov; cam.updateProjectionMatrix(); } cam.updateMatrixWorld?.(); return p; } }
// Versao para o cinema() que o jogo ja tem (js/filme.js). Perde a inclinacao lateral e o zoom no meio do plano.
export function paraFilme(cena){ const inv=k=>{ let a=0,b=1; for(let i=0;i<22;i++){ const m=(a+b)/2; if(sm(m)*.5+m*.5<k) a=m; else b=m; } return (a+b)/2; }; return (cena.planos||[]).map(p=>{ const em=k=>amostra(p.camera,inv(k)*p.dur),frente=([x,y,z,w])=>[-2*(x*z+w*y),2*(x*x+y*y)-1,-2*(y*z-w*x)]; return {d:p.dur,fov:em(0).fov,a:k=>em(k).p,b:k=>{ const s=em(k),f=frente(s.q); return [s.p[0]+f[0]*3,s.p[1]-f[1]*3,s.p[2]+f[2]*3]; }}; }); }

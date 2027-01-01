// Colisao e alturas. Coordenadas da planta: x leste, y norte, z altura. No three: (x, z, -y).
export const P3=(x,y,z=0)=>[x,z,-y];
const SET={1:{B:[],C:[]},2:{B:[],C:[]},3:{B:[],C:[]}}; let B=SET[1].B,C=SET[1].C; export let caixas=B; export function usa(n){ SET[n]??={B:[],C:[]}; B=caixas=SET[n].B; C=SET[n].C; nset=n; } let nset=1; export const altura={}; export const cx=(x0,y0,x1,y1,z0=0,z1=9,o={})=>{const b={x0,y0,x1,y1,z0,z1,on:true,...o};B.push(b);return b;};export const ci=(x,y,r,z0=0,z1=9)=>C.push({x,y,r,z0,z1});
// recepcao: paredes em arco, palco de meia-lua (1,2 m) com escadaria em leque, balcao abaulado
export const PALCO={x:8.3,y:1,r:5.6,h:1.2,a0:55,a1:125,fim:7.85};
const arcoC=(x,y,r,g0,g1,rc,z0,z1,p=.3)=>{const n=Math.ceil(Math.abs(g1-g0)*Math.PI/180*r/p);for(let i=0;i<=n;i++){const t=(g0+(g1-g0)*i/n)*Math.PI/180;ci(x+r*Math.cos(t),y+r*Math.sin(t),rc,z0,z1);}};
cx(-1,-1,0,17);cx(-1,-1,18.3,0);cx(-1,16,18.3,17);cx(18,-1,18.3,6.5);cx(18,9.5,18.3,17);cx(17.85,6.3,18.35,6.68);cx(17.85,9.32,18.35,9.7);
arcoC(16,2,2.3,-90,0,.3);arcoC(2,2,3,180,270,1);arcoC(3,10.6,4,90,180,1);arcoC(15,10.6,3.3,0,90,.3);arcoC(9,8.593,8.407,38.5,141.5,1);ci(3.02,13.42,.34);ci(14.98,13.42,.34);
{const p=PALCO,z=p.h+1.1;arcoC(p.x,p.y,p.r-.07,0,p.a0,.1,0,z,.15);arcoC(p.x,p.y,p.r-.07,p.a1,180,.1,0,z,.15);cx(2.67,0,2.87,1,0,z,{vaza:1});cx(13.73,0,13.93,1,0,z,{vaza:1});for(const g of[p.a0,p.a1])for(let r=p.r;r<=8.16;r+=.15){const t=g*Math.PI/180;ci(p.x+r*Math.cos(t),p.y+r*Math.sin(t),.12,0,z);}}
arcoC(9,17.2,4.52,236,304,.38);ci(5.66,13.98,.38);ci(12.34,13.98,.38);ci(5.66,14.5,.38);ci(12.34,14.5,.38);ci(6.05,13.62,.4);ci(11.95,13.62,.4);cx(5.6,13.9,12.4,15.9);cx(0,9.35,.3,10.25);
ci(7.35,3.55,.8,1.2,1.7);ci(8.95,2.85,.5,1.2,1.7);ci(6.35,4.55,.42,1.2,1.7);ci(7.75,3.65,.75,1.2,1.7);
cx(.2,3.5,1.0,5.7);ci(4.5,13.6,.3);ci(13.5,13.6,.3);cx(15.33,3.2,15.47,6.9,0,9,{vaza:1});cx(15.33,9.2,15.47,13.4,0,9,{vaza:1});cx(15.4,3.13,18,3.27,0,9,{vaza:1});
cx(15.2,7.8,15.6,8.1);cx(15.2,8.88,15.6,9.2);export const cat1=cx(15.3,8.05,15.5,8.9),cat2=cx(15.3,6.85,15.5,7.82);
// corredor
export const portaA=cx(25.55,6.4,26.0,9.6);portaA.on=false;ci(8.55,4.35,.42,1.2,1.7);
cx(18.3,6.2,19.4,6.5);cx(20.6,6.2,26,6.5);cx(18.3,9.5,22.45,9.8);cx(23.6,9.5,26,9.8);
// casa da caldeira (norte) e torrefacao (sul)
cx(18.3,9.8,18.6,16);cx(25.5,9.8,25.7,16);cx(18.3,15.8,26,16.2);cx(18.6,15,23,15.8);cx(19.2,13.15,22.78,15.05);cx(23,15.25,25.5,15.8);cx(18.7,9.9,20.35,10.65);ci(24.95,12.45,.45);ci(19,12.1,.29);ci(19.65,12,.29);
cx(18.6,11.4,22.35,11.48,-1,1,{vaza:1});cx(23.75,11.4,25.5,11.48,-1,1,{vaza:1});cx(22.25,11.4,22.35,12.7,-1,1,{vaza:1});cx(23.75,11.4,23.85,12.7,-1,1,{vaza:1});
cx(18.3,0,18.6,6.2);cx(25.5,0,25.7,6.2);cx(18.3,-.3,26,.2);arcoC(19.9,1.5,2.3,180,270,1);arcoC(24.2,1.5,2.3,270,360,1);cx(22.25,4.45,24.55,6.2);cx(22.6,4.0,24.2,4.7,0,.8);cx(21.45,5.45,22.3,6.2);cx(18.55,1.2,18.8,4.4);cx(21,.2,23.4,.97);cx(24.35,1.9,25.5,3.6);ci(20,.75,.5);cx(24.6,6.4,25.4,6.6);
cx(22.28,6.5,23.12,7.08);
// peneira
cx(25.7,-1,26,6.5);cx(25.7,9.5,26,17);cx(25,-1,57,0);cx(25,16,57,17);cx(56,-1,57,6.5);cx(56,9.5,57,17);export const porta3=cx(55.95,6.4,57,9.6);
for(const x of[39.4,42.6])for(const y of[2.2,13.8])cx(x-.24,y-.24,x+.24,y+.24);
for(const x of[50,52])for(const y of[2.6,5.6,10.4,13.6])cx(x-.1,y-.1,x+.1,y+.1,0,2.9);
cx(44.9,.25,49.9,.37,0,9);cx(46.4,1.73,49.95,1.85,0,9);cx(44.9,1.73,46.4,1.85,0,2.2);   // corrimao da escada
cx(46.6,.35,49.9,1.78,0,1.0,{escada:1});
cx(49.83,2.05,49.95,16,2.9,4.2);cx(52.05,0,52.17,16,2.9,4.2);
cx(51.04,.3,51.66,15.7,2.9,4.6);ci(32,15.5,.34);cx(32.9,15.8,33.4,16);ci(51.3,15.55,.2);
for(const [x,y] of [[28.6,13.7],[53.9,14.3],[45.6,14.2],[29.2,2.2]]) cx(x-1.02,y-.84,x+1.02,y+.84,0,2.2);
for(const [x,y,h] of [[30.6,14.9,.72],[36,11.9,.76],[47.2,3.6,.76],[33,1,.72],[37.6,.9,.72],[54.6,1.2,.76],[38.2,15.1,.72],[44,15.2,.72]]) cx(x-.74,y-.6,x+.74,y+.6,0,h,{saco:1});
for(const [x,y] of [[35.6,3.4],[46.6,11.2]]) cx(x-.8,y-.72,x+.8,y+.72,0,1.24,{saco:1});   // engradados: escondem o jogador
for(const [x,y] of [[31.55,14.25],[36.95,12.75],[47.75,10.35]]) ci(x,y,.24,0,.6);
for(const b of [[34.9,15.5,35.9,16,1.8],[35.95,15.5,37.3,16,2],[40.5,15.25,42.3,16,.9],[34.55,.15,36.35,.85,.9],[39.3,.25,40.5,1,1],[42.1,.3,42.9,1,.8],[26,10.25,26.8,11.45,.6],[47.3,14.65,47.9,15.15,.4]]) cx(b[0],b[1],b[2],b[3],0,b[4]);
for(const [x,y,r,h] of [[42.55,15.05,.2,.6],[47.25,15.5,.33,.9],[47.95,15.58,.33,.9],[41,.42,.27,.7],[27.1,12.3,.26,.9],[26.95,15.1,.6,.4],[26.7,1,.45,.4],[51,1.05,.38,.4]]) ci(x,y,r,0,h);
for(const [x,y] of [[27,5.4],[27,4.6],[48.9,14.9],[55.2,4.5],[55.3,5.4],[43.6,.8]]) ci(x,y,.33,0,.95);
cx(53.5,2,55.1,3.8);cx(55.84,4.9,56,6);
export function chao(x,y,z){ if(nset>2) return altura[nset](x,y,z); let h=0; if(x>18.45&&x<25.6&&y>9.9&&y<15.9) return y<11.5?0:y<12.55?-.75*Math.min(1,(y-11.5)/1.02):-.75; if(x<15){ const p=PALCO,d=y<p.y?Math.abs(x-p.x):Math.hypot(x-p.x,y-p.y),g=Math.atan2(y-p.y,x-p.x)*180/Math.PI; if(d<p.r) return p.h; if(d<p.fim&&g>p.a0-2&&g<p.a1+2) return Math.min(p.h,Math.max(0,1.05-.5*(d-5.75))); return 0; } if(x>44.9&&x<49.95&&y>.3&&y<1.8){ const s=3*(x-44.9)/5; if(s<z+.6) h=Math.max(h,s);} if(x>49.85&&x<52.15&&y>0&&y<16&&z>2.3) h=Math.max(h,3); return x>56.2?0:h; }
export const metal=(x,y,z)=>nset>2?(altura.metal?.[nset]?.(x,y,z)??z>.1):x>26&&z>.15;
export function move(p,dx,dy,r=.3,alt=1.7){ const PZ=p.zs??p.z; const n=Math.max(1,Math.ceil(Math.hypot(dx,dy)/.1)); for(let i=0;i<n;i++){ p.x+=dx/n;p.y+=dy/n; for(let k=0;k<3;k++){ let mexeu=false; for(const b of B){ if(!b.on||b.z1<PZ+.3||b.z0>PZ+alt) continue; if(b.escada&&p.y>.3&&p.y<1.8&&(PZ>.5||p.x<46.9)) continue; const qx=Math.min(Math.max(p.x,b.x0),b.x1),qy=Math.min(Math.max(p.y,b.y0),b.y1); let ex=p.x-qx,ey=p.y-qy,d=Math.hypot(ex,ey); if(d<r){ if(d<1e-5){ const a=[p.x-b.x0,b.x1-p.x,p.y-b.y0,b.y1-p.y],j=a.indexOf(Math.min(...a)); if(j===0)p.x=b.x0-r; else if(j===1)p.x=b.x1+r; else if(j===2)p.y=b.y0-r; else p.y=b.y1+r; } else { p.x=qx+ex/d*r;p.y=qy+ey/d*r; } mexeu=true; } }
  for(const c of C){ if(c.z1<PZ+.3||c.z0>PZ+alt) continue; const ex=p.x-c.x,ey=p.y-c.y,d=Math.hypot(ex,ey)||1e-4; if(d<r+c.r){ p.x=c.x+ex/d*(r+c.r);p.y=c.y+ey/d*(r+c.r);mexeu=true; } } if(!mexeu) break; } } }
export function ve(x0,y0,z0,x1,y1,z1){ const n=Math.ceil(Math.hypot(x1-x0,y1-y0)/.2); for(let i=1;i<n;i++){ const t=i/n,x=x0+(x1-x0)*t,y=y0+(y1-y0)*t,z=z0+(z1-z0)*t; for(const b of B) if(b.on&&!b.escada&&!b.vaza&&x>b.x0&&x<b.x1&&y>b.y0&&y<b.y1&&z>b.z0&&z<b.z1) return false; } return true; }
// malha de navegacao do monstro (peneira)
const G=.5,NX=60,NY=32,X0=26; let grade=null;
export function prepNav(r=1.0){ grade=new Uint8Array(NX*NY); for(let j=0;j<NY;j++)for(let i=0;i<NX;i++){ const x=X0+(i+.5)*G,y=(j+.5)*G; let l=x>26+r&&x<56-r&&y>r&&y<16-r?1:0; for(const b of B) if(l&&b.z0<1.5&&(b.on||b===porta3)){ const ex=x-Math.min(Math.max(x,b.x0),b.x1),ey=y-Math.min(Math.max(y,b.y0),b.y1); if(ex*ex+ey*ey<r*r) l=0; } for(const c of C) if(l&&c.z0<1.5&&Math.hypot(x-c.x,y-c.y)<r+c.r) l=0; if(l&&x>43.9&&x<50.4&&y<2.9) l=0; grade[j*NX+i]=l; } }
function perto(x,y){ let m=1e9,k=-1; for(let j=0;j<NY;j++)for(let i=0;i<NX;i++) if(grade[j*NX+i]){ const d=(X0+(i+.5)*G-x)**2+((j+.5)*G-y)**2; if(d<m){m=d;k=j*NX+i;} } return k; }
export function rota(x0,y0,x1,y1){ const a=perto(x0,y0),b=perto(x1,y1); const g=new Float32Array(NX*NY).fill(1e9),de=new Int32Array(NX*NY).fill(-1),ab=[a],fe=new Uint8Array(NX*NY); g[a]=0; const h=k=>Math.hypot(k%NX-b%NX,(k/NX|0)-(b/NX|0)); while(ab.length){ let m=0; for(let i=1;i<ab.length;i++) if(g[ab[i]]+h(ab[i])<g[ab[m]]+h(ab[m])) m=i; const k=ab[m]; ab[m]=ab[ab.length-1];ab.pop(); if(k===b) break; if(fe[k]) continue; fe[k]=1; const i=k%NX,j=k/NX|0; for(let dj=-1;dj<2;dj++)for(let di=-1;di<2;di++){ if(!di&&!dj) continue; const u=i+di,v=j+dj; if(u<0||v<0||u>=NX||v>=NY) continue; const q=v*NX+u; if(!grade[q]||fe[q]) continue; if(di&&dj&&(!grade[j*NX+u]||!grade[v*NX+i])) continue; const c=g[k]+(di&&dj?1.414:1); if(c<g[q]){g[q]=c;de[q]=k;ab.push(q);} } }
  const r=[]; let k=b; if(de[b]<0&&a!==b) return r; while(k>=0){ r.push([X0+(k%NX+.5)*G,((k/NX|0)+.5)*G]); if(k===a) break; k=de[k]; } r.reverse(); const o=[]; let i=0; while(i<r.length){ o.push(r[i]); let j=Math.min(r.length-1,i+14); for(;j>i+1;j--) if(livre(r[i],r[j])) break; if(i===r.length-1) break; i=Math.max(i+1,j);} return o; }
function livre(a,b){ const n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.2); for(let i=0;i<=n;i++){ const t=i/n,x=a[0]+(b[0]-a[0])*t,y=a[1]+(b[1]-a[1])*t; if(!grade[(y/G|0)*NX+((x-X0)/G|0)]) return false; } return true; }

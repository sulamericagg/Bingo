// Navegacao fina para criatura comprida: malha de 25 cm, folga ate o obstaculo mais perto e caminho que prefere passar longe das coisas.
const cl=(x,a,b)=>Math.min(Math.max(x,a),b);
export class Nav{
  constructor(x0,y0,x1,y1,g=.25){ this.x0=x0;this.y0=y0;this.g=g;this.nx=Math.ceil((x1-x0)/g);this.ny=Math.ceil((y1-y0)/g);this.f=new Float32Array(this.nx*this.ny); }
  // folga de cada celula. cx: caixas {x0,y0,x1,y1}; ci: circulos {x,y,r}
  prepara(cx,ci,r=.5){ this.r=r; for(let j=0;j<this.ny;j++) for(let i=0;i<this.nx;i++){ const x=this.x0+(i+.5)*this.g,y=this.y0+(j+.5)*this.g; this.f[j*this.nx+i]=this.mede(cx,ci,x,y); } this.cx=cx;this.ci=ci; return this; }
  mede(cx,ci,x,y){ let m=9; for(const b of cx){ const ex=x-cl(x,b.x0,b.x1),ey=y-cl(y,b.y0,b.y1); const d=ex||ey?Math.hypot(ex,ey):-1; if(d<m) m=d; } for(const c of ci){ const d=Math.hypot(x-c.x,y-c.y)-c.r; if(d<m) m=d; } return m; }
  folga(x,y){ return this.mede(this.cx,this.ci,x,y); }
  cel(x,y){ return cl((y-this.y0)/this.g|0,0,this.ny-1)*this.nx+cl((x-this.x0)/this.g|0,0,this.nx-1); }
  ponto(k){ return [this.x0+(k%this.nx+.5)*this.g,this.y0+((k/this.nx|0)+.5)*this.g]; }
  livre(x,y,r=this.r){ let k=this.cel(x,y); if(this.f[k]>r) return [x,y]; let m=1e9,q=-1; for(k=0;k<this.f.length;k++) if(this.f[k]>r){ const [a,b]=this.ponto(k),d=(a-x)**2+(b-y)**2; if(d<m){m=d;q=k;} } return this.ponto(q); }
  reta(a,b,r=this.r){ const L=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.ceil(L/.12)||1; for(let i=0;i<=n;i++) if(this.f[this.cel(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n)]<r) return false; return true; }
  rota(x0,y0,x1,y1){ const a=this.cel(...this.livre(x0,y0)),b=this.cel(...this.livre(x1,y1)),{nx,ny,f}=this,N=nx*ny,g=new Float32Array(N).fill(1e9),de=new Int32Array(N).fill(-1),fe=new Uint8Array(N),H=[]; const h=k=>Math.hypot(k%nx-b%nx,(k/nx|0)-(b/nx|0));
    const poe=(k,v)=>{ let i=H.length; H.push([v,k]); while(i){ const p=(i-1)>>1; if(H[p][0]<=H[i][0]) break; [H[p],H[i]]=[H[i],H[p]]; i=p; } },tira=()=>{ const t=H[0],u=H.pop(); if(H.length){ H[0]=u; let i=0; for(;;){ let m=i,l=2*i+1; if(l<H.length&&H[l][0]<H[m][0]) m=l; if(l+1<H.length&&H[l+1][0]<H[m][0]) m=l+1; if(m===i) break; [H[m],H[i]]=[H[i],H[m]]; i=m; } } return t[1]; };
    g[a]=0;poe(a,h(a)); while(H.length){ const k=tira(); if(k===b) break; if(fe[k]) continue; fe[k]=1; const i=k%nx,j=k/nx|0; for(let dj=-1;dj<2;dj++) for(let di=-1;di<2;di++){ if(!di&&!dj) continue; const u=i+di,v=j+dj; if(u<0||v<0||u>=nx||v>=ny) continue; const q=v*nx+u; if(fe[q]||f[q]<=this.r) continue; const c=g[k]+Math.hypot(di,dj)*(1+1.3*Math.max(0,1.05-f[q])); if(c<g[q]){ g[q]=c;de[q]=k;poe(q,c+h(q)); } } }
    if(a!==b&&de[b]<0) return []; const r=[]; for(let k=b;k>=0;k=de[k]){ r.push(this.ponto(k)); if(k===a) break; } r.reverse(); const o=[]; let i=0; while(i<r.length-1){ let q=Math.min(r.length-1,i+18); while(q>i+1&&!this.reta(r[i],r[q],this.r+.08)) q--; o.push(r[q]); i=q; } return o.length?o:[r[0]]; }
  // empurra um ponto para fora do que ele estiver tocando
  fora(x,y,r=this.r){ for(let n=0;n<4;n++){ let m=0; for(const b of this.cx){ const qx=cl(x,b.x0,b.x1),qy=cl(y,b.y0,b.y1),ex=x-qx,ey=y-qy,d=Math.hypot(ex,ey); if(d<r&&d>1e-5){ x=qx+ex/d*r;y=qy+ey/d*r;m=1; } } for(const c of this.ci){ const ex=x-c.x,ey=y-c.y,d=Math.hypot(ex,ey)||1e-4; if(d<r+c.r){ x=c.x+ex/d*(r+c.r);y=c.y+ey/d*(r+c.r);m=1; } } if(!m) break; } return [x,y]; } }

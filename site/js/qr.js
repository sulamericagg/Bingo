// Gerador de QR Code feito para este site (modo byte, correcao M, versoes 1 a 20). Norma ISO/IEC 18004.
(function(r){'use strict';
const EC=[0,10,16,26,18,24,16,18,22,22,26,30,22,22,24,24,28,28,26,26,26],NB=[0,1,1,1,2,2,4,4,4,5,5,5,8,9,9,10,10,11,13,14,16];
const E=new Uint8Array(512),L=new Uint8Array(256); for(let i=0,x=1;i<255;i++){ E[i]=E[i+255]=x; L[x]=i; x<<=1; if(x&256) x^=0x11d; } const mul=(a,b)=>a&&b?E[L[a]+L[b]]:0;
const bruto=v=>{ let n=(16*v+128)*v+64; if(v>1){ const a=Math.floor(v/7)+2; n-=(25*a-10)*a-55; if(v>6) n-=36; } return n; };
const alinha=v=>{ if(v===1) return []; const n=Math.floor(v/7)+2,t=v*4+17,p=Math.ceil((t-13)/(n*2-2))*2,l=[6]; for(let q=t-7;l.length<n;q-=p) l.splice(1,0,q); return l; };
function resto(d,g){ const o=new Uint8Array(g.length); for(const b of d){ const f=b^o[0]; o.copyWithin(0,1); o[o.length-1]=0; for(let i=0;i<g.length;i++) o[i]^=mul(g[i],f); } return o; }
const gera=n=>{ const g=new Uint8Array(n); g[n-1]=1; let x=1; for(let i=0;i<n;i++){ for(let j=0;j<n;j++){ g[j]=mul(g[j],x); if(j+1<n) g[j]^=g[j+1]; } x=mul(x,2); } return g; };
const MASC=[(x,y)=>(x+y)%2,(x,y)=>y%2,(x,y)=>x%3,(x,y)=>(x+y)%3,(x,y)=>(Math.floor(x/3)+Math.floor(y/2))%2,(x,y)=>x*y%2+x*y%3,(x,y)=>(x*y%2+x*y%3)%2,(x,y)=>((x+y)%2+x*y%3)%2];
function faz(texto){ const by=new TextEncoder().encode(texto); let v=1,cap; for(;;v++){ if(v>20) throw new Error('texto grande demais'); cap=(bruto(v)>>3)-EC[v]*NB[v]; if(by.length+(v<10?2:3)<=cap) break; }
  const bits=[],poe=(x,n)=>{ for(let i=n-1;i>=0;i--) bits.push(x>>>i&1); }; poe(4,4); poe(by.length,v<10?8:16); by.forEach(b=>poe(b,8)); poe(0,Math.min(4,cap*8-bits.length)); while(bits.length%8) bits.push(0); for(let p=0xEC;bits.length<cap*8;p^=0xEC^0x11) poe(p,8);
  const dados=new Uint8Array(cap); bits.forEach((b,i)=>dados[i>>3]|=b<<(7-(i&7)));
  const tot=bruto(v)>>3,nb=NB[v],ec=EC[v],curtos=nb-tot%nb,tam=Math.floor(tot/nb),g=gera(ec),D=[],C=[]; for(let i=0,k=0;i<nb;i++){ const n=tam-ec+(i<curtos?0:1),d=dados.subarray(k,k+n); k+=n; D.push(d); C.push(resto(d,g)); }
  const fim=[]; for(let i=0;i<=tam-ec;i++) for(const d of D) if(i<d.length) fim.push(d[i]); for(let i=0;i<ec;i++) for(const c of C) fim.push(c[i]);
  const n=v*4+17,M=Array.from({length:n},()=>new Uint8Array(n)),F=Array.from({length:n},()=>new Uint8Array(n)),p=(x,y,b)=>{ if(x<0||y<0||x>=n||y>=n) return; M[y][x]=b?1:0; F[y][x]=1; };
  for(let i=0;i<n;i++){ p(6,i,i%2===0); p(i,6,i%2===0); } for(const [cx,cy] of [[3,3],[n-4,3],[3,n-4]]) for(let y=-4;y<=4;y++) for(let x=-4;x<=4;x++){ const d=Math.max(Math.abs(x),Math.abs(y)); p(cx+x,cy+y,d!==2&&d!==4); }
  const al=alinha(v),u=al.length-1; al.forEach((cy,i)=>al.forEach((cx,j)=>{ if((i===0&&(j===0||j===u))||(i===u&&j===0)) return; for(let y=-2;y<=2;y++) for(let x=-2;x<=2;x++) p(cx+x,cy+y,Math.max(Math.abs(x),Math.abs(y))!==1); }));
  const formato=m=>{ let d=m,k=d; for(let i=0;i<10;i++) k=(k<<1)^((k>>>9)*0x537); const b=(d<<10|k)^0x5412,t=i=>b>>>i&1; for(let i=0;i<6;i++) p(8,i,t(i)); p(8,7,t(6)); p(8,8,t(7)); p(7,8,t(8)); for(let i=9;i<15;i++) p(14-i,8,t(i)); for(let i=0;i<8;i++) p(n-1-i,8,t(i)); for(let i=8;i<15;i++) p(8,n-15+i,t(i)); p(8,n-8,1); }; formato(0);
  if(v>6){ let k=v; for(let i=0;i<12;i++) k=(k<<1)^((k>>>11)*0x1F25); const b=v<<12|k; for(let i=0;i<18;i++){ const t=b>>>i&1,a=n-11+i%3,c=Math.floor(i/3); p(a,c,t); p(c,a,t); } }
  let i=0; for(let dx=n-1;dx>=1;dx-=2){ if(dx===6) dx=5; for(let q=0;q<n;q++) for(let j=0;j<2;j++){ const x=dx-j,sobe=(dx+1&2)===0,y=sobe?n-1-q:q; if(!F[y][x]&&i<fim.length*8){ M[y][x]=fim[i>>3]>>>(7-(i&7))&1; i++; } } }
  const aplica=m=>{ for(let y=0;y<n;y++) for(let x=0;x<n;x++) if(!F[y][x]&&!MASC[m](x,y)) M[y][x]^=1; };
  const nota=()=>{ let s=0,esc=0; const linha=f=>{ let c=-1,q=0,h=''; for(let k=0;k<n;k++){ const b=f(k); h+=b; if(b===c){ q++; if(q===5) s+=3; else if(q>5) s++; } else { c=b; q=1; } } for(let k=0;k+11<=n;k++){ const t=h.substr(k,11); if(t==='10111010000'||t==='00001011101') s+=40; } }; for(let y=0;y<n;y++){ linha(k=>M[y][k]); linha(k=>M[k][y]); for(let x=0;x<n;x++){ esc+=M[y][x]; if(x&&y&&M[y][x]===M[y-1][x]&&M[y][x]===M[y][x-1]&&M[y][x]===M[y-1][x-1]) s+=3; } } return s+Math.floor(Math.abs(esc*20-n*n*10)/(n*n))*10; };
  let bom=0,mn=Infinity; for(let m=0;m<8;m++){ aplica(m); formato(m); const s=nota(); if(s<mn){ mn=s; bom=m; } aplica(m); } aplica(bom); formato(bom); return M; }
// um desenho so, nitido em qualquer tamanho, com a margem branca que a camera precisa
function svg(texto){ const M=faz(texto),n=M.length,N='http://www.w3.org/2000/svg',s=document.createElementNS(N,'svg'),f=document.createElementNS(N,'rect'),p=document.createElementNS(N,'path'); let d=''; M.forEach((l,y)=>{ for(let x=0;x<n;x++) if(l[x]){ let k=x; while(k<n&&l[k]) k++; d+=`M${x+4} ${y+4}h${k-x}v1h${x-k}z`; x=k; } }); s.setAttribute('viewBox',`0 0 ${n+8} ${n+8}`); s.setAttribute('shape-rendering','crispEdges'); s.setAttribute('role','img'); s.setAttribute('aria-label','QR Code do Pix'); f.setAttribute('width',n+8); f.setAttribute('height',n+8); f.setAttribute('fill','#fff'); p.setAttribute('d',d); p.setAttribute('fill','#1a080a'); s.append(f,p); return s; }
r.QR={faz,svg};
})(typeof window==='undefined'?module.exports:window);

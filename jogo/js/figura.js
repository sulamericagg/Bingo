// Arte viva do menu: cada camada da ilustracao e uma malha que dobra. Os dedos tem "ossos" proprios,
// a cabeca usa uma profundidade aproximada para girar de leve, as pupilas seguem o ponteiro e ele pisca.
const VS=`#version 300 es
precision highp float; precision highp int; layout(location=0) in vec2 g; uniform vec4 uCx; uniform vec2 uOlha,uMao,uSom; uniform vec4 uLev,uLado; uniform float uT,uMenu,uBoca,uResp; uniform int uTipo; uniform vec4 uPoe; out vec2 vS,vP,vU;
float perto(vec2 p,vec2 a,vec2 b,out float h){ vec2 d=b-a; h=clamp(dot(p-a,d)/dot(d,d),0.,1.); return length(p-a-d*h); }
vec2 dedo(vec2 p,vec2 a,vec2 m,vec2 b,float lev,float lado,vec2 alonga,float raio){ float h1,h2,d1=perto(p,a,m,h1),d2=perto(p,m,b,h2); float l1=distance(a,m),l2=distance(m,b); float t=(d1<d2?h1*l1:l1+h2*l2)/(l1+l2); float w=1.-smoothstep(raio,raio*1.9,min(d1,d2)); float c=t*t*(3.-2.*t); vec2 o=vec2(lado*c,-lev*c)+alonga*t*t; o.y-=lev*.28*sin(3.1416*t); return o*w; }
void main(){ vec2 p=uCx.xy+g*uCx.zw,o=vec2(0.); vU=g; vS=p;
 if(uTipo==0){ // corpo
  float ln=(p.y-(640.-(p.x-1300.)*.62)); float cab=1.-smoothstep(-70.,95.,ln);
  vec2 e=(p-vec2(1335.,330.))/vec2(285.,420.); float pf=sqrt(max(0.,1.-dot(e,e)));
  pf+=.55*exp(-dot((p-vec2(1352.,420.))/vec2(46.,80.),(p-vec2(1352.,420.))/vec2(46.,80.)));
  vec2 pv=vec2(1440.,650.),q=p-pv; float a=(uOlha.x*.022+sin(uT*.42)*.008+sin(uT*.17)*.006)*cab; o+=vec2(q.x*cos(a)-q.y*sin(a),q.x*sin(a)+q.y*cos(a))-q;
  o+=uOlha*vec2(15.,10.)*(pf-.25)*cab;
  vec2 k=(p-vec2(1400.,600.))/vec2(150.,105.); o.y+=uBoca*16.*exp(-dot(k,k)); vec2 k2=(p-vec2(1490.,325.))/vec2(70.,80.); o+=uBoca*vec2(3.,-6.)*exp(-dot(k2,k2));
  o+=vec2(12.*smoothstep(1580.,1672.,p.x),9.*smoothstep(880.,941.,p.y)); o.y-=uResp*3.2*(1.-cab)*smoothstep(941.,700.,p.y); o.x+=uResp*1.2*(1.-cab)*(p.x-1440.)/240.;
 } else if(uTipo==1){ // mao, manga e ombro
  vec2 r=(p-vec2(540.,330.))/vec2(330.,210.); float pu=exp(-dot(r,r));
  vec2 m=uMao+vec2(sin(uT*.5)*2.,sin(uT*.73)*2.5-uResp*2.);
  float plan=0.; 
  plan=smoothstep(440.,590.,p.y)*(1.-smoothstep(606.,650.,p.x));
  o+=m*pu*(1.-plan)+vec2(0.,16.*uMenu);
  o+=dedo(p,vec2(315.,385.),vec2(243.,398.),vec2(190.,495.),uLev.x,uLado.x,vec2(-4.,82.)*uMenu,27.);
  o+=dedo(p,vec2(372.,372.),vec2(322.,425.),vec2(328.,600.),uLev.y,uLado.y,vec2(0.,6.)*uMenu,30.);
  o+=dedo(p,vec2(486.,372.),vec2(428.,425.),vec2(432.,624.),uLev.z,uLado.z,vec2(0.),30.);
  o+=dedo(p,vec2(530.,400.),vec2(578.,465.),vec2(565.,624.),uLev.w,uLado.w,vec2(0.),30.);
  float omb=smoothstep(930.,1180.,p.x); o.y-=16.*uMenu*omb; o.y+=9.*smoothstep(880.,941.,p.y); o.y-=uResp*3.*omb*smoothstep(941.,760.,p.y);
 } else if(uTipo==3){ // silhueta do capitulo 2: tentaculos ondulam
  float d=smoothstep(.34,1.,g.y); o.x=sin(uT*.9-g.y*5.+floor(g.x*7.)*.0+g.x*4.)*26.*d*d+uOlha.x*14.*(1.-g.y*.6)+sin(uT*.35)*5.; o.y=sin(uT*.6+g.x*3.)*8.*d+uOlha.y*8.+sin(uT*.5)*7.;
  float in_=smoothstep(.12,0.,g.y)*0.; o.x*=1.+in_;
 }
 o+=uSom; vP=p+o; vec2 c=vP/vec2(1672.,941.)*2.-1.; gl_Position=vec4(c.x,-c.y,0.,1.); }`;
const FS=`#version 300 es
precision highp float; precision highp int; in vec2 vS,vP,vU; out vec4 C; uniform sampler2D uTex,uPal; uniform int uTipo; uniform float uAlfa,uPisca,uBrilho,uSombra; uniform vec2 uPup; uniform vec4 uPainel,uCorte;
float pup(vec2 c){ float d=length(vS-c); return exp(-d*d/16.); } float halo(vec2 c){ float d=length(vS-c); return exp(-d/13.)*.55; }
void main(){ if(vS.x<uCorte.x||vS.x>uCorte.y) discard; vec2 f=(vP-uPainel.xy)/(uPainel.zw-uPainel.xy); bool dentro=f.x>0.&&f.x<1.&&f.y>0.&&f.y<1.;
 if(uSombra>0.){ if(!dentro) discard; float a=textureLod(uTex,vU,3.2).a*.6+textureLod(uTex,vU,4.5).a*.4; C=vec4(0,0,0,a*uSombra*uAlfa); return; }
 if(uTipo==1&&dentro&&vS.x>640.) discard;
 vec4 t=texture(uTex,vU); vec3 c=t.rgb;
 if(uTipo==0){ vec2 e=(vS-vec2(1150.,190.))/vec2(320.,180.); float lid=0.; if(e.x>0.&&e.x<1.&&e.y>0.&&e.y<1.){ vec4 m=texture(uPal,vec2(.5+e.x*.5,e.y)); float v=(m.g-.25)*2.; vec3 p=texture(uPal,vec2(min(e.x*.5,.498),e.y)).rgb; float b=uPisca*1.12-.06; float k=smoothstep(b+.03,b-.03,v)*m.r*step(.001,uPisca); p*=1.-.6*smoothstep(b-.16,b,v)*(1.-step(.99,uPisca)); c=mix(c,p,k); lid=k; 
   float s=m.r; c+=(vec3(1.,.10,.06)*(pup(vec2(1222.6,327.5)+uPup)+pup(vec2(1396.7,271.)+uPup))*1.25+vec3(1.,.7,.6)*(pow(pup(vec2(1222.6,327.5)+uPup),6.)+pow(pup(vec2(1396.7,271.)+uPup),6.)))*s*(1.-lid); }
  c+=vec3(.9,.05,.02)*(halo(vec2(1222.6,327.5)+uPup)+halo(vec2(1396.7,271.)+uPup))*uBrilho*(1.-uPisca); }
 C=vec4(c*t.a,t.a)*uAlfa; }`;
export const pronto=()=>!!gl; let gl=null,pr,u={},tex={},malha,est={menu:0,homem:1,chic:0,zmenu:0},cv;
const CX={corpo:[972,0,700,941],logo:[0,440,1260,460],braco:[150,270,800,370],manga:[620,330,640,611]},N=96;
const carrega=s=>new Promise((ok,er)=>{const i=new Image;i.onload=()=>ok(i);i.onerror=er;i.src='assets/menu/'+s;});
export async function inicia(c){ cv=c; const g=c.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false}); if(!g) return false;
 const sh=(t,s)=>{const o=g.createShader(t);g.shaderSource(o,s);g.compileShader(o);if(!g.getShaderParameter(o,g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(o));return o;};
 const im=await Promise.all(['corpo.webp','palpebra.png','braco.webp','manga.webp','logo.webp','chiclete.webp'].map(carrega));
 const monta=()=>{ pr=g.createProgram();g.attachShader(pr,sh(g.VERTEX_SHADER,VS));g.attachShader(pr,sh(g.FRAGMENT_SHADER,FS));g.linkProgram(pr);if(!g.getProgramParameter(pr,g.LINK_STATUS)) throw Error(g.getProgramInfoLog(pr)); g.useProgram(pr); u={};
  for(const n of ['uCx','uOlha','uMao','uSom','uLev','uLado','uT','uMenu','uBoca','uResp','uTipo','uTex','uPal','uAlfa','uPisca','uBrilho','uSombra','uPup','uPainel','uCorte']) u[n]=g.getUniformLocation(pr,n);
  ['corpo','pal','braco','manga','logo','chic'].forEach((n,i)=>{ const t=tex[n]=g.createTexture(); g.bindTexture(g.TEXTURE_2D,t); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false); g.texImage2D(g.TEXTURE_2D,0,g.RGBA8,g.RGBA,g.UNSIGNED_BYTE,im[i]); g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,n==='pal'?g.LINEAR:g.LINEAR_MIPMAP_LINEAR); g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE); });
  const v=new Float32Array((N+1)*(N+1)*2),ix=new Uint16Array(N*N*6);let k=0;for(let y=0;y<=N;y++)for(let x=0;x<=N;x++){v[k++]=x/N;v[k++]=y/N;}k=0;for(let y=0;y<N;y++)for(let x=0;x<N;x++){const a=y*(N+1)+x;ix.set([a,a+1,a+N+1,a+1,a+N+2,a+N+1],k);k+=6;}
  g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ARRAY_BUFFER,v,g.STATIC_DRAW);g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ELEMENT_ARRAY_BUFFER,ix,g.STATIC_DRAW);g.enableVertexAttribArray(0);g.vertexAttribPointer(0,2,g.FLOAT,false,0,0);malha=ix.length;
  g.enable(g.BLEND);g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA);g.uniform1i(u.uTex,0);g.uniform1i(u.uPal,1); };
 CX.chic=[0,0,im[5].width*.903,903]; CX.chic[0]=1672*.91-CX.chic[2]; CX.chic[1]=941-903-4; monta();
 c.addEventListener('webglcontextlost',e=>{e.preventDefault();gl=null;}); c.addEventListener('webglcontextrestored',()=>{monta();gl=g;}); gl=g; return true; }
// --- comportamento
const TIP=[190,328,432,565],D=TIP.map(()=>({l:0,vl:0,s:0,vs:0,al:0,as:0})); let px=.5,py=.5,ativo=-99,olX=0,olY=0,puX=0,puY=0,mX=0,mY=0,pisca=0,tp=-1,prox=2.5,bat=4,fila=[],boca=0,bocaA=0,t0=0;
export let painel=[90,574,993,905];
export const ponteiro=(x,y)=>{ const v=Math.abs(x-px)+Math.abs(y-py); px=x; py=y; ativo=t0; if(v>.02&&t0>bat-5) bat=t0+5; };
export const toca=()=>{ const i=qual(); fila.push([t0,i,44],[t0+.13,i,-7],[t0+.2,i,0]); prox=Math.min(prox,t0+.35); bocaA=1; setTimeout(()=>bocaA=0,420); };
export const tamborila=()=>{ [0,1,2,3].forEach((i,n)=>fila.push([t0+n*.085,i,40],[t0+n*.085+.11,i,-6],[t0+n*.085+.17,i,0])); };
export const modo=(m)=>Object.assign(est,m); let aoBater=()=>{}; export const quandoBate=f=>aoBater=f;
const qual=()=>{ const x=px*1672; let b=0; TIP.forEach((t,i)=>{if(Math.abs(t-x)<Math.abs(TIP[b]-x)) b=i;}); return b; };
export function desenha(t,dt,calmo){ if(!gl) return; t0=t; const g=gl,k=(v)=>1-Math.exp(-dt*v),on=t-ativo<4;
 const fx=on?px:.5+.22*Math.sin(t*.31)+.1*Math.sin(t*.83),fy=on?py:.62+.18*Math.sin(t*.23); const ax=Math.max(-1,Math.min(1,(fx-.8)*1.5)),ay=Math.max(-1,Math.min(1,(fy-.35)*1.5));
 olX+=(ax-olX)*k(3.2);olY+=(ay-olY)*k(3.2);puX+=(ax-puX)*k(13);puY+=(ay-puY)*k(13);
 if(est.homem>.5){ if(t>prox&&tp<0) tp=t; }
 if(tp>=0){ const q=t-tp; pisca=q<.07?q/.07:q<.12?1:q<.27?1-(q-.12)/.15:0; if(q>=.27){ tp=-1; prox=t+(Math.random()<.18?.12:2.2+Math.random()*4.5); } }
 if(t>bat){ tamborila(); bat=t+6+Math.random()*7; }
 const q=qual(),max=est.zmenu>.5?1:.3; D.forEach((d,i)=>{ d.al=0; d.as=0; if(on){ const dx=px*1672-TIP[i],w=Math.exp(-((dx/150)**2)); const inclui=i===q?1:w*.35; d.al=inclui*(27+10*Math.sin(t*2.1+i))*Math.exp(-Math.pow((py*941-560)/420,2)); d.as=Math.max(-20,Math.min(20,dx*.13))*Math.exp(-Math.abs(dx)/420); } else d.as=Math.sin(t*.7+i*1.3)*2; });
 for(const f of fila) if(t>=f[0]&&!f[3]){ f[3]=1; D[f[1]].f=f[2]; D[f[1]].ft=t; if(f[2]<0) aoBater(f[1]); } fila=fila.filter(f=>!f[3]);
 const n=Math.max(1,Math.ceil(dt/.008)),h=dt/n; for(const d of D){ const al=(d.f!==undefined&&t-d.ft<.2?d.f:d.al)*max,as=d.as*max; for(let j=0;j<n;j++){ d.vl+=((al-d.l)*420-d.vl*26)*h; d.l+=d.vl*h; d.vs+=((as-d.s)*170-d.vs*19)*h; d.s+=d.vs*h; } if(d.l<-3){d.l=-3;d.vl*=-.2;} }
 mX+=((on?(px-.32)*26:0)-mX)*k(4); mY+=((on?(py-.55)*20:0)-mY)*k(4); mX=Math.max(-12,Math.min(12,mX)); mY=Math.max(-9,Math.min(9,mY)); boca+=((bocaA||.18+.18*Math.sin(t*.6))-boca)*k(9);
 const su=(a,b,v)=>a+(b-a)*k(v); est.menu=su(est.menu,est.zmenu,3.2); est.h=su(est.h??1,est.homem,2.6); est.c=su(est.c??0,est.chic,2.6);
 g.viewport(0,0,cv.width,cv.height); g.clearColor(0,0,0,0); g.clear(g.COLOR_BUFFER_BIT); if(g.getError()) return;
 g.uniform2f(u.uOlha,olX,olY);g.uniform2f(u.uPup,-puX*19,-puY*9);g.uniform2f(u.uMao,mX,mY);g.uniform4f(u.uLev,...D.map(d=>d.l));g.uniform4f(u.uLado,...D.map(d=>d.s));g.uniform1f(u.uT,calmo?t*.5:t);g.uniform1f(u.uMenu,est.menu);g.uniform1f(u.uBoca,boca);g.uniform1f(u.uResp,Math.sin(t*1.05));g.uniform1f(u.uPisca,pisca);g.uniform1f(u.uBrilho,calmo?.5:.55+.3*Math.sin(t*1.3)+.1*Math.sin(t*7.1)); g.uniform4f(u.uPainel,...(est.zmenu>.5?painel:[-9,-9,-8,-8]));
 const cam=(n,tipo,al,{s=0,dx=0,dy=0,c0=-1e4,c1=1e4}={})=>{ if(al<.004) return; g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,tex[n]);g.uniform4f(u.uCx,...CX[n]);g.uniform1i(u.uTipo,tipo);g.uniform1f(u.uAlfa,al);g.uniform1f(u.uSombra,s);g.uniform2f(u.uSom,dx,dy);g.uniform4f(u.uCorte,c0,c1,0,0);g.drawElements(g.TRIANGLES,malha,g.UNSIGNED_SHORT,0); };
 g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,tex.pal); const a=est.h;
 cam('chic',3,est.c); cam('corpo',0,a); cam('manga',1,a*Math.min(1,est.menu*1.3)); cam('braco',1,a,{c0:655}); cam('logo',2,a*Math.max(0,1-est.menu*1.6)); cam('braco',1,a,{s:.75,dx:5,dy:15,c1:640}); cam('braco',1,a,{c1:655}); }
if(new URLSearchParams(location.search).has('teste')) window.__fig={D,toca,tamborila,poe:(f)=>f({set pisca(v){pisca=v;tp=-1;prox=1e9;},fila}),est};

// Telefone de disco da recepcao. Mao esquerda tira o fone do gancho; o indicador direito entra no furo, roda ate o batente, solta,
// e o disco volta sozinho, na velocidade do regulador (10 estalos por segundo). Medidas iguais as de tools/telefone.py.
import * as THREE from 'three'; import * as S from './som.js';
const G=Math.PI/180,A1=55,BAT=-5,RF=.032,IDA=430,VOLTA=300,V=(...a)=>new THREE.Vector3(...a),cl=(x,a,b)=>Math.min(b,Math.max(a,x)),sm=x=>{x=cl(x,0,1);return x*x*(3-2*x);};
export function disco({fone,garfo,roda,cena,fio}){
  // eixos do mostrador: x para a direita, y para cima, z para fora
  const e=[V(0,0,0),V(0,0,0),V(0,0,0)]; { const k=new THREE.Matrix4().makeRotationY(14*G).multiply(new THREE.Matrix4().makeRotationX(-(90-52)*G)); k.extractBasis(...e); }
  const f0=fone.position.clone(),g0=garfo.position.clone(),c0=roda.position.clone(),eixo=e[2]; const em=(a,h)=>c0.clone().addScaledVector(e[0],Math.cos(a*G)*RF).addScaledVector(e[1],Math.sin(a*G)*RF).addScaledVector(eixo,h);
  const fQ=fone.quaternion.clone(),rm=new THREE.Mesh(new THREE.BufferGeometry,fio); cena.add(rm); let giro=0,puls=0,st=null; const D={angulo:0,ativo:()=>!!st,centro:c0,eixo,dedo:null};
  // fio de pano: da base ate o bocal, com barriga; encosta no balcao quando sobra
  const pe=f0.clone().add(V(-.060,-.128,-.055)); let fT=-1; const cordao=()=>{ fone.updateWorldMatrix(true,false); const b=V(-.096,-.022,.010).applyMatrix4(fone.matrixWorld),d=b.distanceTo(pe),y0=f0.y-.1415,m=b.clone().lerp(pe,.5); m.y-=.5*Math.sqrt(Math.max(0,.55*.55-Math.min(d,.55)**2))*.7; const q=b.clone().lerp(pe,.16); q.y-=.05; const l=[b,q,b.clone().lerp(pe,.38).setY(m.y+.02),m.clone().add(V(-.05,0,.02)),pe.clone().add(V(-.05,.001,-.01)),pe]; for(const p of l) if(p!==b) p.y=Math.max(p.y,y0+.0045); const cu=new THREE.CatmullRomCurve3(l,false,'centripetal'); rm.geometry.dispose(); const g=rm.geometry=new THREE.TubeGeometry(cu,40,.0036,7); const u=g.attributes.uv; for(let i=0;i<u.count;i++) u.setXY(i,u.getY(i)*.5,u.getX(i)*9); g.setAttribute('uv1',u); };
  D.zera=()=>{ st=null;giro=0;D.dedo=null; fone.position.copy(f0);fone.quaternion.copy(fQ);garfo.position.copy(g0);roda.quaternion.identity(); cordao(); };
  D.comeca=(nums,T,cam,fim)=>{ st={t:T,nums:[...nums],i:0,fase:'sobe',ft:T,fim,k:0}; S.toca('fone',{v:.9,p:[f0.x,-f0.z,f0.y]}); };
  const tq=new THREE.Quaternion;
  D.desliga=T=>{ if(st&&st.fase!=='desce'){ st.fase='desce'; st.ft=T; } };
  D.passo=(T,dt,cam)=>{ if(!st) return; const q=T-st.ft,muda=(f)=>{ st.fase=f; st.ft=T; };
    // fone: sai reto para cima, depois vai para a orelha esquerda e gira com o ouvido para cima
    const kf=st.fase==='desce'?1-sm(q/.62):sm((T-st.t)/.62); st.k=kf; const al=V(-.215,-.085,-.34).applyMatrix4(cam.matrixWorld),p=f0.clone().lerp(al,kf); p.y+=.10*Math.sin(Math.PI*Math.min(1,kf*1.15)); if(kf<.12){ p.copy(f0); p.y+=.10*Math.sin(Math.PI*kf*1.15); } fone.position.copy(p);
    tq.copy(cam.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(.25,.55,1.15))); fone.quaternion.copy(fQ).slerp(tq,sm((kf-.1)/.9));
    garfo.position.y=g0.y+.007*sm((kf-.02)/.06); cordao();
    if(st.fase==='desce'){ D.dedo=D.dedo&&D.dedo.k>.02?{...D.dedo,k:D.dedo.k-dt/.22}:null; if(q>=.62){ S.toca('fone',{v:.9,r:.9,p:[f0.x,-f0.z,f0.y]}); const f=st.fim; D.zera(); f?.(); } return; }
    if(st.fase==='sobe'){ if(q>.75) muda(st.nums.length?'vai':'ouve'); return; }
    if(st.fase==='ouve'){ if(D.dedo){ D.dedo.k-=dt/.30; D.dedo.ap=0; if(D.dedo.k<=.02) D.dedo=null; } return; }
    const n=st.nums[st.i],an=A1+30*((n+9)%10),cur=an-(BAT+11); // curso ate o dedo encostar no batente
    if(st.fase==='vai'){ const d=D.dedo??={k:0,c:em(an,.03),ap:0,a:an}; const de=st.de??an,a=de+(an-de)*sm(q/.26); d.k=Math.min(1,d.k+dt/.34); const pronto=d.k>=1&&q>.26; st.e=pronto?Math.min(1,(st.e||0)+dt/.10):0; d.c=em(a,.030-.0265*sm(st.e)); d.ap=.35*st.e; if(st.e>=1) { muda('roda'); puls=0; } }
    else if(st.fase==='roda'){ const d=D.dedo,tt=cur/IDA+.16; giro=cur*sm(q/tt)*.35+cur*cl(q/tt,0,1)*.65; d.c=em(an-giro,.0035); d.ap=.5; const c=Math.floor(giro/30); if(c!==puls){ puls=c; S.toca('disco_ida',{v:.32,p:[c0.x,-c0.z,c0.y]}); } if(q>=tt){ S.toca('disco_bate',{v:.55,p:[c0.x,-c0.z,c0.y]}); muda('solta'); st.g0=cur; puls=Math.ceil(cur/30); } }
    else if(st.fase==='solta'){ const d=D.dedo; d.ap=.5*(1-sm(q/.10)); d.c=em(an-cur,.0035+.030*sm(q/.14)); giro=Math.max(0,cur-Math.max(0,q-.06)*VOLTA); const c=Math.ceil(giro/30); if(c<puls){ puls=c; S.toca('disco_volta',{v:.42,p:[c0.x,-c0.z,c0.y]}); } if(giro<=0){ S.toca('disco_bate',{v:.35,r:1.25,p:[c0.x,-c0.z,c0.y]}); st.de=an-cur; st.i++; st.e=0; muda(st.i<st.nums.length?'vai':'ouve'); if(st.i>=st.nums.length) st.discou?.(); } }
    roda.quaternion.setFromAxisAngle(eixo,-giro*G); D.angulo=giro; };
  D.quandoDiscar=f=>{ if(st) st.discou=f; }; D.zera(); return D; }

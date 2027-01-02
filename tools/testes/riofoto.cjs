// fotos do rio: riofoto.cjs nome [porta]  -> TRAB/v/nome_*.png
const B=require('./base.cjs');const n=process.argv[2]||'rio',so=process.argv[4];(async()=>{const {p,fim}=await B.abre(+(process.argv[3]||8690),1280,720,{op:{dificuldade:1},sv:{cap:6,cp:'rio'}});const f=async(k,js)=>{if(so&&!so.split(',').includes(k))return;const r=await p.evaluate(js=>{const q=__j,R=q.C3.R,{F,B,b,A,L}=R,{j}=q;q.g.abre=-99;const r=eval(js);q.pinta();return r;},js);await p.screenshot({path:B.V+n+'_'+k+'.png'});console.log(k,r??'');};
await f('reboca','q.anda(4.2);j.a=B.psi+.05;j.p=-.12;q.anda(1/30);');
await f('lado','j.a=B.psi-1.2;j.p=-.25;q.anda(1/30);');
await f('onda',"R.poeBarco(88,0);B.v=1;R.muda('afunda');F.la=[1,1];F.finta=null;q.anda(1.9);j.a=B.psi-.1;j.p=-.1;q.anda(1/30);");
await f('investe',"q.anda(.5);H_=q.H;q.H.estado.jogando=true;q.anda(1.1);{const v=b.valvula(F.cai);j.a=Math.atan2(v.x-j.x,-v.z-j.y);j.p=-.08;}dispatchEvent(new KeyboardEvent('keydown',{code:'KeyE'}));q.anda(.7);{const v=b.valvula(F.cai);j.a=Math.atan2(v.x-j.x,-v.z-j.y);j.p=-.03;}q.anda(1/30);F.est+' '+A.est");
await f('comporta',"dispatchEvent(new KeyboardEvent('keyup',{code:'KeyE'}));R.poeBarco(83,1);B.psi+=-.5;F.volta=2;F.t=0;R.muda('recua');q.anda(2.4);j.a=Math.atan2(R.comporta.x-j.x,-R.comporta.z-j.y);j.p=.08;q.anda(1/30);");
await fim();process.exit()})();

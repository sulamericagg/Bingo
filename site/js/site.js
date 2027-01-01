// Site do ChoccoFun. Nada aqui manda dados para fora.
(()=>{'use strict';
const $=i=>document.getElementById(i),C=window.CHOCCOFUN||{},calmo=matchMedia('(prefers-reduced-motion:reduce)');
// quem faz o jogo: mesma lista e mesma ordem de EQUIPE em jogo/js/nomes.js
const EQUIPE=[['Diogo Kinder (DK Ross)','Criador da Team Ross, programador, roteirista e beta tester'],['Kinder Ross','Direção artística'],['Isabele Oliveira','Marketing, roteirista e beta tester'],['Sofia Kinder','Setor criativo'],['Amanda Cunha','Setor criativo'],['Estúdio SULAMÉRICA','Vozes'],['Danúbia Cunha','Tradução']];
let tr=0; const recado=t=>{ const r=$('recado'); r.textContent=t; r.classList.add('on'); clearTimeout(tr); tr=setTimeout(()=>r.classList.remove('on'),3200); };
async function copia(t){ try{ await navigator.clipboard.writeText(t); return true; }catch{} const a=document.createElement('textarea'); a.value=t; a.setAttribute('readonly',''); a.className='fora'; document.body.append(a); a.select(); let ok=false; try{ ok=document.execCommand('copy'); }catch{} a.remove(); return ok; }
const aqui=()=>new URL('./',location.href).href.replace(/#.*$/,'');
async function parte(d){ if(navigator.share) try{ await navigator.share(d); return true; }catch(e){ if(e.name==='AbortError') return null; } return false; }
document.querySelectorAll('[data-parte]').forEach(b=>b.addEventListener('click',async()=>{ const r=await parte({title:'ChoccoFun',text:'ChoccoFun, um jogo de terror numa fábrica de chocolate abandonada.',url:aqui()}); if(r===false) recado(await copia(aqui())?'Endereço copiado':'Não deu para copiar. Use o endereço no alto do navegador.'); }));
const https=u=>{ try{ const x=new URL(u,location.href); return u&&(x.protocol==='https:'||x.origin===location.origin)?x.href:''; }catch{ return ''; } },loja=https(C.android?.link||'');

// ---------- pagina "em breve"
if($('b_tit')){ if(loja){ $('b_tit').textContent='Já está no Google Play'; $('b_txt').textContent='A versão para celular Android está na loja.'; const a=$('b_loja'); a.href=loja; a.hidden=false; $('b_volta').classList.remove('forte'); } return; }

// ---------- topo
const topo=$('topo'),menu=$('menu'),am=$('abreMenu'); const desce=()=>topo.classList.toggle('desceu',scrollY>innerHeight*.5); addEventListener('scroll',desce,{passive:true}); desce();
const abre=v=>{ menu.classList.toggle('aberto',v); am.setAttribute('aria-expanded',v); am.textContent=v?'Fechar':'Menu'; }; am.onclick=()=>abre(!menu.classList.contains('aberto')); menu.addEventListener('click',e=>{ if(e.target.closest('a')) abre(false); }); addEventListener('keydown',e=>{ if(e.key==='Escape'&&menu.classList.contains('aberto')){ abre(false); am.focus(); } });

// ---------- lanterna na abertura: segue o mouse ou o dedo; parada, passeia devagar
{ const s=$('inicio'),cv=$('po'),g=cv.getContext('2d'); let W=0,H=0,x=0,y=0,ax=0,ay=0,ult=-9e9,ant=0,vis=true; const P=Array.from({length:54},()=>({x:Math.random(),y:Math.random(),z:.3+Math.random(),f:Math.random()*6}));
  const rosto=()=>innerHeight>innerWidth?[W*.5,Math.min(H*.3,W*.5)]:[W-Math.min(W*.5,H*.82)*.5,H*.42];
  const mede=()=>{ W=s.clientWidth; H=s.clientHeight; const r=Math.min(devicePixelRatio||1,1.5); cv.width=W*r; cv.height=H*r; g.setTransform(r,0,0,r,0,0); [ax,ay]=rosto(); x=ax; y=ay; poe(1); };
  const poe=k=>{ s.style.setProperty('--x',x.toFixed(1)+'px'); s.style.setProperty('--y',y.toFixed(1)+'px'); };
  const quadro=t=>{ if(!vis||calmo.matches) return; requestAnimationFrame(quadro); const d=Math.min(.05,(t-ant)/1000); ant=t; if(t-ult>3500){ const [rx,ry]=rosto(); ax=rx+Math.sin(t/3100)*W*.16-W*.05; ay=ry+Math.sin(t/2300)*H*.13; } const k=1-Math.exp(-d*5); x+=(ax-x)*k; y+=(ay-y)*k; poe(); g.clearRect(0,0,W,H); g.fillStyle='#e0a25a'; const R=Math.min(W*.44,H*.62); for(const p of P){ p.y-=d*.016*p.z; p.x+=Math.sin(t/2400+p.f)*d*.006; if(p.y<-.02){ p.y=1.02; p.x=Math.random(); } const q=Math.hypot(p.x*W-x,p.y*H-y),l=Math.max(0,1-q/R); g.globalAlpha=.05+.6*l*(.6+.4*Math.sin(t/1700+p.f*3)); g.beginPath(); g.arc(p.x*W,p.y*H,.7+p.z*1.5,0,7); g.fill(); } };
  const mira=e=>{ const b=s.getBoundingClientRect(); ax=e.clientX-b.left; ay=e.clientY-b.top; ult=performance.now(); if(calmo.matches){ x=ax; y=ay; poe(); } }; s.addEventListener('pointermove',mira); s.addEventListener('pointerdown',mira);
  addEventListener('resize',mede); mede(); new IntersectionObserver(e=>{ const v=e[0].isIntersecting; if(v&&!vis){ vis=true; ant=performance.now(); requestAnimationFrame(quadro); } vis=v; }).observe(s); calmo.addEventListener?.('change',()=>{ ant=performance.now(); requestAnimationFrame(quadro); }); requestAnimationFrame(quadro); }

// ---------- camera que mostra o passado
{ const l=$('lente'),r=$('passa'); let mexeu=false; const poe=(x,y)=>{ const s=getComputedStyle(l),w=parseFloat(s.getPropertyValue('--cw'))/2,h=parseFloat(s.getPropertyValue('--ch'))/2; l.style.setProperty('--cx',Math.min(99-w,Math.max(1+w,x)).toFixed(2)+'%'); if(y!==undefined) l.style.setProperty('--cy',Math.min(97-h,Math.max(3+h,y)).toFixed(2)+'%'); };
  const mira=e=>{ mexeu=true; const b=l.getBoundingClientRect(),x=(e.clientX-b.left)/b.width*100; poe(x,(e.clientY-b.top)/b.height*100); r.value=x; }; l.addEventListener('pointermove',mira); l.addEventListener('pointerdown',mira); r.addEventListener('input',()=>{ mexeu=true; poe(+r.value); });
  let vis=false; const anda=t=>{ if(!vis||mexeu||calmo.matches) return; const x=50+Math.sin(t/2600)*26; poe(x,50+Math.sin(t/1900)*6); r.value=x; requestAnimationFrame(anda); }; new IntersectionObserver(e=>{ vis=e[0].isIntersecting; if(vis) requestAnimationFrame(anda); },{threshold:.3}).observe(l); }

// ---------- imagens
document.querySelectorAll('[data-fita]').forEach(b=>b.onclick=()=>{ const f=$('fita'),a=f.querySelector('figure'),p=a.offsetWidth+parseFloat(getComputedStyle(f).columnGap||0); f.scrollBy({left:p*b.dataset.fita,behavior:calmo.matches?'auto':'smooth'}); });

// ---------- controles
const sis=navigator.userAgentData?.platform||navigator.platform||'',ua=navigator.userAgent,ap=/Android/i.test(ua)?'android':/iPhone|iPad|iPod/i.test(ua)||(/Mac/.test(sis)&&navigator.maxTouchPoints>1)?'ios':/Win/i.test(sis)||/Windows/.test(ua)?'windows':'outro';
{ const ab=[...document.querySelectorAll('[role=tab]')],vai=(i,foco)=>ab.forEach((b,k)=>{ const on=k===i; b.setAttribute('aria-selected',on); b.tabIndex=on?0:-1; $(b.getAttribute('aria-controls')).hidden=!on; if(on&&foco) b.focus(); }); ab.forEach((b,i)=>{ b.onclick=()=>vai(i); b.onkeydown=e=>{ const d={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[e.key]; if(d){ e.preventDefault(); vai((i+d+4)%4,true); } }; }); if(ap==='android'||ap==='ios') vai(0);
  // o site tambem reconhece o controle na hora, como no jogo
  addEventListener('gamepadconnected',e=>{ const ps=/054c|playstation|dualshock|dualsense|wireless controller/i.test(e.gamepad.id)&&!/xbox|045e/i.test(e.gamepad.id); vai(ps?3:2); }); }

// ---------- baixar
{ const w=C.windows||{},link=https(w.link||''),b=$('w_bt'),t=b.querySelector('span'); if(link){ b.href=link; b.removeAttribute('aria-disabled'); if(w.arquivo) b.setAttribute('download',w.arquivo); t.textContent='Baixar para Windows'; $('w_det').textContent=[w.versao&&'Versão '+w.versao,w.tamanho].filter(Boolean).join(', ')||'Windows 10 ou 11'; $('w_nota').textContent=w.arquivo||''; $('w_tela').hidden=false; if(/^[0-9a-f]{64}$/i.test(w.sha256||'')){ $('w_sha').hidden=false; $('w_sha').querySelector('code').textContent=w.sha256; } }
  if(loja){ const a=$('a_bt'); a.href=loja; a.querySelector('span').textContent='Abrir no Google Play'; $('a_nota').textContent='O botão abre a loja.'; }
  const f=$('d_frase'); if(ap==='windows') $('d_win').classList.add('seu'); if(ap==='android') $('d_and').classList.add('seu');
  f.textContent=ap==='windows'?(link?'Você está no Windows. O instalador é este aqui embaixo.':'Você está no Windows. O instalador vai aparecer aqui.'):ap==='android'?(loja?'Você está num celular Android. O jogo está na loja.':'Você está num celular Android. O jogo ainda não está na loja.'):ap==='ios'?'Ainda não há versão para iPhone e iPad. O jogo é feito para Windows e Android.':'O jogo é feito para computador com Windows e para celular Android.'; }

// ---------- equipe
$('gente').append(...EQUIPE.map(([n,f])=>{ const l=document.createElement('li'),b=document.createElement('b'); b.textContent=n; l.append(b,f); return l; }));

// ---------- pix
function pix(c){ const base=window.PIX?.monta(c); $('px_sem').hidden=!!base; $('px_com').hidden=!base; if(!base) return; const caixa=$('px_val'); caixa.querySelectorAll('label').forEach(l=>l.remove()); let cod=base; const fixo=window.PIX.le(base).some(([id])=>id==='54'),mostra=v=>{ cod=v?window.PIX.comValor(base,v):base; $('px_qr').replaceChildren(window.QR.svg(cod)); };
  const vs=fixo?[]:[0,...(c.valores||[]).filter(v=>v>0&&v<1e5)]; caixa.hidden=vs.length<2; vs.forEach((v,i)=>{ const l=document.createElement('label'),r=document.createElement('input'),s=document.createElement('span'); r.type='radio'; r.name='valor'; r.checked=!i; r.onchange=()=>mostra(v); s.textContent=v?v.toLocaleString('pt-BR',{style:'currency',currency:'BRL',minimumFractionDigits:Number.isInteger(v)?0:2}):'Você escolhe'; l.append(r,s); caixa.append(l); });
  mostra(0); $('px_cop').onclick=async()=>recado(await copia(cod)?'Código Pix copiado. Cole no aplicativo do banco.':'Não deu para copiar. Use o QR Code.'); }
pix(C.pix);
// so no computador de quem desenvolve: config.local.js (fora do git) pode trocar campos do config.js
if(/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)&&new URLSearchParams(location.search).has('local')){ const s=document.createElement('script'); s.src='config.local.js'; s.onload=()=>{ const o=window.CHOCCOFUN_LOCAL; if(o?.pix) pix({...C.pix,...o.pix}); }; document.head.append(s); }

// ---------- ideias
{ const t=$('i_txt'),d=document.querySelector('.diz'),monta=()=>{ const q=document.querySelector('[name=tipo]:checked').value,m=t.value.trim(); if(!m){ d.textContent='Escreva a mensagem primeiro.'; t.focus(); return null; } return `ChoccoFun, ${q.toLowerCase()}:\n${m}`; }; $('f_ideia').addEventListener('submit',e=>e.preventDefault()); t.addEventListener('input',()=>{ d.textContent=''; });
  const cp=async m=>{ d.textContent=await copia(m)?'Mensagem copiada. Agora cole na conversa com a Team Ross.':'Não deu para copiar. Selecione o texto e copie.'; }; $('i_cop').onclick=()=>{ const m=monta(); if(m) cp(m); }; $('i_parte').onclick=async()=>{ const m=monta(); if(!m) return; const r=await parte({title:'Mensagem para a Team Ross',text:m}); if(r===false) cp(m); else if(r) d.textContent='Pronto. Obrigado por ajudar.'; };
  const em=String(C.ideias?.email||'').trim(); if(/^[^\s@?&]+@[^\s@?&]+\.[^\s@?&]+$/.test(em)){ const a=$('i_mail'); a.hidden=false; a.href='mailto:'+em; a.onclick=e=>{ const m=monta(); if(!m){ e.preventDefault(); return; } a.href='mailto:'+em+'?subject='+encodeURIComponent('ChoccoFun')+'&body='+encodeURIComponent(m); }; } }
})();

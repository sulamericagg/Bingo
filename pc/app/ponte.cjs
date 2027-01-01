// Ponte pequena entre o jogo e a janela. O jogo so enxerga window.pc.
const {contextBridge,ipcRenderer}=require('electron');
const ouvintes=new Set(); let cheia=null;
ipcRenderer.on('tela',(_,v)=>{ cheia=!!v; for(const f of ouvintes) try{ f(cheia); }catch{} });
contextBridge.exposeInMainWorld('pc',Object.freeze({
  /** fecha o jogo */ sair:()=>ipcRenderer.send('sair'),
  /** sem nada alterna; com true ou false escolhe. Devolve como ficou */ telaCheia:v=>ipcRenderer.invoke('telaCheia',typeof v==='boolean'?v:undefined),
  estaTelaCheia:()=>ipcRenderer.invoke('estaTelaCheia'),
  /** f(true|false) quando a tela muda, tambem por F11 */ aoMudarTela:f=>{ if(typeof f==='function') ouvintes.add(f); },
  /** usados so pela abertura */ video:()=>ipcRenderer.invoke('video'),semVideo:()=>ipcRenderer.send('semVideo'),
}));
// F11 e Alt+Enter mudam a tela. Se a pessoa usa Alt como tecla do jogo, Alt+Enter fica so para o jogo.
const altDoJogo=()=>{ try{ return /"Alt(Left|Right)"/.test(JSON.stringify(JSON.parse(localStorage.getItem('choccofun.teclas')||'{}').t||{})); }catch{ return false; } };
addEventListener('keydown',e=>{
  if(!e.isTrusted) return;
  if(e.code==='F11'||(e.altKey&&!e.ctrlKey&&/^(Numpad)?Enter$/.test(e.code)&&!altDoJogo())){ e.preventDefault(); e.stopImmediatePropagation(); if(!e.repeat) ipcRenderer.invoke('telaCheia'); return; }
  // Daqui para baixo so tira a acao do sistema (menu da janela, selecionar, buscar). A tecla continua chegando no jogo.
  if(e.key==='Alt'||e.code==='F10'||((e.ctrlKey||e.metaKey)&&!(e.altKey&&e.code==='F4'))) e.preventDefault();
},true);
addEventListener('keyup',e=>{ if(e.key==='Alt'||e.code==='F10') e.preventDefault(); },true);
addEventListener('contextmenu',e=>e.preventDefault(),true);
addEventListener('dragstart',e=>e.preventDefault(),true); addEventListener('dragover',e=>e.preventDefault(),true); addEventListener('drop',e=>e.preventDefault(),true);
addEventListener('selectstart',e=>{ if(!/^(INPUT|TEXTAREA)$/.test(e.target?.nodeName)) e.preventDefault(); },true);
addEventListener('wheel',e=>{ if(e.ctrlKey) e.preventDefault(); },{capture:true,passive:false});
addEventListener('mouseup',e=>{ if(e.button===3||e.button===4) e.preventDefault(); },true); addEventListener('auxclick',e=>e.preventDefault(),true);

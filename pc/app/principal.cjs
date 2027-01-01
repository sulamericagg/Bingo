// Janela do jogo no computador. Nada aqui usa internet: todo arquivo sai de dentro do programa.
const {app,BrowserWindow,Menu,protocol,session,ipcMain,powerSaveBlocker,dialog,screen,nativeImage}=require('electron');
const fs=require('fs'),path=require('path'),crypto=require('crypto');

const PRONTO=app.isPackaged,NOME='ChoccoFun',ESQUEMA='jogo',BASE=`${ESQUEMA}://choccofun`;
const RAIZ=PRONTO?path.join(__dirname,'..','jogo'):process.env.JOGO||path.join(__dirname,'..','..','jogo');
const ABERTURA=path.join(__dirname,'abertura');

app.setName(NOME);
// O jogo salvo fica fora da pasta do programa, para continuar la depois de atualizar.
app.setPath('userData',process.env.CHOCCOFUN_DADOS&&!PRONTO?process.env.CHOCCOFUN_DADOS:path.join(app.getPath('appData'),NOME));

const L=app.commandLine;
L.appendSwitch('autoplay-policy','no-user-gesture-required');
L.appendSwitch('force_high_performance_gpu');
L.appendSwitch('ignore-gpu-blocklist');
L.appendSwitch('overscroll-history-navigation','0');
L.appendSwitch('disable-pinch');
L.appendSwitch('disable-features','MiddleClickAutoscroll,HardwareMediaKeyHandling,MediaSessionService');
if(PRONTO) for(const s of ['remote-debugging-port','remote-debugging-pipe','remote-allow-origins','inspect','inspect-brk']) L.removeSwitch(s);

protocol.registerSchemesAsPrivileged([{scheme:ESQUEMA,privileges:{standard:true,secure:true,supportFetchAPI:true,stream:true,codeCache:true}}]);
if(process.getuid?.()!==0) app.enableSandbox(); // no Linux, o usuario root nao consegue usar a caixa de areia

let jan=null,fechando=false,acordado=null;
if(!app.requestSingleInstanceLock()) app.quit();
else { app.on('second-instance',()=>{ if(!jan) return; if(jan.isMinimized()) jan.restore(); jan.show(); jan.focus(); }); app.whenReady().then(comeca); }

// ---------- arquivos do jogo
const TIPO={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',json:'application/json',webmanifest:'application/manifest+json',txt:'text/plain; charset=utf-8',svg:'image/svg+xml',png:'image/png',jpg:'image/jpeg',webp:'image/webp',ico:'image/x-icon',woff2:'font/woff2',mp3:'audio/mpeg',ogg:'audio/ogg',wav:'audio/wav',mp4:'video/mp4',webm:'video/webm',glb:'model/gltf-binary',bin:'application/octet-stream',wasm:'application/wasm'};
// So roda codigo que veio com o jogo. Os dois blocos dentro do index entram pela assinatura deles.
function regras(html){ const h=[...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m=>`'sha256-${crypto.createHash('sha256').update(m[1]).digest('base64')}'`).join(' ');
  return `default-src 'none'; script-src 'self' ${h}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' data: blob:; worker-src 'self' blob:; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'`; }
async function entrega(req){
  let p; try{ const u=new URL(req.url); if(u.host!=='choccofun') return new Response(null,{status:404}); p=decodeURIComponent(u.pathname); }catch{ return new Response(null,{status:400}); }
  const daCasa=p.startsWith('/_pc/'),raiz=daCasa?ABERTURA:RAIZ; let rel=daCasa?p.slice(5):p.slice(1); if(!rel||rel.endsWith('/')) rel+='index.html';
  const arq=path.join(raiz,path.normalize(rel)); if(!arq.startsWith(raiz+path.sep)||arq.includes('\0')) return new Response(null,{status:403});
  let dados; try{ dados=await fs.promises.readFile(arq); }catch{ return new Response(null,{status:404}); }
  const ext=path.extname(arq).slice(1).toLowerCase(),h={'content-type':TIPO[ext]||'application/octet-stream','x-content-type-options':'nosniff','accept-ranges':'bytes','cache-control':'no-cache'};
  if(ext==='html') h['content-security-policy']=regras(dados.toString('utf8'));
  const r=/^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range')||'');
  if(r&&(r[1]||r[2])){ const n=dados.length; let a=r[1]?+r[1]:Math.max(0,n-+r[2]),b=r[1]&&r[2]?Math.min(+r[2],n-1):n-1; if(a>b||a>=n) return new Response(null,{status:416,headers:{'content-range':`bytes */${n}`}}); dados=dados.subarray(a,b+1); h['content-range']=`bytes ${a}-${b}/${n}`; h['content-length']=String(dados.length); return new Response(dados,{status:206,headers:h}); }
  h['content-length']=String(dados.length); return new Response(dados,{headers:h});
}

// ---------- o que a janela lembra
const ARQ=()=>path.join(app.getPath('userData'),'janela.json');
let lembra={cheia:true,l:1280,a:720,max:false};
const le=()=>{ try{ const g=JSON.parse(fs.readFileSync(ARQ(),'utf8')); if(typeof g.cheia==='boolean') lembra.cheia=g.cheia; if(typeof g.max==='boolean') lembra.max=g.max; if(g.l>=800&&g.l<=16000) lembra.l=Math.round(g.l); if(g.a>=450&&g.a<=16000) lembra.a=Math.round(g.a); }catch{} };
const grava=()=>{ try{ fs.mkdirSync(app.getPath('userData'),{recursive:true}); fs.writeFileSync(ARQ(),JSON.stringify(lembra)); }catch{} };

function telaCheia(v){ if(!jan||jan.isDestroyed()) return false; v=typeof v==='boolean'?v:!jan.isFullScreen(); if(v!==jan.isFullScreen()) jan.setFullScreen(v); return v; }
function acorda(v){ if(v&&acordado===null) acordado=powerSaveBlocker.start('prevent-display-sleep'); else if(!v&&acordado!==null){ powerSaveBlocker.stop(acordado); acordado=null; } }

async function comeca(){
  le(); Menu.setApplicationMenu(null);
  const ses=session.defaultSession;
  protocol.handle(ESQUEMA,entrega);
  // Nada sai para a internet, e so passam as permissoes que o jogo usa.
  ses.webRequest.onBeforeRequest((d,f)=>f({cancel:!/^(jogo:|data:|blob:|devtools:)/.test(d.url)}));
  const PODE=new Set(['pointerLock','keyboardLock']);
  ses.setPermissionRequestHandler((w,q,f)=>f(PODE.has(q))); ses.setPermissionCheckHandler((w,q)=>PODE.has(q));
  ses.setSpellCheckerEnabled(false); ses.on('will-download',e=>e.preventDefault());

  const tela=screen.getPrimaryDisplay().workAreaSize,cheia=L.hasSwitch('janela')?false:L.hasSwitch('tela-cheia')?true:lembra.cheia;
  jan=new BrowserWindow({width:Math.min(lembra.l,tela.width),height:Math.min(lembra.a,tela.height),minWidth:800,minHeight:450,useContentSize:true,show:false,center:true,title:NOME,backgroundColor:'#000000',fullscreen:cheia,fullscreenable:true,autoHideMenuBar:true,darkTheme:true,
    icon:nativeImage.createFromPath(path.join(__dirname,process.platform==='win32'?'icone.ico':'icone.png')),
    webPreferences:{preload:path.join(__dirname,'ponte.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false,webviewTag:false,devTools:!PRONTO,spellcheck:false,navigateOnDragDrop:false,enableWebSQL:false,safeDialogs:true,disableDialogs:true}});
  const w=jan.webContents;
  w.setWindowOpenHandler(()=>({action:'deny'}));
  const trava=(e,u)=>{ u=e.url||u; if(!u.startsWith(BASE+'/')) e.preventDefault(); };
  w.on('will-navigate',trava); w.on('will-redirect',trava); w.on('will-attach-webview',e=>e.preventDefault()); w.on('will-prevent-unload',e=>e.preventDefault());
  w.on('did-finish-load',()=>{ w.setZoomFactor(1); w.setVisualZoomLevelLimits(1,1).catch(()=>{}); }); w.on('zoom-changed',()=>w.setZoomFactor(1));
  jan.on('page-title-updated',e=>e.preventDefault()); jan.setMenu(null);
  jan.once('ready-to-show',()=>{ if(lembra.max&&!cheia) jan.maximize(); jan.show(); jan.focus(); });
  const avisa=()=>{ if(jan.isDestroyed()) return; const v=jan.isFullScreen(); if(!L.hasSwitch('janela')&&!L.hasSwitch('tela-cheia')){ lembra.cheia=v; grava(); } w.send('tela',v); };
  jan.on('enter-full-screen',avisa); jan.on('leave-full-screen',avisa);
  const mede=()=>{ if(jan.isFullScreen()||jan.isMinimized()) return; lembra.max=jan.isMaximized(); if(!lembra.max) [lembra.l,lembra.a]=jan.getContentSize(); };
  jan.on('resize',mede); jan.on('maximize',mede); jan.on('unmaximize',mede);
  jan.on('focus',()=>acorda(true)); jan.on('blur',()=>{ acorda(false); ses.flushStorageData(); }); jan.on('minimize',()=>acorda(false));
  jan.on('close',()=>{ fechando=true; grava(); ses.flushStorageData(); }); jan.on('closed',()=>{ jan=null; acorda(false); });
  w.on('render-process-gone',(e,d)=>{ if(fechando||d.reason==='clean-exit') return; const r=dialog.showMessageBoxSync(jan,{type:'error',title:NOME,message:'O jogo parou de repente.',detail:'O último ponto salvo está guardado. Se isso se repetir, baixe a qualidade dos gráficos nas Configurações.',buttons:['Abrir de novo','Fechar'],defaultId:0,cancelId:1,noLink:true}); if(r===0) w.loadURL(BASE+'/_pc/index.html'); else app.quit(); });
  w.on('did-fail-load',(e,c,t,u,principal)=>{ if(!principal||c===-3) return; dialog.showErrorBox(NOME,'Não deu para abrir os arquivos do jogo. Instale o jogo de novo. Seu jogo salvo não será apagado.'); app.quit(); });
  await w.loadURL(BASE+'/_pc/index.html'+(!PRONTO&&process.env.CHOCCOFUN_TESTE?'?teste':'')).catch(()=>{});
}

// ---------- o que o jogo pode pedir
const veio=e=>jan&&e.senderFrame===jan.webContents.mainFrame&&e.senderFrame.url.startsWith(BASE+'/');
ipcMain.on('sair',e=>{ if(veio(e)) app.quit(); });
ipcMain.handle('telaCheia',(e,v)=>veio(e)?telaCheia(v):false);
ipcMain.handle('estaTelaCheia',e=>!!(veio(e)&&jan.isFullScreen()));
// Placa de video desligada: o jogo abriria em camera lenta ou preto. Melhor avisar.
ipcMain.handle('video',e=>{ const s=app.getGPUFeatureStatus(); return veio(e)?String(s.webgl2||s.webgl||''):''; });
ipcMain.on('semVideo',e=>{ if(!veio(e)) return; dialog.showMessageBoxSync(jan,{type:'warning',title:NOME,message:'O computador não ligou a placa de vídeo para o jogo.',detail:'Atualize o programa da placa de vídeo (NVIDIA, AMD ou Intel) e reinicie o computador. Sem isso, o jogo pode ficar muito lento ou não aparecer.',buttons:['Entendi'],noLink:true}); });
app.on('before-quit',()=>{ fechando=true; }); app.on('window-all-closed',()=>app.quit());
app.on('web-contents-created',(e,w)=>{ w.setWindowOpenHandler(()=>({action:'deny'})); });

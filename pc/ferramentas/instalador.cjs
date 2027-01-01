// Junta a pasta pronta do Windows num instalador so. Roda no Windows, no Linux e no Mac.
const fs=require('fs'),path=require('path'),crypto=require('crypto'),{spawnSync}=require('child_process');
const W=require('app-builder-lib/out/toolsets/windows'),Z=require('app-builder-lib/out/toolsets/7zip');
const P=path.join(__dirname,'..'),DE=path.join(P,'saida','win-unpacked'),G=path.join(P,'gerado'),versao=require('../package.json').version;
const roda=(c,a,o={})=>{ const r=spawnSync(c,a,{stdio:['ignore','pipe','inherit'],encoding:'utf8',maxBuffer:1<<28,shell:/\.cmd$/.test(c),...o}); if(r.status!==0){ console.error(r.stdout); throw new Error(path.basename(c)+' falhou ('+(r.status??r.error?.message)+')'); } return r.stdout; };
(async()=>{
  if(!fs.existsSync(path.join(DE,'ChoccoFun.exe'))) throw new Error('rode antes: npm run windows');
  fs.mkdirSync(G,{recursive:true}); fs.copyFileSync(path.join(P,'..','jogo','LICENCAS.txt'),path.join(DE,'LICENCAS.txt'));
  const arq=[],pas=[]; let b=0; (function anda(r){ for(const e of fs.readdirSync(path.join(DE,r),{withFileTypes:true})){ const q=r?r+'/'+e.name:e.name; if(e.isDirectory()){ anda(q); pas.push(q); } else { arq.push(q); b+=fs.statSync(path.join(DE,q)).size; } } })('');
  const w=q=>'$INSTDIR\\'+q.replace(/\//g,'\\').replace(/\$/g,'$$$$'); fs.writeFileSync(path.join(G,'lista.nsh'),'\ufeff'+[...arq.map(q=>`Delete "${w(q)}"`),...pas.map(q=>`RMDir "${w(q)}"`)].join('\r\n')+'\r\n');
  const pac=path.join(G,'jogo.7z'); fs.rmSync(pac,{force:true}); console.log('comprimindo',arq.length,'arquivos,',(b/1048576).toFixed(0),'MB');
  roda(await Z.getPath7za(),['a','-t7z','-mx=7','-m0=lzma2','-md=32m','-ms=on','-mmt='+(process.env.NUCLEOS||2),'-mtc=off',pac,'.'],{cwd:DE});
  const nome=`ChoccoFun-Instalador-${versao}.exe`,sai=path.join(P,'saida',nome),mb=Math.ceil(b/1048576),livre=Math.ceil(mb+fs.statSync(pac).size/1048576+50),m=await W.getMakeNsisPath('1.2.1');
  const t=process.platform==='win32'?'/':'-',D=(k,v)=>`${t}D${k}=${v}`;
  const log=roda(m.path,[t+'V3',t+'INPUTCHARSET','UTF8',D('VERSAO',versao),D('SAIDA',sai),D('PACOTE',pac),D('LISTA',path.join(G,'lista.nsh')),D('TAMANHO_MB',mb),D('TAMANHO_KB',Math.round(b/1024)),D('LIVRE_MB',livre),path.join(P,'instalador','instalador.nsi')],{env:{...process.env,...m.env}});
  for(const l of log.split('\n')) if(/warning/i.test(l)) console.log(l); fs.rmSync(pac,{force:true});
  const d=fs.readFileSync(sai); console.log(JSON.stringify({arquivo:nome,bytes:d.length,tamanho:(d.length/1048576).toFixed(0)+' MB',versao,sha256:crypto.createHash('sha256').update(d).digest('hex')},null,1));
})().catch(e=>{ console.error('ERRO',e.message); process.exit(1); });

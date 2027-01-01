// Copia o jogo para dentro do programa, sem mexer no original. So entra o que o jogo usa.
const fs=require('fs'),path=require('path'),P=path.join(__dirname,'..'),DE=path.join(P,'..','jogo'),PARA=path.join(P,'jogo');
const FORA=[/\.local\./,/\.blend\d*$/,/\.npy$/,/\.map$/,/(^|[\\/])\./,/(^|[\\/])__pycache__/,/brcode/i];
fs.rmSync(PARA,{recursive:true,force:true}); let n=0,b=0;
(function anda(r){ for(const e of fs.readdirSync(path.join(DE,r),{withFileTypes:true})){ const q=path.join(r,e.name); if(FORA.some(x=>x.test(q))) continue; if(e.isDirectory()) anda(q); else if(e.isFile()){ fs.mkdirSync(path.join(PARA,r),{recursive:true}); fs.copyFileSync(path.join(DE,q),path.join(PARA,q)); n++; b+=fs.statSync(path.join(DE,q)).size; } } })('');
if(!fs.existsSync(path.join(PARA,'index.html'))) throw new Error('faltou o index.html do jogo');
console.log(`jogo copiado: ${n} arquivos, ${(b/1048576).toFixed(0)} MB`);

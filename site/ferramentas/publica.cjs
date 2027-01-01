// Junta em site/publicar so o que pode ir para o ar (sem ferramentas e sem nenhum arquivo .local).
const fs=require('fs'),p=require('path'),R=p.join(__dirname,'..'),D=p.join(R,'publicar'); fs.rmSync(D,{recursive:true,force:true}); fs.mkdirSync(D);
for(const n of ['index.html','em-breve.html','config.js','favicon.ico','site.webmanifest','css','js','img','fontes']) fs.cpSync(p.join(R,n),p.join(D,n),{recursive:true,filter:f=>!/\.local\./.test(f)});
// o Pix mora em config.local.js (fora do git, porque o repositorio e publico) e entra sozinho na copia que vai para o ar; use --sem-pix para deixar de fora
const L=p.join(R,'config.local.js'); let pix=false;
if(fs.existsSync(L)&&!process.argv.includes('--sem-pix')){ const w={}; new Function('window',fs.readFileSync(L,'utf8'))(w); const c=w.CHOCCOFUN_LOCAL; if(c){ fs.appendFileSync(p.join(D,'config.js'),'\nfor(const [k,v] of Object.entries('+JSON.stringify(c)+')) Object.assign(window.CHOCCOFUN[k]??={},v);\n'); pix=!!c.pix; } }
console.log('pronto:',D,pix?'| com Pix':'| sem Pix');

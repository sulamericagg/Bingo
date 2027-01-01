// Junta em site/publicar so o que pode ir para o ar (sem ferramentas e sem nenhum arquivo .local).
const fs=require('fs'),p=require('path'),R=p.join(__dirname,'..'),D=p.join(R,'publicar'); fs.rmSync(D,{recursive:true,force:true}); fs.mkdirSync(D);
for(const n of ['index.html','em-breve.html','config.js','favicon.ico','site.webmanifest','css','js','img','fontes']) fs.cpSync(p.join(R,n),p.join(D,n),{recursive:true,filter:f=>!/\.local\./.test(f)});
console.log('pronto:',D);

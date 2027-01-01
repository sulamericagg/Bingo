// Monta equipe/publicar: a entrada da Team Ross na raiz e cada jogo feito aqui na sua pasta (/choccofun/).
// Para entrar um jogo novo: ponha em jogos.json. Com "pasta" vazia ele aparece so com a marca e a situacao.
const fs=require('fs'),p=require('path'),{execFileSync}=require('child_process'),R=__dirname,D=p.join(R,'publicar');
const E=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const I={PC:'<rect x="2" y="4" width="20" height="13" rx="1.5"/><path d="M8 21h8M12 17v4"/>',Celular:'<rect x="6.5" y="2" width="11" height="20" rx="2"/><path d="M11 19h2"/>',Controle:'<path d="M7 7h10c3 0 5 4 5 8 0 3-3 4-5 1l-1-1H8l-1 1c-2 3-5 2-5-1 0-4 2-8 5-8zM7 10v3M5.5 11.500h3M16 10.500v.1M18 12.500v.1"/>'};
if(!fs.existsSync(p.join(R,"img/compartilhar.jpg"))) console.log("falta img/compartilhar.jpg");
const J=JSON.parse(fs.readFileSync(p.join(R,'jogos.json'),'utf8'));
const capa=j=>{ const t=j.pasta?'a':'div'; return `<${t} class="capa" id="${E(j.id)}"${j.pasta?` href="${E(j.pasta)}"`:''}>${j.fundo?`<img class="fundo" src="${E(j.fundo)}" alt="${E(j.alt)}">`:''}<div class="texto"><img class="marca" src="${E(j.marca)}" alt="${E(j.nome)}">${j.resumo?`<p>${E(j.resumo)}</p>`:''}<ul class="dados"><li class="sit">${E(j.situacao)}</li>${j.suporte.map(s=>`<li><svg viewBox="0 0 24 24" aria-hidden="true">${I[s]||''}</svg>${E(s)}</li>`).join('')}</ul>${j.pasta?'<span class="ver">Ver o jogo</span>':''}</div></${t}>`; };
const nomes=fs.readFileSync(p.join(R,'../jogo/js/nomes.js'),'utf8').match(/EQUIPE=(\[\[.*?\]\]);/s)[1], eq=new Function('return '+nomes)();
execFileSync(process.execPath,[p.join(R,'../site/ferramentas/publica.cjs'),...process.argv.slice(2)],{stdio:'inherit'});
fs.rmSync(D,{recursive:true,force:true}); fs.mkdirSync(D);
for(const n of ['css','img','fontes','favicon.ico','404.html']) fs.cpSync(p.join(R,n),p.join(D,n),{recursive:true});
fs.writeFileSync(p.join(D,'index.html'),fs.readFileSync(p.join(R,'modelo.html'),'utf8').replace('<!--JOGOS-->',()=>J.map(capa).join('\n')).replace('<!--EQUIPE-->',()=>eq.map(([a,b])=>`<li><b>${E(a)}</b><span>${E(b)}</span></li>`).join('\n')));
fs.cpSync(p.join(R,'../site/publicar'),p.join(D,'choccofun'),{recursive:true});
console.log('pronto:',D);

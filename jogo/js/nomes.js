// NOMES DO JOGO. Mude aqui e troca em tudo: legendas, documentos, objetivos e creditos.
// Deixe nome:'' enquanto nao decidiram. Aparece o "sem" no lugar.
// segredo:true => o nome NUNCA aparece na tela, mesmo preenchido, ate a historia revelar (revela('guia')).
export const NOMES={
 protagonista:{nome:'Nathan',completo:'Nathan Collins',sem:''},                     // quem joga
 comprador:{nome:'',sem:'Telefone'},                  // o do audio no comeco
 guia:{nome:'',sem:'Alto-falante',segredo:true},      // voz do passeio. Ninguem sabe quem e
 // familia dona da fabrica: so aparece na tela quando a historia revelar
 fundador:{nome:'Victor Blackwood',sem:'o fundador',segredo:true},
 esposa:{nome:'Eleanor Blackwood',sem:'a esposa',segredo:true},
 filho:{nome:'Oliver Blackwood',sem:'o filho',segredo:true},
 socorro:{nome:'',sem:'Voz'},                         // quem acha ele no fim
 cacau:{nome:'',sem:'a coisa de cacau'},
 chiclete:{nome:'',sem:'a coisa rosa'},
};
const ver=new Set(); export const revela=q=>ver.add(q);
export const nome=q=>{ const n=NOMES[q]; return !n?'':n.nome&&(!n.segredo||ver.has(q))?n.nome:n.sem; };
export const txt=t=>t.replace(/\{(\w+)\}/g,(_,q)=>nome(q)); // "{comprador} ligou"

// quem faz o jogo (creditos, na ordem)
export const EQUIPE=[['Diogo Kinder (DK Ross)','Criador da Team Ross, programador, roteirista e beta tester'],['Kinder Ross','Direção artística'],['Isabele Oliveira','Marketing, roteirista e beta tester'],['Sofia Kinder','Setor criativo'],['Amanda Cunha','Setor criativo'],['Estúdio SULAMÉRICA','Vozes'],['Danúbia Cunha','Tradução']];

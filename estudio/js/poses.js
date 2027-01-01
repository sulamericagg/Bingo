// Poses e movimentos prontos. Tudo em graus por osso [x,y,z], no repouso o boneco esta em pe com os bracos ao lado do corpo, olhando para +z, esquerda em +x.
// Sinais: braco para a frente x<0; braco esquerdo para fora z>0 (direito z<0); cotovelo dobra x<0; coxa para a frente x<0; joelho dobra x>0; tronco para a frente x>0.
import {euler} from './toca_cena.js';
const P=(g,qd=[0,0,0],mE='solta',mD='solta')=>({q:Object.fromEntries(Object.entries(g).map(([o,a])=>[o,euler(...a)])),qd,mE,mD});
export const POSES={
 em_pe:['Em pé',P({bracoE:[2,0,7],bracoD:[2,0,-7],antebracoE:[-12],antebracoD:[-12],coxaE:[0,0,2],coxaD:[0,0,-2]})],
 andando:['Andando',P({coxaE:[-26],canelaE:[8],coxaD:[20],canelaD:[22],peD:[10],bracoE:[22,0,6],bracoD:[-24,0,-6],antebracoE:[-14],antebracoD:[-22],coluna:[3]},[0,-.03,0])],
 correndo:['Correndo',P({coxaE:[-58],canelaE:[74],coxaD:[28],canelaD:[38],peD:[22],bracoE:[40,0,8],bracoD:[-42,0,-8],antebracoE:[-88],antebracoD:[-88],coluna:[12],peito:[4,10,0]},[0,-.05,0],'fechada','fechada')],
 agachado:['Agachado',P({coxaE:[-104,8,8],canelaE:[122],peE:[-18],coxaD:[-96,-8,-8],canelaD:[126],peD:[-30],coluna:[22],peito:[8],cabeca:[-20],bracoE:[-42,0,8],bracoD:[-42,0,-8],antebracoE:[-48],antebracoD:[-48]},[0,-.50,-.02])],
 sentado:['Sentado',P({coxaE:[-86,4,3],canelaE:[84],coxaD:[-86,-4,-3],canelaD:[84],coluna:[4],bracoE:[-22,0,7],bracoD:[-22,0,-7],antebracoE:[-58],antebracoD:[-58]},[0,-.44,0])],
 deitado:['Deitado',P({quadril:[-90],coxaE:[0,0,5],coxaD:[0,0,-5],peE:[35],peD:[35],bracoE:[0,0,18],bracoD:[0,0,-18],antebracoE:[-10],antebracoD:[-10]},[0,-.80,0])],
 desmaiado:['Caído de lado',P({quadril:[-82,62,0],coluna:[14],peito:[10],cabeca:[18,0,14],coxaE:[-48],canelaE:[70],coxaD:[-16],canelaD:[38],bracoE:[-62,0,14],antebracoE:[-40],bracoD:[-30,0,-10],antebracoD:[-70]},[0,-.74,0])],
 ajoelhado:['Ajoelhado',P({coxaE:[-4],canelaE:[94],peE:[38],coxaD:[-4],canelaD:[94],peD:[38],coluna:[10],cabeca:[14],bracoE:[-10,0,8],bracoD:[-10,0,-8],antebracoE:[-34],antebracoD:[-34]},[0,-.42,0])],
 aponta:['Apontando',P({bracoD:[-84,0,-4],antebracoD:[-6],bracoE:[2,0,8],antebracoE:[-14],peito:[0,10,0],cabeca:[0,-6,0]},[0,0,0],'solta','aponta')],
 olha_lado:['Olhando de lado',P({pescoco:[0,24,0],cabeca:[0,34,0],peito:[0,10,0],bracoE:[2,0,7],bracoD:[2,0,-7],antebracoE:[-12],antebracoD:[-12]})],
 pega:['Pegando',P({bracoD:[-68,0,-4],antebracoD:[-22],maoD:[-10],coluna:[10],bracoE:[4,0,8],antebracoE:[-16],cabeca:[12]},[0,0,0],'solta','aberta')],
 segura:['Segurando',P({bracoD:[-30,0,-6],antebracoD:[-78],bracoE:[-30,0,6],antebracoE:[-78],cabeca:[14]},[0,0,0],'fechada','fechada')],
 mao_cabeca:['Mão na cabeça',P({bracoD:[-72,0,-34],antebracoD:[-138,0,0],coluna:[12],cabeca:[20,0,-8],bracoE:[2,0,9],antebracoE:[-18]},[0,0,0],'solta','aberta')],
 chorando:['Chorando',P({bracoE:[-58,0,-12],antebracoE:[-128],bracoD:[-58,0,12],antebracoD:[-128],coluna:[16],peito:[12],pescoco:[12],cabeca:[16]},[0,-.02,0],'aberta','aberta')],
 susto:['Susto',P({bracoE:[-50,0,24],antebracoE:[-92],bracoD:[-50,0,-24],antebracoD:[-92],coluna:[-12],cabeca:[-4],coxaD:[16],canelaD:[16],coxaE:[-8]},[0,-.04,-.05],'aberta','aberta')],
 golpeado:['Levando golpe',P({coluna:[26],peito:[16,-16,0],cabeca:[18,0,8],bracoE:[-44,0,10],antebracoE:[-84],bracoD:[-36,0,-14],antebracoD:[-72],coxaE:[-30],canelaE:[40],coxaD:[10],canelaD:[22]},[0,-.10,-.06])],
 bracos_cruz:['Braços cruzados',P({bracoE:[-34,0,-4],antebracoE:[-88,0,-58],bracoD:[-38,0,4],antebracoD:[-96,0,58],coxaE:[0,0,4],coxaD:[0,0,-4]},[0,0,0],'fechada','fechada')],
 capsula:['Dentro da cápsula',P({bracoE:[0,0,4],bracoD:[0,0,-4],antebracoE:[-6],antebracoD:[-6],cabeca:[14],coluna:[2]},[0,.0,0])],
};
export const pose=id=>structuredClone(POSES[id][1]);
const M=(...p)=>P(...p), K=(dt,p,f=0,jeito='suave',lado=0)=>({dt,pose:typeof p==='string'?pose(p):p,f,jeito,lado});
// Movimentos: varios quadros de uma vez. dt = segundos desde o comeco, f = metros para a frente
export const MOVIMENTOS={
 anda3:['Andar 3 m',[K(0,'em_pe'),K(2.5,'em_pe',3,'andar')]],
 corre5:['Correr 5 m',[K(0,'em_pe'),K(1.7,'em_pe',5,'correr')]],
 agacha:['Agachar',[K(0,'em_pe'),K(.9,'agachado')]],
 senta:['Sentar',[K(0,'em_pe'),K(.55,M({coluna:[26],coxaE:[-52],canelaE:[50],coxaD:[-52],canelaD:[50],bracoE:[14,0,8],bracoD:[14,0,-8],antebracoE:[-20],antebracoD:[-20]},[0,-.20,-.12])),K(1.2,'sentado')]],
 levanta:['Levantar do chão',[K(0,'deitado'),K(1.0,M({quadril:[-38],coluna:[34],peito:[14],coxaE:[-58],canelaE:[40],coxaD:[-62],canelaD:[74],bracoE:[42,0,20],antebracoE:[-10],bracoD:[20,0,-16],antebracoD:[-30],cabeca:[10]},[0,-.72,0])),K(2.0,M({quadril:[14],coluna:[24],coxaE:[-100],canelaE:[100],coxaD:[4],canelaD:[96],peD:[36],bracoE:[-58,0,8],antebracoE:[-30],bracoD:[-30,0,-12],antebracoD:[-20]},[0,-.40,.05])),K(2.8,M({coluna:[30],coxaE:[-34],canelaE:[40],coxaD:[-20],canelaD:[36],bracoE:[-14,0,10],bracoD:[-14,0,-10],antebracoE:[-24],antebracoD:[-24],cabeca:[6]},[0,-.10,0])),K(3.5,'em_pe')]],
 cai:['Cair',[K(0,'em_pe'),K(.35,M({coluna:[-14],bracoE:[-60,0,50],bracoD:[-60,0,-50],antebracoE:[-30],antebracoD:[-30],coxaE:[-20],canelaE:[40],coxaD:[-10],canelaD:[30],cabeca:[16]},[0,-.14,-.12])),K(.75,M({quadril:[-52],coluna:[18],cabeca:[20],coxaE:[-40],canelaE:[44],coxaD:[-30],canelaD:[50],bracoE:[30,0,40],bracoD:[30,0,-40],antebracoE:[-20],antebracoD:[-20]},[0,-.70,-.35])),K(1.05,'deitado',-.35)]],
 desmaia:['Desmaiar',[K(0,'em_pe'),K(.6,M({coluna:[20],peito:[12],cabeca:[30],coxaE:[-46],canelaE:[88],coxaD:[-34],canelaD:[78],bracoE:[4,0,8],bracoD:[4,0,-8]},[0,-.30,.04])),K(1.3,'desmaiado')]],
 golpe:['Levar golpe',[K(0,'em_pe'),K(.16,'golpeado',-.25),K(.9,'em_pe',-.35)]],
 olha:['Olhar em volta',[K(0,'em_pe'),K(.8,'olha_lado'),K(1.7,'olha_lado'),K(2.6,M({pescoco:[0,-24,0],cabeca:[0,-36,0],peito:[0,-10,0],bracoE:[2,0,7],bracoD:[2,0,-7],antebracoE:[-12],antebracoD:[-12]})),K(3.4,M({pescoco:[0,-24,0],cabeca:[0,-36,0],peito:[0,-10,0],bracoE:[2,0,7],bracoD:[2,0,-7],antebracoE:[-12],antebracoD:[-12]})),K(4.1,'em_pe')]],
 aponta:['Apontar',[K(0,'em_pe'),K(.5,'aponta'),K(1.8,'aponta'),K(2.4,'em_pe')]],
 pega:['Pegar algo',[K(0,'em_pe'),K(.6,'pega'),K(.85,M({bracoD:[-68,0,-4],antebracoD:[-22],coluna:[10],bracoE:[4,0,8],antebracoE:[-16],cabeca:[12]},[0,0,0],'solta','fechada')),K(1.5,M({bracoD:[-24,0,-6],antebracoD:[-86],bracoE:[2,0,7],antebracoE:[-12],cabeca:[16]},[0,0,0],'solta','fechada'))]],
 sai_capsula:['Sair da cápsula',[K(0,'capsula'),K(1.2,M({bracoE:[-30,0,34],antebracoE:[-50],bracoD:[-30,0,-34],antebracoD:[-50],cabeca:[4],coluna:[4]},[0,0,0],'aberta','aberta')),K(2.4,M({bracoE:[-46,0,38],antebracoE:[-36],bracoD:[-20,0,-34],antebracoD:[-60],coluna:[20],peito:[8],cabeca:[16],coxaD:[-48],canelaD:[52]},[0,-.03,.05],'fechada','fechada'),.18),K(3.3,M({bracoE:[10,0,34],antebracoE:[-30],bracoD:[-10,0,-20],antebracoD:[-40],coluna:[26],peito:[10],cabeca:[20],coxaE:[14],canelaE:[22],coxaD:[-30],canelaD:[30]},[0,-.10,0],'aberta','solta'),.62),K(4.4,M({bracoE:[-40,0,10],antebracoE:[-30],bracoD:[-40,0,-10],antebracoD:[-30],coluna:[38],peito:[14],cabeca:[6],coxaE:[-44],canelaE:[52],coxaD:[-40],canelaD:[50]},[0,-.15,-.04]),1.15),K(5.8,M({bracoE:[-4,0,9],antebracoE:[-20],bracoD:[-4,0,-9],antebracoD:[-20],coluna:[14],peito:[8],cabeca:[4]},[0,-.02,0]),1.25)]],
};

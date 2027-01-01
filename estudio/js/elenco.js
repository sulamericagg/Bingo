// QUEM APARECE NAS CENAS. Um lugar so.
// Para trocar o boneco pelo modelo final: ponha o .glb em estudio/modelos/ e escreva glb:'modelos/victor.glb' na pessoa. Nada mais muda.
//   O modelo precisa de ossos com nomes do Mixamo (mixamorigHips, mixamorigLeftArm...) ou iguais aos do boneco (quadril, bracoE...),
//   em pose T ou A, olhando para +z, em metros. Se tiver expressoes com os nomes do ARKit (jawOpen, eyeBlinkLeft...), o rosto gravado mexe nele.
// Os nomes que aparecem vem do jogo (jogo/js/nomes.js). A chave e a mesma de la.
import {NOMES} from '../jogo/js/nomes.js';
export const PESSOAS={
 protagonista:{altura:1.78,cor:0x66727d},
 fundador:{altura:1.84,cor:0x6a4446},
 esposa:{altura:1.68,cor:0x5a7069},
 filho:{altura:1.30,cor:0x8f7c56,cabeca:1.16},
 guia:{altura:1.68,cor:0x7d748a,rotulo:'Voz do passeio',soVoz:true},
 comprador:{altura:1.75,cor:0x7b7b6c,rotulo:'Voz no telefone',soVoz:true},
 outro:{altura:1.74,cor:0x8d877d,rotulo:'Figurante'},
};
export const CRIATURAS={
 cacau:{rotulo:'Cacau em Pó',tipo:'monstro',sala:'B',passo:1.5},
 chiclete:{rotulo:'Criatura de chiclete',tipo:'polvo',sala:'C',passo:1.4},
 wafer:{rotulo:'Cobra de wafer',tipo:'cobra',sala:'F',passo:2},
};
export const nomeDe=k=>PESSOAS[k]?.rotulo||CRIATURAS[k]?.rotulo||NOMES[k]?.nome||NOMES[k]?.sem||k;
export const curto=k=>nomeDe(k).split(' ')[0]==='Voz'?nomeDe(k):nomeDe(k).split(' ')[0];
export const corDe=k=>'#'+(PESSOAS[k]?.cor??0x8a5a3a).toString(16).padStart(6,'0');

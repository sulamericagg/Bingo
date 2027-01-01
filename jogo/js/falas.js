// TODAS AS FALAS. Para dublar: grave cada uma e salve em assets/voz/<id>.mp3 com o mesmo nome. Sem arquivo, aparece so a legenda.
export const FALAS={
 c_audio:['comprador','Ô, já que teu lote pega a entrada, consegue tirar umas fotos? Vê se dá pra salvar o portão.'],
 p_caiu:['protagonista','Ah... onde eu caí?'],
 p_camera:['protagonista','A câmera... isso não é a mesma sala.'],
 p_gente:['protagonista','Tem gente na foto. Não tem ninguém aqui.'],
 p_lembranca:['protagonista','Vou levar um. De lembrança.'],
 p_energia:['protagonista','Tem energia aqui?'],
 p_radio:['protagonista','Isso tá vindo do rádio?'],
 p_porra:['protagonista','Que porra é essa?'],
 p_meio:['protagonista','Parece que tem alguma coisa no meio.'],
 p_seco:['protagonista','Só pinga. Falta encher o tanque lá em cima.'],
 p_agua:['protagonista','A água tirou a massa. Mas aquela peça apagou.'],
 g_bemvindo:['guia','Seja bem-vindo à ChoccoFun! Antes de entrar, retire o seu bilhete.'],
 g_guarde:['guia','Guarde-o com carinho. Vamos precisar dele na saída.'],
 g_catraca:['guia','Passe pela catraca e siga a faixa amarela. Nossa primeira demonstração começa logo ali.'],
 g_caminho:['guia','Conheça o maravilhoso caminho do cacau!'],
 g_circulo:['guia','Consegue ver o círculo amarelo? É ali que a nossa chuva de chocolate começa.'],
 g_reservatorio:['guia','Antes do banho, confira se o reservatório está pronto.'],
 g_campainha:['guia','Quando ouvirem a campainha, a próxima etapa estará começando.'],
 g_mao:['guia','Segurem bem a mão de quem veio com vocês.'],
};
export const GRAVADAS=new Set(['c_audio','p_caiu','p_energia','p_radio','p_porra','p_meio','p_agua','g_bemvindo','g_guarde','g_catraca','g_caminho','g_circulo','g_reservatorio','g_campainha','g_mao']);

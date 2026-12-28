/**
 * O catálogo guarda as palavras sem acento (comparar é mais fácil); a tela mostra com acento.
 *   acentua('dragao de agua') → 'dragão de água'
 * Palavra que já veio com acento fica como está. -ao → -ão e -oes → -ões saem por regra; o resto está na lista.
 */
const LISTA = `
água águas árvore árvores avião armário açaí açúcar abóbora abóboras águia âncora ácido alienígena acadêmico anúncio ártico átomo áudio aéreo aérea automático abacaxi acrílico aquário aquática aquático
açougue açoite abajur astronáutica atlético atômica atômico autódromo aeródromo
baú bambolê bebê bebês bússola búfalo batom baleia bilíngue bíblia bumerangue balé botânica brócolis binóculo binóculos basquete bônus babá baiacu biquíni
café cafés cérebro céu câmera câmeras cânion cálice ciência ciclope chá chapéu chapéus crânio círculo cômoda coração cavalo-marinho cão cães código cítara caçamba cabeça caçarola caçador caça calça calças carroça carroças cócegas calçada cilíndrico cenário comício consultório cartório canário canguru cáctus crepúsculo colmeia côncavo congelador crocodilo croquete crepe cágado címbalo coliseu chaminé chaminés criança crianças cipó capô cerimônia caminhão cartão
dinossauro dúzia dominó diário dólar dançarina dança dragão drácula dálmata detergente diadema dócil
elétrica elétrico elétricas elétricos estátua estátuas esôfago espaçonave espaço estação estádio esquilo ébano egípcio egípcia ênfase escritório estêncil elástica elástico elásticos esqueleto egito esfera
fóssil fósseis fábrica fogão farmácia faraó fênix férias fósforo fantástico físico fúria fúcsia ficção fórmula feijão feijões filé filhote floresta foguete frigorífico frágil
gênio girassol gás gelatina glacê galáxia guindaste ginásio gás guaraná gamão gaivota geográfico glória gibão gênero
hélice hélices herói heroína hipopótamo hambúrguer hambúrgueres helicóptero hidráulica hospício harmônica histórico híbrido
ímã ímãs índio ídolo ioiô iogurte iguana ícone iglu
jacaré jacarés joaninha júpiter jiló juíza juiz jóquei javali jaleco
kiwi karaokê
lâmpada lâmpadas lápis lábio líder limão língua linguiça lagartixa lençol lâmina lótus laço laços louça louças lança lançador
maçã maçãs mágico mágica mágicos mágicas máquina máquinas maçaneta melancia mísseis míssil médico médica médicos múmia múmias mamãe mãe microônibus micro-ondas móvel móveis músico música macarrão mamão máscara máscaras martíni medalhão miçanga miçangas maçarico mármore metrô microscópio monóculo minério minúsculo minúscula minúsculos máximo mínimo
nave ninja nenê neném nécessaire número números náutico
óculos ônibus órgão ópera ósculo óvni ovni oásis óleo ostra octógono orangotango orquídea
pássaro pássaros pião pavão pé pés panda pônei pôneis pântano pérola pérolas picolé picolés pinguim pirâmide pirâmides pá pás plástico plásticos pêssego pêssegos  plâncton pólen porão polícia pôster páscoa planetário pó pórtico público petróleo pão pães paçoca praça prédio prédios princípio poção porta-aviões purê pistácio patê periquito pêndulo peão pátio
química químico quilômetro quiuí
rádio rádios robô robôs relógio relógios régua régua réguas rápido rápida rápidos rápidas réptil rã rãs remédio rímel rubi romã ragu refém
sábio sofá sofás sítio satélite satélites sanduíche sanduíches sabão sério sombrero símbolo sinaleira sótão safári sódio sushi
táxi táxis televisão tubarão tênis tatuí tatuagem telescópio troféu troféus trégua três trilogia trenó trenós tucano triângulo trânsito túnel túneis tigresa tobogã tobogãs tiranossauro tambor tamborim torrão técnico tábua tábuas tática tênue termômetro títere tornado tapeçaria têmpera teleférico telefônico telégrafo trançado turbilhão touca
último única único unicórnio unicórnios urso
violão violões veículo veículos vôlei vídeo vulcão vulcões vestíbulo víbora vampiro ventríloquo vírus vaquinha vovó vovô vitória-régia
xícara xícaras xadrez xilofone
zoológico zíper zumbi
azul-marinho pé-de-moleque você até já é são não à só também vocês está será avó avô
dálmata pterodáctilo ferrovia velocímetro espátula móbile bélico esférico metálico metálica metálicas mecânico mecânica mecânicos médio média romântico pré-histórico pré-histórica histórica jurássico aéreas assombrada
gigantesco pequenininho cinquenta sabonete vitória sérum tricô crochê fliperama aspirador grampeador cadeirinha bilhar pebolim fêmea calçado mocassim maiô macacão roupão pijama colchão edredom edredão travesseiro almofadão
frágeis fáceis fácil difícil incrível invisível horrível terrível comestível móbil inflável infláveis dobrável submergível submersível teleguiado reciclável
serviços serviço moço moça moças cabeçudo cabeçuda abraço braço braços pedaço palhaço palhaços preguiça bicho-preguiça fumaça geleia graça onça onças lenço lenços taça taças traça poço poços almoço pescoço pescoçudo pescoçuda aço balanço balanços berço berços caroço terço
relâmpago relâmpagos trovão raio sísmico meteoro eólica solar chuviscos nevasca avalanche vácuo gravitacional cósmico cósmica galáctico galáctica lunático
estetoscópio hidrômetro calculadora computador
pelúcia
chimpanzé chimpanzés lêmure lêmures ouriço ouriços quati alcateia mandíbula pangolim ornitorrinco vespão escorpião escorpiões camarão camarões siri tatuzinho avestruz gambá gambás furão furões tamanduá tamanduás sabiá sabiás jabuti bacurau pirarucu
sucuri jiboia anaconda suçuarana
cavalheiro príncipe príncipes sacerdote mosqueteiro índia bárbaro centurião
kung-fu karatê judô jiu-jitsu muay-thai
`;
const MAPA = new Map<string, string>();
const limpa = (w: string) => w.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
for (const w of LISTA.split(/\s+/)) {
  const k = limpa(w);
  if (w && k !== w && !MAPA.has(k)) MAPA.set(k, w);
}
/** palavras em -ao que NÃO levam til */
const SEM_TIL = new Set(['ao', 'cacao', 'karao', 'mao mao', 'nao']);
export function acentua(txt: string): string {
  return txt
    .split(' ')
    .map((w) => {
      if (/[^\x20-\x7e]/.test(w)) return w;
      const k = w.toLowerCase();
      let r = MAPA.get(k);
      if (!r && !SEM_TIL.has(k)) {
        if (/[a-z]cao$/.test(k) && !/(balcao|falcao|vulcao|calcao)$/.test(k)) r = k.replace(/cao$/, 'ção');
        else if (/[a-z]{2}ao$/.test(k) || k === 'mao' || k === 'pao' || k === 'cao') r = k.replace(/ao$/, 'ão');
        else if (/[a-z]coes$/.test(k) && !/(balcoes|falcoes|vulcoes|calcoes)$/.test(k)) r = k.replace(/coes$/, 'ções');
        else if (/[a-z]{2}oes$/.test(k)) r = k.replace(/oes$/, 'ões');
      }
      if (!r) return w;
      return w[0] !== k[0] ? r.charAt(0).toUpperCase() + r.slice(1) : r;
    })
    .join(' ');
}

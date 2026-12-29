/* ============================================================
 *  BLOOP AUDIO — SOM INTELIGENTE: o que muda conforme ONDE está quem ouve.
 *
 *  O jogo só informa o lugar, pode ser a cada quadro (sem mudança, não custa nada):
 *    ouvinte.em('cabine', { abertura: 0.4 });   // vidro 40% aberto deixa entrar 40% do som de fora
 *    ouvinte.em('caverna');  ouvinte.em('casa', { abertura: portaAberta ? 1 : 0 });
 *    ouvinte.em('agua');     ouvinte.em('fora');
 *  O resto é aqui:
 *   - "lá fora" (ambiente e sons com posição no mundo) abafa e baixa quando há parede, vidro ou água no meio;
 *   - os sons do próprio jogador continuam nítidos e ganham o eco do lugar (caixinha, sala, gruta);
 *   - embaixo da água TUDO fica surdo; os botões do aplicativo nunca mudam.
 *  Som posicional de dentro do mesmo lugar (rádio no painel): play(nome, { pos, dentro: true }).
 *  Som próprio, feito à mão, que vem de fora: ligue em audio.fxFora() no lugar de audio.fxOut().
 *  Ao abrir ou fechar um jogo volta sozinho para 'fora'.
 * ============================================================ */
import { engine } from './engine';

export type LugarDoOuvinte = 'fora' | 'cabine' | 'casa' | 'caverna' | 'agua';

interface Escuta {
  /** o que vem de fora: até que frequência passa (Hz) e quanto (dB) */
  corte: number;
  db: number;
  /** o mesmo corte para tudo, inclusive os sons do jogador (só na água) */
  tudo: number;
  /** eco do lugar: duração (s), queda, brilho 0..1 e volume; atraso antes da 1ª volta (s) */
  eco?: { dur: number; queda: number; brilho: number; vol: number; atraso: number };
}
const ABERTO = 20000;
export const ESCUTA: Record<LugarDoOuvinte, Escuta> = {
  fora: { corte: ABERTO, db: 0, tudo: ABERTO },
  // lataria e vidro: sobra o grave; eco quase nenhum, só "caixinha"
  cabine: { corte: 650, db: -8, tudo: ABERTO, eco: { dur: 0.14, queda: 3, brilho: 0.35, vol: 0.16, atraso: 0.002 } },
  casa: { corte: 850, db: -9, tudo: ABERTO, eco: { dur: 0.45, queda: 3, brilho: 0.4, vol: 0.22, atraso: 0.006 } },
  // gruta: o de fora quase some e a cauda é longa e escura
  caverna: { corte: 700, db: -14, tudo: ABERTO, eco: { dur: 2.4, queda: 2.4, brilho: 0.22, vol: 0.5, atraso: 0.03 } },
  agua: { corte: 420, db: -6, tudo: 700, eco: { dur: 0.7, queda: 2.6, brilho: 0.1, vol: 0.3, atraso: 0.01 } },
};

/** cauda do lugar: ruído filtrado que se apaga, com energia igual para todos (o volume vem de `vol`) */
function cauda(c: BaseAudioContext, e: NonNullable<Escuta['eco']>): AudioBuffer {
  const pre = Math.floor(e.atraso * c.sampleRate);
  const n = pre + Math.floor(e.dur * c.sampleRate);
  const b = c.createBuffer(1, n, c.sampleRate);
  const d = b.getChannelData(0);
  let lp = 0;
  let s = 0;
  for (let i = pre; i < n; i++) {
    lp += (Math.random() * 2 - 1 - lp) * e.brilho;
    d[i] = lp * Math.pow(1 - (i - pre) / (n - pre), e.queda);
    s += d[i] * d[i];
  }
  const g = 1 / Math.sqrt(s || 1);
  for (let i = pre; i < n; i++) d[i] *= g;
  return b;
}

const caudas = new Map<LugarDoOuvinte, AudioBuffer>();
let lugar: LugarDoOuvinte = 'fora';
let aberto = 0;
let troca = 0;

function aplica(novoLugar: boolean): void {
  const c = engine.ctx;
  if (!c) return;
  const e = ESCUTA[lugar];
  const t = c.currentTime;
  const topo = Math.min(ABERTO, c.sampleRate * 0.45);
  // a abertura mistura o fechado com o ar livre (na frequência, em oitavas, como o ouvido percebe)
  const mix = (hz: number) => Math.min(topo, hz * Math.pow(ABERTO / hz, aberto));
  // entrar na água é brusco; o resto passa macio
  const tc = lugar === 'agua' ? 0.04 : 0.12;
  engine.foraLp.frequency.setTargetAtTime(mix(e.corte), t, tc);
  engine.foraVol.gain.setTargetAtTime(Math.pow(10, (e.db * (1 - aberto)) / 20), t, tc);
  engine.surdo.frequency.setTargetAtTime(Math.min(topo, e.tudo), t, tc);
  if (!novoLugar) return;
  // o eco sai, troca de lugar no silêncio e volta: trocar com som estala
  const wet = engine.ecoVol.gain;
  wet.setTargetAtTime(0, t, 0.05);
  clearTimeout(troca);
  troca = window.setTimeout(() => {
    engine.ecoLiga(!!e.eco);
    if (!e.eco) return;
    let b = caudas.get(lugar);
    if (!b) caudas.set(lugar, (b = cauda(c, e.eco)));
    engine.eco.buffer = b;
    wet.setTargetAtTime(e.eco.vol, c.currentTime, 0.08);
  }, 260);
}

export const ouvinte = {
  /** onde está quem ouve. `abertura` 0..1: vidro, porta ou janela abertos (na água não vale) */
  em(l: LugarDoOuvinte, o: { abertura?: number } = {}): void {
    const a = l === 'agua' || l === 'fora' ? 0 : Math.max(0, Math.min(1, o.abertura ?? 0));
    const novo = l !== lugar;
    if (!novo && Math.abs(a - aberto) < 0.02) return;
    lugar = l;
    aberto = a;
    aplica(novo);
  },
  get lugar(): LugarDoOuvinte {
    return lugar;
  },
  get abertura(): number {
    return aberto;
  },
};
// o jogo pode avisar antes de o áudio existir
engine.onReady(() => aplica(true));

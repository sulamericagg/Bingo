/* ============================================================
 *  OURO TRUCK — UMA função para todo som de batida, material e evento:
 *      toca('corrente', 0.8, ponto)                     toca e acaba sozinho
 *      const h = toca('sirene', 1, ponto, true);        segura até h.para(); h.move(ponto, força) acompanha
 *      cacos(20, 0.7, ponto)                            vidro no chão, pedaço por pedaço
 *  força 0..1 · ponto = posição na cena (THREE.Vector3 serve); sem ponto = aqui, em quem ouve.
 *  Distância abaixa, abafa e atrasa; direção vai para o lado certo; nunca repete a mesma variante duas vezes seguidas.
 * ============================================================ */
import { engine } from '../../../audio/engine';
import { batidas, type Nome } from './batidas';
import { mesa } from './mesa';

export type { Nome } from './batidas';
export interface Ponto {
  x: number;
  y: number;
  z: number;
}
export interface Toque {
  para(): void;
  move(p?: Ponto, forca?: number): void;
}
interface Ficha {
  /** volume, variantes, quantos ao mesmo tempo, distância (m) em que ainda soa cheio */
  v: number;
  n: number;
  max: number;
  ref: number;
  /** laço: segundos que dura se ninguém segurar */
  laco?: number;
  estrada?: boolean;
  /** é na própria cabine: o vidro fechado não abafa */
  perto?: boolean;
}
export const FICHAS: Record<Nome, Ficha> = {
  corrente: { v: 0.4, n: 6, max: 5, ref: 7 },
  correnteArrasta: { v: 0.34, n: 1, max: 2, ref: 7, laco: 2.6 },
  gancho: { v: 0.5, n: 4, max: 3, ref: 9 },
  caboTensiona: { v: 0.42, n: 2, max: 2, ref: 9, laco: 3 },
  caboEstala: { v: 0.8, n: 3, max: 2, ref: 16 },
  lataRaspa: { v: 0.55, n: 2, max: 2, ref: 12, laco: 2.6 },
  lataAmassa: { v: 0.7, n: 4, max: 3, ref: 14 },
  pancada: { v: 0.95, n: 4, max: 3, ref: 24 },
  pneuPassa: { v: 0.62, n: 6, max: 8, ref: 9 },
  mola: { v: 0.34, n: 6, max: 6, ref: 7 },
  chassi: { v: 0.34, n: 5, max: 3, ref: 8 },
  pneuBate: { v: 0.75, n: 4, max: 4, ref: 11 },
  caco: { v: 0.3, n: 8, max: 10, ref: 5 },
  vidroQuebra: { v: 0.6, n: 3, max: 2, ref: 12 },
  cone: { v: 0.42, n: 4, max: 4, ref: 6 },
  coneArrasta: { v: 0.32, n: 1, max: 2, ref: 6, laco: 0.9 },
  sapata: { v: 0.6, n: 3, max: 3, ref: 10 },
  hidraulico: { v: 0.2, n: 1, max: 2, ref: 9, laco: 2.5 },
  lona: { v: 0.4, n: 5, max: 3, ref: 7 },
  arFreio: { v: 0.4, n: 4, max: 3, ref: 9 },
  arEscapa: { v: 0.26, n: 4, max: 3, ref: 7 },
  porta: { v: 0.6, n: 3, max: 2, ref: 8 },
  cargaSolta: { v: 0.6, n: 5, max: 3, ref: 9 },
  engate: { v: 0.8, n: 3, max: 2, ref: 11 },
  troca: { v: 0.3, n: 4, max: 2, ref: 7 },
  bipeRe: { v: 0.13, n: 1, max: 2, ref: 9 },
  chuvaVidro: { v: 0.4, n: 1, max: 1, ref: 9, laco: 3, estrada: true, perto: true },
  pneuAgua: { v: 0.5, n: 1, max: 2, ref: 9, laco: 3, estrada: true },
  pneuCascalho: { v: 0.6, n: 1, max: 2, ref: 9, laco: 3, estrada: true },
  pneuAsfalto: { v: 0.5, n: 1, max: 1, ref: 9, laco: 3, estrada: true },
  vento: { v: 0.6, n: 1, max: 1, ref: 9, laco: 4, estrada: true },
  sirene: { v: 0.4, n: 1, max: 2, ref: 34, laco: 8 },
  helicoptero: { v: 0.6, n: 1, max: 1, ref: 45, laco: 6 },
};
const SR = 32000;
export const TODOS = Object.keys(FICHAS) as Nome[];

/* ------------------------------ fábrica ------------------------------ */
const banco = new Map<string, AudioBuffer>();
let oficina: ReturnType<typeof batidas> | null = null;
let pedido = false;
function guarda(c: BaseAudioContext, k: string, x: Float32Array): AudioBuffer {
  const b = c.createBuffer(1, x.length, SR);
  b.getChannelData(0).set(x);
  banco.set(k, b);
  return b;
}
/** desenha todos os sons num Worker, sem travar o quadro (uma vez) */
export function prepara(): void {
  const c = engine.ctx;
  if (pedido || !c) return;
  pedido = true;
  try {
    const u = URL.createObjectURL(new Blob([`const f=(${String(batidas)})(${SR});onmessage=(e)=>{for(const[n,v]of e.data){const x=f(n,v);postMessage([n+v,x],[x.buffer])}postMessage(null);close()}`], { type: 'text/javascript' }));
    const w = new Worker(u);
    w.onmessage = (e: MessageEvent<[string, Float32Array] | null>) => {
      if (e.data) guarda(c, ...e.data);
      else URL.revokeObjectURL(u);
    };
    // sem Worker (aparelho antigo), cada som é desenhado na primeira vez que toca
    w.onerror = () => URL.revokeObjectURL(u);
    w.postMessage(TODOS.flatMap((n) => Array.from({ length: FICHAS[n].n }, (_, v) => [n, v])));
  } catch {
    /* idem */
  }
}
/** o som pronto (desenha na hora se ainda não chegou do Worker) */
export function amostra(c: BaseAudioContext, n: Nome, v = 0): AudioBuffer {
  return banco.get(n + v) ?? guarda(c, n + v, (oficina ??= batidas(SR))(n, v));
}

/* ------------------------------ quem ouve ------------------------------ */
const M = new Float32Array(16);
let temM = false;
let abafado = 0;
/** por quadro: a câmera (matrixWorldInverse) e quanto a cabine está fechada, 0..1 */
export function ouvido(inversa: ArrayLike<number>, dentro: number): void {
  M.set(inversa);
  temM = true;
  abafado = dentro;
}
export interface Onde {
  d: number;
  pan: number;
  ganho: number;
  corte: number;
}
/** de onde vem: distância, lado, ganho e corte de agudos */
const AQUI: Onde = { d: 0, pan: 0, ganho: 1, corte: 14000 };
export function onde(p: Ponto | undefined, ref: number): Onde {
  const casca = 1 - 0.45 * abafado;
  if (!p || !temM) return { d: 0, pan: 0, ganho: casca, corte: 14000 * (1 - 0.72 * abafado) };
  const x = M[0] * p.x + M[4] * p.y + M[8] * p.z + M[12];
  const y = M[1] * p.x + M[5] * p.y + M[9] * p.z + M[13];
  const z = M[2] * p.x + M[6] * p.y + M[10] * p.z + M[14];
  const d = Math.hypot(x, y, z);
  // atrás da cabeça o agudo cai um pouco
  const tras = z > 0 ? 0.75 : 1;
  return { d, pan: (x / (d + 2)) * 0.85, ganho: casca * (ref / (ref + Math.max(0, d - ref * 0.5))) ** 1.25, corte: Math.max(320, (14000 * tras * Math.exp(-d / 130) + 400) * (1 - 0.72 * abafado)) };
}

/* ------------------------------ tocar ------------------------------ */
interface Voz {
  n: Nome;
  s: AudioBufferSourceNode;
  g: GainNode;
  f: BiquadFilterNode;
  p: StereoPannerNode;
  fim: number;
  forca: number;
  preso: boolean;
}
const vozes: Voz[] = [];
const ultima = new Map<Nome, [number, number]>();
const MAX = 30;
const MUDO: Toque = { para: () => undefined, move: () => undefined };
function solta(v: Voz, t: number, q = 0.03): void {
  const i = vozes.indexOf(v);
  if (i < 0) return;
  vozes.splice(i, 1);
  v.g.gain.cancelScheduledValues(t);
  v.g.gain.setTargetAtTime(0, t, q);
  v.s.stop(t + q * 7);
}
/** `depois` = segundos até tocar */
export function toca(n: Nome, forca = 1, ponto?: Ponto, segura = false, depois = 0): Toque {
  const F = FICHAS[n];
  const saida = mesa.canal(F.estrada ? 'estrada' : 'efeitos');
  const c = engine.ctx;
  if (!saida || !c || c.state !== 'running' || forca <= 0.01) return MUDO;
  const agora = c.currentTime;
  for (let i = vozes.length - 1; i >= 0; i--) if (vozes[i].fim < agora) vozes.splice(i, 1);
  const [antes, qual] = ultima.get(n) ?? [-9, -1];
  if (!depois && agora - antes < (F.max > 5 ? 0.012 : 0.03)) return MUDO;
  const iguais = vozes.filter((v) => v.n === n);
  if (iguais.length >= F.max) {
    // cheio: sai o mais fraco, a não ser que o novo seja mais fraco ainda
    const w = iguais.reduce((a, b) => (b.preso ? a : a.preso || b.forca < a.forca ? b : a));
    if (w.preso || w.forca > forca * 1.2) return MUDO;
    solta(w, agora);
  }
  if (vozes.length >= MAX) {
    const w = vozes.find((v) => !v.preso);
    if (!w) return MUDO;
    solta(w, agora);
  }
  const q = F.n > 1 ? (qual + 1 + Math.floor(Math.random() * (F.n - 1))) % F.n : 0;
  ultima.set(n, [agora, q]);
  const s = c.createBufferSource();
  s.buffer = amostra(c, n, q);
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  const g = c.createGain();
  const p = c.createStereoPanner();
  s.connect(f).connect(g).connect(p).connect(saida);
  if (!F.estrada) {
    const eco = c.createGain();
    eco.gain.value = 0.16;
    p.connect(eco).connect(engine.sfxRev);
  }
  const o = F.perto ? AQUI : onde(ponto, F.ref);
  const laco = !!F.laco;
  const t = agora + depois + Math.min(0.6, o.d > 12 ? o.d / 340 : 0);
  // fraco também é mais escuro e um pouco mais grave: bater de leve não é o mesmo som mais baixo
  const vol = (k: number) => F.v * k ** 1.3 * (laco ? 1 : 0.86 + Math.random() * 0.28);
  const corte = (k: number, w: Onde) => Math.min(15000, w.corte * (0.35 + 0.65 * Math.min(1, k)));
  s.playbackRate.value = laco ? 0.94 + 0.12 * forca : (0.92 + Math.random() * 0.16) * (0.95 + 0.05 * forca);
  f.frequency.value = corte(forca, o);
  p.pan.value = o.pan;
  const nivel = vol(forca) * o.ganho;
  const dur = laco ? (segura ? 1e9 : F.laco!) : s.buffer.duration / s.playbackRate.value;
  if (laco) {
    s.loop = true;
    s.start(t, Math.random() * s.buffer.duration);
    g.gain.setValueAtTime(0, t);
    g.gain.setTargetAtTime(nivel, t, 0.06);
    if (!segura) {
      g.gain.setTargetAtTime(0, t + F.laco!, 0.12);
      s.stop(t + F.laco! + 0.9);
    }
  } else {
    g.gain.value = nivel;
    s.start(t);
  }
  const v: Voz = { n, s, g, f, p, fim: t + dur, forca: forca * o.ganho, preso: segura && laco };
  vozes.push(v);
  s.onended = () => p.disconnect();
  let k = forca;
  return {
    para: () => solta(v, c.currentTime, 0.08),
    move(onde2, nova = k) {
      if (!vozes.includes(v)) return;
      k = nova;
      const w = F.perto ? AQUI : onde(onde2, F.ref);
      const a = c.currentTime;
      g.gain.setTargetAtTime(F.v * k ** 1.3 * w.ganho, a, 0.07);
      f.frequency.setTargetAtTime(corte(k, w), a, 0.07);
      p.pan.setTargetAtTime(w.pan, a, 0.07);
      if (laco) s.playbackRate.setTargetAtTime(0.94 + 0.12 * k, a, 0.1);
    },
  };
}
/** vidro que cai: até `n` pedaços (no máximo 24), cada um no seu tempo e no seu lugar */
export function cacos(n: number, forca = 0.7, ponto?: Ponto): void {
  const m = Math.min(24, n);
  for (let i = 0; i < m; i++) {
    const p = ponto && { x: ponto.x + (Math.random() - 0.5) * 3, y: ponto.y, z: ponto.z + (Math.random() - 0.5) * 3 };
    toca('caco', forca * (0.25 + Math.random() * 0.75), p, false, 0.02 + Math.random() ** 1.6 * 1.3);
  }
}
/** uma roda bateu em quebra-molas, buraco ou emenda de ponte. corpo 0 = cavalo, 1 em diante = carreta */
export interface BatidaRoda {
  eixo: number;
  lado: number;
  corpo: number;
  forca: number;
  tipo: string;
}
/** o que uma roda faz ao bater: primeiro o pneu, a mola responde, o quadro torce, e o que está solto cai de volta */
export function rodada(e: BatidaRoda, ponto?: Ponto, carga = 0): void {
  const f = Math.max(0, Math.min(1, e.forca));
  if (f < 0.04) return;
  const seco = /emenda|junta|ponte/.test(e.tipo);
  const dep = (a: number, b: number) => a + Math.random() * (b - a);
  toca('pneuPassa', f * (seco ? 0.7 : 1), ponto);
  if (f > 0.1) toca('mola', f * (seco ? 0.9 : 0.75), ponto, false, dep(0.018, 0.045));
  if (f > 0.28 && e.lado > 0 !== (e.eixo % 2 > 0)) toca('chassi', f * 0.8, ponto, false, dep(0.06, 0.15));
  if (e.corpo > 0 && f > 0.2) toca('corrente', f * 0.55, ponto, false, dep(0.08, 0.2));
  // a carga sobe junto e só desce depois; vazia, quem bate é o assoalho
  if (e.corpo > 0 && f > 0.35) toca(carga > 0.1 ? 'cargaSolta' : 'lataAmassa', f * (carga > 0.1 ? 0.75 : 0.35), ponto, false, dep(0.13, 0.26));
}
/** cala tudo (pausa, saída) */
export function cala(): void {
  const t = engine.ctx?.currentTime ?? 0;
  for (const v of [...vozes]) solta(v, t);
}

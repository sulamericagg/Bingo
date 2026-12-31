/* SONS GRAVADOS — gravações reais e livres (ver gravado/LICENCA.md).
 *   toca('mordida', 0.8)          um dos sons desse nome, sorteado, com o tom variando um pouco
 *   ambiente('chuva', 0.4)        som contínuo: chame a cada quadro com o volume; 0 cala. A emenda da volta não se ouve */
import { engine } from '../../../audio/engine';

const MP3 = import.meta.glob<string>('./gravado/*.mp3', { eager: true, import: 'default', query: '?url' });
/** nome → arquivos (passo-0, passo-1 … são variações de "passo") */
const L: Record<string, string[]> = {};
for (const [k, url] of Object.entries(MP3)) {
  const n = k.replace(/^.*\/|\.mp3$/g, '');
  (L[n] ??= []).push(url);
  const m = /^(.+)-\d$/.exec(n);
  if (m) (L[m[1]] ??= []).push(url);
}
const pronto = new Map<string, AudioBuffer | null>();
function pega(url: string): AudioBuffer | null {
  const c = engine.ctx!;
  const b = pronto.get(url);
  if (b === undefined) {
    pronto.set(url, null);
    void fetch(url)
      .then((r) => r.arrayBuffer())
      .then((a) => c.decodeAudioData(a))
      .then((q) => pronto.set(url, q))
      .catch(() => {});
  }
  return b ?? null;
}
const viva = (): AudioContext | null => (engine.ctx?.state === 'running' ? engine.ctx : null);
/** já deixa carregado: o primeiro toque sai na hora */
export function prepara(...nomes: string[]): void {
  if (viva()) for (const n of nomes) for (const u of L[n] ?? []) pega(u);
}
let ultimo = '';
export function toca(nome: string, vol = 1, rate = 0): (() => void) | undefined {
  const c = viva();
  let l = L[nome];
  if (!c || !l) return undefined;
  if (l.length > 2) l = l.filter((u) => u !== ultimo);
  const b = pega((ultimo = l[Math.floor(Math.random() * l.length)]));
  if (!b) return undefined;
  const s = c.createBufferSource(), g = c.createGain();
  s.buffer = b;
  s.playbackRate.value = rate || (nome.startsWith('seta') ? 1 : 0.93 + Math.random() * 0.14);
  g.gain.value = vol;
  s.connect(g).connect(engine.sfxIn);
  s.start();
  return () => s.stop();
}
interface Laco {
  g: GainNode;
  fim: number;
  v: number;
}
const lacos = new Map<string, Laco>();
const CRUZA = 0.6;
export function ambiente(nome: string, vol: number): void {
  const c = viva();
  if (!c) return;
  let q = lacos.get(nome);
  if (!q) {
    if (vol < 0.004) return;
    const g = c.createGain();
    g.gain.value = 0;
    g.connect(engine.sfxIn);
    lacos.set(nome, (q = { g, fim: 0, v: -1 }));
  }
  if (Math.abs(vol - q.v) > 0.004) q.g.gain.setTargetAtTime((q.v = vol), c.currentTime, 0.12);
  // a próxima volta entra por cima do fim da anterior
  if (vol < 0.004 || c.currentTime < q.fim - CRUZA - 0.25) return;
  const b = pega(L[nome][0]);
  if (!b) return;
  const t = Math.max(c.currentTime, q.fim - CRUZA), s = c.createBufferSource(), e = c.createGain();
  s.buffer = b;
  e.gain.setValueAtTime(0, t);
  e.gain.linearRampToValueAtTime(1, t + CRUZA);
  e.gain.setValueAtTime(1, t + b.duration - CRUZA);
  e.gain.linearRampToValueAtTime(0, t + b.duration);
  s.connect(e).connect(q.g);
  s.start(t);
  q.fim = t + b.duration;
}
/** cala todos os contínuos (pausa, saiu do jogo) */
export function cala(): void {
  for (const n of lacos.keys()) ambiente(n, 0);
}
const VOL: Record<string, number> = { mordida: 0.8, mastiga: 0.5, gole: 0.8, talher: 0.35, sopro: 0.5, chiado: 0.4 };
window.addEventListener('ouro:som', (e) => {
  const { nome, forca } = (e as CustomEvent<{ nome: string; forca: number }>).detail;
  toca(nome, (VOL[nome] ?? 0.6) * (forca ?? 1));
});

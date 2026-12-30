/* SONS GRAVADOS — gravações reais e livres (ver gravado/LICENCA.md). `toca('seta-tic', 0.5)`; carrega na primeira vez. */
import { engine } from '../../../audio/engine';
import tac from './gravado/seta-tac.mp3';
import tic from './gravado/seta-tic.mp3';

const URLS = { 'seta-tic': tic, 'seta-tac': tac };
export type Gravado = keyof typeof URLS;
const pronto = new Map<Gravado, AudioBuffer | null>();
export function toca(id: Gravado, vol = 1, rate = 1): void {
  const c = engine.ctx;
  if (!c || c.state !== 'running') return;
  const b = pronto.get(id);
  if (b === undefined) {
    pronto.set(id, null);
    void fetch(URLS[id])
      .then((r) => r.arrayBuffer())
      .then((a) => c.decodeAudioData(a))
      .then((q) => pronto.set(id, q))
      .catch(() => {});
  }
  if (!b) return;
  const s = c.createBufferSource();
  const g = c.createGain();
  s.buffer = b;
  s.playbackRate.value = rate;
  g.gain.value = vol;
  s.connect(g).connect(engine.sfxIn);
  s.start();
}

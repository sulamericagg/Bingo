/* MÚSICA DO OURO TRUCK — as faixas que o dono mandou (src/ouro-app/musica/*.mp3). Toca no menu e, na estrada, sai do
 * rádio do caminhão. Mesmas chamadas de src/audio/music/index.ts. O arquivo toca direto do disco, sem ocupar memória. */
import { engine } from '../../audio/engine';

/** todas as faixas da pasta, como uma rádio: ordem sorteada, ninguém repete antes de todas tocarem, e nunca abre com a
 * faixa que abriu da última vez */
const FAIXAS = Object.values(import.meta.glob<string>('../musica/*.mp3', { eager: true, import: 'default', query: '?url' }));
const ULTIMA = 'ouro-radio';
let fila: string[] = [];
let agora = '';
function proxima(): string {
  if (!fila.length) {
    fila = FAIXAS.slice();
    for (let i = fila.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [fila[i], fila[j]] = [fila[j], fila[i]];
    }
    // a primeira da fila nova não pode ser a que acabou de tocar nem a que abriu o jogo antes
    const nao = agora || localStorage.getItem(ULTIMA);
    if (fila[0] === nao && fila.length > 1) fila.push(fila.shift()!);
  }
  if (!agora) localStorage.setItem(ULTIMA, fila[0]);
  return (agora = fila.shift()!);
}

let el: HTMLAudioElement | null = null;
let ganho: GainNode | null = null;
let quer: string | null = null;
let corte = 0;
function liga(): void {
  const c = engine.ensure();
  if (!c || !quer || document.hidden) return;
  if (!el) {
    el = new Audio(proxima());
    el.loop = FAIXAS.length < 2;
    el.onended = () => {
      el!.src = proxima();
      void el!.play().catch(() => {});
    };
    el.preload = 'auto';
    ganho = c.createGain();
    ganho.gain.value = 0;
    c.createMediaElementSource(el).connect(ganho).connect(engine.musicIn);
  }
  clearTimeout(corte);
  // no menu ela fica por baixo; no rádio, mais presente
  ganho!.gain.setTargetAtTime(quer === 'menu' ? 0.5 : 0.8, c.currentTime, 0.6);
  void el.play().catch(() => {});
}
function cala(): void {
  if (!el || !engine.ctx) return;
  ganho!.gain.setTargetAtTime(0, engine.ctx.currentTime, 0.25);
  clearTimeout(corte);
  corte = window.setTimeout(() => el!.pause(), 1200);
}
// o aparelho só deixa tocar depois do primeiro toque na tela
addEventListener('pointerdown', () => quer && (!el || el.paused) && liga(), { passive: true });
export const music = {
  get theme(): string | null {
    return quer;
  },
  state: 'calm' as const,
  play(t: string | null = null, _f = 0): void {
    if (quer === t) return;
    quer = t;
    if (t) liga();
    else cala();
  },
  setState(): void {},
  onState: (): (() => void) => () => {},
  setIntensity(): void {},
  sting(): void {},
  pause(): void {
    el?.pause();
  },
  resume(): void {
    liga();
  },
};
export const renderTheme = async (): Promise<null> => null;

/* CÂMBIO — automático (R N D) ou manual, com o desenho das marchas na tela. Regras de caixa de verdade: o neutro entra a
 * qualquer hora; marcha para a frente engata andando; ré com o caminhão quase parado entra de tranco, correndo ela arranha
 * e não entra; reduzir para uma marcha curta demais também arranha. A conta do motor é a de 3d/vehicle/driveline.ts. */
import { engine as som } from '../../audio/engine';
import type { Driveline } from '../../3d/vehicle/driveline';
import type { Rig } from '../../3d/vehicle/rig';
import { batida } from './som/batida';
import { toca } from './som/gravado';

const K = 'ouro-cambio';
let man: boolean | null = null;
export const manual = (): boolean => (man ??= localStorage.getItem(K) === 'manual');
export function trocaCambio(m: boolean): void {
  man = m;
  localStorage.setItem(K, m ? 'manual' : 'auto');
}
/** dente raspando em dente: serra grave picotada, com ruído de metal */
export function arranha(): void {
  const c = som.ensure();
  if (!c || c.state !== 'running') return;
  const t = c.currentTime + 0.005;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.2, t + 0.03);
  g.gain.setValueAtTime(0.17, t + 0.3);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.setValueAtTime(1500, t);
  f.frequency.linearRampToValueAtTime(900, t + 0.5);
  f.Q.value = 0.9;
  f.connect(g).connect(som.sfxIn);
  const n = c.createBuffer(1, Math.ceil(c.sampleRate * 0.55), c.sampleRate);
  const d = n.getChannelData(0);
  for (let i = 0; i < d.length; i++) {
    const q = i / c.sampleRate;
    // 78 dentes por segundo, cada um com um estalo que morre depressa
    const dente = (q * (78 - q * 40)) % 1;
    d[i] = (Math.random() * 2 - 1) * Math.exp(-dente * 5) + Math.sin(q * 6283 * 0.61) * 0.25 * Math.exp(-dente * 3);
  }
  const s = c.createBufferSource();
  s.buffer = n;
  s.connect(f);
  s.start(t);
}
/** pancada seca da transmissão */
export function tranco(k: number): void {
  toca('mourao', 0.35 + 0.4 * k, 0.55);
  if (k > 0.5) batida(0.06);
}
/** pede R (−1), N (0) ou para a frente (1); devolve se entrou */
export function pede(rig: Rig, g: -1 | 0 | 1): boolean {
  const { v } = rig;
  if (g !== 0 && g * v < -(g < 0 ? 2.8 : 3.6)) {
    arranha();
    return false;
  }
  if (g * v < -0.25) {
    // engatou contra o movimento: a caixa segura o caminhão de uma vez
    tranco(Math.min(1, Math.abs(v) / 2.5));
    rig.v *= 0.45;
  } else if (g) tranco(0.1);
  return true;
}
/** marcha escolhida no desenho */
export function engata(rig: Rig, e: Driveline, g: number): boolean {
  if (g < 1) return pede(rig, g < 0 ? -1 : 0);
  if (e.giro(g, Math.abs(rig.v)) > e.o.max * 1.12) {
    arranha();
    return false;
  }
  if (!pede(rig, 1)) return false;
  e.select(g);
  return true;
}
/** o desenho: R e N na primeira coluna, ímpares em cima, pares embaixo, como na manopla */
export function desenho(n: number): string {
  const c = Math.ceil(n / 2) + 1;
  const b = (g: number, s: string) => `<button data-g="${g}" data-touch-ignore>${s}</button>`;
  let cima = b(-1, 'R');
  let baixo = b(0, 'N');
  for (let i = 1; i <= n; i += 2) (cima += b(i, String(i))), (baixo += i < n ? b(i + 1, String(i + 1)) : '<i></i>');
  const w = 200 / c;
  let p = `M${w / 2} 50H${200 - w / 2}`;
  for (let i = 0; i < c; i++) p += `M${w * (i + 0.5)} ${i ? 18 : 18}V${i * 2 - 1 === n ? 50 : 82}`;
  return `<svg viewBox="0 0 200 100" preserveAspectRatio="none" aria-hidden="true"><path d="${p}"/></svg><div style="grid-template-columns:repeat(${c},1fr)">${cima}${baixo}</div>`;
}

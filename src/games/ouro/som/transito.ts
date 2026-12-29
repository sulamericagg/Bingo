/* OURO TRUCK — som dos outros veículos: até 6 mais perto, cada um com um laço de motor e um de pneu, distância, lado
 * e o tom que cai quando passa (Doppler). Barato de propósito: nada é sintetizado na hora. */
import type { Car } from '../../../3d/road/cars';
import { engine } from '../../../audio/engine';
import { laco } from './laco';
import { mesa } from './mesa';
import { TRANSITO } from './motores';
import { amostra, onde } from './toca';

export interface Passante {
  car: Car;
  v: number;
}
type Tipo = keyof typeof TRANSITO;
const VOZES = 6;
const LONGE = 150;
export const tipoDe = (c: Car): Tipo => (!c.pesado && !c.box ? 'carro' : c.len > 12 ? 'onibus' : 'pesado');
const lacos = new Map<Tipo, AudioBuffer>();
export function lacoDe(c: BaseAudioContext, t: Tipo): AudioBuffer {
  let b = lacos.get(t);
  if (!b) lacos.set(t, (b = laco(c, TRANSITO[t].m, TRANSITO[t].rpm, TRANSITO[t].carga)));
  return b;
}
/** os nós de um veículo, em qualquer contexto (a prova sem tela usa o mesmo) */
export function voz(c: BaseAudioContext, t: Tipo, saida: AudioNode) {
  const m = c.createBufferSource();
  const r = c.createBufferSource();
  m.buffer = lacoDe(c, t);
  r.buffer = amostra(c, 'pneuAsfalto');
  m.loop = r.loop = true;
  const gm = c.createGain();
  const gr = c.createGain();
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  const p = c.createStereoPanner();
  gm.gain.value = gr.gain.value = 0;
  m.connect(gm).connect(f);
  r.connect(gr).connect(f);
  f.connect(p).connect(saida);
  m.start(0, Math.random() * m.buffer.duration);
  r.start(0, Math.random() * r.buffer.duration);
  return { m, r, gm, gr, f, p };
}
interface Dono extends ReturnType<typeof voz> {
  q: Passante;
  tipo: Tipo;
  d: number;
}

export class Transito {
  private donos: Dono[] = [];
  private falta: Tipo[] = ['pesado', 'carro', 'onibus'];
  private t = 0;
  quadro(dt: number, lista: readonly Passante[]): void {
    const c = engine.ctx;
    const saida = mesa.canal('estrada');
    if (!c || !saida || c.state !== 'running') return this.cala();
    // um laço novo a cada meio segundo, para não segurar o quadro
    this.t += dt;
    if (this.falta.length && this.t > 0.5) {
      this.t = 0;
      lacoDe(c, this.falta.shift()!);
      return;
    }
    if (this.falta.length) return;
    const agora = c.currentTime;
    const perto: [number, Passante][] = [];
    for (const q of lista) {
      if (!q.car.root.visible) continue;
      const e = q.car.root.matrixWorld.elements;
      const d = onde({ x: e[12], y: e[13] + 1, z: e[14] }, 9).d;
      if (d < LONGE) perto.push([d, q]);
    }
    perto.sort((a, b) => a[0] - b[0]);
    perto.length = Math.min(perto.length, VOZES);
    for (const o of [...this.donos]) if (!perto.some(([, q]) => q === o.q)) this.larga(o, agora);
    for (const [d, q] of perto) {
      let o = this.donos.find((w) => w.q === q);
      if (!o) this.donos.push((o = { ...voz(c, tipoDe(q.car), saida), q, tipo: tipoDe(q.car), d }));
      const e = q.car.root.matrixWorld.elements;
      const w = onde({ x: e[12], y: e[13] + 1, z: e[14] }, o.tipo === 'carro' ? 6 : 9);
      const vel = Math.abs(q.v);
      // quanto a distância muda por segundo dá o Doppler
      const ap = dt > 0 ? Math.max(-70, Math.min(70, (o.d - d) / dt)) : 0;
      o.d = d;
      const dop = 340 / (340 - ap);
      const T = TRANSITO[o.tipo];
      // marcha de cada um: sobe e cai dentro da faixa
      const marcha = 0.72 + 0.4 * ((vel / (o.tipo === 'carro' ? 9 : 5.5)) % 1);
      const parado = vel < 1.5;
      o.m.playbackRate.setTargetAtTime((parado ? T.m.lenta / T.rpm : marcha) * dop, agora, 0.12);
      o.r.playbackRate.setTargetAtTime((0.6 + vel / 36) * dop, agora, 0.12);
      o.gm.gain.setTargetAtTime((o.tipo === 'carro' ? 0.45 : 1.3) * w.ganho * (parado ? 0.4 : 1), agora, 0.09);
      o.gr.gain.setTargetAtTime(Math.min(1, vel / 24) ** 1.5 * (o.tipo === 'carro' ? 0.5 : 0.85) * w.ganho, agora, 0.09);
      o.f.frequency.setTargetAtTime(w.corte, agora, 0.09);
      o.p.pan.setTargetAtTime(w.pan, agora, 0.09);
    }
  }
  private larga(o: Dono, t: number): void {
    this.donos.splice(this.donos.indexOf(o), 1);
    o.gm.gain.setTargetAtTime(0, t, 0.06);
    o.gr.gain.setTargetAtTime(0, t, 0.06);
    o.m.stop(t + 0.5);
    o.r.stop(t + 0.5);
    o.r.onended = () => o.p.disconnect();
  }
  cala(): void {
    const t = engine.ctx?.currentTime ?? 0;
    for (const o of [...this.donos]) this.larga(o, t);
  }
}

/* ============================================================
 *  OURO TRUCK — SOM DO CAMINHÃO. drive.ts chama motor.set(dt, cena) por quadro; o resto acontece aqui:
 *  motor do modelo em uso, turbina, freio-motor, troca de marcha, ar do freio, pneu, vento, chuva no vidro e trânsito.
 *    motores.ts (números) → nucleo.ts (motor) → motor.ts (worklet)      laco.ts + transito.ts (versão barata)
 *    batidas.ts (materiais) → toca.ts (toca, cacos)                     mesa.ts (volumes e equalizador)
 * ============================================================ */
import { engine } from '../../../audio/engine';
import { laco } from './laco';
import { mesa } from './mesa';
import { carrega, MotorSom } from './motor';
import { preparado } from './motores';
import type { Motor } from './nucleo';
import { cala, ouvido, prepara, toca, type Toque } from './toca';
import { type Passante, Transito } from './transito';

export { mesa } from './mesa';
export { type BatidaRoda, cacos, type Nome, type Ponto, rodada, toca } from './toca';

/** o que o som lê da direção (a classe Drive serve) */
export interface Cena {
  engine: { rpm: number; running: boolean; shifting: boolean; gear: number; retarder: number; o: { idle: number; max: number } };
  rig: { v: number; s: number; massT: number; gear: number; tr: { x: number; z: number; yaw: number } };
  road: { grade(s: number): number };
  ctl: { gas: number; brake: number; cruise: number };
  camera: { position: { x: number; y: number; z: number }; matrixWorldInverse: { elements: ArrayLike<number> } };
  traffic: { cars: readonly Passante[] };
  crank: number;
  hand: boolean;
  rain: number;
  brita: number;
}
const li = (x: number): number => Math.max(0, Math.min(1, x));

/** aparelho sem AudioWorklet: dois laços prontos, solto e puxando */
class MotorLaco {
  private f: { s: AudioBufferSourceNode; g: GainNode }[];
  private lp: BiquadFilterNode;
  private g: GainNode;
  constructor(private c: AudioContext, destino: AudioNode, m: Motor) {
    this.lp = c.createBiquadFilter();
    this.lp.type = 'lowpass';
    this.g = c.createGain();
    this.g.gain.value = 0;
    this.lp.connect(this.g).connect(destino);
    this.f = [0.05, 1].map((carga) => {
      const s = c.createBufferSource();
      s.buffer = laco(c, m, 1200, carga, 20);
      s.loop = true;
      const g = c.createGain();
      s.connect(g).connect(this.lp);
      s.start();
      return { s, g };
    });
  }
  set(rpm: number, carga: number, dentro: number): void {
    const t = this.c.currentTime;
    this.f.forEach(({ s, g }, i) => {
      s.playbackRate.setTargetAtTime(Math.max(0.1, rpm / 1200), t, 0.04);
      g.gain.setTargetAtTime(i ? carga : 1 - carga * 0.8, t, 0.07);
    });
    this.lp.frequency.setTargetAtTime(9000 * (1 - 0.92 * dentro), t, 0.1);
    this.g.gain.cancelScheduledValues(t);
    this.g.gain.setTargetAtTime(rpm > 120 ? 1 : 0, t, 0.05);
    this.g.gain.setTargetAtTime(0, t + 0.6, 0.15);
  }
  fim(): void {
    this.g.gain.cancelScheduledValues(0);
    this.g.gain.setTargetAtTime(0, this.c.currentTime, 0.05);
    for (const { s } of this.f) s.stop(this.c.currentTime + 0.5);
  }
}

type Rolo = 'pneuAsfalto' | 'vento' | 'chuvaVidro' | 'pneuAgua' | 'pneuCascalho';
class MotorOuro {
  /** 0 ouvindo de fora … 1 dentro da cabine com os vidros fechados */
  inside = 0;
  /** freio-motor escolhido */
  jake = false;
  private m: Motor = preparado('carcara', 0);
  private id = '';
  private som: MotorSom | null = null;
  private reserva: MotorLaco | null = null;
  private pedindo = false;
  private vez = 0;
  private transito = new Transito();
  private rolos = new Map<Rolo, Toque>();
  private pe = 0;
  private mao = false;
  private trocando = false;
  private bipe = 0;
  /** troca o caminhão: modelo de company/trucks.ts e motor preparado 0..3 */
  caminhao(id: string, eng = 0): void {
    if (this.id === id + eng) return;
    this.id = id + eng;
    this.testa(preparado(id, eng));
    this.reserva?.fim();
    this.reserva = null;
  }
  /** números direto no motor que está tocando (mesa do dono) */
  testa(m: Motor): void {
    this.m = m;
    this.som?.muda(m);
  }
  /** desenha os sons de batida e registra o motor, uma vez */
  record(): void {
    if (mesa.liga()) prepara();
  }
  private pega(): boolean {
    const saida = mesa.canal('motor');
    const c = engine.ctx;
    if (!saida || !c) return false;
    if (this.som || this.reserva) return true;
    if (this.pedindo) return false;
    this.pedindo = true;
    const vez = this.vez;
    void carrega(c).then((ok) => {
      this.pedindo = false;
      if (vez !== this.vez) return;
      if (ok) this.som = new MotorSom(c, saida, this.m, this.ligado ? this.m.lenta : 0);
      else this.reserva = new MotorLaco(c, saida, this.m);
    });
    return false;
  }
  private ligado = false;
  set(dt: number, d: Cena): void {
    const { engine: e, rig, ctl } = d;
    this.ligado = e.running;
    const cam = d.camera;
    ouvido(cam.matrixWorldInverse.elements, this.inside);
    this.estrada(d);
    this.transito.quadro(dt, d.traffic.cars);
    this.ar(dt, d);
    if (!this.pega()) return;
    const c = engine.ctx!;
    const { m } = this;
    const sobe = d.road.grade(rig.s);
    // no automático de velocidade o pé é do computador: a subida diz quanto ele pisa
    const pe = e.shifting ? 0 : Math.max(ctl.gas, ctl.cruise > 0 && ctl.brake < 0.05 ? li(0.25 + sobe * 9 + (ctl.cruise - rig.v) * 0.5) : 0);
    const k = (e.rpm - e.o.idle) / (e.o.max - e.o.idle);
    const rpm = m.lenta + k * (m.corte - m.lenta);
    const carga = li(pe * (0.42 + Math.min(0.42, rig.massT / 90) + Math.max(0, sobe) * 5));
    // atrás do escape: a câmera de trás, medida pelo rumo do caminhão
    const dx = cam.position.x - rig.tr.x;
    const dz = cam.position.z - rig.tr.z;
    const r = Math.hypot(dx, dz) || 1;
    const tras = li(-(dx * Math.sin(rig.tr.yaw) + dz * Math.cos(rig.tr.yaw)) / r) * li((r - 2) / 5);
    const freio = this.jake && pe < 0.05 && e.gear !== 0 ? 0.25 + 0.25 * Math.min(3, e.retarder) : 0;
    const liga = d.crank > 0 ? 1 : e.running ? 2 : 0;
    if (this.reserva) return this.reserva.set(liga ? rpm : 0, carga, this.inside);
    this.som!.comanda(c.currentTime, { rpm, gas: pe, carga, freio, liga, vel: rig.v }, { dentro: this.inside, atras: tras }, 0.6);
  }
  /** ar do freio, câmbio e bipe de ré */
  private ar(dt: number, d: Cena): void {
    const { ctl, rig, engine: e } = d;
    const p = { x: rig.tr.x, y: 1, z: rig.tr.z };
    if (ctl.brake > 0.25) this.pe = Math.max(this.pe, ctl.brake);
    else if (ctl.brake < 0.06 && this.pe) {
      toca('arFreio', 0.3 + 0.6 * this.pe, p);
      this.pe = 0;
    }
    if (d.hand !== this.mao) {
      this.mao = d.hand;
      toca('arFreio', 1, p);
    }
    if (e.shifting && !this.trocando && e.running) {
      toca('troca', 0.55, p);
      toca('arEscapa', 0.4, p, false, 0.12);
    }
    this.trocando = e.shifting;
    this.bipe -= dt;
    if (rig.gear < 0 && e.running && this.bipe <= 0) {
      this.bipe = 0.95;
      toca('bipeRe', 1, p);
    }
  }
  /** pneu no chão, vento, chuva: tudo pela velocidade */
  private estrada(d: Cena): void {
    const v = Math.abs(d.rig.v);
    const q: Record<Rolo, number> = {
      pneuAsfalto: li(v / 26) ** 0.9 * (1 - 0.6 * d.brita),
      vento: li((v - 6) / 26) ** 1.2 * 0.8,
      // o vidro só é ouvido de dentro
      chuvaVidro: li(d.rain * 1.2) * (0.6 + 0.4 * li(v / 20)) * this.inside,
      pneuAgua: li((d.rain - 0.15) * 1.6) * li(v / 18),
      pneuCascalho: d.brita * li(v / 9),
    };
    for (const k of Object.keys(q) as Rolo[]) {
      const f = q[k];
      let r = this.rolos.get(k);
      if (f < 0.03) {
        r?.para();
        this.rolos.delete(k);
        continue;
      }
      if (!r) {
        r = toca(k, f, undefined, true);
        this.rolos.set(k, r);
      }
      // a chuva é no vidro, do lado de cá da cabine: não abafa
      r.move(undefined, f);
    }
  }
  stop(): void {
    this.vez++;
    this.pedindo = false;
    this.som?.fim();
    this.reserva?.fim();
    this.som = this.reserva = null;
    this.transito.cala();
    this.rolos.clear();
    cala();
  }
  /** saiu do jogo: devolve a saída de som como era */
  sai(): void {
    this.stop();
    mesa.sai();
  }
}
/** o motor que o jogador está ouvindo */
export const motor = new MotorOuro();

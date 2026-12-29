/* ============================================================
 *  RESGATE NA VIAGEM — quando a operação começa, quanto falta, quem fica parado e quando o trânsito volta.
 *  O começo sai do relógio de verdade em degraus: quem viaja junto vê o caminhão subir na mesma hora.
 * ============================================================ */
import * as THREE from 'three';
import type { Jogo } from '../../games/ouro/trajeto';
import type { Solids } from '../../3d/road/solids';
import type { RoadWorld } from '../../3d/road/world';
import type { Estrada } from './estrada';
import { FIM, LIVRE, Resgate } from './resgate';
import type { Sinistro } from './sinistro';

type Caixa = ReturnType<Solids['add']>;
/** a operação dispara com o motorista a esta distância, e monta um pouco antes */
const DISPARA = 720;
const DEGRAU = 45;
/** o que segura quem bate: de quando a quando, lugar e meia medida */
const DUROS: [de: number, ate: number, u: number, w: number, r: number, hw: number, hl: number][] = [
  [-1e9, 45, 0, 3.9, 0, 1.75, 4.3], [45, 64, 0, 0.95, 0, 1.1, 4.3], [-1e9, 86, -64, 3.3, 0.22, 0.95, 2.35], [-1e9, 86, 62.5, -4.6, 0.16, 0.95, 2.35], [21.2, 54, 12, -3.6, -0.12, 1.25, 4.6], [17, 74, -17.3, 4.3, 0, 1.25, 4.6], [-1e9, 65, -57, 3.7, 0, 0.95, 2.5],
];
interface Vivo {
  q: Sinistro;
  r: Resgate;
  f: 1 | -1;
  pronto: boolean;
  /** hora do relógio em que começa; indefinida = ninguém chegou perto ainda */
  t0?: number;
  preso: { s: number; way: 1 | -1 }[];
  duro: (Caixa | null)[];
}
export class Resgates {
  private fila: Sinistro[];
  readonly vivos: Vivo[] = [];
  private nasce: Generator<void, void> | null = null;
  private soltos = new Set<Sinistro>();
  /** para fotografar: segundos da operação postos à mão */
  prova: number | null = null;
  private rel = 0;
  constructor(private cena: THREE.Object3D, private land: RoadWorld, private road: Estrada, private jogo: Jogo, sinistros: Sinistro[], private duros: () => Solids | null) {
    this.fila = sinistros.filter((q) => q.tipo === 'tombo');
  }
  private relogio(): number {
    return this.jogo.relogio?.() ?? Date.now() / 1000;
  }
  /** monta um resgate neste lugar, em fatias */
  *monta(q: Sinistro): Generator<void, void> {
    const r = new Resgate(this.cena, this.road, q.s, q.lado, { fx: this.jogo.fx });
    const f = q.lado < 0 ? 1 : -1;
    const v: Vivo = { q, r, f, pronto: false, preso: [{ s: q.s - f * 74, way: f }, { s: q.s + f * 77, way: -f as 1 | -1 }], duro: DUROS.map(() => null) };
    this.vivos.push(v);
    const eu = this.jogo.eu();
    const traf = this.jogo.trafego();
    if (traf) {
      if (Math.abs(eu.s - q.s) > 90) traf.clear(q.s - 78, q.s + 82);
      traf.segura.push(...v.preso);
      traf.fila(4, v.preso[0].s, v.preso[0].way);
      traf.fila(5, v.preso[1].s, v.preso[1].way);
    }
    yield* r.monta();
    v.pronto = true;
  }
  tempo(v: Vivo): number {
    return this.prova ?? (v.t0 === undefined ? -1 : this.relogio() - v.t0);
  }
  update(dt: number, cam: THREE.Vector3): void {
    const eu = this.jogo.eu();
    if (this.nasce) {
      if (this.nasce.next().done) this.nasce = null;
    } else {
      const i = this.fila.findIndex((q) => q.s - eu.s < Math.max(DISPARA, this.land.ahead + 120));
      if (i >= 0) {
        const q = this.fila.splice(i, 1)[0];
        // quem recomeça a viagem em cima do lugar passa livre
        if (q.s - eu.s > 160) this.nasce = this.monta(q);
        else this.soltos.add(q);
      }
    }
    this.rel += dt;
    for (let i = this.vivos.length - 1; i >= 0; i--) {
      const v = this.vivos[i];
      if (eu.s > v.q.s + 330) {
        this.tira(v);
        this.vivos.splice(i, 1);
        continue;
      }
      if (!v.pronto) continue;
      if (v.t0 === undefined && v.q.s - eu.s < DISPARA) v.t0 = Math.ceil((this.relogio() + v.q.t0) / DEGRAU) * DEGRAU - v.q.t0;
      const t = this.tempo(v);
      v.r.sol = this.land.green.sol;
      v.r.em(Math.min(t, FIM + 50), cam, this.rel);
      if (t > LIVRE) this.solta(v);
      this.segura(v, t, eu);
    }
  }
  private solta(v: Vivo): void {
    if (this.soltos.has(v.q)) return;
    this.soltos.add(v.q);
    const l = this.jogo.trafego()?.segura;
    if (l) for (const p of v.preso) if (l.includes(p)) l.splice(l.indexOf(p), 1);
  }
  private segura(v: Vivo, t: number, eu: { s: number; lat: number }): void {
    const D = this.duros();
    if (!D) return;
    DUROS.forEach(([a, b, u, w, r, hw, hl], i) => {
      const on = t >= a && t < b;
      const d = v.duro[i];
      if (!on && d) D.drop(d), (v.duro[i] = null);
      if (!on || d) return;
      const s = v.q.s + v.f * u;
      // nunca nasce em cima de quem está parado ali
      if (Math.abs(eu.s - s) < hl + 9 && Math.abs(eu.lat - v.q.lado * w) < hw + 1.7) return;
      const p = v.r.ponto(u, w, 0, new THREE.Vector3());
      v.duro[i] = D.add(p.x, p.z, v.r.giro(u, r), hw, hl, s);
    });
  }
  /** segundos até a pista abrir neste lugar; 0 = já abriu; indefinido = não é resgate */
  falta(s: number): number | undefined {
    if ([...this.soltos].some((q) => Math.abs(q.s - s) < 2)) return 0;
    const v = this.vivos.find((q) => Math.abs(q.q.s - s) < 2);
    if (v) return v.t0 === undefined ? LIVRE : Math.max(0, LIVRE - this.tempo(v));
    return this.fila.some((q) => Math.abs(q.s - s) < 2) ? LIVRE : undefined;
  }
  /* ------------------------------ a vista de cima ------------------------------ */
  private perto(): Vivo | null {
    const eu = this.jogo.eu();
    if (Math.abs(eu.v) > 1.5) return null;
    return this.vivos.find((v) => v.pronto && v.r.heli && Math.abs(eu.s - v.q.s) < 170 && this.tempo(v) < FIM) ?? null;
  }
  get helicoptero(): boolean {
    return !!this.perto();
  }
  /** põe a câmera na barriga do helicóptero; devolve a abertura da lente, ou nada se não há o que filmar */
  filma(cam: THREE.PerspectiveCamera, yaw: number, pitch: number): number | null {
    const v = this.perto();
    return v ? v.r.filma(cam, this.rel, yaw, pitch) : null;
  }
  private tira(v: Vivo): void {
    this.solta(v);
    const D = this.duros();
    for (const b of v.duro) if (b) D?.drop(b);
    v.r.dispose();
  }
  dispose(): void {
    this.nasce = null;
    for (const v of this.vivos) this.tira(v);
    this.vivos.length = 0;
  }
}

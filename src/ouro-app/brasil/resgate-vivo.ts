/* ============================================================
 *  RESGATE NA VIAGEM — quando a operação começa, quanto falta, quem fica parado e quando o trânsito volta.
 *  O começo sai do relógio de verdade em degraus: quem viaja junto vê o caminhão subir na mesma hora.
 * ============================================================ */
import * as THREE from 'three';
import type { Jogo } from '../../games/ouro/trajeto';
import type { Solids } from '../../3d/road/solids';
import { Esquiva } from './solto';
import type { RoadWorld } from '../../3d/road/world';
import type { Estrada } from './estrada';
import { type Duro, LIVRE, Resgate } from './resgate';
import { ResgateGrande } from './resgate-grande';
import type { Sinistro } from './sinistro';

type Caixa = ReturnType<Solids['add']>;
/** monta quando o motorista chega a esta distância */
const MONTA = 1060;
const DEGRAU = 15;
interface Vivo {
  q: Sinistro;
  r: Resgate;
  f: 1 | -1;
  pronto: boolean;
  /** hora do relógio em que começa; indefinida = ninguém chegou perto ainda */
  t0?: number;
  preso: { s: number; way: 1 | -1 }[];
  duro: (Caixa | null)[];
  /** onde cada um está agora (o que anda é reposto) */
  em: string[];
  esq: Esquiva[];
}
const _p = new THREE.Vector3();
const _r = { s: 0, lat: 0 };
const _o = [0, 0, 0, 0, 0];
export class Resgates {
  private fila: Sinistro[];
  readonly vivos: Vivo[] = [];
  private nasce: Generator<void, void> | null = null;
  private soltos = new Set<Sinistro>();
  /** para fotografar: segundos da operação postos à mão */
  prova: number | null = null;
  so: 'grande' | 'pequeno' | null = null;
  private rel = 0;
  constructor(private cena: THREE.Object3D, private land: RoadWorld, private road: Estrada, private jogo: Jogo, sinistros: Sinistro[], private duros: () => Solids | null) {
    this.fila = sinistros.filter((q) => q.tipo === 'tombo');
  }
  private relogio(): number {
    return this.jogo.relogio?.() ?? Date.now() / 1000;
  }
  /** monta um resgate neste lugar, em fatias */
  *monta(q: Sinistro): Generator<void, void> {
    // duas em cada três são a carreta atravessada; ela tapa os dois lados, então o lado não importa
    const grande = this.so ? this.so === 'grande' : q.t0 % 3 !== 0;
    const lado = grande ? -1 : q.lado;
    const r = new (grande ? ResgateGrande : Resgate)(this.cena, this.road, q.s, lado, { fx: this.jogo.fx });
    const f = lado < 0 ? 1 : -1;
    const v: Vivo = { q, r, f, pronto: false, preso: [{ s: q.s - f * 74, way: f }, { s: q.s + f * 77, way: -f as 1 | -1 }], duro: r.duros.map(() => null), em: [], esq: [] };
    this.vivos.push(v);
    const eu = this.jogo.eu();
    const traf = this.jogo.trafego();
    if (traf) {
      if (Math.abs(eu.s - q.s) > 90) traf.clear(q.s - 78, q.s + 82);
      traf.segura.push(...v.preso);
      traf.fila(7, v.preso[0].s, v.preso[0].way);
      traf.fila(9, v.preso[1].s, v.preso[1].way);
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
      const i = this.fila.findIndex((q) => q.s - eu.s < Math.max(MONTA, this.land.ahead + 120));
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
      if (v.t0 === undefined && v.q.s - eu.s < v.r.dispara) v.t0 = Math.ceil((this.relogio() + v.q.t0) / DEGRAU) * DEGRAU - v.q.t0;
      const t = this.tempo(v);
      v.r.sol = this.land.green.sol;
      v.r.em(Math.min(t, v.r.fim + 50), cam, this.rel);
      this.foge(v, dt, eu);
      if (t > v.r.livre) this.solta(v);
      this.segura(v, t, eu);
    }
  }
  /** a equipe também corre do caminhão: sai de lado do lugar onde a operação a pôs */
  private foge(v: Vivo, dt: number, eu: { s: number; lat: number; v: number }): void {
    if (Math.abs(eu.s - v.q.s) > 190) return;
    v.r.gente.forEach((h, i) => {
      if (!h?.raiz.visible) return;
      const p = h.raiz.getWorldPosition(_p);
      this.road.project(p.x, p.z, v.q.s, _r);
      const e = (v.esq[i] ??= new Esquiva());
      e.passo(dt, _r.s, _r.lat, eu);
      if (Math.abs(e.off) < 0.01) return;
      this.road.sample(_r.s, _o);
      h.raiz.position.x += Math.cos(_o[3]) * e.off;
      h.raiz.position.z -= Math.sin(_o[3]) * e.off;
    });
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
    const lado = -v.f;
    v.r.duros.forEach(([a, b, u0, w0, r0, hw, hl]: Duro, i) => {
      const on = t >= a && t < b;
      const anda = Number.isNaN(u0) ? v.r.andando(t, i) : null;
      const [u, w, r] = anda ?? [u0, w0, r0];
      const d = v.duro[i];
      const k = u.toFixed(0) + w.toFixed(1);
      if (d && (!on || v.em[i] !== k)) D.drop(d), (v.duro[i] = null);
      if (!on || v.duro[i]) return;
      const s = v.q.s + v.f * u;
      // nunca nasce em cima de quem está parado ali
      if (Math.abs(eu.s - s) < hl + 9 && Math.abs(eu.lat - lado * w) < hw + 1.7) return;
      const p = v.r.ponto(u, w, 0, new THREE.Vector3());
      v.duro[i] = D.add(p.x, p.z, v.r.giro(u, r), hw, hl, s);
      v.em[i] = k;
    });
  }
  /** segundos até a pista abrir neste lugar; 0 = já abriu; indefinido = não é resgate */
  falta(s: number): number | undefined {
    if ([...this.soltos].some((q) => Math.abs(q.s - s) < 2)) return 0;
    const v = this.vivos.find((q) => Math.abs(q.q.s - s) < 2);
    if (v) return v.t0 === undefined ? v.r.livre : Math.max(0, v.r.livre - this.tempo(v));
    return this.fila.some((q) => Math.abs(q.s - s) < 2) ? LIVRE : undefined;
  }
  /* ------------------------------ a vista de cima ------------------------------ */
  private perto(): Vivo | null {
    const eu = this.jogo.eu();
    if (Math.abs(eu.v) > 1.5) return null;
    return this.vivos.find((v) => v.pronto && v.r.heli && Math.abs(eu.s - v.q.s) < 170 && this.tempo(v) < v.r.partida) ?? null;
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

/* ============================================================
 *  CHOQUE — o caminhão e a carreta contra quem está na estrada: caixas giradas de verdade, nunca uma dentro da outra.
 *  O leve é empurrado (de frente, de lado e na varrida da carreta) e troca velocidade pela massa; se ele não tem para
 *  onde ir, quem para é o caminhão. Também resume o caminhão em fatias para o trânsito enxergar a pista tapada.
 * ============================================================ */
import type { Rig } from '../vehicle/rig';
import type { Road } from './road';
import { type Body, caixa, fundo, meia, type One, type Quad, type Traffic } from './traffic';

const O = [0, 0, 0, 0, 0];
const P = { s: 0, lat: 0 };
const N = { x: 0, z: 0 };
const G = 9.8;
export interface Pancada {
  c: One;
  /** −1 cavalo, 0… carretas; onde pegou no corpo dele: x (+ esquerda) e z (m) */
  body: number;
  x: number;
  z: number;
  dv: number;
  /** foi com a frente do caminhão */
  frente: boolean;
}
interface Corpo extends Quad { i: number; fore: number; aft: number }
export class Choque {
  private corpos: Corpo[] = [];
  private fatias: Body[] = [];
  private calado = 0;
  onBate: ((p: Pancada) => void) | null = null;
  /** guincho, resgate e batedor: não saem do lugar, quem para é o caminhão */
  fixos: () => readonly Body[] = () => [];
  private fundos = new WeakMap<Body, number>();
  private firme(): void {
    const { rig } = this;
    for (const b of this.fixos()) {
      if (Math.abs(b.s - rig.s) > 48) continue;
      this.road.sample(b.s, O);
      const x = O[0] + Math.cos(O[3]) * b.lat;
      const z = O[2] - Math.sin(O[3]) * b.lat;
      let pior = 0;
      for (const u of this.corpos) {
        const q: Quad = { x, z, yaw: O[3], w: b.l0 ?? 1.05, l: (b.fore + b.aft) / 2 };
        const d = fundo(u, q, N);
        if (d <= pior) continue;
        pior = d;
        // já estava dentro (veio por cima dele): deixa sair, não deixa entrar mais
        if (d <= (this.fundos.get(b) ?? 0) + 1e-5) continue;
        const fu = N.x * Math.sin(u.yaw) + N.z * Math.cos(u.yaw);
        const dv = Math.abs((u.i >= 0 && !rig.coupled ? 0 : rig.v) - b.v);
        if (dv > 1 && this.calado <= 0) {
          this.calado = 1.2;
          const dx = x - u.x;
          const dz = z - u.z;
          rig.onBump?.({ v: dv * Math.max(0.15, Math.abs(fu)), body: u.i, x: Math.max(-1, Math.min(1, (dx * Math.cos(u.yaw) - dz * Math.sin(u.yaw)) / 1.27)), z: Math.max(-u.l, Math.min(u.l, dx * Math.sin(u.yaw) + dz * Math.cos(u.yaw))) + (u.fore - u.aft) / 2 });
        }
        if (Math.abs(fu) < 0.35 && d < 0.3 && u.i < 0) {
          rig.tr.x -= N.x * d;
          rig.tr.z -= N.z * d;
          rig.v *= 0.98;
        } else {
          rig.back();
          // o da frente andando: encosta e segue na velocidade dele
          rig.v = b.v * rig.v > 0 && Math.abs(b.v) < Math.abs(rig.v) ? b.v * 0.9 : 0;
        }
        this.arruma();
        // vale o quanto sobrou depois de segurar: apertar o acelerador não vai entrando aos poucos
        pior = Math.max(0, ...this.corpos.map((o) => fundo(o, q, N)));
      }
      this.fundos.set(b, pior);
    }
  }
  constructor(private road: Road, private rig: Rig, private tr: Traffic, /** até onde vai para trás do eixo: cavalo (ou caminhão inteiro) e carreta */ private aft: () => [number, number]) {
    tr.barra = (c, s, off, skew) => this.pega(c, s, off, skew);
    tr.onToca = (c) => this.toca(c);
  }
  private arruma(): Corpo[] {
    const { rig, corpos } = this;
    const [a, b] = this.aft();
    let n = 0;
    const put = (u: { x: number; z: number; yaw: number }, i: number, fore: number, aft: number) => {
      const c = (corpos[n++] ??= { x: 0, z: 0, yaw: 0, w: 1.27, l: 0, i: 0, fore: 0, aft: 0 });
      const m = (fore - aft) / 2;
      c.x = u.x + Math.sin(u.yaw) * m;
      c.z = u.z + Math.cos(u.yaw) * m;
      c.yaw = u.yaw;
      c.l = (fore + aft) / 2;
      (c.i = i), (c.fore = fore), (c.aft = aft);
    };
    put(rig.tr, -1, 6.05, a);
    // carreta solta no pátio também é corpo
    if (!rig.whole) rig.tl.forEach((u, i) => put(u, i, u.len + 0.6, b));
    corpos.length = n;
    return corpos;
  }
  /** o caminhão para o trânsito: o cavalo inteiro e a carreta em fatias quando está atravessada */
  resumo(): Body[] {
    const { rig, road, fatias } = this;
    let n = 0;
    for (const c of this.arruma()) {
      road.project(c.x, c.z, rig.s - (c.i < 0 ? 0 : c.l), P);
      road.sample(P.s, O);
      const r = c.yaw - O[3];
      const sn = Math.sin(r);
      const cs = Math.cos(r);
      const k = c.i < 0 ? 1 : Math.min(5, Math.max(1, Math.ceil((2 * c.l * Math.abs(sn)) / 2.2)));
      const l = c.l / k;
      for (let j = 0; j < k; j++) {
        const z = -c.l + l * (2 * j + 1);
        const b = (fatias[n++] ??= { s: 0, lat: 0, v: 0, fore: 0, aft: 0, meia: 0 });
        b.s = P.s + z * cs;
        b.lat = P.lat + z * sn;
        b.fore = b.aft = l * Math.abs(cs) + 1.27 * Math.abs(sn);
        b.meia = Math.max(0, l * Math.abs(sn) + 1.27 * Math.abs(cs) - 1.27);
        b.v = (c.i >= 0 && !rig.coupled ? 0 : rig.v) * cs;
      }
    }
    fatias.length = n;
    return fatias;
  }
  private no(c: One, s: number, off: number, skew: number): Quad {
    const q = caixa(c, s, off, skew);
    this.road.sample(s, O);
    const lat = q.x;
    q.x = O[0] + Math.cos(O[3]) * lat;
    q.z = O[2] - Math.sin(O[3]) * lat;
    q.yaw += O[3];
    return q;
  }
  /** quanto um carro posto ali entraria no caminhão */
  private pega(c: One, s: number, off: number, skew: number): number {
    if (Math.abs(s - this.rig.s) > 48) return 0;
    const q = this.no(c, s, off, skew);
    let d = 0;
    for (const u of this.corpos) d = Math.max(d, fundo(u, q, N));
    return d;
  }
  /** tem caminhão a menos de 0,7 m deste ponto do mundo? */
  tapa(x: number, z: number): boolean {
    return this.corpos.some((u) => {
      const dx = x - u.x;
      const dz = z - u.z;
      return Math.abs(dx * Math.cos(u.yaw) - dz * Math.sin(u.yaw)) < u.w + 0.7 && Math.abs(dx * Math.sin(u.yaw) + dz * Math.cos(u.yaw)) < u.l + 0.7;
    });
  }
  /** o carro é que veio em cima do caminhão */
  private toca(c: One): void {
    if (this.calado > 0) return;
    const q = this.no(c, c.s, c.off, c.skew);
    let m = 9;
    let u: Corpo | null = null;
    for (const o of this.corpos) {
      const d = Math.hypot(o.x - q.x, o.z - q.z) - o.l - q.l;
      if (d < m) (m = d), (u = o);
    }
    if (!u) return;
    const f = Math.sin(u.yaw) * Math.sin(O[3]) + Math.cos(u.yaw) * Math.cos(O[3]);
    this.conta(c, u, q, Math.abs(c.v * c.way - this.rig.v * f));
  }
  private conta(c: One, u: Corpo, q: Quad, dv: number): void {
    if (this.calado > 0 || dv < 0.8) return;
    this.calado = 1.2;
    const dx = q.x - u.x;
    const dz = q.z - u.z;
    const x = dx * Math.cos(u.yaw) - dz * Math.sin(u.yaw);
    const z = dx * Math.sin(u.yaw) + dz * Math.cos(u.yaw);
    const frente = u.i < 0 && z > u.l - 0.4 && Math.abs(x) < 1.27 + q.w;
    this.onBate?.({ c, body: u.i, x: Math.max(-1, Math.min(1, x / 1.27)), z: Math.max(-u.l, Math.min(u.l, z)) + (u.fore - u.aft) / 2, dv, frente });
  }
  /** depois de o caminhão andar: separa */
  step(h: number): void {
    const { rig, tr } = this;
    this.calado -= h;
    this.arruma();
    this.firme();
    for (const c of tr.cars) {
      if (Math.abs(c.s - rig.s) > 48) continue;
      for (const u of this.corpos) {
        const q = this.no(c, c.s, c.off, c.skew);
        const d = fundo(u, q, N);
        if (d <= 0) continue;
        const [nx, nz] = [N.x, N.z];
        const nf = nx * Math.sin(O[3]) + nz * Math.cos(O[3]);
        const nl = nx * Math.cos(O[3]) - nz * Math.sin(O[3]);
        const solto = u.i >= 0 && !rig.coupled;
        const fu = nx * Math.sin(u.yaw) + nz * Math.cos(u.yaw);
        const vai = solto ? 0 : rig.v * fu;
        const fecha = vai - (c.v * c.way * nf + c.vo * nl);
        const m = c.car.pesado ? (c.len > 8 ? 14 : 6) : 1.3;
        const M = rig.massT;
        if (fecha > 0) {
          this.conta(c, u, q, fecha);
          const j = (1.08 * fecha * m * M) / (m + M);
          if (!solto) rig.v -= (j / M) * fu;
          c.v += (j / m) * nf * c.way;
          if (!c.hurt) c.v = Math.max(0, c.v);
          c.vo += (j / m) * nl;
        }
        if (tr.empurra(c, nf * (d + 0.004), nl * (d + 0.004))) {
          // carro arrastado de lado ou parado segura um pouco
          if (!solto && Math.abs(rig.v) > 0.05) rig.v -= Math.sign(rig.v) * Math.min(Math.abs(rig.v), 0.5 * G * (m / M) * h);
          continue;
        }
        if (solto) continue;
        // não tem para onde ir: o caminhão segura
        const lado = -(nx * Math.cos(u.yaw) - nz * Math.sin(u.yaw));
        if (Math.abs(fu) < 0.35 && d < 0.2) {
          if (u.i < 0) (rig.tr.x -= nx * d), (rig.tr.z -= nz * d);
          else {
            const z = (q.x - u.x) * Math.sin(u.yaw) + (q.z - u.z) * Math.cos(u.yaw);
            const arm = Math.max(-u.l, Math.min(u.l, z)) + (u.fore - u.aft) / 2 - rig.tl[u.i].len;
            rig.tl[u.i].yaw += (lado * d * arm) / (arm * arm + 4);
          }
          rig.v *= 0.985;
        } else {
          rig.back();
          rig.v = 0;
        }
        this.arruma();
      }
    }
  }
}
/** meia-largura de um veículo do trânsito (conferência) */
export const larg = (c: One): number => meia(c);

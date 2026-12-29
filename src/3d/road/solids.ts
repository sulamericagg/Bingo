/* ============================================================
 *  SÓLIDOS DA ESTRADA — prédio, muro, pilar, bomba: caixas giradas no chão, e o morro íngreme.
 *  Um corpo é uma fileira de círculos; `hit` devolve a entrada mais funda (normal para fora e profundidade).
 * ============================================================ */
import type { Road } from './road';

export interface Box {
  x: number;
  z: number;
  /** cosseno e seno do rumo, meia-largura (x local) e meio-comprimento (z local) */
  c: number;
  s: number;
  w: number;
  l: number;
  /** distância na estrada (para buscar só o que está perto) */
  at: number;
}
export interface Hit {
  /** normal (aponta para fora do sólido) e quanto entrou */
  nx: number;
  nz: number;
  d: number;
}
const P = { s: 0, lat: 0 };
const O = [0, 0, 0, 0, 0];
/** daqui para fora é mata fechada: ninguém passa */
export const WILD = 74;
/** subida que nenhum caminhão vence (altura por metro) */
const STEEP = 0.42;
export class Solids {
  readonly boxes: Box[] = [];
  private near: Box[] = [];
  private from = 1e9;
  constructor(private road: Road) {}
  add(x: number, z: number, yaw: number, w: number, l: number, at: number): Box {
    const b = { x, z, c: Math.cos(yaw), s: Math.sin(yaw), w, l, at };
    this.boxes.push(b);
    this.from = 1e9;
    return b;
  }
  drop(b: Box): void {
    const i = this.boxes.indexOf(b);
    if (i >= 0) this.boxes.splice(i, 1);
    this.from = 1e9;
  }
  /** a origem do desenho andou (ver RoadWorld.shift) */
  shift(dx: number, dz: number): void {
    for (const b of this.boxes) {
      b.x -= dx;
      b.z -= dz;
    }
  }
  /** chame uma vez por quadro: separa o que está perto */
  focus(s: number): void {
    if (Math.abs(s - this.from) < 12) return;
    this.from = s;
    this.near = this.boxes.filter((b) => Math.abs(b.at - s) < 90);
  }
  hit(x: number, z: number, r: number, guess: number, out: Hit): boolean {
    out.d = 0;
    for (const b of this.near) {
      const dx = x - b.x;
      const dz = z - b.z;
      // local: x para a esquerda do rumo, z para a frente
      const u = dx * b.c - dz * b.s;
      const v = dx * b.s + dz * b.c;
      const cu = Math.max(-b.w, Math.min(b.w, u));
      const cv = Math.max(-b.l, Math.min(b.l, v));
      let nu = u - cu;
      let nv = v - cv;
      let d: number;
      const q = Math.hypot(nu, nv);
      if (q > 1e-5) {
        d = r - q;
        nu /= q;
        nv /= q;
      } else {
        // centro dentro da caixa: sai pelo lado mais perto
        const a = b.w - Math.abs(u);
        const e = b.l - Math.abs(v);
        nu = a < e ? Math.sign(u) || 1 : 0;
        nv = a < e ? 0 : Math.sign(v) || 1;
        d = r + Math.min(a, e);
      }
      if (d <= out.d) continue;
      out.d = d;
      out.nx = nu * b.c + nv * b.s;
      out.nz = -nu * b.s + nv * b.c;
    }
    // morro: longe da pista, onde o chão sobe demais
    const { road } = this;
    road.project(x, z, guess, P);
    const a = Math.abs(P.lat);
    if (a > road.half + 5) {
      const sg = Math.sign(P.lat);
      road.sample(P.s, O);
      const rise = (road.terrain(P.s, P.lat + sg * 1.6, O[1]) - road.terrain(P.s, P.lat - sg * 0.4, O[1])) / 2;
      const d = Math.max(a + r - WILD, rise > STEEP ? Math.min(0.6, (rise - STEEP) * 3) : 0);
      if (d > out.d) {
        out.d = d;
        out.nx = -Math.cos(O[3]) * sg;
        out.nz = Math.sin(O[3]) * sg;
      }
    }
    return out.d > 0;
  }
}

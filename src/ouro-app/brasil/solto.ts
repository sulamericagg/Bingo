/* ============================================================
 *  GENTE E CONE DE VERDADE — quem está a pé vê o caminhão chegando e corre para o lado: nunca é atropelado, nem com o
 *  motorista mais louco. Cone leva a pancada, voa, rola e fica caído onde parou.
 * ============================================================ */
import * as THREE from 'three';
import type { Eu } from './acontece';

/** frente do cavalo e rabo da carreta, contados do eixo (m); meia-largura com o espelho */
const FRENTE = 6.1;
const RABO = 21;
const MEIA = 1.55;
/** corre no máximo isto (m/s); se faltar tempo, pula mais rápido */
const CORRE = 5.2;
const lim = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

/** desvio lateral de uma pessoa em (s, lat); `off` é quanto ela já saiu do lugar */
export class Esquiva {
  off = 0;
  /** andando agora? (para a perna) e metros corridos */
  v = 0;
  passos = 0;
  private lado = 0;
  /** devolve true enquanto está correndo */
  passo(dt: number, s: number, lat: number, eu: Eu): boolean {
    const d = eu.v < -0.3 ? eu.s - RABO - s : s - eu.s - FRENTE;
    const atras = eu.v < -0.3 ? s - eu.s - FRENTE : eu.s - RABO - s;
    const v = Math.abs(eu.v);
    const aqui = lat + this.off;
    // perigo: vem vindo na direção dela (ou já está ao lado)
    const perto = d < 7 + v * 1.7 && atras < 1.5 && (v > 0.4 || d < 1);
    const fica = MEIA + 0.75;
    let alvo = this.off;
    if (perto && Math.abs(aqui - eu.lat) < fica + 0.25) {
      this.lado ||= Math.sign(aqui - eu.lat) || Math.sign(lat) || 1;
      alvo = eu.lat + this.lado * (fica + 0.5) - lat;
    } else if (atras > 6 || d > 60) {
      this.lado = 0;
      alvo = 0;
    }
    const falta = alvo - this.off;
    // chega a tempo: se o caminhão está quase em cima, vai mais rápido
    const pressa = perto ? Math.max(CORRE, (Math.abs(falta) / Math.max(0.12, d / Math.max(v, 1))) * 1.15) : 1.3;
    const m = lim(falta, -pressa * dt, pressa * dt);
    this.off += m;
    // última defesa: dentro do caminhão ela não fica, nunca
    if (d < 0.4 && atras < 0 && Math.abs(lat + this.off - eu.lat) < MEIA + 0.3) this.off = eu.lat + (this.lado || 1) * (MEIA + 0.3) - lat;
    this.v = dt > 0 ? m / dt : 0;
    this.passos += Math.abs(m);
    return Math.abs(this.v) > 0.2;
  }
}
/** cones em pé que tombam: `chao(s, lat)` = [x, y, z, rumo] no mundo */
export class Cones {
  readonly malha: THREE.InstancedMesh;
  private l: { s: number; lat: number; h: number; vs: number; vl: number; vh: number; rx: number; rz: number; wx: number; wz: number; vivo: boolean }[];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private p = new THREE.Vector3();
  private um = new THREE.Vector3(1, 1, 1);
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, em: { s: number; lat: number }[], private chao: (s: number, lat: number) => [number, number, number, number], private origem: THREE.Object3D, private toque: (k: number) => void) {
    this.malha = new THREE.InstancedMesh(geo, mat, em.length);
    this.malha.userData.own = true;
    this.malha.frustumCulled = false;
    this.l = em.map(({ s, lat }) => ({ s, lat, h: 0, vs: 0, vl: 0, vh: 0, rx: 0, rz: 0, wx: 0, wz: 0, vivo: false }));
    this.l.forEach((_, i) => this.poe(i));
  }
  private poe(i: number): void {
    const c = this.l[i];
    const [x, y, z, r] = this.chao(c.s, c.lat);
    const o = this.origem.position;
    // deitado, o cone apoia na beira da base
    const deita = Math.min(1, Math.abs(Math.sin(c.rx)) + Math.abs(Math.sin(c.rz)));
    this.malha.setMatrixAt(i, this.m.compose(this.p.set(x - o.x, y + c.h + deita * 0.17, z - o.z), this.q.setFromEuler(this.e.set(c.rx, r, c.rz, 'YXZ')), this.um));
    this.malha.instanceMatrix.needsUpdate = true;
  }
  passo(dt: number, eu: Eu): void {
    if (!(dt > 0)) return;
    const longe = eu.s - this.l[0].s;
    if (Math.abs(longe) > 260) return;
    const v = Math.abs(eu.v);
    this.l.forEach((c, i) => {
      const dl = c.lat - eu.lat;
      if (v > 0.4 && c.h < 1 && Math.abs(dl) < MEIA - 0.1 && c.s < eu.s + FRENTE && c.s > eu.s - 2) {
        const g = Math.sign(dl) || 1;
        const n = ((i * 7919) % 13) / 13;
        if (!c.vivo) this.toque(Math.min(1, v / 14));
        c.vivo = true;
        c.vs = eu.v * (1.05 + n * 0.25);
        c.vl = g * (1.2 + v * 0.16 * (0.5 + n));
        c.vh = Math.min(5.5, 0.8 + v * 0.2 * (0.6 + n * 0.7));
        c.wx = eu.v * (0.5 + n * 0.5);
        c.wz = -g * (2 + v * 0.3);
        c.s = Math.max(c.s, eu.v > 0 ? eu.s + FRENTE : c.s);
      }
      if (!c.vivo) return;
      c.vh -= 9.8 * dt;
      c.s += c.vs * dt;
      c.lat += c.vl * dt;
      c.h += c.vh * dt;
      c.rx += c.wx * dt;
      c.rz += c.wz * dt;
      if (c.h <= 0) {
        c.h = 0;
        c.vh = c.vh < -1.4 ? -c.vh * 0.35 : 0;
        const f = Math.exp(-dt * 3.2);
        c.vs *= f, c.vl *= f, c.wx *= f, c.wz *= f;
        // perde o giro e assenta deitado
        if (c.vh === 0 && Math.hypot(c.vs, c.vl) < 1.2) {
          const k = 1 - Math.exp(-dt * 7);
          const quarto = (a: number) => (Math.round((a - Math.PI / 2) / Math.PI) * Math.PI + Math.PI / 2 - a) * k;
          c.rx += quarto(c.rx), c.rz += (Math.round(c.rz / Math.PI) * Math.PI - c.rz) * k;
          if (Math.hypot(c.vs, c.vl) < 0.08) c.vivo = false;
        }
      }
      this.poe(i);
    });
  }
}

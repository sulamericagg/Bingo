/* ============================================================
 *  GARIMPO BRUTO — A BARRAGEM CEDENDO.
 *  A parede tem um "cansaço" 0..1 que sobe com a água passando por cima (dificuldades altas) ou
 *  com a parede cavada fina demais, e desce quando alivia. Conta a história em etapas:
 *    0,12 rachadura fina na crista e na face · 0,40 ela cresce e vaza · 0,65 jatos de barro
 *    0,82 pedaços da crista caem e o chão treme (dá uns 10 s para correr) · 1,0 a parede desaba.
 *  Desabando, um trecho de ~7 m do aterro desce em 2,4 s pelo TERRENO de verdade; quem faz a onda
 *  é a simulação de água (sim.ts), sem truque. Só o anfitrião decide; o convidado recebe
 *  [cansaço, x, z, tempo desde o estouro] e mostra igual.
 * ============================================================ */
import * as THREE from 'three';
import { rockGeometry, type GpuParticles } from '../../../3d/gfx';
import { CELL, MAT_MUD, N, V } from '../terrain';
import type { World } from '../world';
import type { DamInfo } from './dam';

const FALL = 2.4;
const HALF = 3.6;
const NCH = 46;
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

interface Strand {
  /** (para fora, lateral) em metros a partir do ponto que cede */
  pts: [number, number][];
  /** cansaço em que começa e em que está inteiro */
  a: number;
  b: number;
  w: number;
}

export class DamBurst {
  stress = 0;
  /** ponto da crista que cede */
  x = 0;
  z = 0;
  /** direção para fora ali */
  ox = 1;
  oz = 0;
  /** s desde o desabamento (−1 = inteira) */
  t = -1;
  private crack: THREE.Mesh;
  private halo: THREE.Mesh;
  private strands: Strand[] = [];
  private shown = -1;
  private chunks: THREE.InstancedMesh;
  /** x y z vx vy vz raio giro vida */
  private D = new Float32Array(NCH * 9);
  private head = 0;
  private live = 0;
  private jetT = 0;
  private fallT = 0;
  private bits = 0;
  private boilT = 0;
  /** tremor pedido à câmera 0..1 */
  shake = 0;
  /** som: (nome, força) — quem toca é system.ts */
  onSound: ((k: 'crack' | 'chunk' | 'burst', v: number) => void) | null = null;

  constructor(
    private w: World,
    private dam: DamInfo,
    private surface: (x: number, z: number) => number,
  ) {
    const mk = (color: number, opacity: number) => {
      const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -10, polygonOffsetUnits: -60, side: THREE.DoubleSide }));
      m.frustumCulled = false;
      m.visible = false;
      m.renderOrder = 1;
      w.scene.add(m);
      return m;
    };
    this.halo = mk(0x3a1e0e, 0.36);
    this.crack = mk(0x060302, 0.96);
    const g = rockGeometry({ detail: w.tier >= 2 ? 2 : 1, roughness: 1, seed: 7, squash: [1, 0.8, 0.9], flat: 0 });
    this.chunks = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), NCH);
    this.chunks.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(NCH * 3).fill(1), 3);
    this.chunks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.chunks.frustumCulled = false;
    this.chunks.castShadow = w.tier >= 2;
    this.chunks.count = 0;
    w.scene.add(this.chunks);
  }

  /** escolhe onde a parede está mais fraca */
  aim(x: number, z: number): void {
    this.x = x;
    this.z = z;
    const D = this.dam;
    const lu = (x - D.x) * D.ux + (z - D.z) * D.uz;
    const lv = (x - D.x) * -D.uz + (z - D.z) * D.ux;
    // normal da elipse = para fora
    let nu = lu / (D.A * D.A);
    let nv = lv / (D.B * D.B);
    const l = Math.hypot(nu, nv) || 1;
    nu /= l;
    nv /= l;
    this.ox = D.ux * nu - D.uz * nv;
    this.oz = D.uz * nu + D.ux * nv;
    this.weave();
  }
  private at(s: number, v: number, out: THREE.Vector3): THREE.Vector3 {
    const x = this.x + this.ox * s - this.oz * v;
    const z = this.z + this.oz * s + this.ox * v;
    return out.set(x, this.w.T.heightAt(x, z), z);
  }
  /** desenho das rachaduras (fixo por lugar: igual para todos) */
  private weave(): void {
    let r = (Math.abs(Math.round(this.x * 7 + this.z * 13)) % 9973) + 11;
    const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
    const walk = (s: number, v: number, ds: number, dv: number, n: number, jag: number): [number, number][] => {
      const p: [number, number][] = [[s, v]];
      for (let i = 0; i < n; i++) {
        s += ds * (0.7 + rnd() * 0.6) + (rnd() - 0.5) * jag * (ds ? 0.25 : 1);
        v += dv * (0.7 + rnd() * 0.6) + (rnd() - 0.5) * jag * (dv ? 0.25 : 1);
        p.push([s, v]);
      }
      return p;
    };
    const S: Strand[] = [];
    // risco principal: atravessa a crista e desce a face
    const main = walk(-1.6, 0, 0.34, 0, 30, 0.34);
    S.push({ pts: main, a: 0.08, b: 0.6, w: 0.21 });
    // ao longo da crista (arco do trecho que vai embora)
    S.push({ pts: walk(0.6, 0, 0, 0.3, 13, 0.3), a: 0.25, b: 0.75, w: 0.13 });
    S.push({ pts: walk(0.6, 0, 0, -0.3, 13, 0.3), a: 0.27, b: 0.77, w: 0.13 });
    // galhos na face
    for (let i = 0; i < 9; i++) {
      const q = main[5 + i * 2];
      const sg = i % 2 ? 1 : -1;
      S.push({ pts: walk(q[0], q[1], 0.12 + rnd() * 0.12, sg * 0.24, 5 + Math.floor(rnd() * 6), 0.26), a: 0.3 + i * 0.035, b: 0.55 + i * 0.04, w: 0.1 });
    }
    this.strands = S;
    this.shown = -1;
  }
  /** fitas coladas no terreno até onde o cansaço chegou */
  private draw(): void {
    const k = this.t >= 0 ? 0 : this.stress;
    if (Math.abs(k - this.shown) < 0.012 && k !== 0) return;
    if (k === this.shown) return;
    this.shown = k;
    const on = k > 0.1;
    this.crack.visible = this.halo.visible = on;
    if (!on) return;
    for (const [mesh, wide, up] of [
      [this.halo, 3.4, 0.1],
      [this.crack, 1, 0.12],
    ] as [THREE.Mesh, number, number][]) {
      const pos: number[] = [];
      const nor: number[] = [];
      for (const st of this.strands) {
        const g = Math.max(0, Math.min(1, (k - st.a) / (st.b - st.a)));
        if (g <= 0) continue;
        const n = (st.pts.length - 1) * g;
        const L = (i: number): [number, number] => {
          const j = Math.min(st.pts.length - 1, Math.floor(i));
          const f = i - j;
          const a = st.pts[j];
          const b = st.pts[Math.min(st.pts.length - 1, j + 1)];
          return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
        };
        const steps = Math.ceil(n * 2);
        let px: number[] | null = null;
        for (let i = 0; i <= steps; i++) {
          const u = (i / steps) * n;
          const a = L(u);
          const b = L(Math.min(n, u + 0.2));
          const c = L(Math.max(0, u - 0.2));
          let ds = b[0] - c[0];
          let dv = b[1] - c[1];
          const l = Math.hypot(ds, dv) || 1;
          ds /= l;
          dv /= l;
          const taper = Math.min(1, (1 - i / steps) * 3) * (0.58 + 0.42 * Math.sin(i * 2.3 + st.a * 40));
          const hw = st.w * (0.35 + 0.65 * g) * (0.5 + k * 0.7) * taper * wide * 0.5;
          const A = this.at(a[0] - dv * hw, a[1] + ds * hw, _p);
          const cur = [A.x, A.y + up, A.z];
          const B = this.at(a[0] + dv * hw, a[1] - ds * hw, _p);
          cur.push(B.x, B.y + up, B.z);
          if (px) {
            pos.push(px[0], px[1], px[2], px[3], px[4], px[5], cur[0], cur[1], cur[2], cur[0], cur[1], cur[2], px[3], px[4], px[5], cur[3], cur[4], cur[5]);
            for (let q = 0; q < 6; q++) nor.push(0, 1, 0);
          }
          px = cur;
        }
      }
      mesh.geometry.dispose();
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      mesh.geometry = geo;
    }
  }

  private chunk(s: number, v: number, up: number, sp: number, r: number): void {
    const i = this.head;
    this.head = (this.head + 1) % NCH;
    this.live = Math.max(this.live, i + 1);
    const o = i * 9;
    const p = this.at(s, v, _p);
    const D = this.D;
    D[o] = p.x;
    D[o + 1] = p.y + up;
    D[o + 2] = p.z;
    const a = sp * (0.6 + Math.random() * 0.8);
    const l = (Math.random() - 0.5) * sp * 0.8;
    D[o + 3] = this.ox * a - this.oz * l;
    D[o + 4] = Math.random() * sp * 0.55;
    D[o + 5] = this.oz * a + this.ox * l;
    D[o + 6] = r;
    D[o + 7] = Math.random() * 6;
    D[o + 8] = 14 + Math.random() * 14;
    const k = Math.random();
    // as cores são as camadas da própria parede
    if (k < 0.45) _c.setRGB(0.42, 0.15, 0.06);
    else if (k < 0.75) _c.setRGB(0.5, 0.25, 0.1);
    else _c.setRGB(0.32, 0.25, 0.19);
    this.chunks.setColorAt(i, _c);
    this.chunks.instanceColor!.needsUpdate = true;
  }

  /** começa o desabamento (anfitrião) */
  break(): void {
    if (this.t >= 0) return;
    this.t = 0;
    this.stress = 1;
    this.fallT = 0;
    this.boilT = 0;
    this.blast();
  }
  private blast(): void {
    this.onSound?.('burst', 1);
    const big = this.w.tier >= 2 ? 26 : 14;
    for (let i = 0; i < big; i++) this.chunk(1 + Math.random() * 6, (Math.random() - 0.5) * HALF * 1.8, 0.3 + Math.random() * 1.4, 4 + Math.random() * 6, 0.22 + Math.random() * Math.random() * 0.95);
  }

  /** abaixa o trecho que cede; devolve true enquanto mexe na terra */
  private collapse(dt: number): void {
    this.fallT += dt;
    if (this.fallT < 0.08) return;
    const st = this.fallT;
    this.fallT = 0;
    const T = this.w.T;
    const D = this.dam;
    const u = Math.min(1, this.t / FALL);
    const half = HALF * (0.35 + 0.65 * u);
    const R = 17;
    const i0 = Math.max(1, Math.floor((this.x - R) / CELL));
    const i1 = Math.min(N - 1, Math.ceil((this.x + R) / CELL));
    const j0 = Math.max(1, Math.floor((this.z - R) / CELL));
    const j1 = Math.min(N - 1, Math.ceil((this.z + R) / CELL));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const k = j * V + i;
        if (T.lock[k]) continue;
        const dx = i * CELL - this.x;
        const dz = j * CELL - this.z;
        const s = dx * this.ox + dz * this.oz;
        const v = -dx * this.oz + dz * this.ox;
        if (s < -5 || s > 14) continue;
        // boca irregular, alargando para fora
        const hw = half * (1 + Math.max(0, s) * 0.035) + Math.sin(s * 1.7 + 0.6) * 0.45 + Math.sin(s * 4.1) * 0.2;
        const a = Math.abs(v);
        if (a > hw + 1.1) continue;
        const bed = D.floor + 1.15 - Math.max(0, s) * 0.16 + (a / hw) * (a / hw) * 0.55;
        const tgt = a <= hw ? bed : bed + (a - hw) * 3.4;
        const h = T.h[k];
        if (h <= tgt) continue;
        const rate = (3.4 - 1.6 * (a / (hw + 1.1))) * (0.8 + (((k * 2654435761) >>> 0) % 100) / 180);
        T.h[k] = Math.max(tgt, h - rate * st);
        T.mat[k] = MAT_MUD;
      }
    T.markRect(i0, j0, i1, j1);
    // blocos saindo do corte enquanto desce
    if (this.t < FALL) for (let q = 0; q < (this.w.tier >= 2 ? 2 : 1); q++) this.chunk(Math.random() * 5, (Math.random() < 0.5 ? -1 : 1) * half * (0.7 + Math.random() * 0.4), 0.2, 2 + Math.random() * 3.5, 0.18 + Math.random() * 0.55);
  }

  /** `level` = nível da represa ali (jato só sai abaixo dele) */
  update(dt: number, level: number, host: boolean): void {
    const fx = this.w.atmos?.env.particles;
    const T = this.w.T;
    const k = this.stress;
    this.shake *= Math.exp(-dt * 1.6);
    if (this.t >= 0) {
      const before = this.t;
      this.t += dt;
      if (!host && before === 0) this.blast();
      if (this.t < FALL + 1.2) {
        if (host) this.collapse(dt);
        this.shake = Math.max(this.shake, 1 - this.t / (FALL + 1.4));
      }
      if (this.t < FALL + 0.6 && fx) {
        // poeira da parede e água pulverizada juntas
        const p = this.at(1 + Math.random() * 6, (Math.random() - 0.5) * HALF * 2, _p);
        fx.burst('dust', { x: p.x, y: p.y + 0.8, z: p.z }, { count: 60 * dt, color: 0xb0764a, size: 3, radius: 1.6, dir: { x: this.ox, y: 0.55, z: this.oz }, dirK: 0.5, speed: 2.6, life: 1.5 });
        fx.burst('splash', { x: p.x, y: p.y + 0.6, z: p.z }, { count: 130 * dt, color: 0xc89a6a, size: 1.5, radius: 1.2, dir: { x: this.ox, y: 0.6, z: this.oz }, dirK: 0.75, speed: 2.2 });
      }
      if (fx && this.t < 26) this.boil(dt, level, fx);
    } else if (k > 0.1) {
      // pingos de terra e pedaços da crista
      if (k > 0.6) {
        this.shake = Math.max(this.shake, (k - 0.6) * 0.7);
        this.bits += dt * (k > 0.82 ? 3.2 : 0.8);
        while (this.bits > 1) {
          this.bits--;
          this.chunk(4.2 + Math.random() * 1.2, (Math.random() - 0.5) * HALF * 1.7, 0.1, 0.8 + Math.random(), 0.1 + Math.random() * 0.28);
          if (Math.random() < 0.4) this.onSound?.('chunk', k);
        }
      }
      // jatos: nascem na face, na altura entre o fundo e o nível da água
      if (k > 0.4 && fx) {
        this.jetT += dt;
        const n = k > 0.65 ? 3 : 1;
        const pw = Math.min(1, (k - 0.4) / 0.5);
        if (this.jetT > 0.045) {
          const st = this.jetT;
          this.jetT = 0;
          for (let i = 0; i < n; i++) {
            // abaixo do nível da água: a face desce 1 m a cada 1,6 m
            const s = 4.7 + Math.max(0, this.dam.crest - level) * 1.6 + i * 1.2;
            const p = this.at(s, [0.05, 0.75, -0.9][i], _p);
            if (p.y > level + 0.2) continue;
            const head = Math.sqrt(2 * 9.8 * Math.max(0.3, level - p.y)) * (0.35 + 0.65 * pw);
            const pos = { x: p.x, y: p.y + 0.16, z: p.z };
            fx.burst('splash', pos, { count: 210 * st * (0.4 + pw), dir: { x: this.ox * 0.93, y: 0.3, z: this.oz * 0.93 }, dirK: 0.96, speed: head / 3.2, size: 1.5 + pw * 1.2, color: 0x9a6638, radius: 0.09 });
            if (pw > 0.4) fx.burst('foam', { x: pos.x + this.ox * head * 0.35, y: T.heightAt(pos.x + this.ox * head * 0.35, pos.z + this.oz * head * 0.35) + 0.1, z: pos.z + this.oz * head * 0.35 }, { count: 16 * st, color: 0x94643a, size: 0.55 });
            // onde o jato bate, a água sobe de volta
            if (pw > 0.25) {
              const hx = pos.x + this.ox * head * 0.42;
              const hz = pos.z + this.oz * head * 0.42;
              const hit = { x: hx, y: Math.max(T.heightAt(hx, hz), this.surface(hx, hz)) + 0.08, z: hz };
              fx.burst('splash', hit, { count: 90 * st * pw, dir: { x: this.ox * 0.3, y: 1, z: this.oz * 0.3 }, dirK: 0.45, speed: 0.55 + pw * 0.4, size: 1.3, color: 0xb98652, radius: 0.35 });
              fx.burst('steam', hit, { count: 9 * st * pw, color: 0xd9b48c, size: 1.4, radius: 0.4, speed: 0.7 });
            }
          }
        }
      }
    }
    this.draw();
    this.fly(dt, fx ?? null);
  }

  /**
   * Pé da brecha: a água que despenca bate no fundo e levanta em volume — cristas de barro, gotas
   * grossas, espuma rolando para a frente e névoa. A força vem da queda e da altura de água de verdade.
   */
  private boil(dt: number, level: number, fx: GpuParticles): void {
    this.boilT += dt;
    if (this.boilT < 0.05) return;
    const st = Math.min(0.12, this.boilT);
    this.boilT = 0;
    const T = this.w.T;
    const n = this.w.tier >= 2 ? 5 : 3;
    for (let i = 0; i < n; i++) {
      const v = ((i + Math.random()) / n - 0.5) * HALF * 1.7;
      const p = this.at(8.5 + Math.random() * 5, v, _p);
      const sf = this.surface(p.x, p.z);
      const d = sf - T.heightAt(p.x, p.z);
      if (d < 0.12) continue;
      const pw = Math.min(1, Math.max(0, level - sf) / 2.2) * Math.min(1, d / 0.6);
      if (pw < 0.06) continue;
      const pos = { x: p.x, y: sf + 0.1, z: p.z };
      const k = (st * pw * 5) / n;
      fx.burst('splash', pos, { count: 85 * k, dir: { x: this.ox * 0.55, y: 1, z: this.oz * 0.55 }, dirK: 0.55, speed: 0.6 + pw * 0.75, size: 1.6 + pw * 1.6, color: 0xb07c4c, radius: 0.7 });
      fx.burst('foam', pos, { count: 34 * k, dir: { x: this.ox, y: 0.45, z: this.oz }, dirK: 0.7, speed: 1.3 + pw, size: 1.5 + pw * 1.7, color: 0xc49a6c, radius: 0.8, life: 1.2 });
      fx.burst('steam', { x: pos.x, y: sf + 0.5, z: pos.z }, { count: 9 * k, dir: { x: this.ox * 0.6, y: 1, z: this.oz * 0.6 }, dirK: 0.5, speed: 1.2, size: 3.2, color: 0xdcc0a0, radius: 1.1, life: 1.5 });
    }
  }

  /** pedaços: caem, quicam, rolam no declive e a água leva */
  private fly(dt: number, fx: { burst(k: 'dust' | 'splash', p: { x: number; y: number; z: number }, o?: object): void } | null): void {
    const D = this.D;
    const T = this.w.T;
    let any = false;
    for (let i = 0; i < this.live; i++) {
      const o = i * 9;
      if (D[o + 8] <= 0) {
        _m.makeScale(0, 0, 0);
        this.chunks.setMatrixAt(i, _m);
        continue;
      }
      any = true;
      D[o + 8] -= dt;
      const r = D[o + 6];
      D[o + 4] -= 9.8 * dt;
      D[o] += D[o + 3] * dt;
      D[o + 1] += D[o + 4] * dt;
      D[o + 2] += D[o + 5] * dt;
      const g = T.heightAt(D[o], D[o + 2]) + r * 0.45;
      const sf = this.surface(D[o], D[o + 2]);
      const sp = Math.hypot(D[o + 3], D[o + 5]);
      if (D[o + 1] < sf && sf > g) {
        if (D[o + 4] < -2.5) fx?.burst('splash', { x: D[o], y: sf, z: D[o + 2] }, { count: 14 * r + 3, color: 0xc89a6a, size: 1 + r });
        D[o + 4] *= 1 - Math.min(1, dt * 5);
        D[o + 3] *= 1 - Math.min(1, dt * 0.8);
        D[o + 5] *= 1 - Math.min(1, dt * 0.8);
      }
      if (D[o + 1] < g) {
        if (D[o + 4] < -3 && r > 0.2) {
          fx?.burst('dust', { x: D[o], y: g, z: D[o + 2] }, { count: 3 + r * 6, color: 0xb0764a, size: 1 + r });
          this.shake = Math.max(this.shake, r * 0.3);
        }
        D[o + 1] = g;
        D[o + 4] = D[o + 4] < -1.2 ? -D[o + 4] * 0.24 : 0;
        const gx = (T.heightAt(D[o] + 0.5, D[o + 2]) - T.heightAt(D[o] - 0.5, D[o + 2])) * 9.8;
        const gz = (T.heightAt(D[o], D[o + 2] + 0.5) - T.heightAt(D[o], D[o + 2] - 0.5)) * 9.8;
        D[o + 3] = (D[o + 3] - gx * 0.6 * dt) * (1 - Math.min(1, dt * 1.7));
        D[o + 5] = (D[o + 5] - gz * 0.6 * dt) * (1 - Math.min(1, dt * 1.7));
      }
      D[o + 7] += (sp / Math.max(0.12, r)) * dt * 0.8;
      const sc = r * Math.min(1, D[o + 8] / 1.5);
      _q.setFromEuler(_e.set(D[o + 7], i * 1.7 + D[o + 7] * 0.3, i));
      this.chunks.setMatrixAt(i, _m.compose(_p.set(D[o], D[o + 1], D[o + 2]), _q, _s.set(sc, sc, sc)));
    }
    if (!any) this.live = this.head = 0;
    this.chunks.count = this.live;
    this.chunks.instanceMatrix.needsUpdate = this.live > 0;
  }

  dispose(): void {
    for (const m of [this.crack, this.halo, this.chunks]) {
      m.removeFromParent();
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
  }
}

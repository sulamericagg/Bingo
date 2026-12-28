/* ============================================================
 *  GARIMPO BRUTO — superfície da água (malha em blocos de 24 m, só onde tem água).
 *  Vértices numa grade mais fina que a simulação (0,75 m alto / 1,5 m baixo). A altura vem do
 *  nível η interpolado das células; célula seca vizinha de molhada usa o η dos vizinhos (a margem
 *  fica plana e corta o terreno na linha certa, sem "subir a encosta"). Onde η fica abaixo do
 *  chão o vértice afunda sob o terreno e o alfa vai a 0 → sem água flutuando nem z-fighting.
 *  Índices refeitos por bloco: só quadras com algum canto molhado (fill-rate mínimo).
 *  A normal de cada vértice vem do nível vizinho (degrau e queda pegam luz). Shader: shader.ts.
 * ============================================================ */
import * as THREE from 'three';
import type { Terrain } from '../terrain';
import { rebindWaterSky, syncWater, waterMaterial, type Sky } from './shader';
import { TN, TS, WCS, WN, WA, type WaterSim } from './sim';

const RC = 16; // células por bloco
const NB = WN / RC;
const TPB = RC / TS; // ladrilhos da simulação por lado do bloco

interface Block {
  bx: number;
  bz: number;
  mesh: THREE.Mesh | null;
  geo: THREE.BufferGeometry | null;
  ht: Float32Array | null;
  htDirty: boolean;
  dirty: boolean;
  any: boolean;
}

export class WaterRender {
  readonly group = new THREE.Group();
  readonly mat: THREE.ShaderMaterial;
  private blocks: Block[] = [];
  private res = 2;
  /** η de desenho por célula (NaN = sem água por perto) */
  private eta = new Float32Array(WN * WN);
  private foam = new Float32Array(WN * WN);
  private mud = new Float32Array(WN * WN);
  private budget = 4;
  private now = 0;
  readonly u: Record<string, THREE.IUniform> = {};
  private sky: Sky | null = null;

  constructor(
    private sim: WaterSim,
    private T: Terrain,
  ) {
    this.mat = waterMaterial(2, this.u);
    for (let bz = 0; bz < NB; bz++) for (let bx = 0; bx < NB; bx++) this.blocks.push({ bx, bz, mesh: null, geo: null, ht: null, htDirty: true, dirty: true, any: false });
    this.group.name = 'water';
  }

  /** 0..3: resolução dos vértices e quantos blocos por quadro */
  setTier(t: number): void {
    const r = t >= 2 ? 2 : 1;
    this.budget = [2, 3, 5, 8][t] ?? 4;
    if (r === this.res) return;
    this.res = r;
    for (const b of this.blocks) {
      this.drop(b);
      b.dirty = true;
    }
  }
  private drop(b: Block): void {
    if (b.mesh) this.group.remove(b.mesh);
    b.geo?.dispose();
    b.mesh = null;
    b.geo = null;
    b.ht = null;
    b.htDirty = true;
  }
  terrainEdited(x0: number, z0: number, x1: number, z1: number): void {
    const S = RC * WCS;
    for (let bz = Math.max(0, Math.floor((z0 - 1) / S)); bz <= Math.min(NB - 1, Math.floor((z1 + 1) / S)); bz++)
      for (let bx = Math.max(0, Math.floor((x0 - 1) / S)); bx <= Math.min(NB - 1, Math.floor((x1 + 1) / S)); bx++) {
        const b = this.blocks[bz * NB + bx];
        b.htDirty = true;
        b.dirty = true;
      }
  }
  markAll(): void {
    for (const b of this.blocks) b.dirty = true;
  }

  /** consome os ladrilhos mudados da simulação e refaz até `budget` blocos (os mais perto da câmera) */
  update(time: number, cam: THREE.Vector3): void {
    this.now = time;
    syncWater(this.mat, this.sky, time);
    const chg = this.sim.chgR;
    for (let t = 0; t < TN * TN; t++) {
      if (!chg[t]) continue;
      chg[t] = 0;
      const tx = t % TN;
      const tz = (t / TN) | 0;
      const bx = (tx / TPB) | 0;
      const bz = (tz / TPB) | 0;
      this.blocks[bz * NB + bx].dirty = true;
      // ladrilho na borda do bloco: o vizinho interpola com ele
      if (tx % TPB === 0 && bx > 0) this.blocks[bz * NB + bx - 1].dirty = true;
      if (tx % TPB === TPB - 1 && bx < NB - 1) this.blocks[bz * NB + bx + 1].dirty = true;
      if (tz % TPB === 0 && bz > 0) this.blocks[(bz - 1) * NB + bx].dirty = true;
      if (tz % TPB === TPB - 1 && bz < NB - 1) this.blocks[(bz + 1) * NB + bx].dirty = true;
    }
    let n = this.budget;
    while (n-- > 0) {
      let best: Block | null = null;
      let bd = 1e18;
      const S = RC * WCS;
      for (const b of this.blocks) {
        if (!b.dirty) continue;
        const dx = (b.bx + 0.5) * S - cam.x;
        const dz = (b.bz + 0.5) * S - cam.z;
        const d = dx * dx + dz * dz;
        if (d < bd) {
          bd = d;
          best = b;
        }
      }
      if (!best) break;
      this.build(best);
    }
  }
  /** refaz tudo agora (carregar, testes) */
  rebuildAll(): void {
    for (const b of this.blocks) this.build(b);
  }

  private fields(c0: number, r0: number, c1: number, r1: number): void {
    const s = this.sim;
    const D = s.d;
    const B = s.b;
    for (let j = r0; j <= r1; j++)
      for (let i = c0; i <= c1; i++) {
        const k = j * WN + i;
        const d = D[k];
        if (d > 0.003) {
          this.eta[k] = B[k] + d;
          const vx = s.ux[k];
          const vz = s.uz[k];
          const sp = Math.sqrt(vx * vx + vz * vz);
          let f = Math.min(0.55, Math.max(0, (sp - 2.2) * 0.16));
          // frente da onda (molhada ao lado de seca, andando) e queda (vizinho bem mais baixo = cachoeira)
          const e = B[k] + d;
          let mn = e;
          let dry = false;
          if (i > 0) { const n = k - 1; if (D[n] < 0.003) dry = true; mn = Math.min(mn, B[n] + D[n]); }
          if (i < WN - 1) { const n = k + 1; if (D[n] < 0.003) dry = true; mn = Math.min(mn, B[n] + D[n]); }
          if (j > 0) { const n = k - WN; if (D[n] < 0.003) dry = true; mn = Math.min(mn, B[n] + D[n]); }
          if (j < WN - 1) { const n = k + WN; if (D[n] < 0.003) dry = true; mn = Math.min(mn, B[n] + D[n]); }
          // frente: o vizinho rio abaixo (na direção da corrente) está seco
          if (dry && sp > 0.45) {
            const n = Math.abs(vx) > Math.abs(vz) ? (vx > 0 ? (i < WN - 1 ? k + 1 : k) : i > 0 ? k - 1 : k) : vz > 0 ? (j < WN - 1 ? k + WN : k) : j > 0 ? k - WN : k;
            if (D[n] < 0.003) f = Math.max(f, 0.8);
          }
          if (e - mn > 0.6 && sp > 0.8) f = Math.max(f, Math.min(0.9, (e - mn - 0.4) * 0.6));
          this.foam[k] = Math.min(1, f);
          const c = s.sed[k] / (d * WA);
          // água em cima de terra cavada fica barrenta mesmo parada; longe da cava ela clareia
          const tk = Math.min(384, j * 3 + 1) * 385 + i * 3 + 1;
          const raw = Math.min(0.5, Math.max(0, this.T.h0[tk] - this.T.h[tk] - 0.15) * 0.9);
          this.mud[k] = Math.min(1, raw + c * 10 + Math.max(0, sp - 0.3) * 0.45);
        } else {
          let se = 0;
          let n = 0;
          let sm = 0;
          for (let b = -1; b <= 1; b++)
            for (let a = -1; a <= 1; a++) {
              if (!a && !b) continue;
              const ii = i + a;
              const jj = j + b;
              if (ii < 0 || jj < 0 || ii >= WN || jj >= WN) continue;
              const kk = jj * WN + ii;
              if (D[kk] > 0.003) {
                se += B[kk] + D[kk];
                sm += this.mud[kk];
                n++;
              }
            }
          this.eta[k] = n ? Math.min(se / n, B[k] + 0.25) : NaN;
          this.foam[k] = 0;
          this.mud[k] = n ? sm / n : 0;
        }
      }
  }

  private build(b: Block): void {
    b.dirty = false;
    const r = this.res;
    const nq = RC * r;
    const nv = nq + 1;
    const c0 = b.bx * RC;
    const r0 = b.bz * RC;
    // há água no bloco (ou na borda)?
    const s = this.sim;
    let any = false;
    for (let j = Math.max(0, r0 - 1); j <= Math.min(WN - 1, r0 + RC) && !any; j++) for (let i = Math.max(0, c0 - 1); i <= Math.min(WN - 1, c0 + RC); i++) if (s.d[j * WN + i] > 0.003) { any = true; break; }
    b.any = any;
    if (!any) {
      if (b.mesh) b.mesh.visible = false;
      return;
    }
    this.fields(Math.max(0, c0 - 2), Math.max(0, r0 - 2), Math.min(WN - 1, c0 + RC + 1), Math.min(WN - 1, r0 + RC + 1));
    if (!b.geo) {
      const geo = new THREE.BufferGeometry();
      const pos = new Float32Array(nv * nv * 3);
      const step = WCS / r;
      for (let q = 0; q < nv; q++)
        for (let p = 0; p < nv; p++) {
          pos[(q * nv + p) * 3] = c0 * WCS + p * step;
          pos[(q * nv + p) * 3 + 2] = r0 * WCS + q * step;
        }
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
      geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nv * nv * 3).fill(0), 3).setUsage(THREE.DynamicDrawUsage));
      geo.setAttribute('aW', new THREE.BufferAttribute(new Float32Array(nv * nv * 4), 4).setUsage(THREE.DynamicDrawUsage));
      geo.setAttribute('aMud', new THREE.BufferAttribute(new Float32Array(nv * nv), 1).setUsage(THREE.DynamicDrawUsage));
      geo.setIndex(new THREE.BufferAttribute(new Uint16Array(nq * nq * 6), 1).setUsage(THREE.DynamicDrawUsage));
      const mesh = new THREE.Mesh(geo, this.mat);
      mesh.matrixAutoUpdate = false;
      mesh.renderOrder = 2;
      this.group.add(mesh);
      b.geo = geo;
      b.mesh = mesh;
      b.ht = new Float32Array(nv * nv);
      b.htDirty = true;
    }
    const geo = b.geo!;
    const P = geo.getAttribute('position').array as Float32Array;
    const Wt = geo.getAttribute('aW').array as Float32Array;
    const M = geo.getAttribute('aMud').array as Float32Array;
    const ht = b.ht!;
    if (b.htDirty) {
      b.htDirty = false;
      for (let q = 0; q < nv; q++) for (let p = 0; p < nv; p++) ht[q * nv + p] = this.T.heightAt(P[(q * nv + p) * 3], P[(q * nv + p) * 3 + 2]);
    }
    const E = this.eta;
    let lo = 1e9;
    let hi = -1e9;
    const wetV = WET;
    if (wetV.length < nv * nv) WET = new Uint8Array(nv * nv);
    const wv = WET;
    for (let q = 0; q < nv; q++) {
      const fz = (r0 * WCS + (q * WCS) / r) / WCS - 0.5;
      let j = Math.floor(fz);
      let tz = fz - j;
      if (j < 0) {
        j = 0;
        tz = 0;
      } else if (j >= WN - 1) {
        j = WN - 2;
        tz = 1;
      }
      for (let p = 0; p < nv; p++) {
        const fx = (c0 * WCS + (p * WCS) / r) / WCS - 0.5;
        let i = Math.floor(fx);
        let tx = fx - i;
        if (i < 0) {
          i = 0;
          tx = 0;
        } else if (i >= WN - 1) {
          i = WN - 2;
          tx = 1;
        }
        const k = j * WN + i;
        const w00 = (1 - tx) * (1 - tz);
        const w10 = tx * (1 - tz);
        const w01 = (1 - tx) * tz;
        const w11 = tx * tz;
        let ws = 0;
        let e = 0;
        let vx = 0;
        let vz = 0;
        let fo = 0;
        let mu = 0;
        const acc = (kk: number, w: number) => {
          const v = E[kk];
          if (v === v && w > 0) {
            ws += w;
            e += v * w;
            vx += s.ux[kk] * w;
            vz += s.uz[kk] * w;
            fo += this.foam[kk] * w;
            mu += this.mud[kk] * w;
          }
        };
        acc(k, w00);
        acc(k + 1, w10);
        acc(k + WN, w01);
        acc(k + WN + 1, w11);
        const v = q * nv + p;
        const g = ht[v];
        let y: number;
        let dep = 0;
        if (ws > 0.02) {
          e /= ws;
          dep = e - g;
          // frente e correnteza forte: a água embola, não é uma chapa
          if (dep > 0 && fo / ws > 0.15) {
            const X = P[v * 3];
            const Z = P[v * 3 + 2];
            const t = this.now;
            e += Math.min(dep, 0.9) * (fo / ws) * 0.38 * (Math.sin(X * 2.1 + t * 4.3) * Math.sin(Z * 1.8 - t * 3.7) + 0.5 * Math.sin((X + Z) * 3.3 + t * 6.1) + 0.45);
            dep = e - g;
          }
          y = dep > 0 ? e : g - 0.12;
          vx /= ws;
          vz /= ws;
          fo /= ws;
          mu /= ws;
        } else {
          y = g - 0.12;
          vx = vz = fo = mu = 0;
        }
        P[v * 3 + 1] = y;
        Wt[v * 4] = dep;
        Wt[v * 4 + 1] = vx;
        Wt[v * 4 + 2] = vz;
        Wt[v * 4 + 3] = fo;
        M[v] = mu;
        wv[v] = dep > 0.003 ? 1 : 0;
        if (y < lo) lo = y;
        if (y > hi) hi = y;
      }
    }
    // normal pelo nível dos vizinhos molhados (queda, onda e degrau pegam luz)
    const NA = geo.getAttribute('normal').array as Float32Array;
    const st = WCS / r;
    for (let q = 0; q < nv; q++)
      for (let p = 0; p < nv; p++) {
        const v = q * nv + p;
        const y = P[v * 3 + 1];
        const at = (n: number) => (wv[n] ? P[n * 3 + 1] : y);
        const l = p > 0 ? at(v - 1) : y;
        const rr = p < nv - 1 ? at(v + 1) : y;
        const u = q > 0 ? at(v - nv) : y;
        const d = q < nv - 1 ? at(v + nv) : y;
        // na costura do bloco só há um lado: a conta usa a distância de verdade
        const nx = (l - rr) / (st * ((p > 0 ? 1 : 0) + (p < nv - 1 ? 1 : 0)));
        const nz = (u - d) / (st * ((q > 0 ? 1 : 0) + (q < nv - 1 ? 1 : 0)));
        const il = 1 / Math.sqrt(nx * nx + nz * nz + 1);
        NA[v * 3] = nx * il;
        NA[v * 3 + 1] = il;
        NA[v * 3 + 2] = nz * il;
      }
    geo.getAttribute('normal').needsUpdate = true;
    // índices: só quadras com algum canto molhado
    const I = geo.getIndex()!.array as Uint16Array;
    let n = 0;
    for (let q = 0; q < nq; q++)
      for (let p = 0; p < nq; p++) {
        const a = q * nv + p;
        if (!(wv[a] | wv[a + 1] | wv[a + nv] | wv[a + nv + 1])) continue;
        if ((p + q) & 1) {
          I[n++] = a;
          I[n++] = a + nv;
          I[n++] = a + 1;
          I[n++] = a + 1;
          I[n++] = a + nv;
          I[n++] = a + nv + 1;
        } else {
          I[n++] = a;
          I[n++] = a + nv;
          I[n++] = a + nv + 1;
          I[n++] = a;
          I[n++] = a + nv + 1;
          I[n++] = a + 1;
        }
      }
    geo.setDrawRange(0, n);
    geo.getIndex()!.needsUpdate = true;
    geo.getAttribute('position').needsUpdate = true;
    geo.getAttribute('aW').needsUpdate = true;
    geo.getAttribute('aMud').needsUpdate = true;
    const half = (RC * WCS) / 2;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(c0 * WCS + half, (lo + hi) / 2, r0 * WCS + half), Math.hypot(half * 1.42, (hi - lo) / 2 + 1));
    b.mesh!.visible = n > 0;
  }

  /** o céu do módulo comum (de novo quando o nível gráfico muda) */
  setSky(sky: Sky): void {
    this.sky = sky;
    rebindWaterSky(this.mat, sky);
  }

  dispose(): void {
    for (const b of this.blocks) this.drop(b);
    this.mat.dispose();
  }
}
let WET = new Uint8Array(33 * 33);

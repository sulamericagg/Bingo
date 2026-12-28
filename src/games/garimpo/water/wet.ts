/* ============================================================
 *  GARIMPO BRUTO — o que a água deixa no chão: nível por célula (margem molhada em tudo que a
 *  água toca) e umidade que fica depois que ela baixa (lama brilhante e poças, seca em ~2 min).
 *  Vira uma textura 128² lida pelo shader do chão (strata.ts).
 * ============================================================ */
import * as THREE from 'three';
import { WN, type WaterSim } from './sim';

export class WetMap {
  readonly tex: THREE.DataTexture;
  /** umidade que ficou 0..1 */
  readonly left = new Float32Array(WN * WN);
  private data = new Uint16Array(WN * WN * 4);
  private acc = 1;
  private lazy = 0;

  constructor(private sim: WaterSim) {
    this.tex = new THREE.DataTexture(this.data, WN, WN, THREE.RGBAFormat, THREE.HalfFloatType);
    this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter;
    this.tex.wrapS = this.tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  update(dt: number, rain: number): void {
    this.acc += dt;
    if (this.acc < 0.2) return;
    const st = Math.min(1, this.acc);
    this.acc = 0;
    const { d, b, ux, uz } = this.sim;
    const L = this.left;
    const D = this.data;
    const dry = st / (110 + rain * 400);
    const H = THREE.DataUtils.toHalfFloat;
    let any = false;
    for (let k = 0; k < d.length; k++) {
      const wet = d[k] > 0.012;
      const o = L[k];
      if (wet) {
        // água que correu forte encharca mais (enchente); lago parado só molha a margem
        const run = Math.abs(ux[k]) + Math.abs(uz[k]) > 0.25 ? 1 : 0.35;
        if (L[k] < run) L[k] = Math.min(run, L[k] + st * 0.8);
      } else if (L[k] > 0) L[k] = Math.max(0, L[k] - dry);
      const e = b[k] + d[k];
      const p = k * 4;
      const r = wet ? H(e) : 0;
      if (D[p] !== r || o !== L[k]) {
        any = true;
        D[p] = r;
        D[p + 1] = wet ? 15360 : 0; // 1,0 em meio-float
        D[p + 2] = H(L[k]);
      }
    }
    // secando devagar: não precisa subir para a placa toda hora
    if (any && (++this.lazy & 1) === 0) this.tex.needsUpdate = true;
  }
  dispose(): void {
    this.tex.dispose();
  }
}

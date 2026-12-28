/* ============================================================
 *  MALHA DO TUBO — uma malha só, fechada, sem emenda.
 *  O tubo é uma ESTEIRA de fileiras de vértices. A faixa entre a fileira i e a i+1 usa OS MESMOS vértices das duas
 *  (não existe "borda de trecho" que possa abrir) e a normal vem da curva, contínua. Quando o Bloop avança 1 m, a
 *  fileira que ficou para trás é reescrita lá na frente: nunca se monta um trecho inteiro, e nada é criado no jogo.
 *  A lista de índices tem as faixas repetidas duas vezes: a janela [início, início + n) dá a volta sem quebra.
 * ============================================================ */
import * as THREE from 'three';
import { novoQuadro, type Caminho } from './caminho';
import { RAIO } from './regras';

export type CorDaFileira = (s: number, a: THREE.Color, b: THREE.Color) => void;
const _a = new THREE.Color();
const _b = new THREE.Color();

export class Esteira {
  readonly geo = new THREE.BufferGeometry();
  /** primeira fileira viva (metro) */
  ini = 0;
  /** fileiras escritas desde o começo (medição) */
  escritas = 0;
  private cheia = false;
  private q = novoQuadro();
  private at: Record<'position' | 'normal' | 'aT' | 'aS' | 'cA' | 'cB', THREE.BufferAttribute>;
  private cos: Float64Array;
  private sin: Float64Array;

  constructor(
    private via: Caminho,
    /** colunas em volta e fileiras ao longo (1 por metro) */
    readonly nc: number,
    readonly nr: number,
    private cor: CorDaFileira,
  ) {
    const w = nc + 1; // a última coluna repete a 1ª no MESMO ponto, só para o desenho (ângulo) dar a volta
    const n = w * nr;
    const mk = (k: number) => {
      const b = new THREE.BufferAttribute(new Float32Array(n * k), k);
      b.setUsage(THREE.DynamicDrawUsage);
      return b;
    };
    this.at = { position: mk(3), normal: mk(3), aT: mk(3), aS: mk(1), cA: mk(3), cB: mk(3) };
    for (const k in this.at) this.geo.setAttribute(k, this.at[k as 'aS']);
    const aA = new Float32Array(n);
    this.cos = new Float64Array(w);
    this.sin = new Float64Array(w);
    for (let c = 0; c < w; c++) {
      const g = -Math.PI + (c / nc) * Math.PI * 2;
      const k = c % nc; // coluna repetida: exatamente os mesmos números
      const e = -Math.PI + (k / nc) * Math.PI * 2;
      this.cos[c] = Math.cos(e);
      this.sin[c] = Math.sin(e);
      for (let r = 0; r < nr; r++) aA[r * w + c] = g;
    }
    this.geo.setAttribute('aA', new THREE.BufferAttribute(aA, 1));
    const idx = new Uint32Array(nr * 2 * nc * 6);
    let o = 0;
    for (let r = 0; r < nr * 2; r++) {
      const r0 = (r % nr) * w;
      const r1 = ((r + 1) % nr) * w;
      for (let c = 0; c < nc; c++) {
        idx[o++] = r0 + c; idx[o++] = r0 + c + 1; idx[o++] = r1 + c;
        idx[o++] = r1 + c; idx[o++] = r0 + c + 1; idx[o++] = r1 + c + 1;
      }
    }
    this.geo.setIndex(new THREE.BufferAttribute(idx, 1));
    this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity);
  }

  private fileira(m: number): void {
    const { q, nc, nr } = this;
    const w = nc + 1;
    const r = ((m % nr) + nr) % nr;
    this.via.em(m, q);
    this.cor(m, _a, _b);
    const P = this.at.position.array as Float32Array;
    const No = this.at.normal.array as Float32Array;
    const T = this.at.aT.array as Float32Array;
    const S = this.at.aS.array as Float32Array;
    const A = this.at.cA.array as Float32Array;
    const B = this.at.cB.array as Float32Array;
    for (let c = 0; c < w; c++) {
      const i = r * w + c;
      const j = i * 3;
      // raio do ângulo a: direita·sen a − cima·cos a
      const dx = q.rx * this.sin[c] - q.ux * this.cos[c];
      const dy = q.ry * this.sin[c] - q.uy * this.cos[c];
      const dz = q.rz * this.sin[c] - q.uz * this.cos[c];
      P[j] = q.x + dx * RAIO; P[j + 1] = q.y + dy * RAIO; P[j + 2] = q.z + dz * RAIO;
      No[j] = -dx; No[j + 1] = -dy; No[j + 2] = -dz;
      T[j] = q.tx; T[j + 1] = q.ty; T[j + 2] = q.tz;
      S[i] = m;
      A[j] = _a.r; A[j + 1] = _a.g; A[j + 2] = _a.b;
      B[j] = _b.r; B[j + 1] = _b.g; B[j + 2] = _b.b;
    }
    if (this.cheia)
      for (const k in this.at) {
        const at = this.at[k as 'aS'];
        at.addUpdateRange(r * w * at.itemSize, w * at.itemSize);
        at.needsUpdate = true;
      }
    this.escritas++;
  }

  /** faz a esteira começar no metro `s` (só anda para a frente) */
  leva(s: number): void {
    const m = Math.floor(s);
    if (!this.cheia) {
      this.ini = m;
      for (let i = 0; i < this.nr; i++) this.fileira(m + i);
      this.cheia = true;
      for (const k in this.at) this.at[k as 'aS'].needsUpdate = true;
    }
    while (this.ini < m) this.fileira(this.ini++ + this.nr);
    const f = ((this.ini % this.nr) + this.nr) % this.nr;
    this.geo.setDrawRange(f * this.nc * 6, (this.nr - 1) * this.nc * 6);
  }
}

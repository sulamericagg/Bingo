/* ============================================================
 *  ADESIVOS EM CHAPA CURVA — portas e capô: o desenho é projetado dentro do próprio material da pintura, só onde a cor é
 *  PAINT.corpo. Não cria malha nem desenho a mais; sem adesivo nessas peças o material fica exatamente como era.
 * ============================================================ */
import * as THREE from 'three';
import { lod } from '../../model/level';
import { type Layer } from './data';
import { paint, ready } from './draw';
import type { Spot, Surf } from './surf';

/** lugar de cada uma no quadro de 2 × 2 */
const CELL: Surf[] = ['portaE', 'portaD', 'capo'];
const N = CELL.length;
/** onde a pintura já misturou corpo, desenho e filete (custom/paint.ts) */
const MARK = 'col = mix(col, pin, lv.y);';

/** desenha no quadro da porta (fundo transparente), w × h em pontos */
export type Brand = (x: CanvasRenderingContext2D, w: number, h: number) => void;
export class Projector {
  brand: Brand | null = null;
  private u = { uAd: { value: null as THREE.Texture | null }, uAdM: { value: Array.from({ length: N }, () => new THREE.Matrix4()) }, uAdN: { value: Array.from({ length: N }, () => new THREE.Vector3()) } };
  private on = false;
  private c: HTMLCanvasElement | null = null;
  private jobs = new Map<Surf, { l: readonly Layer[]; k: number }>();
  private readonly S: number;
  constructor(
    private mat: THREE.Material,
    far = 0,
  ) {
    this.S = 512 >> Math.min(2, (lod() ? 1 : 0) + far);
    const was = mat.onBeforeCompile;
    const key = mat.customProgramCacheKey();
    mat.onBeforeCompile = (sh, r) => {
      was.call(mat, sh, r);
      if (!this.on || !sh.fragmentShader.includes(MARK)) return;
      Object.assign(sh.uniforms, this.u);
      sh.fragmentShader = sh.fragmentShader
        .replace('float gbCoat = 0.0;', `float gbCoat = 0.0;
uniform sampler2D uAd; uniform mat4 uAdM[${N}]; uniform vec3 uAdN[${N}];
// o quadro todo é lido sempre, para o nível de detalhe da textura não falhar na borda
vec4 adOne(int i, vec2 cell) {
  vec3 q = (uAdM[i] * vec4(vGP, 1.0)).xyz;
  vec4 t = texture2D(uAd, (cell + clamp(q.xy, 0.004, 0.996)) * 0.5);
  float in_ = step(0.0, q.x) * step(q.x, 1.0) * step(0.0, q.y) * step(q.y, 1.0) * step(abs(q.z), 1.0) * step(0.25, dot(normalize(vGN), uAdN[i]));
  return t * in_;
}`)
        .replace(MARK, `${MARK}
      { vec4 ad = adOne(0, vec2(0.0, 1.0)); vec4 a2 = adOne(1, vec2(1.0, 1.0)); ad += a2 * (1.0 - ad.a); a2 = adOne(2, vec2(0.0, 0.0)); ad += a2 * (1.0 - ad.a);
        col = mix(col, ad.rgb / max(ad.a, 0.001), ad.a); lv *= 1.0 - ad.a; }`);
    };
    mat.customProgramCacheKey = () => key + (this.on ? '-ad' : '');
  }
  static takes(s: Surf): boolean {
    return CELL.includes(s);
  }
  begin(): void {
    this.jobs.clear();
  }
  add(q: Spot, l: readonly Layer[]): void {
    const i = CELL.indexOf(q.surf);
    if (i < 0) return;
    this.jobs.set(q.surf, { l, k: q.w / q.h });
    const y = new THREE.Vector3(...q.up);
    const z = new THREE.Vector3(...q.out);
    const x = new THREE.Vector3().crossVectors(y, z);
    this.u.uAdN.value[i].copy(z);
    // ponto da malha → 0..1 na largura e na altura, −1..1 na profundidade
    this.u.uAdM.value[i].makeBasis(x.multiplyScalar(q.w), y.multiplyScalar(q.h), z.clone().multiplyScalar(q.deep)).setPosition(q.p[0], q.p[1], q.p[2]).invert().premultiply(new THREE.Matrix4().makeTranslation(0.5, 0.5, 0));
  }
  end(): void {
    const on = this.jobs.size > 0;
    if (on !== this.on) {
      this.on = on;
      this.mat.needsUpdate = true;
    }
    if (!on) return this.drop();
    if (!this.c) {
      this.c = document.createElement('canvas');
      this.c.width = this.c.height = this.S * 2;
      const t = (this.u.uAd.value = new THREE.CanvasTexture(this.c));
      t.colorSpace = THREE.SRGBColorSpace;
      t.premultiplyAlpha = true;
      t.anisotropy = 4;
    }
    this.c.getContext('2d')!.clearRect(0, 0, this.S * 2, this.S * 2);
    // lugar sem desenho não pode mostrar o do caminhão anterior
    CELL.forEach((s, i) => this.jobs.has(s) || this.u.uAdM.value[i].makeTranslation(9e3, 9e3, 9e3));
    for (const [s] of this.jobs) this.cell(s);
  }
  redraw(s: Surf, l: readonly Layer[]): void {
    const j = this.jobs.get(s);
    if (!j) return;
    j.l = l;
    this.cell(s);
  }
  private cell(s: Surf): void {
    const j = this.jobs.get(s)!;
    const go = () => {
      if (!this.c || this.jobs.get(s) !== j) return;
      const x = this.c.getContext('2d')!;
      const i = CELL.indexOf(s);
      const { S } = this;
      x.save();
      x.translate((i % 2) * S, (i >> 1) * S);
      x.beginPath();
      x.rect(0, 0, S, S);
      x.clip();
      x.clearRect(0, 0, S, S);
      // ocupa a célula inteira; a projeção desfaz o esticado
      x.scale(1, j.k);
      if (!j.l.length && this.brand) this.brand(x, S, S / j.k);
      else paint(x, S, S / j.k, j.l);
      x.restore();
      this.u.uAd.value!.needsUpdate = true;
    };
    go();
    void ready(j.l)?.then(go);
  }
  private drop(): void {
    this.u.uAd.value?.dispose();
    this.u.uAd.value = null;
    if (this.c) this.c.width = this.c.height = 0;
    this.c = null;
  }
  dispose(): void {
    this.jobs.clear();
    this.drop();
  }
}

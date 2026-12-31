/* ============================================================
 *  CARGAS — cintas, cordas e correntes vivas: aparecem uma a uma depois que a carga está no lugar, afrouxam (fazem barriga e
 *  batem no vento) e voltam a esticar. O desenho é o da carga; aqui só mudam o ponto e o corte, na placa de vídeo.
 *    const t = tirasDe(carga);  t?.poe(folga 0..1);  t?.passa(0..1);  t?.anda(dt, vento 0..1)
 * ============================================================ */
import * as THREE from 'three';

const _b = new THREE.Box3();
export class Tiras {
  /** folga, altura da argola, altura do topo, relógio do vento */
  private a = { value: new THREE.Vector4(0, 0, 1, 0) };
  /** corte: some o que está atrás deste z; vento */
  private c = { value: new THREE.Vector2(-99, 0) };
  /** apertando da frente para trás: até zA já está firme, de zA a zB tem a folga f, dali para trás vale a geral */
  private e = { value: new THREE.Vector3(99, 99, 0) };
  /** onde passa cada tira, de trás para a frente */
  readonly zs: number[] = [];
  readonly z0: number;
  readonly z1: number;
  readonly hw: number;
  readonly topo: number;
  /** a carga, para quem precisa do lugar dela */
  readonly raiz: THREE.Object3D;
  private mats = new Map<THREE.Material, THREE.Material>();
  constructor(private pecas: THREE.Object3D[], carga: THREE.Object3D) {
    this.raiz = carga;
    _b.makeEmpty();
    carga.updateWorldMatrix(true, true);
    const inv = carga.matrixWorld.clone().invert();
    const m = new THREE.Matrix4();
    for (const p of pecas)
      p.traverse((o) => {
        const h = o as THREE.Mesh;
        if (!h.isMesh) return;
        const g = h.geometry;
        if (!g.boundingBox) g.computeBoundingBox();
        _b.union(g.boundingBox!.clone().applyMatrix4(m.multiplyMatrices(inv, h.matrixWorld)));
        if (!this.zs.length) {
          const P = g.attributes.position;
          const l: number[] = [];
          for (let i = 0; i < P.count; i++) if (Math.abs(P.getX(i)) > 1.1) l.push(P.getZ(i));
          l.sort((a, b) => a - b);
          for (let i = 0, de = 0; i < l.length; i++) if (i + 1 === l.length || l[i + 1] - l[i] > 0.12) (this.zs.push((l[de] + l[i]) / 2), (de = i + 1));
        }
        h.material = this.veste(h.material as THREE.Material);
      });
    this.z0 = _b.min.z;
    this.z1 = _b.max.z;
    this.hw = _b.max.x;
    this.topo = _b.max.y;
    this.a.value.y = _b.min.y;
    this.a.value.z = _b.max.y;
  }
  private veste(m: THREE.Material): THREE.Material {
    const ja = this.mats.get(m);
    if (ja) return ja;
    const k = m.clone();
    k.onBeforeCompile = (sh, r) => {
      m.onBeforeCompile(sh, r);
      sh.uniforms.uTa = this.a;
      sh.uniforms.uTc = this.c;
      sh.uniforms.uTe = this.e;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform vec4 uTa;\nuniform vec2 uTc;\nuniform vec3 uTe;\nvarying float vTz;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
vTz = position.z;
{
  float h = clamp((position.y - uTa.y) / max(0.05, uTa.z - uTa.y), 0.0, 1.0);
  float f = position.z > uTe.x ? 0.0 : position.z > uTe.y ? uTe.z : uTa.x;
  float b = sin(3.14159 * h) * smoothstep(0.25, 0.7, abs(position.x)) * f;
  float w = uTc.y;
  transformed.x += sign(position.x) * b * (0.075 + 0.04 * w * sin(uTa.w * 13.0 + position.z * 2.3));
  transformed.y -= b * 0.035;
  transformed.z += b * (0.05 * sin(position.z * 11.0) + 0.06 * w * sin(uTa.w * 9.0 + position.z * 5.0 + position.y * 2.0));
}`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec2 uTc;\nvarying float vTz;')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vTz < uTc.x) discard;');
    };
    const key = `${m.customProgramCacheKey()}-tira`;
    k.customProgramCacheKey = () => key;
    this.mats.set(m, k);
    return k;
  }
  /** folga geral: 0 esticada … 1 bamba */
  poe(f: number): void {
    this.a.value.x = f;
  }
  get folga(): number {
    return this.a.value.x;
  }
  /** a cinta que a pessoa está apertando; sem nada = todas com a mesma folga */
  pedaco(zA = 99, zB = 99, f = 0): void {
    this.e.value.set(zA, zB, f);
  }
  /** 0 nenhuma … 1 todas passadas, da frente para trás */
  passa(k: number): void {
    for (const p of this.pecas) p.visible = k > 0.001;
    this.c.value.x = k >= 1 ? -99 : this.z1 + 0.05 - (this.z1 - this.z0 + 0.1) * k;
  }
  anda(dt: number, vento: number): void {
    this.a.value.w = (this.a.value.w + dt) % 628.3;
    this.c.value.y = vento;
  }
  solta(): void {
    for (const m of this.mats.values()) m.dispose();
    this.mats.clear();
  }
}
/** as tiras desta carga (null = carga que não leva amarração) */
export function tirasDe(carga: THREE.Object3D | null): Tiras | null {
  if (!carga) return null;
  if (carga.userData.tiras === undefined) {
    const l = carga.children.filter((c) => c.userData.amarra);
    carga.userData.tiras = l.length ? new Tiras(l, carga) : null;
  }
  return carga.userData.tiras as Tiras | null;
}
/** esconde ou mostra calço, berço e bandeirola junto com as tiras */
export function prende(carga: THREE.Object3D, k: number): void {
  tirasDe(carga)?.passa(k);
  for (const c of carga.children) if (c.userData.calco) c.visible = k > 0.001;
}

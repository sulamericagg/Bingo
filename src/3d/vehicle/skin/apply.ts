/* ============================================================
 *  ADESIVOS NO CAMINHÃO — põe o desenho nas superfícies marcadas pelo modelo (surf.ts), em qualquer veículo.
 *    const k = new Skins();  k.set(look.skin, spots, { cab, chassis });  k.grime(0.4);  k.dispose();
 *  Chapa plana: um quadro 2 mm por cima. Para-barro: um par (cada borracha mostra a sua metade) ou a faixa inteira.
 *  Só trabalha quando o código muda; superfície sem desenho não custa nada.
 * ============================================================ */
import * as THREE from 'three';
import { lod } from '../../model/level';
import { S } from '../../model/mats';
import { type Mb, part } from '../../model/mb';
import { K } from '../../model/parts';
import { readSkin, type Skin } from './data';
import { Projector } from './project';
import { type Spot, type Surf, TARP } from './surf';
import { take, type Skinned } from './tex';

/** faixa inteira do para-barro: meia largura e altura (m) */
export const STRIP = { hw: 1.2, h: 0.54 };
/** proporção do desenho do para-barro em cada modelo (par, inteiro) */
export const FLAP_RATIO = [2.08, (STRIP.hw * 2) / STRIP.h] as const;

const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const basis = (q: Spot): THREE.Matrix4 => {
  _y.fromArray(q.up);
  _z.fromArray(q.out);
  _x.crossVectors(_y, _z).normalize();
  return new THREE.Matrix4().makeBasis(_x, _y, _z).setPosition(q.p[0], q.p[1], q.p[2]);
};
/** sujeira e barro por cima da tinta: sobe de baixo, como na borracha de verdade */
function print(map: THREE.Texture, dirt: { value: number }, mud: number): THREE.Material {
  const o = { map, transparent: true, alphaTest: 0.02, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  const m = lod() ? new THREE.MeshLambertMaterial(o) : new THREE.MeshStandardMaterial({ ...o, roughness: 0.62, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uDirt = dirt;
    sh.uniforms.uMud = { value: mud };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uDirt; uniform float uMud;
float aH(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float aN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(aH(i), aH(i + vec2(1, 0)), f.x), mix(aH(i + vec2(0, 1)), aH(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
  diffuseColor.rgb /= max(diffuseColor.a, 0.001);
  { vec2 q = vMapUv * vec2(26.0, 7.0); float n = aN(q) * 0.55 + aN(q * 3.1) * 0.3 + aN(q * 9.0) * 0.15;
    float k = smoothstep(0.35, 0.75, n * 0.55 + uDirt * (0.42 + uMud * (1.0 - vMapUv.y)) );
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.19, 0.115, 0.06) * (0.7 + 0.6 * n), k * smoothstep(0.0, 0.12, uDirt) * 0.92); }`);
  };
  m.customProgramCacheKey = () => 'ad-print-' + lod();
  return m;
}
/** folha de borracha levemente ondulada, com a barra e os suportes em cima */
const wave = (u: number, v: number) => (1 - v) * (Math.sin(u * 19) * 0.007 + Math.sin(u * 7.3 + 1) * 0.011) - (1 - v) * 0.02;
function strip(): THREE.Object3D {
  return part((b: Mb) => {
    const { hw, h } = STRIP;
    const n = b.far ? 1 : b.lo ? 10 : 36;
    b.use(S.rubber, 0x17181a);
    b.surf((u, v) => [(u * 2 - 1) * hw, (v - 0.5) * h, wave(u, v)], n, b.far ? 1 : 3, { two: 0.014 });
    b.use([0.3, 0.9, 0.04, 0.05], 0xb9bec3).box(hw * 2 + 0.05, 0.06, 0.03, 0, h / 2 + 0.012, 0, 0.008);
    b.fine(() => {
      b.use(S.chrome, K.chrome);
      for (let i = 0; i < 9; i++) b.cyl(0.011, 0.01, 'z', (i / 8 - 0.5) * (hw * 2 - 0.12), h / 2 + 0.012, 0.018, 8, 0.002);
    });
    b.use(S.paintMatte, 0x1d1f22);
    b.both(() => b.box(0.07, 0.2, 0.03, 0.42, h / 2 + 0.11, -0.03, 0.006).bar([0.42, h / 2 + 0.2, -0.04], [0.42, h / 2 + 0.24, -0.34], 0.025, 8));
  }, 34, 0.05);
}
/** o desenho por cima da folha, com a mesma onda */
function sheet(w: number, h: number, u0: number, u1: number, wavy: boolean): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h, wavy ? (lod() ? 10 : 36) : 1, wavy ? 3 : 1);
  const p = g.attributes.position as THREE.BufferAttribute;
  const q = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    if (wavy) p.setZ(i, wave(q.getX(i), q.getY(i)) + 0.0095);
    q.setX(i, u0 + (u1 - u0) * q.getX(i));
  }
  if (wavy) g.computeVertexNormals();
  return g;
}

/** vidro curvo: a malha vem pronta do modelo */
function curved(G: NonNullable<Spot['grid']>): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(1, 1, G.length - 1, G[0].length - 1);
  const p = g.attributes.position as THREE.BufferAttribute;
  const q = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, ...G[Math.round(q.getX(i) * (G.length - 1))][Math.round(q.getY(i) * (G[0].length - 1))]);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

export class Skins {
  private code: string | null = null;
  private spots: readonly Spot[] | null = null;
  private live: { o: THREE.Object3D; free?: () => void }[] = [];
  private maps: { surf: Surf; s: Skinned }[] = [];
  /** editor: superfícies montadas agora */
  private shape = '';
  private dirt = { value: 0 };
  private proj: Projector | null;
  /** `far` 1 = caminhão dos outros: metade da resolução. `mat` = pintura da lataria, para portas e capô */
  constructor(
    private far = 0,
    mat: THREE.Material | null = null,
  ) {
    this.proj = mat && new Projector(mat, far);
  }
  /** troca o desenho. Nada muda se o código e o caminhão são os mesmos */
  set(code: string, spots: readonly Spot[], to: { cab: THREE.Object3D; chassis: THREE.Object3D }): boolean {
    if (code === this.code && spots === this.spots) return false;
    this.clear();
    this.code = code;
    this.spots = spots;
    this.build(readSkin(code), spots, to, false);
    return true;
  }
  /** editor: mostra na hora. Mudou só o desenho de `surf`: pinta de novo na mesma textura, sem montar nada */
  edit(k: Skin, surf: Surf, spots: readonly Spot[], to: { cab: THREE.Object3D; chassis: THREE.Object3D }): void {
    const shape = `${k.flap}|${Object.keys(k.s).filter((s) => k.s[s as Surf]?.length).join()}`;
    if (this.code === 'edit' && spots === this.spots && shape === this.shape) {
      for (const m of this.maps) if (m.surf === surf) m.s.redraw(k.s[surf] ?? []);
      this.proj?.redraw(surf, k.s[surf] ?? []);
      return;
    }
    this.clear();
    this.code = 'edit';
    this.spots = spots;
    this.shape = shape;
    this.build(k, spots, to, true);
  }
  private solo = false;
  private take(surf: Surf, L: Parameters<typeof take>[1], ratio: number, bg?: string): Skinned {
    // as duas metades do par usam a mesma textura avulsa
    const was = this.solo && this.maps.find((m) => m.surf === surf);
    if (was) return { ...was.s, free() {} };
    const s = take(surf, L, ratio, this.far, this.solo, bg);
    this.maps.push({ surf, s });
    return s;
  }
  private build(k: Skin, spots: readonly Spot[], to: { cab: THREE.Object3D; chassis: THREE.Object3D }, solo: boolean): void {
    this.solo = solo;
    this.proj?.begin();
    const by = new Map<Surf, Spot[]>();
    for (const q of spots) by.set(q.surf, [...(by.get(q.surf) ?? []), q]);
    for (const [surf, Q] of by) {
      const L = k.s[surf] ?? [];
      if (surf === 'barro') this.flaps(Q, k.flap, L, to);
      else if (L.length)
        for (const q of Q) {
          if (q.deep) this.proj?.add(q, L);
          else {
            if (q.tarp) this.tarp(q, q.tarp, to);
            this.quad(surf, q, this.take(surf, L, q.w / q.h, q.tarp ? TARP : undefined), to, 0, 1, q.w, q.h, false, (q.tarp ?? 0) + 0.002);
          }
        }
    }
    this.proj?.end();
  }
  private quad(surf: Surf, q: Spot, s: Skinned, to: { cab: THREE.Object3D; chassis: THREE.Object3D }, u0: number, u1: number, w: number, h: number, wavy = false, up = 0.002): void {
    const m = new THREE.Mesh(q.grid ? curved(q.grid) : sheet(w, h, u0, u1, wavy), print(s.map, this.dirt, surf === 'barro' ? 0.75 : surf === 'brisa' ? 0 : 0.25));
    m.matrixAutoUpdate = false;
    if (!q.grid) m.matrix.copy(basis(q)).multiply(new THREE.Matrix4().makeTranslation(0, 0, up));
    m.name = 'adesivo';
    m.receiveShadow = true;
    (q.cab ? to.cab : to.chassis).add(m);
    this.live.push({ o: m, free: () => (m.geometry.dispose(), (m.material as THREE.Material).dispose(), s.free()) });
  }
  /** lona esticada: folha, debrum e ilhoses */
  private tarp(q: Spot, t: number, to: { cab: THREE.Object3D; chassis: THREE.Object3D }): void {
    const o = part((b: Mb) => {
      b.use([0.62, 0, 0.2, 0.1], 0xe3e6e8).box(q.w, q.h, t, 0, 0, t / 2, 0.004);
      b.fine(() => {
        b.use(S.rubber, 0x2a2e33);
        for (const s of [1, -1]) b.box(q.w + 0.03, 0.03, t + 0.012, 0, (s * q.h) / 2, t / 2, 0.006).box(0.03, q.h + 0.03, t + 0.012, (s * q.w) / 2, 0, t / 2, 0.006);
      });
    }, 40, 0.02);
    o.matrixAutoUpdate = false;
    o.matrix.copy(basis(q));
    o.name = 'adesivo';
    (q.cab ? to.cab : to.chassis).add(o);
    this.live.push({ o, free: () => o.traverse((m) => (m as THREE.Mesh).geometry?.dispose()) });
  }
  private flaps(Q: Spot[], kind: number, L: Parameters<typeof take>[1], to: { cab: THREE.Object3D; chassis: THREE.Object3D }): void {
    if (kind) {
      // faixa inteira, atrás das duas pequenas e presa no quadro
      const a = Q[0];
      const q: Spot = { ...a, p: [0, a.p[1], a.p[2]] };
      const o = strip();
      o.matrixAutoUpdate = false;
      o.matrix.copy(basis(q)).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.13));
      o.name = 'adesivo';
      to.chassis.add(o);
      this.live.push({ o, free: () => o.traverse((m) => (m as THREE.Mesh).geometry?.dispose()) });
      if (L.length) this.quad('barro', q, this.take('barro', L, FLAP_RATIO[1]), to, 0, 1, STRIP.hw * 2, STRIP.h, true, 0.13);
      return;
    }
    if (!L.length) return;
    // da esquerda para a direita de quem olha
    const R = [...Q].sort((a, b) => side(a) - side(b));
    R.forEach((q, i) => this.quad('barro', q, this.take('barro', L, FLAP_RATIO[0]), to, i / R.length, (i + 1) / R.length, q.w, q.h));
  }
  /** sujeira 0..1 */
  grime(k: number): void {
    this.dirt.value = k;
  }
  private clear(): void {
    for (const q of this.live) {
      q.o.removeFromParent();
      q.free?.();
    }
    this.live.length = this.maps.length = 0;
  }
  dispose(): void {
    this.clear();
    this.proj?.dispose();
    this.code = this.spots = null;
  }
}
const side = (q: Spot): number => {
  _x.crossVectors(_y.fromArray(q.up), _z.fromArray(q.out));
  return _x.x * q.p[0] + _x.y * q.p[1] + _x.z * q.p[2];
};

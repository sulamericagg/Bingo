/* ============================================================
 *  GADO NO CAMPO — rebanhos em volta da estrada, da raça que vive em cada lugar: Hereford e Angus no Pampa
 *  (com ovelha), Nelore no resto. Sorteio preso no lugar: quem volta encontra o mesmo rebanho.
 *  Uma chamada de desenho por raça e nível; quem está longe usa a malha leve.
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../core/quality';
import { BlobShadows, hash2 } from '../../3d/nature';
import { BeastMesh, beastMat, mobTime, shareGeo, skinOf, stand } from '../../3d/creature/flock';
import { moldAll, type BodyPlan } from '../../3d/creature/plan';
import type { Road } from '../../3d/road/road';
import type { Look } from './bioma';

const boi = (o: { col: string; pat?: string; belly: string; face: string; perna: string; rabo: string }): BodyPlan =>
  ({
    form: 'quad', body: [1.95, 0.98, 1.08], col: o.col, ...(o.pat ? { pattern: 'patch', patCol: o.pat } : {}), belly: o.belly,
    head: { r: 0.29, col: o.face, snout: 1.25, snoutCol: '#8f7468', ears: 'tiny', earCol: o.col }, neck: { len: 0.42, w: 0.3, tilt: 0.95 },
    legs: { n: 4, len: 0.62, w: 0.17, col: o.perna }, tail: { kind: 'thin', len: 0.9, col: o.rabo },
  }) as BodyPlan;
const RACA: Record<string, BodyPlan> = {
  hereford: boi({ col: '#7a3f26', belly: '#cbbda6', face: '#ddd2bf', perna: '#8a5236', rabo: '#cbbda6' }),
  angus: boi({ col: '#6a5a4c', belly: '#75655a', face: '#5c4e42', perna: '#54473c', rabo: '#40372f' }),
  nelore: boi({ col: '#d6cfc2', belly: '#e0dace', face: '#cfc7ba', perna: '#b9b0a4', rabo: '#4a433d' }),
  ovelha: {
    form: 'quad', coat: 'la', body: [0.95, 0.72, 0.75], col: '#d8d0bf', belly: '#c9bfab', head: { r: 0.2, col: '#c9bfae', snout: 0.8, ears: 'tiny' }, legs: { n: 4, len: 0.32, w: 0.1, col: '#8f8475' }, tail: { kind: 'puff', len: 0.16 },
  } as unknown as BodyPlan,
};
type Raca = keyof typeof RACA;
interface Bicho {
  r: Raca;
  x: number;
  y: number;
  z: number;
  yaw: number;
  k: number;
  seed: number;
  /** 0 pastando · 1 de cabeça erguida · 2 deitado */
  jeito: number;
  tom: number;
}
const CELA = 120;
const O = [0, 0, 0, 0, 0];
const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
export class Gado {
  private malha = new Map<Raca, BeastMesh[]>();
  private celas = new Map<number, Bicho[]>();
  private sombra: BlobShadows;
  private t = 9;
  constructor(private cena: THREE.Object3D, private road: Road, private look: Look, private tier: Tier) {
    this.sombra = new BlobShadows(cena, 64, 0.6);
    const pampa = look.rota.biomas().includes('pampa');
    for (const r of (pampa ? ['hereford', 'angus', 'ovelha'] : []).concat(look.rota.biomas().some((b) => b !== 'pampa') ? ['nelore'] : [])) {
      const plan = RACA[r];
      const l = moldAll({ plan, tri: [tier >= 2 ? 2600 : 1400, 420], monster: false });
      const bb = l[0].boundingBox ?? (l[0].computeBoundingBox(), l[0].boundingBox!);
      const mat = beastMat({ neck: new THREE.Vector4().fromArray((l[0].userData as { neck: number[] }).neck), height: bb.max.y, halfW: Math.max(bb.max.x, bb.max.z, -bb.min.z) }, 0, skinOf(plan)).mat;
      this.malha.set(r, [0, 1].map((n) => new BeastMesh(shareGeo(l[Math.min(n, l.length - 1)]), mat, cena)));
    }
  }
  private cela(i: number): Bicho[] {
    let l = this.celas.get(i);
    if (l) return l;
    if (this.celas.size > 40) this.celas.clear();
    l = [];
    this.celas.set(i, l);
    const { road, look } = this;
    for (const sg of [1, -1] as const) {
      const R = (k: number) => hash2(i * 2 + (sg > 0 ? 0 : 1) + 5000, k);
      const c = (i + 0.5) * CELA;
      if (R(1) > 0.5 || c < 260 || c > road.L - 200) continue;
      const f = look.belt(c, sg);
      if (f !== 'campo' && f !== 'pasto') continue;
      if (road.stops.some((q) => Math.abs(q.s - c) < (q.half ?? 45) + 130) || road.bridges.some((b) => c > b.s0 - 120 && c < b.s1 + 120)) continue;
      const b = look.rota.bio(c);
      const h = R(2);
      const raca: Raca = b === 'pampa' ? (h < 0.42 ? 'hereford' : h < 0.78 ? 'angus' : 'ovelha') : 'nelore';
      const n = Math.round((raca === 'ovelha' ? 9 : 5) + R(3) * 11);
      const at = 27 + R(4) ** 1.4 * 46;
      const rumo = R(5) * 6.28;
      for (let k = 0; k < n; k++) {
        const s = c + (R(k * 7 + 10) + R(k * 7 + 11) - 1) * 52;
        const a = Math.max(18.5, at + (R(k * 7 + 12) + R(k * 7 + 13) - 1) * 26);
        const lat = sg * a;
        const ac = look.acude(s);
        if ((ac && Math.hypot(ac.s - s, ac.lat - lat) < ac.r * 1.2) || look.ocupado(s, lat)) continue;
        road.sample(s, O);
        const x = O[0] + Math.cos(O[3]) * lat;
        const z = O[2] - Math.sin(O[3]) * lat;
        if (l.some((q) => Math.hypot(q.x - x, q.z - z) < 2.3) || look.woods(x + road.ox, z + road.oz, s) > 0.4) continue;
        const g = R(k * 7 + 14);
        l.push({ r: raca, x, y: road.terrain(s, lat, O[1]) - 0.02, z, yaw: rumo + (R(k * 7 + 15) - 0.5) * 2.4, k: (k % 5 === 4 ? 0.62 : 0.94) + R(k * 7 + 16) * 0.12, seed: R(k + 90), jeito: g < 0.62 ? 0 : g < 0.86 ? 1 : 2, tom: 0.82 + R(k + 120) * 0.24 });
      }
    }
    return l;
  }
  /** a origem do desenho andou */
  shift(): void {
    this.celas.clear();
    this.t = 9;
  }
  /** `s` = onde está quem dirige */
  update(cam: THREE.Camera, dt: number, s: number, tempo: number): void {
    mobTime.value = tempo;
    if ((this.t += dt) < 0.3) return;
    this.t = 0;
    const perto = [26, 34, 48, 64][this.tier];
    const longe = [200, 270, 340, 430][this.tier];
    for (const l of this.malha.values()) for (const b of l) b.begin();
    this.sombra.begin();
    const c = cam.position;
    for (let i = Math.floor((s - 160) / CELA); i <= Math.floor((s + longe) / CELA); i++)
      for (const q of this.cela(i)) {
        const d = Math.hypot(q.x - c.x, q.z - c.z);
        if (d > longe) continue;
        const b = this.malha.get(q.r)![d < perto ? 0 : 1];
        b.ensure();
        const dorme = q.jeito === 2;
        // cabeça no pasto; de vez em quando um ergue e olha a estrada
        b.write(b.n++, _m.compose(_p.set(q.x, q.y, q.z), _q.setFromAxisAngle(UP, q.yaw), _s.setScalar(q.k)), q.tom, stand({ neck: q.jeito === 0 ? 1.25 : 0, sleep: dorme ? 0.85 : 0, headYaw: q.jeito === 1 ? (q.seed - 0.5) * 1.2 : (q.seed - 0.5) * 0.4, seed: q.seed }));
        if (d < 120) this.sombra.push(q.x, q.y + 0.06, q.z, (q.r === 'ovelha' ? 0.75 : 1.25) * q.k);
      }
    for (const l of this.malha.values())
      l.forEach((b, n) => {
        b.end();
        b.mesh.castShadow = n === 0 && this.tier >= 2;
      });
    this.sombra.end();
  }
  dispose(): void {
    for (const l of this.malha.values())
      for (const b of l) {
        b.dispose();
        b.geo.dispose();
      }
    this.cena.remove(this.sombra.mesh);
  }
}

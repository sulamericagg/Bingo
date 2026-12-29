/* ============================================================
 *  OURO TRUCK — COFRE DO MOTOR: abre o caminhão e mostra o que há embaixo. No cara-chata a cabine inteira tomba para
 *  a frente, como nos de verdade; no bicudo abre só o capô. Motor de seis cilindros, radiador, correia, alternador,
 *  reservatório de água com nível à vista e bocal do óleo.
 *    const b = new Bay(truck, 1);  b.tick(dt);  b.at.agua → bocal, no referencial do caminhão;  b.dispose()
 * ============================================================ */
import * as THREE from 'three';
import type { Hauler } from '../../../3d/vehicle/custom/hauler';
import { S } from '../../../3d/model/mats';
import { part, type Mb, type P3 } from '../../../3d/model/mb';

const HEAD = [0x3d4246, 0xe8a01c, 0xc2261c, 0x6a3fc0];
/** reservatório de água e bocal do óleo, no referencial do motor */
const TANK: P3 = [0.5, 1.04, -0.5];
const OIL: P3 = [0.17, 1.03, 0.02];

/** motor com a origem no meio do bloco, virabrequim em z; +z é a frente */
function motor(b: Mb, stage: number): void {
  b.edge = 0.4;
  const IR = 0x5b6670;
  // cárter, bloco com nervuras e cabeçote
  b.use(S.iron, 0x3a4046).box(0.36, 0.16, 1.02, 0, 0.0, -0.02, 0.05);
  b.use(S.iron, IR).box(0.46, 0.44, 1.12, 0, 0.28, 0, 0.035).box(0.4, 0.2, 1.1, 0, 0.59, 0, 0.03);
  b.both(() => {
    for (let i = 0; i < 7; i++) b.box(0.03, 0.36, 0.028, 0.236, 0.28, -0.51 + i * 0.17, 0.01);
    b.fine(() => {
      b.use(S.steel, 0xaab0b5);
      for (let i = 0; i < 14; i++) b.cyl(0.011, 0.02, 'y', 0.17, 0.7, -0.5 + i * 0.077, 6, 0.003);
      for (let i = 0; i < 9; i++) b.cyl(0.01, 0.018, 'x', 0.19, 0.075, -0.46 + i * 0.113, 6, 0.003);
      b.use(S.iron, IR);
    });
  });
  // tampa de válvulas com frisos, na cor do motor
  b.use(S.paint, HEAD[stage] ?? HEAD[0]).box(0.33, 0.19, 1.06, 0, 0.78, 0, 0.055);
  for (let i = 0; i < 6; i++) b.box(0.2, 0.022, 0.11, -0.03, 0.884, -0.43 + i * 0.172, 0.01);
  b.use(S.chrome, 0xd8dcdf).box(0.05, 0.016, 0.9, 0.12, 0.879, 0, 0.006);
  // bicos injetores e canos de alta
  for (let i = 0; i < 6; i++) {
    const z = -0.43 + i * 0.172;
    b.use(S.steel, 0xb9bfc4).cyl(0.02, 0.06, 'y', -0.115, 0.9, z, 12, 0.005);
    b.use(S.chrome, 0xd0d5d9).tube([[-0.115, 0.93, z], [-0.17, 0.95, z], [-0.25, 0.86, z], [-0.27, 0.6, z * 0.8]], 0.007, 7, 6);
  }
  b.use(S.iron, 0x6c767e).box(0.09, 0.12, 0.62, -0.29, 0.54, 0, 0.03);
  // coletor de escape e turbo (lado +x)
  for (let i = 0; i < 6; i++) b.use(S.worn, 0x8f7768).tube([[0.2, 0.6, -0.43 + i * 0.172], [0.3, 0.6, -0.43 + i * 0.172], [0.335, 0.53, -0.36 + i * 0.15]], 0.032, 12, 5);
  b.use(S.worn, 0x86705f).cyl(0.045, 0.9, 'z', 0.335, 0.52, 0, 16, 0.01);
  b.at(0.42, 0.5, -0.2, () => {
    b.use(S.steel, 0xc3c9cd).lathe([[0, -0.15], [0.05, -0.15], [0.06, -0.12], [0.13, -0.08], [0.15, -0.02], [0.12, 0.03], [0.07, 0.04]], 'z', 0, 0, 0, 28);
    b.use(S.worn, 0x7c6252).lathe([[0.07, 0.02], [0.12, 0.05], [0.13, 0.1], [0.09, 0.15], [0.05, 0.16], [0.05, 0.2], [0, 0.2]], 'z', 0, 0, 0, 28);
  });
  b.use(S.rubber, 0x1b1d20).tube([[0.42, 0.5, -0.36], [0.43, 0.56, -0.5], [0.38, 0.86, -0.56], [0.2, 0.98, -0.62], [-0.1, 0.98, -0.62]], 0.052, 16, 7);
  b.use(S.steel, 0xb0b6bb);
  for (const [x, y, z] of [[0.425, 0.53, -0.42], [0.34, 0.9, -0.57]] as P3[]) b.cyl(0.058, 0.02, 'y', x, y, z, 20, 0.004);
  // filtros de óleo e de diesel
  b.use(S.paint, 0xe9e2cf).cyl(0.062, 0.21, 'y', 0.3, 0.16, 0.24, 24, 0.02).cyl(0.062, 0.21, 'y', 0.3, 0.16, 0.39, 24, 0.02);
  b.use(S.iron, 0x3a4046).box(0.14, 0.05, 0.34, 0.27, 0.285, 0.315, 0.015);
  // frente: polias, correia, alternador e ventilador
  const Z = 0.6;
  b.use(S.iron, 0x444b51).box(0.42, 0.52, 0.06, 0, 0.36, 0.585, 0.03);
  const pul = (x: number, y: number, r: number) => {
    b.use(S.steel, 0xa4abb0).lathe([[0, 0.05], [r * 0.3, 0.05], [r * 0.34, 0.02], [r * 0.8, 0.015], [r, 0.04], [r * 0.93, 0.02], [r, 0], [0, -0.02]], 'z', x, y, Z + 0.03, 28);
  };
  pul(0, 0.08, 0.12);
  pul(0.27, 0.53, 0.055);
  pul(-0.2, 0.4, 0.075);
  b.use(S.rubber, 0x121314).tube([[0.115, 0.05, Z + 0.05], [0.325, 0.52, Z + 0.05], [0.27, 0.588, Z + 0.05], [-0.2, 0.478, Z + 0.05], [-0.275, 0.4, Z + 0.05], [-0.115, 0.05, Z + 0.05], [0, -0.04, Z + 0.05], [0.115, 0.05, Z + 0.05]], 0.012, 6, 4);
  b.at(0.29, 0.53, 0.5, () => {
    b.use([0.35, 0.8, 0.05, 0], 0xc2c8cc).lathe([[0, -0.11], [0.07, -0.105], [0.092, -0.08], [0.092, 0.07], [0.07, 0.095], [0, 0.1]], 'z', 0, 0, 0, 30);
    b.fine(() => {
      b.use(S.plastic, 0x1a1b1d);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        b.box(0.012, 0.012, 0.09, Math.cos(a) * 0.091, Math.sin(a) * 0.091, 0, 0.003, 0, 0, a);
      }
    });
    b.use(S.worn, 0xb87333).cyl(0.04, 0.03, 'z', 0, 0, -0.115, 18, 0.004);
  });
  b.use(S.plastic, 0x202326).lathe([[0, 0.02], [0.06, 0.015], [0.075, -0.02], [0, -0.04]], 'z', 0, 0.42, Z + 0.12, 24);
  for (let i = 0; i < 9; i++) b.at(0, 0.42, Z + 0.11, () => b.use(S.plastic, 0xd9d2bd).box(0.085, 0.25, 0.01, 0, 0.19, 0, 0.004, 0, 0.5), 0, 0, (i / 9) * Math.PI * 2);
  // radiador com colmeia, caixas e mangueiras
  const R = 0.9;
  b.use(S.paintMatte, 0x17191b).box(0.86, 0.9, 0.07, 0, 0.44, R, 0.012);
  b.use([0.45, 0.8, 0.05, 0], 0x8d959b).box(0.8, 0.1, 0.13, 0, 0.92, R, 0.03).box(0.8, 0.1, 0.13, 0, -0.03, R, 0.03);
  b.fine(() => {
    b.use(S.steel, 0x6f777d);
    for (let i = 0; i < 26; i++) b.box(0.006, 0.8, 0.076, -0.39 + i * 0.0312, 0.44, R, 0);
    for (let i = 0; i < 9; i++) b.box(0.8, 0.005, 0.077, 0, 0.08 + i * 0.09, R, 0);
  });
  b.use(S.rubber, 0x17181a).tube([[-0.14, 0.66, 0.55], [-0.2, 0.86, 0.66], [-0.24, 0.93, 0.8], [-0.25, 0.93, 0.87]], 0.04, 14, 7).tube([[-0.18, 0.14, 0.56], [-0.27, 0.0, 0.7], [-0.27, -0.03, 0.87]], 0.04, 14, 7);
  // bocal do óleo: gargalo e colarinho (a tampa sai quando vai completar)
  b.use(S.steel, 0xb0b6bb).pipe(0.044, 0.032, 0.12, 'y', OIL[0], OIL[1] - 0.09, OIL[2], 24);
  // suporte do reservatório e mangueira fina
  b.use(S.iron, 0x2a2d30).box(0.28, 0.02, 0.22, TANK[0], TANK[1] - 0.29, TANK[2], 0.006).bar([TANK[0] - 0.1, TANK[1] - 0.3, TANK[2]], [0.2, 0.62, -0.42], 0.014, 8);
  b.use(S.rubber, 0x17181a).tube([[TANK[0] - 0.05, TANK[1] - 0.29, TANK[2] + 0.06], [0.44, 0.7, -0.1], [0.42, 0.72, 0.5], [0.3, 0.86, 0.84]], 0.014, 8, 6);
  b.use(S.steel, 0xb0b6bb).pipe(0.046, 0.036, 0.05, 'y', TANK[0], TANK[1] - 0.045, TANK[2], 24);
}
const cap = (b: Mb, c: number): void => {
  b.edge = 0;
  b.use(S.plastic, c).cyl(0.052, 0.032, 'y', 0, 0.012, 0, 26, 0.006);
  for (let i = 0; i < 12; i++) b.box(0.008, 0.026, 0.012, Math.cos((i / 6) * Math.PI) * 0.052, 0.012, Math.sin((i / 6) * Math.PI) * 0.052, 0.002, 0, -(i / 6) * Math.PI);
  b.box(0.07, 0.018, 0.016, 0, 0.034, 0, 0.004);
};
export type Neck = 'agua' | 'oleo';
/** o que se toca no diagnóstico, no referencial do caminhão */
export type Spot3 = Neck | 'motor' | 'radiador' | 'alternador';

export class Bay {
  readonly group = new THREE.Group();
  readonly at = {} as Record<Spot3, THREE.Vector3>;
  private lid = new THREE.Group();
  private caps: Record<Neck, THREE.Object3D>;
  private water: THREE.Mesh;
  private junk: { dispose(): void }[] = [];
  private back: (() => void)[] = [];
  private k = 0;
  /** 1 = aberto */
  want = 1;
  private pivot: THREE.Vector3;
  private max: number;
  private off: Neck | null = null;

  constructor(
    private truck: Hauler,
    stage: number,
  ) {
    const snub = truck.kit().def.eye[2] < 4;
    const z = snub ? 4.72 : 4.12;
    this.group.position.set(0, 1.02, z);
    this.group.add(part((b) => motor(b, stage), 40));
    this.caps = { agua: part((b) => cap(b, 0x2f7fd0), 40), oleo: part((b) => cap(b, 0xe8b21c), 40) };
    this.caps.agua.position.set(...TANK);
    this.caps.oleo.position.set(OIL[0], OIL[1], OIL[2]);
    this.group.add(this.caps.agua, this.caps.oleo);
    // reservatório leitoso, com a água dentro
    const tg = new THREE.BoxGeometry(0.24, 0.22, 0.18);
    const wg = new THREE.BoxGeometry(0.225, 0.2, 0.165);
    wg.translate(0, 0.1, 0);
    const tm = new THREE.MeshStandardMaterial({ color: 0xf2f5ee, transparent: true, opacity: 0.38, roughness: 0.35, depthWrite: false });
    const wm = new THREE.MeshStandardMaterial({ color: 0x1f8fe0, roughness: 0.15 });
    const shell = new THREE.Mesh(tg, tm);
    shell.position.set(TANK[0], TANK[1] - 0.17, TANK[2]);
    shell.renderOrder = 2;
    this.water = new THREE.Mesh(wg, wm);
    this.water.position.set(TANK[0], TANK[1] - 0.27, TANK[2]);
    this.group.add(this.water, shell);
    this.junk.push(tg, wg, tm, wm);
    truck.body.add(this.group);
    const put = (n: Spot3, p: P3) => (this.at[n] = new THREE.Vector3(...p).add(this.group.position));
    put('agua', TANK);
    put('oleo', OIL);
    put('motor', [0.3, 0.32, -0.28]);
    put('radiador', [0.42, 0.12, 0.92]);
    put('alternador', [0.36, 0.86, 0.46]);

    this.max = snub ? 1.12 : 1;
    this.pivot = new THREE.Vector3(0, snub ? 0.95 : 1.28, snub ? 5.72 : 5.72);
    if (snub) this.nose();
    else this.tilt();
  }
  /** a cabine toda tomba; um piso escuro fecha o fundo dela */
  private tilt(): void {
    const { cab } = this.truck;
    const f = part((b) => {
      b.use(S.paintMatte, 0x15171a).box(2.2, 0.07, 2.3, 0, 1.36, 4.62, 0.02);
      for (const x of [-0.45, 0.45]) b.use(S.iron, 0x25282b).box(0.12, 0.12, 2.2, x, 1.29, 4.6, 0.02);
      for (let i = 0; i < 5; i++) b.box(1.9, 0.05, 0.06, 0, 1.31, 3.7 + i * 0.44, 0.01);
    }, 40);
    cab.add(f);
    this.back.push(() => f.removeFromParent());
    this.move = (q) => {
      cab.quaternion.copy(q);
      cab.position.copy(this.pivot).applyQuaternion(q).multiplyScalar(-1).add(this.pivot);
    };
    this.back.push(() => {
      cab.quaternion.identity();
      cab.position.set(0, 0, 0);
    });
  }
  private move: (q: THREE.Quaternion) => void = () => {};
  /** separa o capô do resto da cabine: os triângulos à frente da parede corta-fogo */
  private nose(): void {
    const cab = this.truck.kit().cab;
    const still = new THREE.Group();
    const dark = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.9, side: THREE.BackSide });
    this.junk.push(dark);
    const walk = (o: THREE.Object3D) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && (m.geometry.index || m.geometry.attributes.position) && !(m.material as THREE.ShaderMaterial).isShaderMaterial) {
        const p = m.geometry.attributes.position;
        const ix = m.geometry.index;
        const n = ix?.count ?? p.count;
        const A: number[] = [];
        const B: number[] = [];
        for (let i = 0; i < n; i += 3) {
          const t = [0, 1, 2].map((k) => (ix ? ix.getX(i + k) : i + k));
          const zc = (p.getZ(t[0]) + p.getZ(t[1]) + p.getZ(t[2])) / 3;
          (zc > 4.17 ? A : B).push(...t);
        }
        for (const [L, to] of [[A, this.lid], [B, still]] as const) {
          if (!L.length) continue;
          const g = new THREE.BufferGeometry();
          for (const [k, a] of Object.entries(m.geometry.attributes)) g.setAttribute(k, a);
          g.setIndex(L);
          this.junk.push({ dispose: () => g.dispose() });
          const c = new THREE.Mesh(g, m.material);
          c.castShadow = c.receiveShadow = true;
          to.add(c);
          if (to === this.lid) to.add(new THREE.Mesh(g, dark));
        }
      }
      const lod = o as THREE.LOD;
      if (lod.isLOD) walk(lod.levels[0].object);
      else for (const c of o.children) walk(c);
    };
    walk(cab);
    const was = cab.visible;
    cab.visible = false;
    const box = this.truck.cab;
    box.add(still, this.lid);
    this.move = (q) => {
      // a garagem religa a cabine inteira quando troca de peça
      cab.visible = false;
      this.lid.quaternion.copy(q);
      this.lid.position.copy(this.pivot).applyQuaternion(q).multiplyScalar(-1).add(this.pivot);
    };
    this.back.push(() => {
      cab.visible = was;
      still.removeFromParent();
      this.lid.removeFromParent();
    });
  }
  /** nível da água à vista, 0..1 */
  level(agua: number): void {
    this.water.scale.y = Math.max(0.02, agua * 0.92);
  }
  /** tira a tampa de um bocal (null = tampa os dois) */
  uncap(n: Neck | null): void {
    this.off = n;
  }
  /** um quadro. Verdadeiro enquanto a tampa ou a cabine se mexe (a sombra tem de refazer) */
  tick(dt: number): boolean {
    const was = this.k;
    this.k += Math.sign(this.want - this.k) * Math.min(Math.abs(this.want - this.k), dt / 1.3);
    const e = this.k * this.k * (3 - 2 * this.k);
    this.move(_q.setFromAxisAngle(_x, e * this.max));
    for (const n of ['agua', 'oleo'] as const) {
      const c = this.caps[n];
      const base = n === 'agua' ? TANK : OIL;
      const o = (c.userData.o ??= 0) as number;
      c.userData.o = o + ((this.off === n ? 1 : 0) - o) * Math.min(1, dt * 6);
      c.position.set(base[0] - 0.13 * c.userData.o, base[1] + Math.sin(Math.min(1, c.userData.o) * Math.PI) * 0.09 - 0.05 * c.userData.o, base[2] - 0.1 * c.userData.o);
      c.rotation.y = c.userData.o * 7;
    }
    return was !== this.k;
  }
  get shut(): boolean {
    return this.k === 0;
  }
  dispose(): void {
    for (const f of this.back) f();
    this.group.removeFromParent();
    for (const j of this.junk) j.dispose();
  }
}
const _q = new THREE.Quaternion();
const _x = new THREE.Vector3(1, 0, 0);

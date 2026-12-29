/* ============================================================
 *  RESGATE — PEÇAS: cabo de aço (sempre preso nas duas pontas, barriga quando frouxo, reto quando tenso), corrente de
 *  elos, gancho, guincho pesado com lança que gira e sapatas que descem, viatura, vassoura, caixa, caco.
 * ============================================================ */
import * as THREE from 'three';
import { S, solidMat } from '../../3d/model/mats';
import { geom, type Mb } from '../../3d/model/mb';
import { buildRoadCar } from '../../3d/road/cars';
import { buildKit, type Kit, STOCK } from '../../3d/vehicle/kit';
import type { ChassisId } from '../../3d/vehicle/kit/spec';

const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _d = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _r = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _s = new THREE.Vector3();
export type Chao = (x: number, z: number) => number;

/** ponto k do cabo: parábola com barriga `folga`, apoiada no chão */
export function noCabo(a: THREE.Vector3, b: THREE.Vector3, folga: number, k: number, chao: number, out: THREE.Vector3): THREE.Vector3 {
  out.lerpVectors(a, b, k);
  out.y = Math.max(out.y - folga * 4 * k * (1 - k), Math.min(chao + 0.02, out.y));
  return out;
}
const N = 30;
const RAD = 6;
export class Cabo {
  readonly mesh: THREE.Mesh;
  private P: THREE.BufferAttribute;
  private Nn: THREE.BufferAttribute;
  constructor(cena: THREE.Object3D, private raio = 0.013) {
    const g = new THREE.BufferGeometry();
    this.P = new THREE.BufferAttribute(new Float32Array((N + 1) * RAD * 3), 3);
    this.Nn = new THREE.BufferAttribute(new Float32Array((N + 1) * RAD * 3), 3);
    g.setAttribute('position', this.P).setAttribute('normal', this.Nn);
    const I: number[] = [];
    for (let i = 0; i < N; i++) for (let k = 0; k < RAD; k++) { const p = i * RAD + k; const q = i * RAD + ((k + 1) % RAD); I.push(p, p + RAD, q, q, p + RAD, q + RAD); }
    g.setIndex(I);
    this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x2e3134, roughness: 0.5, metalness: 0.5, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    cena.add(this.mesh);
  }
  poe(a: THREE.Vector3, b: THREE.Vector3, folga: number, chao: Chao, cam: THREE.Vector3): void {
    // chão nas pontas e no meio: o resto é reto entre eles
    const h = [chao(a.x, a.z), chao((a.x + b.x) / 2, (a.z + b.z) / 2), chao(b.x, b.z)];
    const at = (k: number, o: THREE.Vector3) => noCabo(a, b, folga, k, k < 0.5 ? h[0] + (h[1] - h[0]) * k * 2 : h[1] + (h[2] - h[1]) * (k * 2 - 1), o);
    for (let i = 0; i <= N; i++) {
      const k = i / N;
      at(k, _a);
      at(Math.min(1, k + 0.01), _b).sub(at(Math.max(0, k - 0.01), _c)).normalize();
      _c.crossVectors(_b, Math.abs(_b.y) > 0.95 ? _s.set(1, 0, 0) : UP).normalize();
      _d.crossVectors(_c, _b);
      // de longe o cabo não some: nunca mais fino que um ponto da tela
      const r = Math.max(this.raio, _a.distanceTo(cam) * 0.00062);
      for (let j = 0; j < RAD; j++) {
        const t = (j / RAD) * Math.PI * 2;
        const [x, y] = [Math.cos(t), Math.sin(t)];
        const n = i * RAD + j;
        this.Nn.setXYZ(n, _c.x * x + _d.x * y, _c.y * x + _d.y * y, _c.z * x + _d.z * y);
        this.P.setXYZ(n, _a.x + this.Nn.getX(n) * r, _a.y + this.Nn.getY(n) * r, _a.z + this.Nn.getZ(n) * r);
      }
    }
    this.P.needsUpdate = this.Nn.needsUpdate = true;
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

/** correntes: todas as da cena numa chamada de desenho */
export class Correntes {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  constructor(cena: THREE.Object3D, private max = 130) {
    const g = new THREE.TorusGeometry(0.034, 0.011, 6, 10);
    g.scale(1, 1.65, 1);
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0x5a5550, roughness: 0.55, metalness: 0.6 }), max);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    cena.add(this.mesh);
  }
  begin(): void {
    this.n = 0;
  }
  poe(a: THREE.Vector3, b: THREE.Vector3, folga: number, chao: number, k = 1): void {
    const L = Math.hypot(a.distanceTo(b), folga * 1.6);
    const n = Math.max(2, Math.round(L / (0.082 * k)));
    for (let i = 0; i < n && this.n < this.max; i++) {
      noCabo(a, b, folga, (i + 0.5) / n, chao, _a);
      noCabo(a, b, folga, Math.min(1, (i + 1) / n), chao, _b).sub(noCabo(a, b, folga, i / n, chao, _c)).normalize();
      _q.setFromUnitVectors(UP, _b).multiply(_r.setFromAxisAngle(UP, i % 2 ? Math.PI / 2 : 0));
      this.mesh.setMatrixAt(this.n++, _m.compose(_a, _q, _s.setScalar(k)));
    }
  }
  end(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
/** gancho: origem onde o cabo entra, boca para −y */
export const gancho = (b: Mb): void => {
  b.use(S.paintMatte, 0xb98a1e).cyl(0.05, 0.16, 'y', 0, -0.08, 0, 14, 0.02);
  b.use(S.iron, 0x3a3d41).tube([[0, -0.15, 0], [0, -0.22, 0], [0.05, -0.3, 0], [0, -0.38, 0], [-0.08, -0.34, 0], [-0.08, -0.28, 0]], 0.02, 8, 4);
};
/** peça comprida (origem no meio, comprimento 1 em y) entre dois pontos do mesmo pai */
export function estica(o: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3): void {
  o.position.addVectors(a, b).multiplyScalar(0.5);
  o.scale.y = a.distanceTo(b);
  o.quaternion.setFromUnitVectors(UP, _b.subVectors(b, a).normalize());
}
export const malha = (f: (b: Mb) => void, lod?: 0 | 1 | 2): THREE.Mesh => {
  const m = new THREE.Mesh(geom(f, lod), solidMat());
  m.castShadow = m.receiveShadow = true;
  return m;
};
/** tira os triângulos que `fora` acusa (peça parada do modelo que aqui se mexe) */
function poda(o: THREE.Object3D, fora: (x: number, y: number, z: number) => boolean): void {
  o.traverse((q) => {
    const m = q as THREE.Mesh;
    if (!m.isMesh || !m.geometry.index) return;
    const P = m.geometry.attributes.position;
    const I = m.geometry.index.array;
    const J: number[] = [];
    const v = (i: number, k: 0 | 1 | 2) => (P.getComponent(I[i], k) + P.getComponent(I[i + 1], k) + P.getComponent(I[i + 2], k)) / 3;
    for (let i = 0; i < I.length; i += 3) if (!fora(v(i, 0), v(i, 1), v(i, 2))) J.push(I[i], I[i + 1], I[i + 2]);
    m.geometry.setIndex(J);
  });
}

const LAN = 3.7;
export class GuinchoPesado {
  readonly kit: Kit;
  readonly root: THREE.Group;
  private lanca: THREE.Object3D;
  private cama: THREE.Object3D;
  private pernas: { g: THREE.Group; pe: THREE.Mesh; s: number }[] = [];
  private pist: THREE.Mesh[] = [];
  /** ponta do garfo, no referencial do guincho */
  readonly garfo: number;
  constructor(chassis: ChassisId, cor: number, detalhe: number) {
    const k = (this.kit = buildKit({ chassis, parts: { ...STOCK, carroceria: { id: 'guincho', finish: 'preto' } } }, { body: cor, trim: detalhe }));
    this.root = k.root;
    this.cama = k.root.getObjectByName('carroceria')!;
    this.lanca = this.cama.children.find((c) => c.name === 'tampa')!;
    this.lanca.rotation.order = 'YXZ';
    const caixa = this.cama.children.find((c) => c.name === 'caixa')!;
    const L = k.def.sockets.carroceria?.len ?? 5.18;
    poda(this.lanca, (_x, y, z) => (z < -LAN - 0.15 && y < 0.06) || y < -0.32);
    poda(caixa, (x, y, z) => Math.abs(z + L - 0.14) < 0.17 && Math.abs(x) > 0.97 && y < -0.3 && y > -0.85);
    this.garfo = this.cama.position.z - (L + 1.28) * this.cama.scale.z;
    // sapatas: braço que sai de lado e macaco que desce até o chão
    const y0 = this.cama.position.y - 0.42;
    for (const z of [this.cama.position.z - 0.42, this.cama.position.z - L + 0.95]) {
      const fixo = malha((b) => b.use(S.iron, 0x2b2e31).box(2.36, 0.2, 0.22, 0, 0, 0, 0.02));
      fixo.position.set(0, y0, z);
      k.chassis.add(fixo);
      for (const s of [1, -1]) {
        const g = new THREE.Group();
        g.add(malha((b) => {
          b.use(S.paint, cor).box(0.95, 0.15, 0.17, s * 0.68, 0, 0, 0.015).box(0.2, 0.62, 0.2, s * 1.2, 0.02, 0, 0.02);
          b.decal('reflect', 0.5, 0.06, s * 1.302, 0.06, 0, (s * Math.PI) / 2);
        }));
        const pe = malha((b) => b.use(S.chrome, 0xc9ced2).cyl(0.052, 0.8, 'y', 0, 0.4, 0, 16, 0.006).use(S.iron, 0x2b2e31).box(0.36, 0.05, 0.36, 0, 0.025, 0, 0.012));
        pe.position.x = s * 1.2;
        g.add(pe);
        g.position.set(0, y0, z);
        k.chassis.add(g);
        this.pernas.push({ g, pe, s });
      }
    }
    for (const s of [1, -1]) {
      const p = malha((b) => b.use(S.chrome, 0xd3d7da).cyl(0.045, 1, 'y', 0, 0, 0, 14, 0));
      p.userData.s = s;
      this.cama.add(p);
      this.pist.push(p);
    }
    this.poe(0, 0, 0);
  }
  /** lança (rad), giro da lança para o lado do cabo (rad) e sapatas (0 recolhida … 1 no chão) */
  poe(alto: number, giro: number, sap: number): void {
    const l = this.lanca;
    l.rotation.set(alto, giro, 0);
    l.updateMatrix();
    for (const p of this.pist) {
      const s = p.userData.s as number;
      estica(p, _a.set(s * 0.28, 0.42, -2.2), _c.set(s * 0.2, -0.15, -1.6).applyMatrix4(l.matrix));
    }
    const fora = Math.min(1, sap * 1.9);
    const desce = Math.max(0, sap * 1.9 - 0.9);
    for (const q of this.pernas) {
      q.g.position.x = q.s * 0.52 * fora;
      q.pe.position.y = -0.36 + (0.36 - q.g.position.y) * Math.min(1, desce);
    }
  }
  /** roldana da ponta, no mundo: s = 1 esquerda, −1 direita */
  ponta(s: number, out: THREE.Vector3): THREE.Vector3 {
    this.lanca.updateWorldMatrix(true, false);
    return out.set(s * 0.17, 0.02, -LAN - 0.21).applyMatrix4(this.lanca.matrixWorld);
  }
  /** rodas: metros rodados e curva do caminho */
  roda(d: number, c: number): void {
    const { kit } = this;
    for (const w of kit.wheels) w.o.rotation.set(d / kit.def.r, w.steer ? Math.max(-0.6, Math.min(0.6, Math.atan(c * kit.def.front))) : 0, 0, 'YXZ');
  }
}

/** viatura da polícia de estrada, pintura nossa (azul escuro, faixa ocre, sem brasão) */
export function viatura(): { root: THREE.Object3D; wheels: THREE.Object3D[]; r: number; gir: THREE.Mesh[] } {
  const c = buildRoadCar('wagon', 0x1b2a3f, 61);
  c.root.add(malha((b) => {
    b.both(() => {
      b.use(S.paint, 0xb98f2e).box(0.012, 0.1, 3.0, 0.905, 0.86, 0, 0.003);
      b.use(S.paint, 0xd4d1c8).box(0.012, 0.03, 3.0, 0.905, 0.77, 0, 0.003);
    });
    b.use(S.plastic, 0x1d2024).box(1.18, 0.06, 0.32, 0, 1.68, -0.2, 0.02).box(0.2, 0.12, 0.26, 0, 1.74, -0.2, 0.03);
  }));
  const gir = [0, 1].map((k) => {
    const m = malha((b) => {
      b.light(k ? 0x3f6fd8 : 0xd8413a, 2.6).box(0.44, 0.12, 0.26, k ? 0.33 : -0.33, 1.76, -0.2, 0.04);
      b.use([0.3, 0, 0, 0], k ? 0x552a28 : 0x27365c).box(0.44, 0.12, 0.26, k ? -0.33 : 0.33, 1.76, -0.2, 0.04);
    });
    c.root.add(m);
    return m;
  });
  return { root: c.root, wheels: c.wheels, r: c.r, gir };
}
/** vassoura: cerdas em y 0, cabo para cima */
export const vassoura = (b: Mb): void => {
  b.use(S.wood, 0x9a7a4c).cyl(0.014, 1.5, 'y', 0, 0.85, 0, 8, 0.004).box(0.5, 0.05, 0.07, 0, 0.12, 0, 0.012);
  b.use([0.95, 0, 0, 0], 0x5a3f28).box(0.48, 0.1, 0.055, 0, 0.05, 0, 0.012);
};
/** caixa de papelão com fita e etiqueta; origem no pé */
export const caixa = (b: Mb): void => {
  b.use([0.92, 0, 0.02, 0.06], 0xa57c4f).box(0.52, 0.4, 0.62, 0, 0.2, 0, 0.014);
  b.use([0.4, 0, 0, 0], 0xcbb27c).box(0.07, 0.402, 0.624, 0, 0.2, 0, 0.002);
  b.use([0.7, 0, 0, 0], 0xdcd8cc).box(0.524, 0.13, 0.18, 0, 0.24, 0.14, 0.001);
};
/** cone de estrada com base e duas faixas */
export const cone = (b: Mb): void => {
  b.use(S.rubber, 0x1c1d1f).box(0.42, 0.045, 0.42, 0, 0.022, 0, 0.012);
  b.use(S.plastic, 0xc4532a).lathe([[0.155, 0.04], [0.15, 0.06], [0.115, 0.24]], 'y', 0, 0, 0, b.lo ? 12 : 20).lathe([[0.095, 0.35], [0.07, 0.48]], 'y', 0, 0, 0, b.lo ? 12 : 20).lathe([[0.052, 0.57], [0.032, 0.7], [0.02, 0.71], [0.001, 0.71]], 'y', 0, 0, 0, b.lo ? 12 : 20);
  b.use([0.4, 0, 0, 0], 0xe2dfd6).lathe([[0.116, 0.24], [0.096, 0.35]], 'y', 0, 0, 0, b.lo ? 12 : 20).lathe([[0.071, 0.48], [0.053, 0.57]], 'y', 0, 0, 0, b.lo ? 12 : 20);
};
export function lote(cena: THREE.Object3D, f: (b: Mb) => void, n: number, cor = false): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geom(f), solidMat(), n);
  if (cor) for (let i = 0; i < n; i++) m.setColorAt(i, new THREE.Color(1, 1, 1));
  m.frustumCulled = false;
  m.castShadow = m.receiveShadow = true;
  cena.add(m);
  return m;
}

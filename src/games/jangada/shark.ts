/* ============================================================
 *  JANGADA BLOOP — o Mordelão (tubarão): corpo do módulo de bichos (`src/3d/creature`, pele contínua,
 *  guelras, boca com duas fileiras de dentes) nadando pelo esqueleto do meio para a cauda — e a REDE de
 *  corda com nós que veste o corpo (mesmos ossos: ondula junto).
 *  Frente = +z, cima = +y.
 * ============================================================ */
import * as THREE from 'three';
import { shark, sharkGirth } from '../../3d/creature';
import type { Tier } from '../../core/quality';
import { paint } from './models';

const Z0 = 1.6; // focinho
const Z1 = -1.55; // começo da cauda
const LEN = Z0 - Z1;
const NB = 8;
const SEG = LEN / (NB - 1);
/** ponto por fora da pele em (t, ângulo): 0 = lado +x, π/2 = lombo */
function skin(t: number, a: number, out = 0): [number, number, number] {
  const r = sharkGirth(Math.min(1, Math.max(0, t)));
  return [Math.cos(a) * (r * 0.93 + out), 0.01 + Math.sin(a) * (r + 0.02 + out), Z0 - t * LEN];
}

/* ---- juntador com pesos de esqueleto ---- */
class Build {
  pos: number[] = [];
  nor: number[] = [];
  col: number[] = [];
  si: number[] = [];
  sw: number[] = [];
  /** `rigid` = z de onde a peça está presa (não entorta); sem ele cada vértice segue a sua altura do corpo */
  add(g: THREE.BufferGeometry, rigid?: number): void {
    const n = g.index ? g.toNonIndexed() : g;
    const p = n.getAttribute('position');
    const nn = n.getAttribute('normal');
    const c = n.getAttribute('color');
    for (let i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      this.nor.push(nn.getX(i), nn.getY(i), nn.getZ(i));
      this.col.push(c.getX(i), c.getY(i), c.getZ(i));
      const f = Math.min(NB - 1.0001, Math.max(0, (Z0 - (rigid ?? p.getZ(i))) / SEG));
      const i0 = Math.floor(f);
      this.si.push(i0, i0 + 1, 0, 0);
      this.sw.push(1 - (f - i0), f - i0, 0, 0);
    }
    if (n !== g) n.dispose();
    g.dispose();
  }
  geo(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    g.computeBoundingSphere();
    return g;
  }
}
/* ---- rede: malha em losango de corda, com nó em cada cruzamento, vestindo o corpo ---- */
function rope(b: Build, p0: number[], p1: number[], r: number, col: THREE.Color): void {
  const A = new THREE.Vector3(p0[0], p0[1], p0[2]);
  const B = new THREE.Vector3(p1[0], p1[1], p1[2]);
  const d = new THREE.Vector3().subVectors(B, A);
  if (d.lengthSq() < 1e-8) return;
  const u = new THREE.Vector3(0, 1, 0).cross(d);
  if (u.lengthSq() < 1e-6) u.set(1, 0, 0);
  u.normalize();
  const v = new THREE.Vector3().crossVectors(d, u).normalize();
  const ring: THREE.Vector3[] = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    ring.push(new THREE.Vector3().addScaledVector(u, Math.cos(a)).addScaledVector(v, Math.sin(a)));
  }
  const f = Math.min(NB - 1.0001, Math.max(0, (Z0 - (A.z + B.z) * 0.5) / SEG));
  const i0 = Math.floor(f);
  const push = (P: THREE.Vector3, n: THREE.Vector3) => {
    b.pos.push(P.x + n.x * r, P.y + n.y * r, P.z + n.z * r);
    b.nor.push(n.x, n.y, n.z);
    b.col.push(col.r, col.g, col.b);
    b.si.push(i0, i0 + 1, 0, 0);
    b.sw.push(1 - (f - i0), f - i0, 0, 0);
  };
  for (let i = 0; i < 3; i++) {
    const n0 = ring[i];
    const n1 = ring[(i + 1) % 3];
    push(A, n0);
    push(A, n1);
    push(B, n0);
    push(A, n1);
    push(B, n1);
    push(B, n0);
  }
}
function netGeo(): THREE.BufferGeometry {
  const b = new Build();
  const N = 9;
  const rows = 12;
  const t0 = 0.1;
  const t1 = 0.93;
  const OUT = 0.028;
  const tan = new THREE.Color('#dcc48e');
  const tan2 = new THREE.Color('#c4a66a');
  const knot = new THREE.Color('#9c7c44');
  const node = (i: number, k: number): [number, number] => [t0 + ((t1 - t0) * i) / rows, ((k + (i % 2) * 0.5) / N) * Math.PI * 2];
  const at = (t: number, a: number) => skin(t, a, OUT + 0.012 * Math.max(0, -Math.sin(a)));
  const line = (ta: number, aa: number, tb: number, ab: number, col: THREE.Color, r = 0.011) => {
    // a corda acompanha a curva da pele (3 pedaços por lado do losango)
    let p = at(ta, aa);
    for (let s = 1; s <= 3; s++) {
      const q = at(ta + ((tb - ta) * s) / 3, aa + ((ab - aa) * s) / 3);
      rope(b, p, q, r, col);
      p = q;
    }
  };
  for (let i = 0; i <= rows; i++)
    for (let k = 0; k < N; k++) {
      const [t, a] = node(i, k);
      const p = at(t, a);
      b.add(paint(new THREE.OctahedronGeometry(0.026, 0), '#9c7c44').translate(p[0], p[1], p[2]));
      if (i === rows) continue;
      const step = (Math.PI * 2) / N;
      const [tn] = node(i + 1, 0);
      const off = i % 2 ? 0.5 : -0.5;
      line(t, a, tn, a + off * step, (i + k) % 2 ? tan : tan2);
      line(t, a, tn, a + (off + (i % 2 ? -1 : 1)) * step, (i + k) % 2 ? tan2 : tan);
    }
  // cordão de fechar nas duas bocas da rede (mais grosso)
  for (const i of [0, rows])
    for (let k = 0; k < N; k++) {
      const [t, a] = node(i, k);
      line(t, a, t, a + (Math.PI * 2) / N, knot, 0.016);
    }
  return b.geo();
}

export interface SharkModel {
  root: THREE.Group;
  jaw: THREE.Object3D;
  /** rede de corda (aparece quando o lança-rede acerta) */
  net: THREE.Object3D;
  /** nado: fase (rad) e força (0 parado … 1 nadando, >1 fugindo) */
  swim(phase: number, amp: number): void;
  /** clarão da pancada (0..1) */
  hurt(k: number): void;
}

let NET: THREE.BufferGeometry | null = null;
let NET_MAT: THREE.MeshLambertMaterial | null = null;

export function sharkModel(tier: Tier, tiger = false): SharkModel {
  const c = shark(tier, tiger).tint(1.35);
  const bones = c.chain();
  const root = new THREE.Group();
  const inner = new THREE.Group();
  inner.add(c.root);
  root.add(inner);
  // a rede só é montada quando for usada pela primeira vez
  const net = new THREE.Group();
  net.visible = false;
  inner.add(net);
  let netMesh: THREE.SkinnedMesh | null = null;
  const ensureNet = () => {
    if (netMesh) return;
    NET ??= netGeo();
    NET_MAT ??= new THREE.MeshLambertMaterial({ vertexColors: true });
    netMesh = new THREE.SkinnedMesh(NET, NET_MAT);
    netMesh.bind(new THREE.Skeleton(bones, c.rig.skeleton.boneInverses.slice(0, NB)), new THREE.Matrix4());
    netMesh.frustumCulled = false;
    net.add(netMesh);
  };
  const pf = [c.rig.b('pfL'), c.rig.b('pfR')];
  return {
    root,
    jaw: c.rig.b('jaw'),
    net,
    swim(phase, amp) {
      if (net.visible) ensureNet();
      for (let i = 2; i < NB; i++) {
        const k = (i - 1) / (NB - 2);
        bones[i].rotation.y = amp * (0.035 + 0.2 * Math.pow(k, 1.4)) * Math.sin(phase - i * 0.78);
      }
      // peitorais planam e corrigem o rumo
      pf.forEach((b, i) => (b.rotation.z = (i ? -1 : 1) * (0.05 * Math.sin(phase * 0.37) + 0.06)));
      // a cabeça balança ao contrário do rabo (o corpo todo serpenteia)
      inner.rotation.y = -amp * 0.07 * Math.sin(phase - 0.9);
      inner.position.x = amp * 0.05 * Math.sin(phase - 2.2);
    },
    hurt(k) {
      c.skin.hurt.value = k;
    },
  };
}

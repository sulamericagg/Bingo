/* ============================================================
 *  LATARIA QUE AMASSA — empurra os vértices perto da pancada para dentro, com dobras irregulares, e guarda a forma
 *  original para desamassar na oficina. Só mexe na hora da batida: por quadro não custa nada.
 *    const d = new Dents(caminhao, (o) => o === interior);  d.hit(ponto, direcao, 0.6);  d.reset();
 * ============================================================ */
import * as THREE from 'three';
import { lump } from '../model/mb';

const _p = new THREE.Vector3();
const _d = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _s = new THREE.Vector3();
/** o quanto um ponto pode sair do lugar (m) */
const MAX = 0.5;
const MAX_T = 0.85;
interface Skin {
  m: THREE.Mesh;
  /** posições e normais de fábrica (só depois da primeira pancada) */
  p: Float32Array | null;
  n: Float32Array | null;
  /** vidro: nunca entorta. Quebra (some o pedaço) ou fica como está; aqui a lista de triângulos de fábrica */
  vidro: boolean;
  ix: ArrayLike<number> | null;
  /** desgaste de fábrica: onde amassa a tinta sai */
  tinta: ArrayLike<number> | null;
  /** chapa lisa que ganhou pontos onde bateu: a de fábrica, para a oficina */
  liso: { a: Record<string, THREE.BufferAttribute>; ix: THREE.BufferAttribute | null } | null;
}
/** até quantos triângulos novos por peça */
const NOVOS = 5200;
const entrelaca = (a: unknown): boolean => !!(a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute;
/** os números de um atributo, um atrás do outro */
function solta(a: THREE.BufferAttribute): number[] {
  if (!entrelaca(a)) return Array.from(a.array);
  const v: number[] = [];
  for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) v.push(a.getComponent(i, k));
  return v;
}
export class Dents {
  private list: Skin[] = [];
  /** `estilhaca`: o vidro perto da pancada quebra e some (carros do trânsito) */
  constructor(private root: THREE.Object3D, private skip: (o: THREE.Object3D) => boolean = () => false, private estilhaca = false) {
    this.junta();
  }
  /** peça trocada na oficina entra na conta; a que saiu, sai */
  private junta(): void {
    const tem = new Map(this.list.map((q) => [q.m, q]));
    this.list = [];
    const poe = (m: THREE.Mesh) => {
      const ja = tem.get(m);
      if (ja) this.list.push(ja);
      else this.list.push({ m, p: null, n: null, ix: null, tinta: null, liso: null, vidro: m.renderOrder === 1 && (m.material as THREE.Material).transparent === true });
    };
    const walk = (o: THREE.Object3D) => {
      // gente não é lataria: braço e mão do motorista ficam inteiros
      if (this.skip(o) || (o as THREE.SkinnedMesh).isSkinnedMesh || o.userData.intacta) return;
      const m = o as THREE.Mesh;
      if (m.isMesh && !(m as unknown as THREE.InstancedMesh).isInstancedMesh && m.geometry.attributes.normal) poe(m);
      o.children.forEach(walk);
    };
    walk(this.root);
  }
  /** por onde a pancada entra: leva `at` (mundo) até a chapa mais de fora no sentido contrário de `dir` */
  fora(at: THREE.Vector3, dir: THREE.Vector3, raio = 0.55): THREE.Vector3 {
    const q = new THREE.Vector3();
    let m = -1e9;
    this.root.updateWorldMatrix(true, true);
    for (const s of this.list) {
      if (s.vidro) continue;
      const P = s.m.geometry.attributes.position;
      for (let i = 0; i < P.count; i++) {
        q.fromBufferAttribute(P, i).applyMatrix4(s.m.matrixWorld).sub(at);
        const t = -q.dot(dir);
        if (t > m && t < 2.5 && q.lengthSq() - t * t < raio * raio) m = t;
      }
    }
    if (m > -4) at.addScaledVector(dir, -m);
    return at;
  }
  /** pedaços de vidro que sumiram na última pancada */
  quebrou = 0;
  private quebra(s: Skin, r: number): number {
    const g = s.m.geometry, ix = g.index, p = g.attributes.position as THREE.BufferAttribute;
    if (!ix) return 0;
    let n = 0;
    for (let i = 0; i < ix.count; i += 3) {
      const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2);
      if (a === b) continue;
      const x = (p.getX(a) + p.getX(b) + p.getX(c)) / 3 - _p.x, y = (p.getY(a) + p.getY(b) + p.getY(c)) / 3 - _p.y, z = (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3 - _p.z;
      if (x * x + y * y + z * z > r * r) continue;
      s.ix ??= (ix.array as Uint16Array).slice();
      ix.setX(i + 1, a);
      ix.setX(i + 2, a);
      n++;
    }
    if (n) ix.needsUpdate = true;
    return n;
  }
  /**
   *  Lateral de ônibus e baú é uma chapa só, com pontos nas pontas: não tinha o que entortar. Reparte os triângulos em volta
   *  da pancada. Quem decide é a aresta (comprida e perto), igual para os dois vizinhos: não abre fresta.
   */
  private refina(s: Skin, r: number): void {
    const g = s.m.geometry;
    if (g.groups.length > 1) return;
    const nomes = Object.keys(g.attributes).filter((k) => !(g.attributes[k] as unknown as THREE.InstancedBufferAttribute).isInstancedBufferAttribute);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const lim = (r / 6) ** 2;
    const dados = nomes.map((k) => { const a = g.attributes[k] as THREE.BufferAttribute; return { k, a, n: a.itemSize, v: solta(a) }; });
    if (s.p) dados.push({ k: '#p', a: pos, n: 3, v: Array.from(s.p) }, { k: '#n', a: pos, n: 3, v: Array.from(s.n!) });
    const P = dados[nomes.indexOf('position')].v;
    let T: number[] = g.index ? Array.from(g.index.array) : Array.from({ length: pos.count }, (_, i) => i);
    const T0 = T.length;
    let nv = pos.count;
    for (let volta = 0; volta < 7 && T.length - T0 < NOVOS * 3; volta++) {
      const meio = new Map<number, number>();
      const corta = (a: number, b: number): number => {
        const [i, j] = a < b ? [a, b] : [b, a];
        const c = i * 1048576 + j;
        const ja = meio.get(c);
        if (ja !== undefined) return ja;
        const [ax, ay, az] = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
        const [ex, ey, ez] = [P[j * 3] - ax, P[j * 3 + 1] - ay, P[j * 3 + 2] - az];
        const l = ex * ex + ey * ey + ez * ez;
        let q = -1;
        if (l > lim) {
          const t = Math.max(0, Math.min(1, ((_p.x - ax) * ex + (_p.y - ay) * ey + (_p.z - az) * ez) / l));
          if ((ax + ex * t - _p.x) ** 2 + (ay + ey * t - _p.y) ** 2 + (az + ez * t - _p.z) ** 2 < r * r) {
            q = nv++;
            for (const d of dados) for (let e = 0; e < d.n; e++) d.v.push((d.v[i * d.n + e] + d.v[j * d.n + e]) / 2);
          }
        }
        meio.set(c, q);
        return q;
      };
      const N: number[] = [];
      let mudou = false;
      for (let i = 0; i < T.length; i += 3) {
        const [a, b, c] = [T[i], T[i + 1], T[i + 2]];
        if (a === b || b === c || a === c) { N.push(a, b, c); continue; }
        const [ab, bc, ca] = [corta(a, b), corta(b, c), corta(c, a)];
        const n = +(ab >= 0) + +(bc >= 0) + +(ca >= 0);
        if (!n) { N.push(a, b, c); continue; }
        mudou = true;
        if (n === 3) N.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
        else if (n === 1) {
          if (ab >= 0) N.push(a, ab, c, ab, b, c);
          else if (bc >= 0) N.push(b, bc, a, bc, c, a);
          else N.push(c, ca, b, ca, a, b);
        } else if (ab < 0) N.push(c, ca, bc, ca, a, bc, a, b, bc);
        else if (bc < 0) N.push(a, ab, ca, ab, b, ca, b, c, ca);
        else N.push(b, bc, ab, bc, c, ab, c, a, ab);
      }
      T = N;
      if (!mudou) break;
    }
    if (nv === pos.count) return;
    if (!s.liso && s.p) {
      // já estava amassada: o que se guarda para a oficina é a chapa de fábrica
      (pos.array as Float32Array).set(s.p);
      const nor = g.attributes.normal as THREE.BufferAttribute;
      for (let i = 0; i < nor.count; i++) nor.setXYZ(i, s.n![i * 3], s.n![i * 3 + 1], s.n![i * 3 + 2]);
      if (s.tinta) ((g.attributes.aM as THREE.BufferAttribute).array as Uint8Array).set(s.tinta);
    }
    s.liso ??= { a: Object.fromEntries(nomes.map((k) => [k, g.attributes[k] as THREE.BufferAttribute])), ix: g.index };
    g.dispose();
    for (const d of dados) {
      if (d.k === '#p') s.p = new Float32Array(d.v);
      else if (d.k === '#n') s.n = new Float32Array(d.v);
      else g.setAttribute(d.k, entrelaca(d.a) ? new THREE.BufferAttribute(new Float32Array(d.v), d.n) : new THREE.BufferAttribute(new (d.a.array.constructor as Float32ArrayConstructor)(d.v), d.n, d.a.normalized));
    }
    g.setIndex(new THREE.BufferAttribute(nv > 65535 ? new Uint32Array(T) : new Uint16Array(T), 1));
  }
  /** ponto e direção no mundo; k = força 0..1. Devolve quantos vértices saíram do lugar */
  hit(at: THREE.Vector3, dir: THREE.Vector3, k: number, wide = 1): number {
    let moved = 0;
    this.quebrou = 0;
    this.junta();
    const R = (0.75 + k * 0.95) * wide;
    const T = this.estilhaca;
    const deep = T ? 0.2 + k * 0.72 : 0.1 + k * 0.5;
    for (const s of this.list) {
      const { m } = s;
      m.updateWorldMatrix(true, false);
      const g = m.geometry;
      if (!g.boundingSphere) g.computeBoundingSphere();
      _m.copy(m.matrixWorld).invert();
      _p.copy(at).applyMatrix4(_m);
      const size = _s.setFromMatrixScale(_m).x;
      const r = R * size;
      if (_p.distanceTo(g.boundingSphere!.center) > g.boundingSphere!.radius + r) continue;
      if (s.vidro) {
        if (this.estilhaca && k > 0.16) this.quebrou += this.quebra(s, r * 1.25);
        continue;
      }
      _d.copy(dir).transformDirection(_m);
      this.refina(s, r);
      const pos = g.attributes.position as THREE.BufferAttribute;
      const nor = g.attributes.normal as THREE.BufferAttribute;
      const fresh = this.keep(s);
      const o = s.p!;
      const aM = T ? (g.attributes.aM as THREE.BufferAttribute | undefined) : undefined;
      if (aM && !s.liso && !s.tinta) s.tinta = (aM.array as Uint8Array).slice();
      let any = false;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        // camadas uma sobre a outra (lata, grade, emblema) dobram juntas: a conta quase não olha a profundidade
        const px = x - _p.x;
        const py = y - _p.y;
        const pz = z - _p.z;
        const t0 = px * _d.x + py * _d.y + pz * _d.z;
        const q = (px * px + py * py + pz * pz - t0 * t0 * 0.8) / (r * r);
        if (q >= 1 || Math.abs(t0) > r) continue;
        const [ux, uy, uz] = [(px - _d.x * t0) / size, (py - _d.y * t0) / size, (pz - _d.z * t0) / size];
        const f = T ? (1 - q) ** 1.35 : (1 - q) * (1 - q);
        const a = lump(ux * 0.9, uy * 0.9, uz * 0.9);
        const b = lump(uz * 1.3 + 4, ux * 1.3, uy * 1.3 + 2);
        const push = deep * size * f * (0.75 + a * 0.55);
        const fold = deep * size * f * 0.28;
        let nx = x + _d.x * push + b * fold;
        let ny = y + _d.y * push + a * fold * 0.7;
        let nz = z + _d.z * push + (a - b) * fold * 0.6;
        const ex = nx - o[i * 3];
        const ey = ny - o[i * 3 + 1];
        const ez = nz - o[i * 3 + 2];
        const l = Math.hypot(ex, ey, ez);
        const top = (T ? MAX_T : MAX) * size;
        if (l > top) {
          nx = o[i * 3] + (ex / l) * top;
          ny = o[i * 3 + 1] + (ey / l) * top;
          nz = o[i * 3 + 2] + (ez / l) * top;
        }
        pos.setXYZ(i, nx, ny, nz);
        // a luz quebra nas dobras
        const t = f * (0.35 + k * 0.5);
        const vx = nor.getX(i) + b * t;
        const vy = nor.getY(i) + a * t;
        const vz = nor.getZ(i) + (a - b) * t;
        const w = Math.hypot(vx, vy, vz) || 1;
        nor.setXYZ(i, vx / w, vy / w, vz / w);
        // tinta raspada no miolo da pancada
        if (aM) aM.setZ(i, Math.min(1, aM.getZ(i) + Math.max(0, f - 0.3) * (0.35 + k * 0.7) * (0.6 + a * 0.6)));
        any = true;
        moved++;
      }
      if (any) {
        pos.needsUpdate = nor.needsUpdate = true;
        if (aM) aM.needsUpdate = true;
      }
      else if (fresh) s.p = s.n = null;
    }
    return moved;
  }
  /** guarda a forma de fábrica; true = foi agora */
  private keep(s: Skin): boolean {
    if (s.p) return false;
    const pos = s.m.geometry.attributes.position as THREE.BufferAttribute;
    const nor = s.m.geometry.attributes.normal as THREE.BufferAttribute;
    s.p = new Float32Array(pos.count * 3);
    s.n = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      s.p[i * 3] = pos.getX(i);
      s.p[i * 3 + 1] = pos.getY(i);
      s.p[i * 3 + 2] = pos.getZ(i);
      s.n[i * 3] = nor.getX(i);
      s.n[i * 3 + 1] = nor.getY(i);
      s.n[i * 3 + 2] = nor.getZ(i);
    }
    return true;
  }
  /** entorta livre: `f` recebe cada ponto no referencial da peça inteira, muda no lugar e diz se mexeu */
  bend(f: (p: THREE.Vector3) => boolean): void {
    this.root.updateWorldMatrix(true, true);
    const inv = new THREE.Matrix4().copy(this.root.matrixWorld).invert();
    const to = new THREE.Matrix4();
    for (const s of this.list) {
      to.multiplyMatrices(inv, s.m.matrixWorld);
      _m.copy(to).invert();
      const pos = s.m.geometry.attributes.position as THREE.BufferAttribute;
      const fresh = this.keep(s);
      let any = false;
      for (let i = 0; i < pos.count; i++) {
        _p.fromBufferAttribute(pos, i).applyMatrix4(to);
        if (!f(_p)) continue;
        _p.applyMatrix4(_m);
        pos.setXYZ(i, _p.x, _p.y, _p.z);
        any = true;
      }
      if (any) pos.needsUpdate = true;
      else if (fresh) s.p = s.n = null;
    }
  }
  reset(): void {
    for (const s of this.list) {
      if (s.ix) {
        (s.m.geometry.index!.array as Uint16Array).set(s.ix);
        s.m.geometry.index!.needsUpdate = true;
        s.ix = null;
      }
      if (s.liso) {
        const g = s.m.geometry;
        g.dispose();
        for (const k in s.liso.a) g.setAttribute(k, s.liso.a[k]);
        g.setIndex(s.liso.ix);
        s.liso = s.p = s.n = s.tinta = null;
        continue;
      }
      if (s.tinta) {
        const a = s.m.geometry.attributes.aM as THREE.BufferAttribute;
        (a.array as Uint8Array).set(s.tinta);
        a.needsUpdate = true;
        s.tinta = null;
      }
      if (!s.p) continue;
      const pos = s.m.geometry.attributes.position as THREE.BufferAttribute;
      const nor = s.m.geometry.attributes.normal as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        pos.setXYZ(i, s.p[i * 3], s.p[i * 3 + 1], s.p[i * 3 + 2]);
        nor.setXYZ(i, s.n![i * 3], s.n![i * 3 + 1], s.n![i * 3 + 2]);
      }
      pos.needsUpdate = nor.needsUpdate = true;
      s.p = s.n = null;
    }
  }
}

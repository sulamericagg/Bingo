/* ============================================================
 *  GENTE — UNHA E DEDÃO DE PERTO, para a primeira pessoa: afina a ponta do polegar, marca a junta e põe unha nos dez dedos.
 *    unhas(pessoa, maos)   uma vez, depois de a malha estar no lugar
 *  A unha é uma casca que segue a carne da pessoa: cada ponto é achado na malha dela, e fica presa no osso da ponta.
 * ============================================================ */
import * as THREE from 'three';
import type { Person } from './person';
import type { MaoR } from './dedos';

const sm = (a: number, b: number, x: number): number => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const g01 = (x: number, c: number, l: number): number => Math.exp(-(((x - c) / l) ** 2));
interface CascaO {
  /** ao longo do dedo, para o lado, para as costas, centro da carne (tudo a partir da junta) */
  u: THREE.Vector3;
  w: THREE.Vector3;
  d: THREE.Vector3;
  c: THREE.Vector3;
  t0: number;
  t1: number;
  meia(k: number): number;
  alto(s: number, k: number): number;
  /** cor e força; s −1..1 de lado a lado, k 0..1 ao longo do dedo */
  cor(s: number, k: number): [number, number, number, number];
}
function casca(tri: THREE.Triangle[], o: CascaO, nx: number, nk: number): THREE.BufferGeometry {
  const P: number[] = [], C: number[] = [], I: number[] = [], V: number[] = [], ray = new THREE.Ray(), hit = new THREE.Vector3(), q = new THREE.Vector3(), W = nx + 1;
  for (let j = 0; j <= nk; j++) for (let i = 0; i <= nx; i++) {
    const s = (i / nx) * 2 - 1, k = j / nk;
    q.copy(o.c).addScaledVector(o.u, o.t0 + (o.t1 - o.t0) * k).addScaledVector(o.w, s * o.meia(k));
    ray.origin.copy(q).addScaledVector(o.d, 0.05);
    ray.direction.copy(o.d).negate();
    let h = -9;
    for (const t of tri) if (ray.intersectTriangle(t.a, t.b, t.c, false, hit)) h = Math.max(h, hit.sub(q).dot(o.d));
    // passou da ponta: continua na altura do vizinho de trás
    if (h < -1) h = (j ? P[(j - 1) * W + i] : 0) - 0.0002;
    P.push(h);
    h += o.alto(s, k);
    V.push(q.x + o.d.x * h, q.y + o.d.y * h, q.z + o.d.z * h);
    C.push(...o.cor(s, k));
    if (i < nx && j < nk) {
      const a = j * W + i;
      I.push(a, a + 1, a + W, a + 1, a + W + 1, a + W);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}
export function unhas(p: Person, maos: Record<'L' | 'R', MaoR>): void {
  const g = p.mesh.geometry, pos = g.attributes.position as THREE.BufferAttribute, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
  const nome = p.shape.joints.map((j) => j.n), peso = (i: number, n: number): number => {
    let w = 0;
    for (let c = 0; c < 4; c++) if (SI.getComponent(i, c) === n) w += SW.getComponent(i, c);
    return w;
  };
  const o = { vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true };
  const mat = new THREE.MeshPhysicalMaterial({ ...o, roughness: 0.34, clearcoat: 0.35, clearcoatRoughness: 0.3, polygonOffsetFactor: -2 });
  const ruga = new THREE.MeshStandardMaterial({ ...o, roughness: 0.9, polygonOffsetFactor: -1 });
  const v = new THREE.Vector3(), e = new THREE.Vector3(), r = new THREE.Vector3(), I = g.index!;
  for (const s of ['L', 'R'] as const) maos[s].fin.forEach((fin, f) => {
    const F = fin[2], n = nome.indexOf(F.n), n1 = nome.indexOf(fin[1].n), u = F.d.clone().normalize();
    // a carne fecha para o lado da polpa; a unha fica nas costas
    const d = new THREE.Vector3().crossVectors(F.ax, u).normalize().negate(), w = new THREE.Vector3().crossVectors(u, d).normalize();
    const lista: number[] = [], meio = new THREE.Vector3();
    let L = 0;
    for (let i = 0; i < pos.count; i++) {
      if (peso(i, n) < 0.5) continue;
      lista.push(i);
      e.fromBufferAttribute(pos, i).sub(F.at);
      const t = e.dot(u);
      L = Math.max(L, t);
      meio.add(e.addScaledVector(u, -t));
    }
    if (lista.length < 8) return;
    meio.multiplyScalar(1 / lista.length);
    if (f === 0) {
      /* dedão: cintura entre as juntas, nó saltado e ponta que afina */
      for (let i = 0; i < pos.count; i++) {
        const a = peso(i, n), b = peso(i, n1);
        if (a + b < 0.05) continue;
        v.fromBufferAttribute(pos, i);
        e.copy(v).sub(F.at);
        const t = e.dot(u) / L;
        r.copy(e).addScaledVector(u, -t * L).sub(meio);
        v.addScaledVector(r, (a + b) * 0.05 * g01(t, 0, 0.16) - a * (0.07 * g01(t, 0.3, 0.16) + 0.24 * sm(0.45, 1, t)) - b * 0.07 * g01(t, -0.45, 0.25));
        // a polpa cede mais que as costas
        const c = r.dot(d);
        if (c < 0) v.addScaledVector(d, -c * 0.12 * sm(0.3, 0.9, t) * a);
        pos.setXYZ(i, v.x, v.y, v.z);
      }
      pos.needsUpdate = true;
    }
    let meia = 0;
    for (const i of lista) {
      e.fromBufferAttribute(pos, i).sub(F.at);
      const t = e.dot(u) / L;
      if (t > 0.5 && t < 0.8) meia = Math.max(meia, Math.abs(e.sub(meio).dot(w)));
    }
    const na = new Set(lista), tri: THREE.Triangle[] = [];
    for (let i = 0; i < I.count; i += 3) {
      const q = [I.getX(i), I.getX(i + 1), I.getX(i + 2)];
      if (!q.some((k) => na.has(k))) continue;
      const [a, b, c] = q.map((k) => new THREE.Vector3().fromBufferAttribute(pos, k).sub(F.at));
      tri.push(new THREE.Triangle(a, b, c));
    }
    const base = { u, w, d, c: meio }, larg = meia * (f ? 0.74 : 0.78);
    const unha = casca(tri, {
      ...base, t0: L * 0.44, t1: L * (f ? 0.94 : 0.95),
      // base redonda, lados quase retos, ponta em arco
      meia: (k) => larg * Math.min(1, Math.sqrt(1 - (1 - Math.min(1, k / 0.34)) ** 2) * 0.72 + 0.3) * (1 - 0.14 * sm(0.8, 1, k)),
      alto: (q, k) => 0.00042 * (1 - q ** 6) * sm(0, 0.12, k) + 0.00006 + 0.0002 * sm(0.85, 1, k) - 0.0006 * sm(0.55, 1, Math.abs(q)) * sm(0.8, 1, k),
      cor: (q, k) => {
        const b = Math.max(sm(0.84, 1, Math.abs(q)), 1 - sm(0, 0.09, k)), lua = sm(0.3, 0.16, k + 0.16 * q * q), livre = sm(0.9, 0.96, k + 0.05 * q * q);
        if (b > 0.5) return [0.16, 0.055, 0.035, 0.34 * (1 - sm(0.9, 1, Math.abs(q)) * 0.6)];
        return [0.95 - 0.05 * livre, 0.6 + 0.16 * lua + 0.22 * livre, 0.52 + 0.17 * lua + 0.2 * livre, 0.34 + 0.1 * lua + 0.16 * livre];
      },
    }, 14, 18);
    const dobra = casca(tri, {
      ...base, t0: -L * 0.02, t1: L * 0.3, meia: () => meia * 0.8, alto: () => 0.0001,
      cor: (q, k) => [0.1, 0.03, 0.02, (0.34 * g01(k + 0.1 * q * q, 0.2, 0.05) + 0.42 * g01(k + 0.06 * q * q, 0.44, 0.055) + 0.24 * g01(k - 0.05 * q * q, 0.72, 0.05)) * Math.max(0, 1 - q * q) ** 0.7],
    }, 10, 34);
    for (const m of [new THREE.Mesh(unha, mat), new THREE.Mesh(dobra, ruga)]) {
      m.frustumCulled = false;
      m.receiveShadow = true;
      p.bone[F.n].add(m);
    }
  });
}

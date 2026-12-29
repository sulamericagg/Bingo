/* OURO TRUCK — PORTA DO MOTORISTA: a cabine é uma casca inteira; na hora de abrir, o pedaço da porta é recortado da malha
 * (triângulo por triângulo, com a borda certinha) e vira uma folha na dobradiça. Fechou, a casca original volta. */
import * as THREE from 'three';

export interface Vao {
  /** z da frente (dobradiça) e de trás, altura de baixo e de cima, e a partir de que x é lataria do lado */
  z0: number;
  z1: number;
  y0: number;
  y1: number;
  x: number;
}
type V = number[];
const _p = new THREE.Vector3();
const PUX = [-0.15, -0.38];
export class Porta {
  readonly eixo = new THREE.Group();
  private volta: (() => void)[] = [];
  private lixo: THREE.BufferGeometry[] = [];
  /** 0 fechada … 1 aberta */
  k = 0;
  private feita = false;
  constructor(
    private raiz: THREE.Object3D,
    readonly vao: Vao,
    /** peças que nunca entram no corte (espelhos, vidro, adesivo solto) */
    private fora: (o: THREE.Object3D) => boolean = () => false,
  ) {
    this.eixo.position.set(vao.x, 0, vao.z1);
  }
  private corta(): void {
    if (this.feita) return;
    this.feita = true;
    const { raiz, vao } = this;
    raiz.updateWorldMatrix(true, true);
    const inv = raiz.matrixWorld.clone().invert();
    raiz.add(this.eixo);
    const l: THREE.Mesh[] = [];
    const anda = (o: THREE.Object3D): void => {
      if (!o.visible || this.fora(o)) return;
      if ((o as THREE.Mesh).isMesh && !(o as THREE.InstancedMesh).isInstancedMesh) l.push(o as THREE.Mesh);
      o.children.forEach(anda);
    };
    anda(raiz);
    const box = new THREE.Box3();
    for (const m of l) {
      if (m === (this.eixo as THREE.Object3D)) continue;
      const g = m.geometry;
      if (!g.attributes.position) continue;
      const M = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
      g.computeBoundingBox();
      box.copy(g.boundingBox!).applyMatrix4(M);
      if (box.max.x < vao.x || box.min.y > vao.y1 || box.max.y < vao.y0 || box.min.z > vao.z1 || box.max.z < vao.z0) continue;
      const r = recorta(g, M, vao);
      if (!r) continue;
      const was = g;
      m.geometry = r.resto;
      this.lixo.push(r.resto, r.dentro);
      this.volta.push(() => (m.geometry = was));
      const f = new THREE.Mesh(r.dentro, m.material);
      f.castShadow = f.receiveShadow = true;
      f.layers.mask = m.layers.mask;
      f.matrixAutoUpdate = false;
      f.matrix.makeTranslation(-this.eixo.position.x, 0, -this.eixo.position.z).multiply(M);
      this.eixo.add(f);
    }
    // forro da folha e batente escuro: sem isto, por dentro só haveria o avesso da lata
    const forro = new THREE.Mesh(new THREE.BoxGeometry(0.05, (vao.y1 - vao.y0) * 0.48, vao.z1 - vao.z0 - 0.08), new THREE.MeshStandardMaterial({ color: 0x24272b, roughness: 0.8 }));
    forro.position.set(-0.055, vao.y0 + (vao.y1 - vao.y0) * 0.27, -(vao.z1 - vao.z0) / 2);
    forro.castShadow = true;
    this.eixo.add(forro);
    // puxador de dentro: é nele que a mão esquerda se segura para descer
    const pux = new THREE.Mesh(new THREE.CylinderGeometry(0.0145, 0.0145, 0.74, 14), new THREE.MeshStandardMaterial({ color: 0x9aa1a6, roughness: 0.35, metalness: 0.8 }));
    pux.position.set(PUX[0], 1.86, PUX[1]);
    pux.castShadow = true;
    this.eixo.add(pux);
    for (const y of [1.52, 2.2]) {
      const h = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.075, 10).rotateZ(Math.PI / 2), pux.material);
      h.position.set(PUX[0] + 0.036, y, PUX[1]);
      this.eixo.add(h);
      this.lixo.push(h.geometry);
    }
    this.volta.push(() => (pux.geometry.dispose(), pux.material.dispose()));
    this.volta.push(() => (forro.removeFromParent(), forro.geometry.dispose(), forro.material.dispose()));
  }
  /** `alvo` 1 abre, 0 fecha; devolve verdadeiro quando chegou */
  passo(dt: number, alvo: number): boolean {
    if (alvo > 0) this.corta();
    if (!this.feita) return true;
    this.k += Math.max(-dt * 1.5, Math.min(dt * 1.35, alvo - this.k));
    const e = this.k * this.k * (3 - 2 * this.k);
    this.eixo.rotation.y = -e * 1.18;
    if (this.k > 0 || alvo > 0) return this.k === alvo;
    this.fecha();
    return true;
  }
  /** o puxador no espaço da cabine, com a porta onde ela está agora */
  puxador(y: number): [number, number, number] {
    const a = this.eixo.rotation.y, c = Math.cos(a), k = Math.sin(a);
    return [this.eixo.position.x + PUX[0] * c + PUX[1] * k, y, this.eixo.position.z - PUX[0] * k + PUX[1] * c];
  }
  /** devolve a casca inteira */
  fecha(): void {
    if (!this.feita) return;
    this.feita = false;
    this.k = 0;
    for (const f of this.volta) f();
    this.volta = [];
    this.eixo.clear();
    this.eixo.removeFromParent();
    for (const g of this.lixo) g.dispose();
    this.lixo = [];
  }
}
/** separa o que está no vão (reto, visto de lado) do resto, cortando os triângulos na borda */
function recorta(g: THREE.BufferGeometry, M: THREE.Matrix4, q: Vao): { dentro: THREE.BufferGeometry; resto: THREE.BufferGeometry } | null {
  const names = Object.keys(g.attributes);
  const at = names.map((n) => g.attributes[n] as THREE.BufferAttribute);
  const size = at.map((a) => a.itemSize);
  const off: number[] = [];
  let W = 3;
  for (const s of size) (off.push(W), (W += s));
  const ix = g.index;
  const n = ix ? ix.count : g.attributes.position.count;
  const get = (i: number): V => {
    const o = new Array<number>(W);
    _p.fromBufferAttribute(at[names.indexOf('position')], i).applyMatrix4(M);
    o[0] = _p.x; o[1] = _p.y; o[2] = _p.z;
    at.forEach((a, k) => {
      for (let c = 0; c < size[k]; c++) o[off[k] + c] = a.getComponent(i, c);
    });
    return o;
  };
  const planos: [number, number, number][] = [[0, 1, q.x], [1, 1, q.y0], [1, -1, q.y1], [2, 1, q.z0], [2, -1, q.z1]];
  const novos: V[] = [];
  const dentro: number[] = [], resto: number[] = [];
  const base = g.attributes.position.count;
  const guarda = (v: V): number => (novos.push(v), base + novos.length - 1);
  // cada vértice é uma ficha [dados, índice antigo ou -1]
  type F = [V, number];
  const leque = (l: number[], P: F[]): void => {
    const id = P.map((f) => (f[1] >= 0 ? f[1] : (f[1] = guarda(f[0]))));
    for (let i = 1; i + 1 < id.length; i++) l.push(id[0], id[i], id[i + 1]);
  };
  const corta = (P: F[], [e, s, v]: [number, number, number]): [F[], F[]] => {
    const A: F[] = [], B: F[] = [];
    P.forEach((a, i) => {
      const b = P[(i + 1) % P.length];
      const da = (a[0][e] - v) * s, db = (b[0][e] - v) * s;
      if (da >= 0) A.push(a);
      if (da <= 0) B.push(a);
      if ((da > 0 && db < 0) || (da < 0 && db > 0)) {
        const t = da / (da - db);
        const m: F = [a[0].map((x, k) => x + (b[0][k] - x) * t), -1];
        m[1] = guarda(m[0]);
        A.push(m);
        B.push(m);
      }
    });
    return [A, B];
  };
  for (let i = 0; i < n; i += 3) {
    const I = [0, 1, 2].map((k) => (ix ? ix.getX(i + k) : i + k));
    let P: F[] = I.map((k) => [get(k), k]);
    if (planos.some(([e, s, v]) => P.every((f) => (f[0][e] - v) * s <= 0))) {
      resto.push(...I);
      continue;
    }
    if (planos.every(([e, s, v]) => P.every((f) => (f[0][e] - v) * s >= 0))) {
      dentro.push(...I);
      continue;
    }
    for (const pl of planos) {
      const [A, B] = corta(P, pl);
      if (B.length > 2) leque(resto, B);
      P = A;
      if (P.length < 3) break;
    }
    if (P.length > 2) leque(dentro, P);
  }
  if (dentro.length < 6) return null;
  const all: Record<string, THREE.BufferAttribute> = {};
  names.forEach((nm, k) => {
    const a = at[k];
    const T = (a.array as Float32Array).constructor as new (n: number) => Float32Array;
    const b = new THREE.BufferAttribute(new T((base + novos.length) * size[k]), size[k], a.normalized);
    for (let i = 0; i < base; i++) for (let c = 0; c < size[k]; c++) b.setComponent(i, c, a.getComponent(i, c));
    novos.forEach((v, i) => {
      for (let c = 0; c < size[k]; c++) b.setComponent(base + i, c, v[off[k] + c]);
    });
    all[nm] = b;
  });
  const faz = (l: number[]): THREE.BufferGeometry => {
    const o = new THREE.BufferGeometry();
    for (const k in all) o.setAttribute(k, all[k]);
    o.setIndex(l);
    return o;
  };
  return { dentro: faz(dentro), resto: faz(resto) };
}

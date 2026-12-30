/* ============================================================
 *  GENTE — PESSOA: junta forma + pintura num boneco com ossos, pronto para pôr na cena.
 *    const p = await makePerson(TIOZAO, { size: 2048 });  scene.add(p.root);
 *    a cada quadro: p.update(dt, camera)
 *  Duas chamadas de desenho (cheio + fios); três de muito perto (pontas macias do cabelo).
 * ============================================================ */
import * as THREE from 'three';
import { loadPack } from './data';
import { penteado } from './fios';
import type { Look } from './look';
import { paint } from './paint';
import { build, pieces, KIND, MORPHS, type Joint, type Morph, type Part, type Shape } from './shape';
import { mats, type PeopleMats } from './skin';

export interface PersonO {
  /** lado do desenho: 2048 menu e retrato · 1024 cena · 512 multidão */
  size?: 2048 | 1024 | 512;
  /** poro, ruga e dobra em relevo */
  relief?: boolean;
  /** sem o nível de perto (figurante) */
  far?: boolean;
}
const LV = [0, 1, 2] as const;

/** junta as peças de um grupo; os três níveis usam os mesmos vértices */
function join(parts: Part[], at: Map<string, { x: number; y: number; w: number; h: number }>, l: Look, hair: boolean): THREE.BufferGeometry[] {
  let n = 0;
  for (const p of parts) n += p.pos.length / 3;
  const pos = new Float32Array(n * 3);
  const nor = new Int8Array(n * 4);
  const uv = new Uint16Array(n * 2);
  const si = new Uint8Array(n * 4);
  const sw = new Uint8Array(n * 4);
  const aK = new Uint8Array(n * 4);
  const col = hair ? new Uint8Array(n * 4) : null;
  const live = parts.some((p) => p.morph);
  const mo = live ? MORPHS.map(() => new Float32Array(n * 3)) : null;
  const ix: number[][] = [[], [], []];
  const c = new THREE.Color();
  const lin = (h: string): [number, number, number] => { c.set(h); return [c.r, c.g, c.b]; };
  let o = 0;
  for (const p of parts) {
    const m = p.pos.length / 3;
    const r = at.get(p.tile)!;
    pos.set(p.pos, o * 3);
    si.set(p.si, o * 4);
    sw.set(p.sw, o * 4);
    const brow = p.id.startsWith('brow');
    const tint = hair ? lin(p.id === 'lashes' ? '#17110d' : brow ? l.brow.color : p.id === 'beard' ? l.beard!.color : l.hair!.color) : null;
    for (let i = 0; i < m; i++) {
      const q = o + i;
      for (let k = 0; k < 3; k++) nor[q * 4 + k] = Math.round(p.nor[i * 3 + k] * 127);
      uv[q * 2] = Math.round((r.x + p.uv[i * 2] * r.w) * 65535);
      uv[q * 2 + 1] = Math.round((r.y + p.uv[i * 2 + 1] * r.h) * 65535);
      let rough = p.rough;
      let ao = p.ao ? p.ao[i] : 1;
      let w = 0;
      if (p.kind === KIND.eye) rough = 0.09;
      if (p.kind === KIND.mouth) ao = p.id === 'teeth' ? 0.62 : 0.3;
      if (p.kind === KIND.skin && p.id === 'head') rough = faceRough(p.uv[i * 2] * 744, Math.abs(p.uv[i * 2 + 1] * 1392 - 695.5));
      if (p.kind === KIND.hair) {
        w = p.tint ? p.tint[i * 3] : p.id === l.hair?.id ? (l.hair!.grey ?? 0) : brow ? (l.beard?.grey ?? l.hair?.grey ?? 0) * 0.6 : 0;
        const s = p.tint ? p.tint[i * 3 + 1] : 1;
        for (let k = 0; k < 3; k++) col![q * 4 + k] = Math.min(255, Math.round(tint![k] * s * 255));
        col![q * 4 + 3] = 255;
      }
      aK[q * 4] = Math.round((p.kind / 4) * 255);
      aK[q * 4 + 1] = Math.round(rough * 255);
      aK[q * 4 + 2] = Math.round(ao * 255);
      aK[q * 4 + 3] = Math.round(w * 255);
    }
    if (mo && p.morph) p.morph.forEach((d, k) => d && mo[k].set(d, o * 3));
    for (const v of LV) for (const t of p.ix[v] ?? []) ix[v].push(t + o);
    o += m;
  }
  const A: Record<string, THREE.BufferAttribute> = {
    position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nor, 4, true), uv: new THREE.BufferAttribute(uv, 2, true),
    skinIndex: new THREE.BufferAttribute(si, 4), skinWeight: new THREE.BufferAttribute(sw, 4, true), aK: new THREE.BufferAttribute(aK, 4, true),
  };
  if (col) A.color = new THREE.BufferAttribute(col, 4, true);
  return LV.map((v) => {
    const g = new THREE.BufferGeometry();
    for (const k in A) g.setAttribute(k, A[k]);
    g.setIndex(new THREE.BufferAttribute(n < 65536 ? Uint16Array.from(ix[v]) : Uint32Array.from(ix[v]), 1));
    if (v === 0 && mo) {
      g.morphAttributes.position = mo.map((d) => new THREE.BufferAttribute(d, 3));
      g.morphTargetsRelative = true;
    }
    return g;
  });
}
/** testa, nariz e lábio brilham mais; bochecha e pescoço, menos */
function faceRough(x: number, t: number): number {
  const nose = Math.exp(-(((x - 480) / 45) ** 2) - (t / 26) ** 2);
  const brow = Math.exp(-(((x - 350) / 45) ** 2) - (t / 95) ** 2);
  const lip = Math.exp(-(((x - 572) / 17) ** 2) - (t / 42) ** 2);
  return 0.68 - 0.13 * nose - 0.09 * brow - 0.18 * lip;
}

export class Person {
  readonly root = new THREE.Group();
  readonly bone: Record<string, THREE.Bone> = {};
  readonly joint: Record<string, Joint> = {};
  readonly mesh: THREE.SkinnedMesh;
  readonly hair: THREE.SkinnedMesh;
  readonly soft: THREE.SkinnedMesh;
  /** força de cada expressão (0..1) */
  readonly face: Record<Morph, number>;
  readonly tris: number[];
  level = 0;
  private geo: THREE.BufferGeometry[][];
  private mat: PeopleMats;
  private tex: (THREE.Texture | null)[];
  private skel: THREE.Skeleton;
  constructor(readonly look: Look, readonly shape: Shape, p: Awaited<ReturnType<typeof paint>>) {
    const solid = join(shape.parts.filter((q) => !q.hair), p.at, look, false);
    const hair = join(shape.parts.filter((q) => q.hair), p.at, look, true);
    this.geo = [solid, hair];
    this.tris = LV.map((v) => (solid[v].index!.count + hair[v].index!.count) / 3);
    this.tex = [p.map, p.nrm, p.hair];
    this.mat = mats(p.map, p.nrm, p.hair, !!shape.kit);
    const list: THREE.Bone[] = [];
    for (const j of shape.joints) {
      const b = new THREE.Bone();
      b.name = j.n;
      const q = j.p < 0 ? [0, 0, 0] : shape.joints[j.p].at;
      b.position.set(j.at[0] - q[0], j.at[1] - q[1], j.at[2] - q[2]);
      if (j.p >= 0) list[j.p].add(b);
      list.push(b);
      this.bone[j.n] = b;
      this.joint[j.n] = j;
    }
    this.skel = new THREE.Skeleton(list, shape.joints.map((j) => new THREE.Matrix4().makeTranslation(-j.at[0], -j.at[1], -j.at[2])));
    this.root.add(list[0]);
    const mk = (g: THREE.BufferGeometry, m: THREE.Material): THREE.SkinnedMesh => {
      const s = new THREE.SkinnedMesh(g, m);
      s.bind(this.skel, new THREE.Matrix4());
      s.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, shape.height * 0.52, 0), shape.height * 0.75);
      s.castShadow = s.receiveShadow = true;
      this.root.add(s);
      return s;
    };
    this.mesh = mk(solid[0], this.mat.solid);
    this.hair = mk(hair[0], this.mat.hair);
    this.soft = mk(hair[0], this.mat.soft);
    this.soft.castShadow = false;
    this.soft.renderOrder = 2;
    this.hair.visible = this.soft.visible = hair[0].index!.count > 0;
    this.fios(hair[0]);
    this.face = Object.fromEntries(MORPHS.map((m) => [m, 0])) as Record<Morph, number>;
  }
  /** cabelo comprido é pendurado na cabeça por uma mola: virou rápido, a ponta fica para trás, passa do ponto e assenta */
  private fios(g: THREE.BufferGeometry): void {
    const { look, mat, hair } = this;
    const h = this.bone.head;
    const id = look.hair ? penteado(look.hair.id) : 'raspado';
    if (!h || (id !== 'longo' && id !== 'chanel' && id !== 'rabo')) return;
    g.computeBoundingBox();
    const base = this.joint.head.at;
    const { min } = g.boundingBox!;
    const y0 = base[1] + 0.1;
    const len = y0 - min.y;
    if (len < 0.06) return;
    mat.bal.uFio.value.set(y0, len, base[2]);
    const max = Math.min(0.1, len * 0.42);
    const off = mat.bal.uBal.value;
    const alvo = new THREE.Vector3(), antes = new THREE.Vector3(), va = new THREE.Vector3(), x = new THREE.Vector3(), v = new THREE.Vector3(), q = new THREE.Quaternion(), d = new THREE.Vector3();
    let t0 = -1;
    hair.onBeforeRender = () => {
      const t = performance.now();
      if (t0 >= 0 && t - t0 < 4) return;
      const dt = Math.min(0.05, (t - t0) / 1000);
      // a ponta presa na cabeça, sem mola
      alvo.set(0, min.y - base[1], -0.05).applyMatrix4(h.matrixWorld);
      const novo = t0 < 0 || t - t0 > 400 || alvo.distanceToSquared(antes) > 1;
      t0 = t;
      if (novo) return void (x.copy(antes.copy(alvo)), v.set(0, 0, 0), va.set(0, 0, 0), off.set(0, 0, 0));
      d.copy(alvo).sub(antes).divideScalar(dt);
      va.lerp(d, Math.min(1, dt * 25));
      antes.copy(alvo);
      for (let i = 0; i < 3; i++) {
        const s = dt / 3;
        // mola solta (umas 1,6 balançadas por segundo), atrito da roupa e o vento de andar
        d.copy(alvo).sub(x).multiplyScalar(105).addScaledVector(v, -5.5).addScaledVector(va, 5.5 - 0.7);
        v.addScaledVector(d, s);
        x.addScaledVector(v, s);
      }
      d.copy(x).sub(alvo);
      const l = d.length();
      if (l > max) {
        d.multiplyScalar(max / l);
        x.copy(alvo).add(d);
        v.multiplyScalar(0.8);
      }
      off.copy(d).applyQuaternion(h.getWorldQuaternion(q).invert());
    };
  }
  /** 0 perto · 1 médio · 2 longe */
  setLevel(v: number): void {
    if (v === this.level) return;
    this.level = v;
    this.mesh.geometry = this.geo[0][v];
    this.hair.geometry = this.soft.geometry = this.geo[1][v];
    this.hair.visible = this.geo[1][v].index!.count > 0;
    this.soft.visible = v === 0 && this.hair.visible;
  }
  /** passa as expressões para a malha */
  flush(): void {
    if (this.level) return;
    for (const m of [this.mesh, this.hair, this.soft]) {
      const f = m.morphTargetInfluences;
      if (f) MORPHS.forEach((k, i) => (f[i] = this.face[k]));
    }
  }
  dispose(): void {
    this.root.removeFromParent();
    for (const l of this.geo) for (const g of l) g.dispose();
    for (const t of this.tex) t?.dispose();
    this.mat.solid.dispose();
    this.mat.hair.dispose();
    this.mat.soft.dispose();
    this.skel.dispose();
  }
}

/** só os braços, para a cabine em primeira pessoa */
export async function makeArms(look: Look, o: PersonO = {}): Promise<Person> {
  const P = await loadPack();
  await P.need(pieces(look, true));
  const sh = build(P, look, true);
  return new Person(look, sh, await paint(P, look, sh, o.size ?? 1024, o.relief ?? true));
}
export async function makePerson(look: Look, o: PersonO = {}): Promise<Person> {
  const P = await loadPack();
  await P.need(pieces(look));
  const sh = build(P, look);
  const S = o.size ?? 1024;
  return new Person(look, sh, await paint(P, look, sh, S, o.relief ?? S >= 1024));
}

/* ============================================================
 *  VISIBILIDADE — campo de objetos repetidos com nível de detalhe.
 *  (árvores, casas, veículos parados, postes… qualquer coisa instanciada)
 *
 *  - nível pelo tamanho na TELA (px = altura do objeto na imagem): zoom e
 *    luneta contam sozinhos, porque a conta usa a projeção da câmera;
 *  - completo → médio → simples → cartaz (ImpostorAtlas), troca pontilhada
 *    com folga (não fica indo e voltando);
 *  - blocos: o que está fora da câmera sai em lote, sem olhar um por um;
 *  - sombra: quem está fora da tela continua projetando (malha à parte que
 *    só existe no passe de sombra);
 *  - simulação e colisão NÃO passam por aqui: moram no jogo, com forma fixa.
 *
 *  Oclusão: ligue `hide` (caixa do bloco → true se está 100% tapado).
 * ============================================================ */
import * as THREE from 'three';
import { fadeMaterial } from './fade';
import { ImpostorAtlas, ImpostorMesh, type ImpostorSlot } from './impostor';

export interface LodPart {
  geo: THREE.BufferGeometry;
  mat: THREE.Material;
}
export interface LodLevel {
  parts: LodPart[];
  /** usa este nível enquanto o objeto tiver pelo menos isto de altura na tela (px do buffer) */
  px: number;
}
export interface LodModel {
  levels: LodLevel[];
  /** esfera que envolve o modelo (espaço do modelo) */
  c: THREE.Vector3;
  r: number;
  slot?: ImpostorSlot | null;
  /** só aparece daqui para longe / até aqui (m, com a mesma faixa pontilhada); `ate` vale no lugar do `far` do campo */
  de?: number;
  ate?: number;
  /** some abaixo disto na tela (px); padrão do campo */
  minPx?: number;
  /** nível usado na sombra (padrão: o último; −1 = não projeta) */
  shadow?: number;
}
export interface LodFieldO {
  /** lado do bloco (m) */
  block?: number;
  /** segundos da troca pontilhada (0 = seco) */
  fade?: number;
  /** some além disto (m); use a distância da neblina */
  far?: number;
  /** faixa (m) antes de `far` em que tudo entra e sai pontilhado pela distância: nada nasce de uma vez */
  band?: number;
  /** objetos menores que isto na tela não desenham (px) */
  minPx?: number;
  /** projeta sombra até esta distância da câmera (0 = não projeta) */
  shadowDist?: number;
  receiveShadow?: boolean;
  atlas?: ImpostorAtlas | null;
  /** teto de triângulos do campo por quadro: passou, os níveis descem um pouco (e voltam sozinhos) */
  maxTris?: number;
}

class Batch {
  readonly meshes: THREE.InstancedMesh[] = [];
  private cap = 0;
  n = 0;
  tris = 0;
  M!: THREE.InstancedBufferAttribute;
  C!: THREE.InstancedBufferAttribute;
  F!: THREE.InstancedBufferAttribute;
  private geos: THREE.BufferGeometry[] = [];
  constructor(parts: LodPart[], parent: THREE.Object3D, receive: boolean, shadowOnly: boolean) {
    for (const p of parts) {
      // cópia rasa: mesmos buffers da malha, com a troca (aFade) própria deste lote
      const g = new THREE.BufferGeometry();
      for (const k of Object.keys(p.geo.attributes)) g.setAttribute(k, p.geo.attributes[k]);
      g.setIndex(p.geo.index);
      g.groups = p.geo.groups;
      g.boundingSphere = p.geo.boundingSphere;
      this.geos.push(g);
      const im = new THREE.InstancedMesh(g, fadeMaterial(p.mat), 1);
      im.count = 0;
      im.frustumCulled = false;
      im.receiveShadow = receive && !shadowOnly;
      im.castShadow = shadowOnly;
      im.matrixAutoUpdate = false;
      if (shadowOnly) {
        im.onBeforeShadow = () => void (im.count = this.n);
        im.onAfterShadow = () => void (im.count = 0);
      }
      parent.add(im);
      this.meshes.push(im);
      this.tris += (p.geo.index ? p.geo.index.count : p.geo.attributes.position.count) / 3;
    }
    this.shadowOnly = shadowOnly;
    this.grow(16);
  }
  private shadowOnly: boolean;
  private grow(cap: number): void {
    const mk = (o: THREE.InstancedBufferAttribute | undefined, k: number) => {
      const a = new Float32Array(cap * k);
      if (o) a.set(o.array as Float32Array);
      const b = new THREE.InstancedBufferAttribute(a, k);
      b.setUsage(THREE.DynamicDrawUsage);
      return b;
    };
    this.M = mk(this.M, 16);
    this.C = mk(this.C, 3);
    this.F = mk(this.F, 1);
    this.cap = cap;
    this.meshes.forEach((im, i) => {
      im.instanceMatrix = this.M;
      im.instanceColor = this.C;
      this.geos[i].setAttribute('aFade', this.F);
    });
  }
  reserve(n: number): void {
    if (n > this.cap) this.grow(n);
  }
  push(mat: Float32Array, o: number, col: Float32Array, c: number, fade: number): void {
    if (this.n >= this.cap) this.grow(this.cap * 2);
    const i = this.n++;
    const m = this.M.array as Float32Array;
    for (let k = 0; k < 16; k++) m[i * 16 + k] = mat[o + k];
    const q = this.C.array as Float32Array;
    q[i * 3] = col[c];
    q[i * 3 + 1] = col[c + 1];
    q[i * 3 + 2] = col[c + 2];
    (this.F.array as Float32Array)[i] = fade;
  }
  end(): void {
    for (const im of this.meshes) {
      im.visible = this.n > 0;
      if (!this.shadowOnly) im.count = this.n;
    }
    if (!this.n) return;
    for (const a of [this.M, this.C, this.F]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * a.itemSize);
      a.needsUpdate = true;
    }
  }
  dispose(): void {
    for (const im of this.meshes) {
      im.parent?.remove(im);
      im.dispose();
    }
    for (const g of this.geos) g.dispose();
  }
}

interface Block {
  ids: number[];
  box: THREE.Box3;
  dirty: boolean;
  seen: boolean;
}

const _fr = new THREE.Frustum();
const _pm = new THREE.Matrix4();
const _sp = new THREE.Sphere();
const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const IMP = 254;
const NONE = 255;

export class LodField {
  readonly group = new THREE.Group();
  private models: { m: LodModel; b: Batch[]; sh: Batch | null }[] = [];
  private imp: ImpostorMesh | null = null;
  private blocks = new Map<string, Block>();
  private bs: number;
  private fadeT: number;
  // por objeto
  private cap = 0;
  count = 0;
  private free: number[] = [];
  private mat = new Float32Array(0);
  private col = new Float32Array(0);
  private sc = new Float32Array(0);
  private rot = new Float32Array(0);
  private kind = new Uint16Array(0);
  private on = new Uint8Array(0);
  private cur = new Uint8Array(0);
  private prev = new Uint8Array(0);
  private t = new Float32Array(0);
  /** 1 = esperando a foto do cartaz */
  private wait = new Uint8Array(0);
  private blk: (string | null)[] = [];
  private last = new Float64Array(32);
  private fading = 0;
  private dirty = true;
  /** distância além da qual some (m) */
  far: number;
  private longe = 0;
  /** multiplica o tamanho na tela na hora de escolher (governador de qualidade: <1 = mais econômico) */
  bias = 1;
  /** teto de triângulos (0 = sem teto) */
  maxTris: number;
  private gov = 1;
  private clock = 0;
  private main: THREE.Camera | null = null;
  private mainT = 0;
  private hook: { sc: THREE.Scene; old: THREE.Scene['onBeforeRender'] } | null = null;
  /** oclusão (opcional): devolve true só se a caixa está TODA tapada */
  hide: ((b: THREE.Box3) => boolean) | null = null;
  /** prova: recebe tudo que foi desenhado (número, altura na tela em px, quanto está cheio 0..1) */
  probe: ((id: number, px: number, k: number, x: number, y: number, z: number) => void) | null = null;
  readonly stats = { full: 0, near: 0, imp: 0, tris: 0, calls: 0, ms: 0, blocks: 0 };

  constructor(
    parent: THREE.Object3D,
    private o: LodFieldO = {},
  ) {
    this.bs = o.block ?? 32;
    this.fadeT = o.fade ?? 0.35;
    this.far = o.far ?? 1e9;
    this.maxTris = o.maxTris ?? 0;
    this.group.name = 'lodfield';
    this.group.matrixAutoUpdate = false;
    parent.add(this.group);
    if (o.atlas) this.imp = new ImpostorMesh(o.atlas, this.group);
    if (this.imp) this.imp.mesh.receiveShadow = false;
  }

  /** modelos cadastrados (para mudar os limites de px ao trocar a qualidade) */
  model(i: number): LodModel {
    return this.models[i].m;
  }
  modelOf(id: number): number {
    return this.kind[id];
  }

  matrixOf(id: number, out: THREE.Matrix4): THREE.Matrix4 {
    return out.fromArray(this.mat, id * 16);
  }
  colorOf(id: number, out: THREE.Color): THREE.Color {
    return out.setRGB(this.col[id * 3], this.col[id * 3 + 1], this.col[id * 3 + 2]);
  }

  addModel(m: LodModel): number {
    const b = m.levels.map((l) => new Batch(l.parts, this.group, !!this.o.receiveShadow, false));
    const sl = m.shadow ?? m.levels.length - 1;
    const sh = this.o.shadowDist && sl >= 0 ? new Batch(m.levels[sl].parts, this.group, false, true) : null;
    this.models.push({ m, b, sh });
    this.longe = Math.max(this.longe, this.far, m.ate ?? 0);
    return this.models.length - 1;
  }

  private grow(): void {
    const n = Math.max(64, this.cap * 2);
    const g = <T extends Float32Array | Uint8Array | Uint16Array>(a: T, k: number): T => {
      const b = new (a.constructor as new (n: number) => T)(n * k);
      b.set(a as never);
      return b;
    };
    this.mat = g(this.mat, 16);
    this.col = g(this.col, 3);
    this.sc = g(this.sc, 1);
    this.rot = g(this.rot, 1);
    this.kind = g(this.kind, 1);
    this.on = g(this.on, 1);
    this.cur = g(this.cur, 1);
    this.prev = g(this.prev, 1);
    this.t = g(this.t, 1);
    this.wait = g(this.wait, 1);
    this.cap = n;
  }

  /** põe um objeto; devolve o número dele */
  add(model: number, m: THREE.Matrix4, color?: THREE.Color): number {
    const id = this.free.pop() ?? this.count++;
    if (id >= this.cap) this.grow();
    this.kind[id] = model;
    this.on[id] = 1;
    this.cur[id] = this.prev[id] = NONE;
    // quem nasce com a cena andando entra pontilhado, mesmo que seja perto
    this.wait[id] = 1;
    this.t[id] = 1;
    this.setColor(id, color?.r ?? 1, color?.g ?? 1, color?.b ?? 1);
    this.blk[id] = null;
    this.setMatrix(id, m);
    return id;
  }
  setMatrix(id: number, m: THREE.Matrix4): void {
    m.toArray(this.mat, id * 16);
    m.decompose(_v, _q, _s);
    this.sc[id] = Math.max(_s.x, _s.y, _s.z);
    // giro em Y (o cartaz gira só nesse eixo)
    const e = m.elements;
    this.rot[id] = Math.atan2(-e[2], e[0]);
    const k = Math.floor(_v.x / this.bs) + ',' + Math.floor(_v.z / this.bs);
    const old = this.blk[id];
    if (old !== k) {
      if (old) {
        const b = this.blocks.get(old)!;
        const i = b.ids.indexOf(id);
        if (i >= 0) b.ids.splice(i, 1);
        b.dirty = true;
      }
      let b = this.blocks.get(k);
      if (!b) this.blocks.set(k, (b = { ids: [], box: new THREE.Box3(), dirty: true, seen: false }));
      b.ids.push(id);
      this.blk[id] = k;
    }
    this.blocks.get(k)!.dirty = true;
    this.dirty = true;
  }
  setVisible(id: number, v: boolean): void {
    if (!!this.on[id] === v) return;
    this.on[id] = v ? 1 : 0;
    this.dirty = true;
  }
  setColor(id: number, r: number, g: number, b: number): void {
    this.col[id * 3] = r;
    this.col[id * 3 + 1] = g;
    this.col[id * 3 + 2] = b;
    this.dirty = true;
  }
  remove(id: number): void {
    const k = this.blk[id];
    if (!k) return;
    const b = this.blocks.get(k)!;
    b.ids.splice(b.ids.indexOf(id), 1);
    b.dirty = true;
    // mundo que anda para a frente: bloco que esvaziou sai da lista
    if (!b.ids.length) this.blocks.delete(k);
    this.blk[id] = null;
    this.on[id] = 0;
    this.free.push(id);
    this.dirty = true;
  }
  /** já deixa lugar para n cópias de cada modelo (sem crescer no meio do jogo) */
  reserve(n: number): void {
    for (const m of this.models) for (const b of m.b) b.reserve(n);
  }
  /** nível em uso: 0..n (malha), 254 cartaz, 255 fora */
  levelOf(id: number): number {
    return this.cur[id];
  }
  /** liga, muda ou desliga (0) a sombra das malhas com o jogo andando */
  setShadow(dist: number, receive: boolean): void {
    this.o.shadowDist = dist;
    for (const M of this.models) {
      const sl = M.m.shadow ?? M.m.levels.length - 1;
      if (dist > 0 && !M.sh && sl >= 0) M.sh = new Batch(M.m.levels[sl].parts, this.group, false, true);
      if (!dist && M.sh) {
        M.sh.dispose();
        M.sh = null;
      }
      for (const b of M.b) for (const im of b.meshes) im.receiveShadow = receive;
    }
    this.dirty = true;
  }
  /** a origem do mundo andou (dx, dz), em múltiplos do lado do bloco: tudo muda de número e nada muda de lugar na tela */
  shift(dx: number, dz: number): void {
    for (let i = 0; i < this.count; i++) {
      this.mat[i * 16 + 12] -= dx;
      this.mat[i * 16 + 14] -= dz;
    }
    const bx = Math.round(dx / this.bs);
    const bz = Math.round(dz / this.bs);
    const old = [...this.blocks];
    this.blocks.clear();
    for (const [k, b] of old) {
      const c = k.indexOf(',');
      const q = +k.slice(0, c) - bx + ',' + (+k.slice(c + 1) - bz);
      b.dirty = true;
      this.blocks.set(q, b);
      for (const id of b.ids) this.blk[id] = q;
    }
    this.last[12] -= dx;
    this.last[14] -= dz;
    this.dirty = true;
  }
  invalidate(): void {
    this.dirty = true;
  }

  private rebox(b: Block): void {
    b.box.makeEmpty();
    for (const id of b.ids) {
      const m = this.models[this.kind[id]].m;
      const s = this.sc[id];
      const o = id * 16;
      const x = this.mat[o + 12];
      const y = this.mat[o + 13] + m.c.y * s;
      const z = this.mat[o + 14];
      const r = (m.r + Math.hypot(m.c.x, m.c.z)) * s;
      b.box.expandByPoint(_v.set(x - r, y - r, z - r));
      b.box.expandByPoint(_v.set(x + r, y + r, z + r));
    }
    b.dirty = false;
  }

  /**
   * Por quadro, depois de mover a câmera (e com o tamanho do buffer em px).
   * Sem câmera andando nem troca em curso não faz nada.
   */
  update(cam: THREE.PerspectiveCamera | THREE.OrthographicCamera, bufferH: number, dt: number): void {
    const t0 = performance.now();
    cam.updateMatrixWorld();
    const w = cam.matrixWorld.elements;
    const p = cam.projectionMatrix.elements;
    let moved = false;
    let jump = false;
    const L = this.last;
    // girar rápido, teletransportar ou mudar o zoom: troca seca (nada de pontilhado no susto)
    if (Math.hypot(w[12] - L[12], w[13] - L[13], w[14] - L[14]) > 12 || Math.abs(p[5] - L[21]) > 0.02 * p[5]) jump = true;
    for (let i = 0; i < 16; i++) {
      if (Math.abs(w[i] - L[i]) > 1e-5 || Math.abs(p[i] - L[16 + i]) > 1e-6) moved = true;
      L[i] = w[i];
      L[16 + i] = p[i];
    }
    if (!moved && !this.dirty && !this.fading) return;
    this.dirty = false;
    _fr.setFromProjectionMatrix(_pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const cx = w[12];
    const cy = w[13];
    const cz = w[14];
    const ortho = (cam as THREE.OrthographicCamera).isOrthographicCamera;
    const step = this.fadeT > 0 ? dt / this.fadeT : 1;
    const st = this.stats;
    this.select(cx, cy, cz, p[5] * bufferH * this.bias, ortho, step, jump);
    // entrou no jogo, teleportou ou girou para uma mata inteira: acerta o nível AGORA, antes de desenhar
    for (let k = 0; jump && this.maxTris > 0 && k < 7 && st.tris > this.maxTris && this.gov > 0.12; k++) {
      this.gov = Math.max(0.12, this.gov * Math.max(0.6, Math.sqrt(this.maxTris / st.tris) * 0.97));
      this.select(cx, cy, cz, p[5] * bufferH * this.bias, ortho, 0, true);
    }
    for (const m of this.models) {
      for (const b of m.b) b.end();
      m.sh?.end();
    }
    this.imp?.end();
    // governador: folga larga entre descer e subir, passo pequeno (não fica piscando)
    if (this.maxTris > 0) {
      if (st.tris > this.maxTris && this.gov > 0.12) {
        this.gov = Math.max(0.12, this.gov * Math.max(0.8, Math.sqrt(this.maxTris / st.tris)));
        this.dirty = true;
      } else if (st.tris < this.maxTris * 0.6 && this.gov < 1 && !this.fading) {
        this.gov = Math.min(1, this.gov * 1.02);
        this.dirty = true;
      }
    }
    st.ms = performance.now() - t0;
  }

  /** escolhe o nível de cada objeto e enche os lotes (não envia nada para a placa) */
  private select(cx: number, cy: number, cz: number, f0: number, ortho: boolean, step: number, jump: boolean): void {
    const f = f0 * this.gov;
    const minPx = this.o.minPx ?? 1.5;
    const sd = this.o.shadowDist ?? 0;
    const band = this.o.band ?? 0;
    this.fading = 0;
    for (const m of this.models) {
      for (const b of m.b) b.n = 0;
      if (m.sh) m.sh.n = 0;
    }
    this.imp?.begin();
    const st = this.stats;
    st.full = st.near = st.imp = st.blocks = 0;
    for (const b of this.blocks.values()) {
      if (!b.ids.length) continue;
      if (b.dirty) this.rebox(b);
      const bd = b.box.distanceToPoint(_v.set(cx, cy, cz));
      const inSh = sd > 0 && bd < sd;
      const vis = bd < this.longe && _fr.intersectsBox(b.box) && !(this.hide && this.hide(b.box));
      const was = b.seen;
      b.seen = vis;
      if (!vis && !inSh) continue;
      if (vis) st.blocks++;
      for (const id of b.ids) {
        if (!this.on[id]) continue;
        const M = this.models[this.kind[id]];
        const m = M.m;
        const o = id * 16;
        const s = this.sc[id];
        const x = this.mat[o + 12];
        const y = this.mat[o + 13] + m.c.y * s;
        const z = this.mat[o + 14];
        const d = Math.max(0.1, Math.hypot(x - cx, y - cy, z - cz));
        if (inSh && M.sh && d < sd) M.sh.push(this.mat, o, this.col, id * 3, 0);
        const ate = m.ate ?? this.far;
        if (!vis) continue;
        const px = (m.r * s * f) / (ortho ? 1 : d);
        // entra e sai pela distância e pelo tamanho, sempre em rampa (o governador de triângulos não conta aqui)
        const mn = m.minPx ?? minPx;
        let e = Math.min(1, (px / this.gov - mn) / (mn * 0.5));
        // cartaz cresce do horizonte (pontilhado contra o céu aparece); malha e troca com a massa do fundo, pontilhado
        let cresce = 1;
        if (band > 0) {
          const g = Math.min(1, (ate - d) / band);
          if (this.imp && m.slot?.ready && g > 0) cresce = g * (1.6 - 0.6 * g);
          else e = Math.min(e, g);
          if (m.de) e = Math.min(e, (d - m.de) / band);
        } else if (d > ate) e = 0;
        if (e <= 0) {
          this.cur[id] = NONE;
          continue;
        }
        // escolha com folga de 14%: só volta para o mais simples quando encolheu de verdade
        const cur = this.cur[id];
        const nl = m.levels.length;
        const imp = this.imp && m.slot?.ready;
        // cartaz ainda na fila: longe, espera (e entra pontilhada); malha só para quem está perto. Nunca a mata cheia em malha
        let want = imp ? IMP : m.slot && this.imp ? NONE : nl - 1;
        for (let l = 0; l < nl; l++) {
          const th = m.levels[l].px;
          if (px >= (cur <= l ? th * 0.86 : th)) {
            want = l;
            break;
          }
        }
        if (want !== cur) {
          if ((cur === NONE && !this.wait[id]) || !was || jump || this.fadeT <= 0) {
            this.cur[id] = this.prev[id] = want;
            this.t[id] = 1;
          } else if (this.t[id] >= 1) {
            this.prev[id] = cur;
            this.cur[id] = want;
            this.t[id] = 0;
          }
        }
        this.wait[id] = want === NONE ? 1 : 0;
        if (this.t[id] < 1) {
          this.t[id] = Math.min(1, this.t[id] + step);
          if (this.t[id] < 1) this.fading++;
        }
        // na faixa pontilhada pela distância a troca de nível é invisível: não soma dois pontilhados
        if (e < 1 && this.prev[id] !== NONE) this.t[id] = 1;
        const t = this.t[id];
        // malha: confere a esfera (cartaz custa 2 triângulos, nem vale a conta)
        if (this.cur[id] !== IMP && this.cur[id] !== NONE) {
          _sp.center.set(x, y, z);
          _sp.radius = (m.r + Math.hypot(m.c.x, m.c.z)) * s;
          if (!_fr.intersectsSphere(_sp)) continue;
        }
        const k = Math.min(t, e);
        this.put(M, m, id, this.cur[id], k < 1 ? Math.max(0.004, k) : 0, cresce);
        this.probe?.(id, 2 * (px / this.gov), this.cur[id] === NONE ? 0 : (this.prev[id] === NONE ? k : e) * (this.cur[id] === IMP ? cresce : 1), x, y, z);
        if (t < 1 && e >= 1) this.put(M, m, id, this.prev[id], -Math.max(0.004, t));
      }
    }
    st.tris = st.calls = 0;
    for (const m of this.models)
      for (const b of m.b)
        if (b.n) {
          st.tris += b.n * b.tris;
          st.calls += b.meshes.length;
        }
    if (this.imp?.n) {
      st.calls++;
      st.tris += this.imp.n * 2;
    }
  }

  /**
   * Liga o campo à cena: escolhe os níveis sozinho antes de cada desenho (o jogo não precisa passar câmera).
   * Só a câmera principal conta; espelho d'água, miniatura e sombra usam a mesma escolha. `before` roda antes (fotos).
   */
  attach(sc: THREE.Scene, before?: (r: THREE.WebGLRenderer) => void): void {
    this.detach();
    const old = sc.onBeforeRender;
    const size = new THREE.Vector2();
    this.hook = { sc, old };
    sc.onBeforeRender = (r, scene, cam, ...rest) => {
      (old as (...a: unknown[]) => void).call(sc, r, scene, cam, ...rest);
      const c = cam as THREE.PerspectiveCamera;
      if (!c.isPerspectiveCamera) return;
      const now = performance.now();
      if (c !== this.main && now - this.mainT < 1000) return;
      this.main = c;
      const dt = Math.min(0.1, (now - this.clock) / 1000);
      this.mainT = this.clock = now;
      before?.(r);
      const rt = r.getRenderTarget();
      this.update(c, rt ? rt.height : r.getDrawingBufferSize(size).y, dt);
    };
  }
  detach(): void {
    if (this.hook) this.hook.sc.onBeforeRender = this.hook.old;
    this.hook = null;
  }

  private put(M: { b: Batch[] }, m: LodModel, id: number, l: number, fade: number, cresce = 1): void {
    const c = id * 3;
    const o = id * 16;
    if (l === IMP) {
      this.stats.imp++;
      this.imp!.push(m.slot!, this.mat[o + 12], this.mat[o + 13], this.mat[o + 14], this.sc[id] * cresce, this.rot[id], this.col[c], this.col[c + 1], this.col[c + 2], fade);
    } else if (l !== NONE) {
      this.stats.near++;
      if (!l) this.stats.full++;
      M.b[l].push(this.mat, o, this.col, c, fade);
    }
  }

  dispose(): void {
    this.detach();
    for (const m of this.models) {
      m.b.forEach((b) => b.dispose());
      m.sh?.dispose();
    }
    this.imp?.dispose();
    this.group.parent?.remove(this.group);
  }
}

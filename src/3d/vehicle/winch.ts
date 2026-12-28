/* ============================================================
 *  GUINCHO — cabo físico entre um veículo e o que der para prender: árvore, pedra, outro veículo ou
 *  âncora cravada no chão, passando (ou não) por roldanas. Comprimento e força têm limite; a roldana
 *  que volta para o próprio veículo dobra a força. Âncora fraca avisa por cor e solta.
 *  `Cable` é só o desenho/arrasto (verlet) e pode rodar só na tela.
 * ============================================================ */
import * as THREE from 'three';
import type { Vehicle } from './body';

export interface Anchor {
  kind: 'tree' | 'rock' | 'vehicle' | 'stake';
  pos: THREE.Vector3;
  /** quanto aguenta (N) */
  hold: number;
  /** preso a um veículo: ponto local */
  body?: Vehicle;
  local?: THREE.Vector3;
  /** referência do jogo (id da árvore, da âncora…) */
  ref?: number;
}

const _p = new THREE.Vector3();
const _q = new THREE.Vector3();
const _d = new THREE.Vector3();
const _va = new THREE.Vector3();
const _vb = new THREE.Vector3();

export class Winch {
  static readonly MAX_LEN = 46;
  /** ponta final e roldanas no caminho (na ordem, do veículo para a ponta) */
  end: Anchor | null = null;
  readonly pulleys: Anchor[] = [];
  /** cabo solto (m) */
  len = 0;
  tension = 0;
  /** 0..1 carga na âncora mais fraca (1 = vai soltar) */
  stress = 0;
  /** motor: −1 recolhe, 0 travado, 1 solta */
  reel = 0;
  maxForce = 190000;
  speed = 0.55;
  private over = 0;
  onFail: ((a: Anchor) => void) | null = null;
  constructor(
    public body: Vehicle,
    readonly hook: THREE.Vector3,
  ) {}

  get on(): boolean {
    return !!this.end;
  }
  private where(a: Anchor, out: THREE.Vector3): THREE.Vector3 {
    return a.body && a.local ? a.body.toWorld(a.local, out) : out.copy(a.pos);
  }
  /** comprimento pelo caminho todo */
  span(): number {
    if (!this.end) return 0;
    this.body.toWorld(this.hook, _p);
    let L = 0;
    for (const a of [...this.pulleys, this.end]) {
      this.where(a, _q);
      L += _p.distanceTo(_q);
      _p.copy(_q);
    }
    return L;
  }
  attach(end: Anchor, pulleys: Anchor[] = []): boolean {
    this.end = end;
    this.pulleys.length = 0;
    this.pulleys.push(...pulleys);
    const L = this.span();
    if (L > Winch.MAX_LEN) {
      this.release();
      return false;
    }
    this.len = L + 0.4;
    this.over = this.tension = this.stress = 0;
    return true;
  }
  release(): void {
    this.end = null;
    this.pulleys.length = 0;
    this.tension = this.stress = this.reel = 0;
  }
  /** aplica a força no veículo (e na outra ponta); chame antes do passo do veículo */
  apply(dt: number): void {
    const end = this.end;
    if (!end) return;
    const L = this.span();
    if (this.reel < 0 && this.tension < this.maxForce) this.len = Math.max(1.2, this.len - this.speed * dt * (1 - 0.6 * (this.tension / this.maxForce)));
    else if (this.reel > 0) this.len = Math.min(Winch.MAX_LEN, this.len + this.speed * 1.6 * dt);
    // cabo frouxo recolhe rápido até esticar
    if (this.reel < 0 && this.len > L + 0.3) this.len = Math.max(L + 0.1, this.len - 3 * dt);
    const s = L - this.len;
    if (s <= 0) {
      this.tension = 0;
      this.stress *= 1 - Math.min(1, dt * 4);
      return;
    }
    // ponta a ponta: mola dura + amortecimento pela velocidade de afastamento
    this.body.toWorld(this.hook, _p);
    const first = this.pulleys[0] ?? end;
    this.where(first, _q);
    _d.subVectors(_q, _p).normalize();
    this.body.velAt(_p, _va);
    if (first.body) first.body.velAt(_q, _vb);
    else _vb.set(0, 0, 0);
    const rate = -_va.sub(_vb).dot(_d);
    let T = Math.min(this.maxForce * 1.35, Math.max(0, s * 520000 + rate * 60000));
    T = this.tension + (T - this.tension) * Math.min(1, dt * 12);
    this.tension = T;
    // cada trecho puxa os dois pontos que liga
    this.body.push(_p, _d.multiplyScalar(T));
    const seq = [...this.pulleys, end];
    let worst = 0;
    let bad: Anchor | null = null;
    for (let i = 0; i < seq.length; i++) {
      const a = seq[i];
      this.where(a, _q);
      // na roldana o cabo puxa pelos dois lados
      let load = T;
      if (i < seq.length - 1) {
        this.where(seq[i + 1], _va);
        const u = _vb.subVectors(_p, _q).normalize().clone();
        load = T * u.add(_d.subVectors(_va, _q).normalize()).length();
      }
      if (a.body) {
        a.body.push(_q, _d.subVectors(_p, _q).normalize().multiplyScalar(T));
        if (i < seq.length - 1) a.body.push(_q, _d.subVectors(_va, _q).normalize().multiplyScalar(T));
      } else {
        const k = load / a.hold;
        if (k > worst) {
          worst = k;
          bad = a;
        }
      }
      _p.copy(_q);
    }
    this.stress = worst;
    this.over = worst > 1 ? this.over + dt * worst : Math.max(0, this.over - dt);
    if (this.over > 0.9 && bad) {
      const a = bad;
      this.release();
      this.onFail?.(a);
    }
  }
}

/** cabo visível: pontos com peso que arrastam no chão entre as pontas dadas */
export class Cable {
  readonly p: Float32Array;
  private o: Float32Array;
  constructor(readonly n = 18) {
    this.p = new Float32Array(n * 3);
    this.o = new Float32Array(n * 3);
  }
  reset(a: THREE.Vector3, b: THREE.Vector3): void {
    for (let i = 0; i < this.n; i++) {
      const t = i / (this.n - 1);
      for (let k = 0; k < 3; k++) this.p[i * 3 + k] = this.o[i * 3 + k] = a.getComponent(k) * (1 - t) + b.getComponent(k) * t;
    }
  }
  /** a, b = pontas; len = cabo solto entre elas; ground(x,z) = altura do chão */
  step(dt: number, a: THREE.Vector3, b: THREE.Vector3, len: number, ground: (x: number, z: number) => number): void {
    const p = this.p;
    const o = this.o;
    const n = this.n;
    const g = 9.8 * dt * dt;
    for (let i = 1; i < n - 1; i++) {
      const c = i * 3;
      for (let k = 0; k < 3; k++) {
        const v = (p[c + k] - o[c + k]) * 0.96;
        o[c + k] = p[c + k];
        p[c + k] += v - (k === 1 ? g : 0);
      }
    }
    const seg = Math.max(len, a.distanceTo(b)) / (n - 1);
    for (let it = 0; it < 10; it++) {
      p[0] = a.x;
      p[1] = a.y;
      p[2] = a.z;
      p[n * 3 - 3] = b.x;
      p[n * 3 - 2] = b.y;
      p[n * 3 - 1] = b.z;
      for (let i = 0; i < n - 1; i++) {
        const c = i * 3;
        const dx = p[c + 3] - p[c];
        const dy = p[c + 4] - p[c + 1];
        const dz = p[c + 5] - p[c + 2];
        const d = Math.hypot(dx, dy, dz) || 1e-6;
        const e = ((d - seg) / d) * 0.5;
        if (i > 0) {
          p[c] += dx * e;
          p[c + 1] += dy * e;
          p[c + 2] += dz * e;
        }
        if (i < n - 2) {
          p[c + 3] -= dx * e;
          p[c + 4] -= dy * e;
          p[c + 5] -= dz * e;
        }
      }
    }
    for (let i = 1; i < n - 1; i++) {
      const c = i * 3;
      const y = ground(p[c], p[c + 2]) + 0.03;
      if (p[c + 1] < y) {
        p[c + 1] = y;
        // atrito no chão
        o[c] += (p[c] - o[c]) * 0.5;
        o[c + 2] += (p[c + 2] - o[c + 2]) * 0.5;
      }
    }
  }
}

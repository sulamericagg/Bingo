/* ============================================================
 *  BLOOP PINK — abrir e fechar caixa de papelão, com peso:
 *  a mão puxa a fita, que descola em arco ao longo da caixa; as abas compridas abrem uma de cada
 *  vez, depois as curtas, cada uma com um balanço pequeno no fim. Fechar é o caminho de volta.
 *   · AbreCaixa: a linha do tempo (serve para a caixa na mão, na mesa da Fábrica e a do móvel novo);
 *   · MaosCaixa: as duas mãos e os braços em 1ª pessoa, que seguram a caixa e seguem fita e abas.
 * ============================================================ */
import * as THREE from 'three';
import { sfx } from '../../audio';
import { mySpec, paperBodyColor } from '../../3d/paper/paperAvatar';
import { BOX_D, BOX_H, BOX_W, setFlap } from './caixas';
import type { Kit } from './mats';
import { Builder } from './shapes';

const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (v: number) => {
  const k = clamp(v);
  return k * k * (3 - 2 * k);
};
/** janela suave: sobe em a, desce em b */
const win = (t: number, a: number, b: number, q = 0.08) => smooth((t - a) / q) * (1 - smooth((t - b) / q));
/** aba com peso: demora a sair, passa um pouco do fim e assenta */
const swing = (u: number) => {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  const v = u ** 1.35;
  return 1 - Math.exp(-6.2 * v) * Math.cos(6.6 * v);
};
/** linha do tempo de abrir (s): [aba, começo, fim]; 1 = comprida de trás, 0 = da frente, 2 e 3 = curtas */
const TAPE: [number, number] = [0.18, 0.54];
const ABAS: [number, number, number][] = [
  [1, 0.52, 0.94],
  [0, 0.66, 1.06],
  [2, 0.84, 1.2],
  [3, 0.9, 1.24],
];
const DESCE = 1.1;
export const ABRE_T = 1.34;

/* ------------------------------ fita ------------------------------ */
const SEG = 30;
const TW = 0.066;
const LEN = BOX_D + 0.07;
/** fita colada no meio da caixa: a ponta sai da beirada da frente e descola até o fundo, puxada para quem abre
 *  (a mão nunca precisa passar por cima da caixa) */
class Fita {
  readonly mesh: THREE.Mesh;
  /** ponta solta, onde a mão puxa (espaço da caixa) */
  readonly end = new THREE.Vector3();
  private p: Float32Array;
  constructor(mat: THREE.Material) {
    const g = new THREE.PlaneGeometry(TW, 1, 1, SEG);
    this.p = g.getAttribute('position').array as Float32Array;
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.set(0);
  }
  /** s = quanto já descolou (0..1); depois de 1 a tira fica solta na mão */
  set(s: number): void {
    const top = BOX_H / 2 + 0.0145;
    const z0 = -BOX_D / 2 - 0.035;
    const zc = z0 + clamp(s) * LEN;
    const put = (i: number, y: number, zz: number, w = 1) => {
      const z = -zz;
      for (let k = 0; k < 2; k++) {
        const o = (i * 2 + k) * 3;
        this.p[o] = (k ? -0.5 : 0.5) * TW * w;
        this.p[o + 1] = y;
        this.p[o + 2] = z;
      }
    };
    // colada: segue o tampo e dobra nas duas beiradas
    const flat = (z: number): [number, number] => {
      const h = BOX_D / 2 + 0.002;
      if (Math.abs(z) <= h) return [top, z];
      return [top - (Math.abs(z) - h), Math.sign(z) * h];
    };
    const n = Math.round(clamp(s) * SEG);
    for (let i = n; i <= SEG; i++) put(i, ...flat(n === SEG ? z0 + LEN : zc + ((i - n) / Math.max(1, SEG - n)) * (z0 + LEN - zc)));
    // solta: sai do ponto de contato fazendo uma curva para cima e para a frente
    let [y, z] = flat(zc);
    let a = 0;
    // volta por cima, esticada na direção de quem puxa: a mão fica perto da beirada da frente
    const vis = clamp(s) * LEN * 0.86;
    const d = n ? vis / n : 0;
    for (let i = n - 1; i >= 0; i--) {
      a += (2.72 - a) * Math.min(1, d * 26);
      y += Math.sin(a) * d;
      z += Math.cos(a) * d;
      put(i, y, z, 1 - 0.16 * Math.sin((i / Math.max(1, n)) * Math.PI));
    }
    this.end.set(0, y, -z);
    const g = this.mesh.geometry;
    g.getAttribute('position').needsUpdate = true;
    g.computeVertexNormals();
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
  }
}

/* ------------------------------ linha do tempo ------------------------------ */
export class AbreCaixa {
  t = 0;
  /** 0 = posição de carregar, 1 = no meio da tela */
  lift = 0;
  readonly fita: Fita;
  /** peso da mão direita na fita */
  tapeK = 0;
  private played = new Set<string>();
  constructor(
    readonly g: THREE.Object3D,
    tape: THREE.Material,
    readonly mode: 'open' | 'close' | 'fold',
    private onEnd?: () => void,
    private vol = 0,
  ) {
    this.fita = new Fita(tape);
    // 'fold' só dobra as abas, sem fita (caixa vazia indo para o lixo)
    if (mode !== 'fold') g.add(this.fita.mesh);
    this.pose(mode === 'open' ? 0 : ABRE_T);
  }
  get done(): boolean {
    return this.t >= ABRE_T;
  }
  /** instante na linha de abrir (fechar corre ao contrário) */
  get at(): number {
    return this.mode === 'open' ? this.t : ABRE_T - this.t;
  }
  private snd(id: string, when: number, play: () => void): void {
    if (this.played.has(id) || (this.mode === 'open' ? this.at < when : this.at > when)) return;
    this.played.add(id);
    play();
  }
  /** true = acabou */
  step(dt: number): boolean {
    if (this.done) return true;
    this.t = Math.min(ABRE_T, this.t + dt * (this.mode === 'fold' ? 2.6 : 1));
    this.pose(this.at);
    const db = this.vol;
    if (this.mode === 'open') this.snd('fita', TAPE[0], () => sfx.play('rip', { db }));
    else if (this.mode === 'close') this.snd('fita', TAPE[1], () => sfx.play('tape', { db }));
    for (const [i, a, b] of ABAS) this.snd('a' + i, this.mode === 'open' ? a + 0.1 : (a + b) / 2 - 0.1, () => sfx.play('fold', { db: db + (i > 1 ? -5 : 0), rate: 1 + (i > 1 ? 0.25 : 0) + i * 0.04 }));
    if (this.done) this.finish();
    return this.done;
  }
  private ended = false;
  private finish(): void {
    if (this.ended) return;
    this.ended = true;
    this.fita.dispose();
    this.onEnd?.();
  }
  /** tocou de novo: vai direto ao fim */
  skip(): void {
    if (this.done) return;
    this.t = ABRE_T;
    this.pose(this.at);
    this.finish();
  }
  /** a caixa saiu da mão no meio: para sem deixar fita para trás */
  stop(): void {
    this.t = ABRE_T;
    this.ended = true;
    this.pose(this.at);
    this.fita.dispose();
  }
  private pose(t: number): void {
    this.lift = smooth(t / 0.2) * (1 - smooth((t - DESCE) / (ABRE_T - DESCE)));
    const u = (t - TAPE[0]) / (TAPE[1] - TAPE[0]);
    this.fita.set(smooth(clamp(u) * 0.5 + clamp(u) ** 2 * 0.5));
    this.tapeK = win(t, 0.08, TAPE[1] + 0.03, 0.09);
    // descolou inteira: sai na mão, para o lado, e some embaixo da tela
    const f = clamp((t - TAPE[1]) / 0.3);
    const m = this.fita.mesh;
    m.visible = f < 1;
    m.position.set(f * 0.4, f * 0.05 - f * f * 0.45, f * 0.3);
    m.rotation.set(0, 0, -f * 1.3);
    m.scale.setScalar(1 - 0.5 * f * f);
    for (const [i, a, b] of ABAS) setFlap(this.g, i, this.mode === 'open' ? swing((t - a) / (b - a)) : smooth((t - a) / (b - a)));
  }
}

/* ------------------------------ mãos ------------------------------ */
/** mão gordinha do Bloop: palma, três dedos e polegar (dedos para −z, dorso para +y) */
export function maoBloop(skin: THREE.Material, side: number): THREE.Group {
  const b = new Builder();
  b.add(new THREE.SphereGeometry(0.05, 18, 14), skin, 0, 0, 0, 0, 0, 0, 1, 0.66, 1.08);
  for (let i = -1; i <= 1; i++) {
    const l = i ? 0.03 : 0.036;
    b.add(new THREE.CapsuleGeometry(0.0155, l, 5, 10).rotateX(Math.PI / 2), skin, i * 0.029, 0.004, -0.058, -0.22, i * -0.12, 0);
    b.add(new THREE.CapsuleGeometry(0.0145, 0.018, 5, 10).rotateX(Math.PI / 2), skin, i * 0.032, -0.008, -0.088, -0.75, i * -0.1, 0);
  }
  b.add(new THREE.CapsuleGeometry(0.0165, 0.03, 5, 10).rotateX(Math.PI / 2), skin, -side * 0.05, -0.006, -0.03, 0, side * 0.55, 0);
  const g = new THREE.Group();
  g.add(b.build({ shadow: false }));
  return g;
}
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _l = new THREE.Vector3();
const _d = new THREE.Vector3();
const ANEIS = 14;
const LADO = 12;
/** braço numa curva só, do punho ao ombro: sai reto da mão, sem quina no punho nem no cotovelo */
class Braco {
  readonly mesh: THREE.Mesh;
  private pos: THREE.BufferAttribute;
  private nor: THREE.BufferAttribute;
  private c = new THREE.CubicBezierCurve3();
  private n = new THREE.Vector3();
  private bi = new THREE.Vector3();
  constructor(skin: THREE.Material) {
    const g = new THREE.BufferGeometry();
    const n = (ANEIS + 1) * LADO;
    g.setAttribute('position', (this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3)));
    g.setAttribute('normal', (this.nor = new THREE.BufferAttribute(new Float32Array(n * 3), 3)));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    const ix: number[] = [];
    for (let i = 0; i < ANEIS; i++)
      for (let j = 0; j < LADO; j++) {
        const [a, b] = [i * LADO + j, i * LADO + ((j + 1) % LADO)];
        ix.push(a, b, a + LADO, b, b + LADO, a + LADO);
      }
    g.setIndex(ix);
    this.mesh = new THREE.Mesh(g, skin);
    this.mesh.frustumCulled = false;
  }
  /** punho, cotovelo e ombro: dois trechos retos com a dobra arredondada no cotovelo */
  set(p: THREE.Vector3, el: THREE.Vector3, om: THREE.Vector3): void {
    this.c.v0.copy(p);
    this.c.v1.copy(p).lerp(el, 0.9);
    this.c.v2.copy(om).lerp(el, 0.9);
    this.c.v3.copy(om);
    for (let i = 0; i <= ANEIS; i++) {
      const t = i / ANEIS;
      this.c.getPoint(t, _b);
      this.c.getTangent(t, _d);
      // referência fixa (o braço nunca aponta de lado para a câmera por inteiro)
      this.n.set(0.15, 1, 0.35);
      this.n.addScaledVector(_d, -this.n.dot(_d)).normalize();
      this.bi.crossVectors(_d, this.n).normalize();
      const r = 0.032 + 0.013 * Math.min(1, t * 1.5);
      for (let j = 0; j < LADO; j++) {
        const k = (j / LADO) * Math.PI * 2;
        const [cs, sn] = [Math.cos(k), Math.sin(k)];
        const [x, y, z] = [this.n.x * cs + this.bi.x * sn, this.n.y * cs + this.bi.y * sn, this.n.z * cs + this.bi.z * sn];
        const o = i * LADO + j;
        this.nor.setXYZ(o, x, y, z);
        this.pos.setXYZ(o, _b.x + x * r, _b.y + y * r, _b.z + z * r);
      }
    }
    this.pos.needsUpdate = this.nor.needsUpdate = true;
  }
}
const ZERO = new THREE.Quaternion();
const TIP = new THREE.Vector3(0, -0.02, -0.1);

export class MaosCaixa {
  readonly root = new THREE.Group();
  private h: { side: number; hand: THREE.Group; arm: Braco; p: THREE.Vector3; q: THREE.Quaternion }[] = [];
  constructor(kit: Kit) {
    const col = paperBodyColor(mySpec());
    const skin = kit.plain('braco' + col, col, 0.55, 0, { envK: 0.5 });
    for (const side of [-1, 1]) {
      const hand = maoBloop(skin, side);
      const arm = new Braco(skin);
      this.root.add(hand, arm.mesh);
      this.h.push({ side, hand, arm, p: new THREE.Vector3(), q: new THREE.Quaternion() });
    }
    this.root.visible = false;
  }
  /** `box` já posicionada no mesmo espaço (o da câmera) */
  update(box: THREE.Object3D, an: AbreCaixa | null): void {
    this.root.visible = true;
    box.updateMatrix();
    const flaps = box.userData.flaps as { o: THREE.Object3D }[] | undefined;
    const t = an ? an.at : -1;
    for (const h of this.h) {
      const s = h.side;
      // pegada: palma na lateral, dedos por baixo da quina
      const curta = flaps?.[s > 0 ? 2 : 3]?.o;
      const aberta = curta ? Math.min(1, -curta.rotation.x / 3) : 0;
      // fechada: mãos altas nas laterais; aberta: descem, embaixo das abas curtas
      h.p.set(s * (BOX_W / 2 + 0.034), 0.03 - 0.1 * aberta, 0.1);
      h.q.setFromEuler(_e.set(0.35, 0, -s * (Math.PI / 2 + 0.12), 'ZYX'));
      let over = 0;
      const follow = (p: THREE.Vector3, rx: number, ry: number, rz: number, k: number) => {
        if (k <= 0) return;
        over = Math.max(over, k);
        _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ'));
        _b.copy(TIP).applyQuaternion(_q);
        h.p.lerp(_a.copy(p).sub(_b), k);
        h.q.slerp(_q, k);
      };
      if (an) {
        const tip = (i: number, x = 0) => {
          const o = flaps?.[i]?.o;
          if (!o) return new THREE.Vector3();
          o.updateMatrix();
          return new THREE.Vector3(x, 0.012, 0.165).applyMatrix4(o.matrix);
        };
        if (s > 0) {
          const e = an.fita.end.clone().applyMatrix4(((an.fita.mesh.updateMatrix(), an.fita.mesh.matrix)));
          follow(e, -0.35, 0.15, -0.2, an.tapeK);
          follow(tip(1, -0.07), 0.35, 0.1, 0, win(t, 0.56, 0.68));
          follow(tip(2), 0.1, 0.35, -0.3, win(t, 0.86, 0.98));
        } else {
          follow(tip(0, 0.13), 0.1, -0.2, 0, win(t, 0.66, 0.74, 0.07));
          follow(tip(3), 0.1, -0.35, 0.3, win(t, 0.92, 1.04));
        }
      }
      h.hand.position.copy(h.p).applyMatrix4(box.matrix);
      h.hand.quaternion.copy(box.quaternion).multiply(h.q);
      // ombro parado, fora da tela, embaixo e do lado; braço e antebraço do mesmo tamanho, cotovelo para baixo e para fora
      const ombro = _s.set(s * 0.34, -0.56, -0.24);
      const punho = () => _a.set(0, 0.004, 0.04).applyQuaternion(h.hand.quaternion).add(h.hand.position);
      const cotovelo = () => {
        const d = _d.subVectors(ombro, _a);
        const D = d.length();
        const lado = Math.max(0.36, D * 0.53);
        const alt = Math.sqrt(Math.max(0, lado * lado - (D * D) / 4));
        // direção da dobra: para fora e um pouco para baixo, sem a parte ao longo do braço
        const n = _b.set(s, -0.35, 0.1);
        d.divideScalar(D);
        n.addScaledVector(d, -n.dot(d)).normalize();
        return _l.copy(_a).addScaledVector(d, D / 2).addScaledVector(n, alt);
      };
      punho();
      let el = cotovelo();
      // a mão acompanha o antebraço (o punho não quebra), girando em volta da ponta dos dedos
      const ponta = TIP.clone().applyQuaternion(h.hand.quaternion).add(h.hand.position);
      _d.set(0, 0, 1).applyQuaternion(h.hand.quaternion);
      _q.setFromUnitVectors(_d, _b.subVectors(el, _a).normalize());
      _q.slerp(ZERO, 1 - (0.35 + 0.45 * over));
      h.hand.quaternion.premultiply(_q);
      h.hand.position.copy(ponta).sub(_b.copy(TIP).applyQuaternion(h.hand.quaternion));
      punho();
      el = cotovelo();
      h.arm.set(_a, el, ombro);
    }
  }
  hide(): void {
    this.root.visible = false;
  }
}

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
/** fita colada no meio da caixa que descola de trás para a frente */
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
    const top = BOX_H / 2 + 0.0075;
    const z0 = -BOX_D / 2 - 0.035;
    const zc = z0 + clamp(s) * LEN;
    const put = (i: number, y: number, z: number, w = 1) => {
      for (let k = 0; k < 2; k++) {
        const o = (i * 2 + k) * 3;
        this.p[o] = (k ? 0.5 : -0.5) * TW * w;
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
    // o que já saiu vai se amassando dentro da mão: só um palmo fica esticado
    const free = clamp(s) * LEN;
    const vis = free < 0.15 ? free : 0.15 + (free - 0.15) * 0.12;
    const d = n ? vis / n : 0;
    for (let i = n - 1; i >= 0; i--) {
      a += (1.3 - a) * Math.min(1, d * 34);
      y += Math.sin(a) * d;
      z += Math.cos(a) * d;
      put(i, y, z, 1 - 0.16 * Math.sin((i / Math.max(1, n)) * Math.PI));
    }
    this.end.set(0, y, z);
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
    m.position.set(f * 0.42, f * 0.06 - f * f * 0.42, f * 0.2);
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
const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _l = new THREE.Vector3();
const _d = new THREE.Vector3();
/** cilindro de 1 m esticado de a até b (a junta continua redonda) */
function stretch(m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3): void {
  _d.subVectors(b, a);
  const len = Math.max(0.01, _d.length());
  m.position.copy(a);
  m.scale.set(1, len, 1);
  m.children[0].scale.set(1, 1 / len, 1);
  m.quaternion.setFromUnitVectors(UP, _d.divideScalar(len));
}
const TIP = new THREE.Vector3(0, -0.02, -0.1);

export class MaosCaixa {
  readonly root = new THREE.Group();
  private h: { side: number; hand: THREE.Group; arm: THREE.Mesh; up: THREE.Mesh; p: THREE.Vector3; q: THREE.Quaternion }[] = [];
  constructor(kit: Kit) {
    const col = paperBodyColor(mySpec());
    const skin = kit.plain('braco' + col, col, 0.55, 0, { envK: 0.5 });
    for (const side of [-1, 1]) {
      const hand = maoBloop(skin, side);
      const seg = (r1: number, r0: number) => {
        const a = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, 1, 16, 1, true).translate(0, 0.5, 0), skin);
        // punho e cotovelo arredondados
        a.add(new THREE.Mesh(new THREE.SphereGeometry(r0, 14, 10), skin));
        return a;
      };
      const arm = seg(0.041, 0.034);
      const up = seg(0.046, 0.041);
      this.root.add(hand, arm, up);
      this.h.push({ side, hand, arm, up, p: new THREE.Vector3(), q: new THREE.Quaternion() });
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
      h.p.set(s * (BOX_W / 2 + 0.034), 0.075 - 0.15 * aberta, 0.03);
      h.q.setFromEuler(_e.set(0.25, 0, -s * (Math.PI / 2 + 0.12), 'ZYX'));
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
          follow(tip(1, -0.1), 0.35, 0.1, 0, win(t, 0.56, 0.7));
          follow(tip(2), 0.1, -0.9, -0.3, win(t, 0.84, 0.98));
        } else {
          follow(tip(0, 0.1), -0.7, -0.15, 0, win(t, 0.64, 0.78));
          follow(tip(3), 0.1, 0.9, 0.3, win(t, 0.9, 1.04));
        }
      }
      h.hand.position.copy(h.p).applyMatrix4(box.matrix);
      h.hand.quaternion.copy(box.quaternion).multiply(h.q);
      // antebraço: do punho até o cotovelo, fora do quadro
      _a.set(0, 0.004, 0.045).applyQuaternion(h.hand.quaternion).add(h.hand.position);
      const ombro = _s.set(s * 0.46, -0.78, -0.52);
      // com a mão em cima da caixa o cotovelo sai para o lado (o braço nunca atravessa o papelão)
      const el = _l.copy(_a).lerp(ombro, 0.42);
      el.lerp(_b.set(s * (BOX_W / 2 + 0.13), Math.max(_a.y - 0.05, box.position.y + 0.08), Math.min(_a.z + 0.1, -0.8)), over);
      stretch(h.arm, _a, el);
      stretch(h.up, el, ombro);
    }
  }
  hide(): void {
    this.root.visible = false;
  }
}

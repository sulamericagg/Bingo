/* ============================================================
 *  MÃOS E BRAÇOS (1ª pessoa e bonecos): luva de trabalho fechada numa empunhadura e braço de
 *  dois ossos por cinemática inversa (ombro fixo → cotovelo → punho).
 *  Mão: origem no centro da empunhadura; o cabo passa pelo eixo x; punho em −z; dorso em +y;
 *  polegar para dentro (−x na esquerda, +x na direita). gripTo() monta essa base a partir de
 *  "para onde aponta o polegar" e "para onde sai o punho".
 * ============================================================ */
import * as THREE from 'three';
import { lod } from './level';
import { S, solidMat } from './mats';
import { geom, type Mb, type P2, type P3 } from './mb';
import { aim } from './parts';

const GEO = new Map<string, THREE.BufferGeometry>();
const WRIST = new THREE.Vector3(0, 0.012, -0.105);
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _s = new THREE.Vector3();
const _w = new THREE.Vector3();
const _e = new THREE.Vector3();
const _f = new THREE.Vector3();
const _g = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();

/** luva fechada; s = 1 esquerda, −1 direita; r = raio do cabo; color = cor do jogador (dorso) */
function glove(b: Mb, s: number, r: number, color: number, open = false, drive = false): void {
  const skin = [0.78, 0, 0.12, 0.05] as const;
  // no volante: couro de uma cor só, um pouco mais claro na palma
  const tan = drive ? new THREE.Color(color).multiplyScalar(1.25).getHex() : 0xd9a866;
  const fr = 0.0132;
  const R = r + fr;
  const at = (a: number, k = R): P2 => [Math.sin(a) * k, Math.cos(a) * k]; // [y, z], a = 0 na frente (+z)
  // palma: do punho aos nós dos dedos
  const ring = (z: number, w: number, h: number, y: number): P3[] => {
    const n = b.lo ? 8 : 14;
    return Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      return [Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.7 * w, y + Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.8 * h, z] as P3;
    });
  };
  b.use(skin, color);
  if (drive) b.loft([ring(-0.13, 0.031, 0.025, 0.012), ring(-0.112, 0.03, 0.023, 0.012)], 70);
  b.loft([ring(-0.112, 0.029, 0.021, 0.012), ring(-0.09, 0.034, 0.022, 0.014), ring(-0.06, 0.047, 0.023, 0.018), ring(-0.03, 0.051, 0.021, R * 0.72 + 0.008), ring(-0.006, 0.05, 0.016, R * 0.94)], 70);
  // palma por baixo (couro) e reforço nos nós
  b.use(skin, tan);
  b.loft([ring(-0.085, 0.03, 0.012, 0.0), ring(-0.055, 0.043, 0.015, -0.002), ring(-0.026, 0.045, 0.012, -R * 0.35)], 70);
  b.box(0.088, 0.012, 0.022, 0, R + 0.011, -0.01, 0.005, -0.25);
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.0245;
    const k = [0.9, 1, 1.02, 0.94][s > 0 ? i : 3 - i];
    const pts: P3[] = [];
    const n = b.lo ? 5 : 9;
    for (let j = 0; open && j <= n; j++) {
      // mão aberta: dedos juntos, esticados, com a curva de quem empurra ou segura água
      const q = j / n;
      pts.push([x * (1 - 0.1 * q), R * 0.94 - 0.03 * q * q, -0.004 + q * 0.082 * k]);
    }
    for (let j = 0; !open && j <= n; j++) {
      const a = 1.75 - (j / n) * 3.5 * k;
      const [y, z] = at(a, R * (1 + 0.1 * Math.cos(a * 2)));
      pts.push([x * (1 - 0.06 * (j / n)), y, z]);
    }
    b.use(skin, color).tube(pts.slice(0, Math.ceil(n * 0.45) + 1), fr, b.lo ? 6 : 9, 2);
    b.use(skin, tan).tube(pts.slice(Math.ceil(n * 0.45)), fr * 0.97, b.lo ? 6 : 9, 2);
    b.ball(fr * 0.97, ...pts[n], 8);
    b.fine(() => b.use(skin, color).ball(fr * 1.1, ...pts[1], 9).ball(fr * 1.06, ...pts[4], 9));
  }
  // polegar: abraça por baixo, para dentro
  const t: P3[] = drive ? [[-s * 0.034, -0.002, -0.068], [-s * 0.05, -0.008, -0.066], [-s * 0.066, -0.01, -0.035 - R], [-s * 0.086, -0.008, -0.045 - R], [-s * 0.102, -0.004, -0.05 - R]] : open ? [[-s * 0.034, 0.002, -0.066], [-s * 0.055, 0.004, -0.042], [-s * 0.068, 0.008, -0.018], [-s * 0.07, 0.01, 0.004], [-s * 0.066, 0.009, 0.02]] : [[-s * 0.034, -0.004, -0.066], [-s * 0.052, -0.012, -0.036], [-s * 0.052, -R * 0.86, -R * 0.45], [-s * 0.036, -R * 1.02, R * 0.25], [-s * 0.018, -R * 0.9, R * 0.62]];
  b.use(skin, tan).tube(t, 0.0152, b.lo ? 6 : 10, 4);
  b.ball(0.0152, ...t[4], 8).ball(0.0168, ...t[1], 9);
  if (drive) return;
  // punho: elástico e velcro
  b.use([0.85, 0, 0, 0.05], 0x2b2d31).loft([ring(-0.135, 0.034, 0.027, 0.012), ring(-0.128, 0.036, 0.029, 0.012), ring(-0.108, 0.034, 0.026, 0.012), ring(-0.102, 0.03, 0.022, 0.012)], 60);
  b.fine(() => b.use(S.plastic, 0xe8e2d2).box(0.03, 0.004, 0.02, 0, 0.0405, -0.119, 0.0015));
}
/** segmento de manga (0..1 em y), raio a → b com dobras */
function sleeve(b: Mb, a: number, c: number, color: number, cuff: boolean, folds = 1): void {
  const n = b.lo ? 8 : 14;
  const rows = b.lo ? 16 : 40;
  b.use([0.92, 0, 0, 0.06], color);
  b.surf((u, v) => {
    const an = v * Math.PI * 2;
    // dobras do pano: apertadas perto do punho e do cotovelo, largas no meio
    const near = Math.exp(-(((u - 0.86) / 0.2) ** 2)) + 0.8 * Math.exp(-((u / 0.22) ** 2));
    const fold = folds * (b.lo ? 0.5 : 1) * (0.0045 + 0.0055 * near) * Math.sin(u * 30 + Math.sin(an * 2 + u * 5) * 2.2);
    const r = a + (c - a) * u + fold + 0.006 * Math.sin(u * Math.PI);
    return [Math.cos(an) * r, u, Math.sin(an) * r];
  }, rows, n, { crease: 80 });
  if (cuff) {
    b.use([0.92, 0, 0, 0.04], new THREE.Color(color).multiplyScalar(0.72).getHex()).lathe([[c * 0.95, 0.9], [c * 1.16, 0.905], [c * 1.2, 0.95], [c * 1.16, 0.995], [c * 0.8, 1.0], [c * 0.6, 0.97]], 'y', 0, 0, 0, n);
  }
}
function mesh(key: string, fn: (b: Mb) => void): THREE.Mesh {
  const k = key + lod();
  let g = GEO.get(k);
  if (!g) GEO.set(k, (g = geom(fn, lod(), 0.002)));
  const m = new THREE.Mesh(g, solidMat());
  m.castShadow = true;
  return m;
}
export function handMesh(s: 1 | -1, color: number, r = 0.018, open = false, drive = false): THREE.Mesh {
  return mesh(`h${s}|${color}|${r}|${open ? 1 : 0}${drive ? 'v' : ''}`, (b) => glove(b, s, r, color, open, drive));
}
/** orienta a mão: polegar aponta para `thumb`, o punho sai para `wrist` (vetores no referencial do pai) */
export function gripTo(o: THREE.Object3D, s: 1 | -1, p: P3 | THREE.Vector3, thumb: P3, wrist: P3): void {
  if (Array.isArray(p)) o.position.set(...p);
  else o.position.copy(p);
  _x.set(...thumb).normalize().multiplyScalar(-s);
  _z.set(...wrist).normalize().negate();
  _y.crossVectors(_z, _x).normalize();
  _z.crossVectors(_x, _y);
  _m.makeBasis(_x, _y, _z);
  o.quaternion.setFromRotationMatrix(_m);
}

/** dois braços com luva: cada mão segue um alvo; o cotovelo se resolve sozinho */
export class Arms {
  readonly group = new THREE.Group();
  readonly hand: [THREE.Object3D, THREE.Object3D];
  private fore: THREE.Mesh[] = [];
  private up: THREE.Mesh[] = [];
  /** maior dobra de pulso do último quadro (rad) */
  bend = 0;
  /** ombros (esquerdo, direito) no referencial do grupo */
  readonly sh: [THREE.Vector3, THREE.Vector3];
  constructor(
    color: number,
    shoulders: [P3, P3],
    private la = 0.32,
    private lb = 0.3,
    readonly k = 1.15,
    grip = 0.018,
    /** mãos abertas (nadar, água em concha) */
    open = false,
    // camisa jeans de trabalho; a cor do jogador fica na luva
    shirt = 0x3f5f88,
    /** no volante, vistos de perto: pulso em linha (a mão gira na empunhadura até o punho apontar para o cotovelo) */
    readonly natural = false,
  ) {
    this.sh = [new THREE.Vector3(...shoulders[0]), new THREE.Vector3(...shoulders[1])];
    const mk = (s: 1 | -1) => {
      const h = new THREE.Group();
      const g = handMesh(s, color, grip / k, open, natural);
      g.scale.setScalar(k);
      h.add(g);
      const f = natural ? mesh(`fv|${shirt}`, (b) => sleeve(b, 0.049, 0.042, shirt, true, 0.55)) : mesh(`f|${shirt}`, (b) => sleeve(b, 0.05, 0.037, shirt, true));
      const u = natural ? mesh(`uv|${shirt}`, (b) => sleeve(b, 0.056, 0.049, shirt, false, 0.4)) : mesh(`u|${shirt}`, (b) => sleeve(b, 0.062, 0.053, shirt, false));
      const er = natural ? 0.0495 : 0.0525;
      const elbow = mesh(`e|${shirt}|${er}`, (b) => b.use([0.92, 0, 0, 0.06], shirt).ball(er, 0, 0, 0, 14));
      f.add(elbow);
      this.fore.push(f);
      this.up.push(u);
      this.group.add(h, f, u);
      return h;
    };
    this.hand = [mk(1), mk(-1)];
    this.group.traverse((o) => {
      o.frustumCulled = false;
    });
  }
  /** depois de pôr as mãos (hand[i].position/quaternion), dobra os braços */
  solve(): void {
    this.bend = 0;
    for (let i = 0; i < 2; i++) {
      if (this.natural) {
        const q = this.hand[i].quaternion;
        _g.set(1, 0, 0).applyQuaternion(q);
        for (let n = 0; n < 3; n++) {
          this.arm(i);
          // punho → cotovelo: o que corre ao longo do cabo é dobra de pulso; o resto a mão resolve girando nele
          _f.subVectors(_e, _w).normalize();
          const d = Math.asin(Math.max(-1, Math.min(1, _f.dot(_g))));
          // de tão perto da câmera, dobra pequena já parece quebrada: quase tudo vira inclinação da mão no aro
          const lean = Math.max(-0.7, Math.min(0.7, d));
          _f.addScaledVector(_g, -_f.dot(_g)).normalize();
          const c = Math.cos(lean);
          const n1 = Math.sin(lean);
          _x.copy(_g).multiplyScalar(c).addScaledVector(_f, -n1);
          _z.copy(_f).multiplyScalar(-c).addScaledVector(_g, -n1);
          _y.crossVectors(_z, _x);
          q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
          if (n === 2) this.bend = Math.max(this.bend, Math.abs(d - lean));
        }
      }
      this.arm(i);
    }
  }
  private arm(i: number): void {
    const s = i ? -1 : 1;
    const h = this.hand[i];
    const S0 = this.sh[i];
    _w.copy(WRIST).multiplyScalar(this.k).applyQuaternion(h.quaternion).add(h.position);
    _s.subVectors(_w, S0);
    const d0 = _s.length();
    // braço curto demais: cresce um pouco em vez de soltar a mão
    const g = Math.max(1, d0 / (this.la + this.lb) + 0.015);
    const a = this.la * g;
    const b = this.lb * g;
    const d = Math.max(0.05, d0);
    const c = Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d)));
    _s.multiplyScalar(1 / d);
    // cotovelo para baixo e para fora
    if (this.natural) _e.set(s, -0.55, 0);
    else _e.set(s * 0.55, -1, -0.1);
    _e.addScaledVector(_s, -_e.dot(_s)).normalize();
    _e.multiplyScalar(a * Math.sqrt(1 - c * c)).addScaledVector(_s, a * c).add(S0);
    aim(this.up[i], S0.x, S0.y, S0.z, _e.x, _e.y, _e.z);
    this.up[i].scale.set(1, _e.distanceTo(S0), 1);
    aim(this.fore[i], _e.x, _e.y, _e.z, _w.x, _w.y, _w.z);
    const L = _e.distanceTo(_w) + (this.natural ? 0.04 : 0.012);
    this.fore[i].scale.set(1, L, 1);
    this.fore[i].children[0].scale.set(1, 1 / L, 1);
  }
  /** põe a mão i (0 esq., 1 dir.) no nó `o` (que já tem a base de gripTo), convertido para o grupo */
  follow(i: 0 | 1, o: THREE.Object3D, soft = 1): void {
    o.updateWorldMatrix(true, false);
    this.group.updateWorldMatrix(true, false);
    _m.copy(this.group.matrixWorld).invert().multiply(o.matrixWorld);
    _m.decompose(_x, _q, _y);
    this.hand[i].position.lerp(_x, soft);
    this.hand[i].quaternion.slerp(_q, soft);
  }
}

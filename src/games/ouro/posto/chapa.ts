/* ============================================================
 *  OURO TRUCK — CHAPA DE TAMPA E TORRADA. Tudo modelado aqui, em metros.
 *    const t = new Torrada(tier); t.poe('pao'); t.poe('queijo'); …  t.tosta(a, b)  (1 = no ponto)  t.morde()
 *    const c = new Chapa(); c.abre(0..1); c.luz(ligada, pronta); a comida assenta em y = Chapa.Y
 *  A fatia é recortada de verdade: a faca parte em dois triângulos e a mordida refaz a malha,
 *  deixando a parede de miolo, queijo e presunto à mostra.
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../../core/quality';
import { S } from '../../../3d/model/mats';
import { part } from '../../../3d/model/mb';
import { massa } from './comida';
import { entorta } from './pano';

export type Recheio = 'queijo' | 'presunto';
export type Fatia = 'pao' | Recheio;
/** meia largura e dureza: queijo e presunto são pano, pão cru verga um pouco; tostado fica reto (ver `firme`) */
const MEIA: Record<Fatia, number> = { pao: 0.0575, queijo: 0.0615, presunto: 0.0625 };
const DURO: Record<Fatia, number> = { pao: 0.9, queijo: 0.16, presunto: 0.05 };
/** meia largura do pão de forma, raio do canto e grossura de cada fatia */
const MEIO = 0.0575, CANTO = 0.014;
export const GROSSO: Record<Fatia, number> = { pao: 0.0145, queijo: 0.003, presunto: 0.0026 };
/** encostado direto na chapa, cada um queima no seu tempo (1 = o do pão) */
export const PRESSA: Record<Fatia, number> = { pao: 1, presunto: 2, queijo: 2.5 };
/** distância entre as ranhuras da chapa: as marcas do pão caem em cima delas */
const PASSO = 0.015;
const caixa2 = (x: number, z: number, h: number, r: number): number => {
  const a = Math.abs(x) - h + r, b = Math.abs(z) - h + r;
  return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r;
};
const f01 = (x: number): number => Math.max(0, Math.min(1, x));
interface Mordida {
  x: number;
  z: number;
  r: number;
}
interface Forma {
  /** menor que zero = dentro */
  f(x: number, z: number): number;
  /** alto e baixo da fatia nesse ponto */
  y(x: number, z: number): [number, number];
}
/** corta a fatia numa grade: tampo, fundo e parede em volta (também na mordida) */
function recorta(o: Forma, lado: number, n: number): THREE.BufferGeometry {
  const P: number[] = [], N: number[] = [], I: number[] = [], e = lado / n, F = new Float32Array((n + 1) * (n + 1)), h = 0.0012;
  const xz = (i: number): number => i * e - lado / 2;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) F[j * (n + 1) + i] = o.f(xz(i), xz(j));
  const visto = new Map<number, number>();
  const ponto = (key: number, x: number, z: number): number => {
    const v = visto.get(key);
    if (v !== undefined) return v;
    const id = P.length / 3, [a, b] = o.y(x, z), [ax, bx] = o.y(x + h, z), [az, bz] = o.y(x, z + h);
    P.push(x, a, z, x, b, z);
    for (const [dx, dz, s] of [[(ax - a) / h, (az - a) / h, 1], [(bx - b) / h, (bz - b) / h, -1]]) {
      const l = Math.hypot(dx, 1, dz);
      N.push((-dx / l) * s, s / l, (-dz / l) * s);
    }
    visto.set(key, id);
    return id;
  };
  const borda = new Map<number, number>();
  const anel = (id: number): number => {
    const v = borda.get(id);
    if (v !== undefined) return v;
    const x = P[id * 3], z = P[id * 3 + 2], a = P[id * 3 + 1], b = P[id * 3 + 4], gx = o.f(x + h, z) - o.f(x - h, z), gz = o.f(x, z + h) - o.f(x, z - h), l = Math.hypot(gx, gz) || 1, q = P.length / 3;
    for (const [k, up] of [[0, 0.75], [0.25, 0.15], [0.75, -0.15], [1, -0.75]]) {
      const s = Math.sqrt(1 - up * up);
      P.push(x, a + (b - a) * k, z);
      N.push((gx / l) * s, up, (gz / l) * s);
    }
    borda.set(id, q);
    return q;
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const c = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]], pol: number[] = [], corte: boolean[] = [];
    for (let k = 0; k < 4; k++) {
      const [a, b] = c[k], [p, q] = c[(k + 1) % 4], ia = b * (n + 1) + a, ib = q * (n + 1) + p, fa = F[ia], fb = F[ib];
      if (fa < 0) pol.push(ponto(ia, xz(a), xz(b))), corte.push(false);
      if (fa < 0 !== fb < 0) {
        const t = fa / (fa - fb), key = 1e6 + Math.min(ia, ib) * 2 + (a === p ? 1 : 0);
        pol.push(ponto(key, xz(a) + (xz(p) - xz(a)) * t, xz(b) + (xz(q) - xz(b)) * t));
        corte.push(true);
      }
    }
    for (let k = 1; k < pol.length - 1; k++) I.push(pol[0], pol[k], pol[k + 1], pol[0] + 1, pol[k + 1] + 1, pol[k] + 1);
    for (let k = 0; k < pol.length; k++) {
      const m = (k + 1) % pol.length;
      if (pol.length < 3 || !corte[k] || !corte[m]) continue;
      const a = anel(pol[k]), b = anel(pol[m]);
      for (let r = 0; r < 3; r++) I.push(a + r, a + r + 1, b + r, b + r, a + r + 1, b + r + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((P.length / 3) * 2), 2));
  g.setIndex(I);
  return g;
}
const PAO = /* glsl */ `uniform float uT; uniform float uF;
void massa(vec3 p, vec2 q, inout vec3 c, inout float r, inout float h, inout float a){
  vec2 d = abs(p.xz) - vec2(4.35); float sd = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 1.4;
  float casca = smoothstep(-0.2, -0.04, sd);
  float furo = smoothstep(0.6, 0.8, n3(p * 5.2)) * 0.75 + smoothstep(0.64, 0.84, n3(p * 11.0 + 3.0)) * 0.5;
  c = mix(vec3(0.74, 0.55, 0.3), vec3(0.88, 0.73, 0.48), fb(p * 1.3)) * (1.0 - 0.3 * furo);
  // só a face que encosta na chapa doura; a beirada pega um pouco
  float face = smoothstep(0.1, 0.55, uF * (p.y - 0.72)); float t = uT * (0.72 + 0.56 * fb(p * 0.62 + 9.0));
  float s = abs(fract(p.x / 1.5) - 0.5) * 2.0; float marca = 1.0 - smoothstep(0.2, 0.46, s + 0.14 * (n3(p * 3.0) - 0.5));
  float dour = smoothstep(0.06, 1.0, t) * face; vec3 ouro = mix(vec3(0.62, 0.3, 0.075), vec3(0.4, 0.15, 0.03), fb(p * 1.7 + 2.0));
  c = mix(c, ouro, dour * 0.9);
  c = mix(c, mix(vec3(0.4, 0.17, 0.045), vec3(0.2, 0.075, 0.02), clamp(t, 0.0, 1.0)), casca * (0.72 + 0.28 * face));
  float mk = smoothstep(0.22, 0.9, t * 1.1) * marca * face; c = mix(c, vec3(0.085, 0.026, 0.008), mk * 0.9);
  float qu = smoothstep(1.16, 1.62, t + 0.22 * marca + 0.3 * casca) * smoothstep(0.0, 0.5, face + casca * 0.5); c = mix(c, vec3(0.011, 0.008, 0.007), qu * 0.96);
  h = -furo * 0.035 * (1.0 - 0.5 * casca) - mk * 0.07; r = 0.86 - 0.24 * dour + 0.2 * qu;
}`;
const QUEIJO = /* glsl */ `uniform float uD; uniform float uT;
void massa(vec3 p, vec2 q, inout vec3 c, inout float r, inout float h, inout float a){
  float f = fb(p * vec3(0.9, 2.0, 0.9)); c = mix(vec3(0.9, 0.36, 0.03), vec3(0.98, 0.52, 0.075), f); c = mix(c, vec3(0.99, 0.6, 0.14), uD * 0.35 * n3(p * 2.2));
  float s = abs(fract(p.x / 1.5) - 0.5) * 2.0, mk = 1.0 - smoothstep(0.25, 0.5, s + 0.16 * (n3(p * 3.0) - 0.5));
  float q1 = smoothstep(0.75, 1.35, uT + 0.35 * mk + 0.3 * n3(p * 1.4) - 0.3), q0 = smoothstep(1.2, 1.75, uT + 0.25 * mk + 0.9 * fb(p * 1.1) - 0.62);
  c = mix(c, vec3(0.42, 0.13, 0.02), q1 * 0.8); c = mix(c, vec3(0.022, 0.012, 0.008), q0 * 0.94); r = 0.42 - 0.26 * uD + 0.45 * q0; h = -mk * q1 * 0.05 + (n3(p * 1.6) - 0.5) * 0.05 * uD + (n3(p * 14.0) - 0.5) * 0.002;
}`;
const PRESUNTO = /* glsl */ `uniform float uT;
void massa(vec3 p, vec2 q, inout vec3 c, inout float r, inout float h, inout float a){
  float f = fb(p * vec3(1.1, 3.0, 1.1) + 5.0); c = mix(vec3(0.72, 0.21, 0.18), vec3(0.86, 0.4, 0.34), f); float g = smoothstep(0.66, 0.78, n3(p * vec3(2.6, 2.0, 1.2))); c = mix(c, vec3(0.93, 0.68, 0.6), g * 0.6);
  float b = smoothstep(5.4, 6.1, max(abs(p.x), abs(p.z))); c = mix(c, vec3(0.8, 0.42, 0.3), b * 0.55);
  float s = abs(fract(p.x / 1.5) - 0.5) * 2.0, mk = 1.0 - smoothstep(0.22, 0.5, s + 0.16 * (n3(p * 3.0) - 0.5));
  float q1 = smoothstep(0.55, 1.2, uT + 0.4 * mk + 0.25 * b - 0.2), q0 = smoothstep(1.2, 1.75, uT + 0.3 * mk + 0.35 * b + 0.8 * fb(p * 1.3) - 0.6);
  c = mix(c, vec3(0.36, 0.085, 0.045), q1 * 0.75); c = mix(c, vec3(0.02, 0.011, 0.009), q0 * 0.94);
  r = 0.34 + 0.15 * f + 0.45 * q0; h = -mk * q1 * 0.05 + (n3(p * 7.0) - 0.5) * 0.012;
}`;
export class Pedaco {
  readonly mesh: THREE.Mesh;
  readonly grosso: number;
  private uT = { value: 0 };
  private uF = { value: 1 };
  private uD = { value: 0 };
  private derrete = 0;
  /** 0 inteira; 1 e −1 as duas metades do corte na diagonal */
  corte: 0 | 1 | -1 = 0;
  readonly meia: number;
  readonly rigidez: number;
  /** forma mole (pano.ts), vista do lugar da fatia; nulo = reta */
  grade: Float32Array | null = null;
  /** já está em cima das outras: não atravessa o que está embaixo */
  pousou = false;
  /** pão tostando endireita */
  private firme = 0;
  private p0 = new Float32Array(0);
  private n0 = new Float32Array(0);
  /** altura desta fatia dentro da torrada: o queijo escorre até quase o fundo e para */
  base = 0.02;
  /** queda: 1 quando acabou de assentar, some em meio segundo */
  assenta = 0;
  constructor(readonly tipo: Fatia, private fino: boolean, readonly semente = 0) {
    this.grosso = GROSSO[tipo];
    this.meia = MEIA[tipo];
    this.rigidez = DURO[tipo];
    const mat = tipo === 'pao' ? massa({ key: 'pao-forma', glsl: PAO, uni: { uT: this.uT, uF: this.uF } })
      : tipo === 'queijo' ? massa({ key: 'queijo-prato', glsl: QUEIJO, uni: { uD: this.uD, uT: this.uT }, mat: { clearcoat: 0.35, clearcoatRoughness: 0.25 } })
        : massa({ key: 'presunto', glsl: PRESUNTO, uni: { uT: this.uT }, mat: { clearcoat: 0.4, clearcoatRoughness: 0.3 } });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.refaz([]);
  }
  /** `lado`: 1 a face de cima encosta na chapa, −1 a de baixo */
  tosta(t: number, lado: number): void {
    this.uT.value = t;
    this.uF.value = lado;
    const k = f01((t - 0.25) / 0.5);
    if (this.tipo === 'pao' && this.grade && Math.abs(k - this.firme) > 0.12) (this.firme = k), this.molda();
  }
  /** queijo amolecendo (0..1); devolve verdadeiro se a malha precisa ser refeita */
  amolece(d: number): boolean {
    this.uD.value = d;
    if (this.tipo !== 'queijo' || Math.abs(d - this.derrete) < 0.08) return false;
    this.derrete = d;
    return true;
  }
  refaz(mord: Mordida[]): void {
    const { tipo, semente: k, derrete: d, grosso: t } = this;
    const casca = (x: number, z: number): number => caixa2(x, z, MEIO, CANTO);
    const c = this.corte, diag = (x: number, z: number): number => (c ? (c * (x - z)) / Math.SQRT2 : -1);
    const morde = (x: number, z: number): number => {
      let m = 1;
      if (c < 0) (x = -x), (z = -z);
      for (const b of mord) {
        // arco dos dentes: gominhos na beirada
        const a = Math.atan2(z - b.z, x - b.x);
        m = Math.min(m, Math.hypot(x - b.x, z - b.z) - b.r - 0.0016 * Math.abs(Math.sin(a * 5 + b.x * 90)) + 0.0009 * Math.sin(a * 13 + k * 3));
      }
      return -m;
    };
    const lobo = (x: number, z: number): number => {
      const a = Math.atan2(z, x) + k;
      return f01(0.4 + 0.36 * Math.sin(a * 3 + 1) + 0.34 * Math.sin(a * 5 + k * 5) + 0.1 * Math.sin(a * 8));
    };
    const o: Forma = tipo === 'pao' ? {
      f: (x, z) => Math.max(casca(x, z), diag(x, z), morde(x, z)),
      y: (x, z) => {
        const e = f01(-casca(x, z) / 0.007), q = 1 - (1 - e) * (1 - e);
        return [t * (0.66 + 0.34 * q), t * 0.13 * (1 - q)];
      },
    } : tipo === 'queijo' ? {
      f: (x, z) => Math.max(caixa2(x, z, 0.0605, 0.004 + 0.012 * d) - d * (0.0005 + 0.0062 * lobo(x, z)), diag(x, z) - d * (0.0012 + 0.0045 * lobo(x, z)), morde(x, z)),
      y: (x, z) => {
        // passou da beirada do pão, escorre
        const b = Math.max(0, casca(x, z) - 0.0004, diag(x, z) - 0.0002), fundo = Math.max(0.002, this.base - 0.0015), cai = -fundo * (1 - Math.exp((-b * (0.4 + 2.6 * d)) / fundo)) + 0.0003 * Math.sin(x * 160 + z * 90);
        return [cai + t * (1 + 0.45 * d * f01(b / 0.006)), cai];
      },
    } : {
      f: (x, z) => Math.max(caixa2(x, z, 0.0595, 0.02) - 0.0026 * Math.sin(Math.atan2(z, x) * 9 + k) - 0.0016, diag(x, z) - 0.0007 - 0.0006 * Math.sin(x * 210 + k), morde(x, z)),
      y: (x, z) => {
        const b = Math.max(0, casca(x, z) + 0.003), on = 0.0007 * Math.sin(x * 130 + k) * Math.cos(z * 110 + k * 2) + b * 0.32 * Math.sin(Math.atan2(z, x) * 11 + k) - b * 0.4;
        return [on + t, on];
      },
    };
    this.mesh.geometry.dispose();
    this.mesh.geometry = recorta(o, 0.156, this.fino ? 62 : 42);
    this.p0 = (this.mesh.geometry.attributes.position.array as Float32Array).slice();
    this.n0 = (this.mesh.geometry.attributes.normal.array as Float32Array).slice();
    if (this.grade) this.molda();
  }
  /** passa a grade para a malha */
  molda(): void {
    const g = this.mesh.geometry, m = this.meia, k = 1 - 0.9 * this.firme;
    let G = this.grade!;
    if (k < 1) G = G.map((v, i) => (i % 3 === 1 ? v * k : i % 3 ? (((i / 21) | 0) / 3 - 1) * m * (1 - k) + v * k : (((i / 3) % 7) / 3 - 1) * m * (1 - k) + v * k));
    // em cima do pão não afunda nele; para fora, não passa da louça
    const fundo = -this.base / 0.86 + 0.0012, lim = (x: number, z: number, y: number, reto: number): number => (caixa2(x, z, MEIO, CANTO) < 0.0005 ? Math.max(y, reto) : Math.max(y, fundo + Math.max(0, reto)));
    entorta(G, m, this.p0, this.n0, g.attributes.position.array as Float32Array, g.attributes.normal.array as Float32Array, this.pousou ? lim : undefined);
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
  }
  /** a outra metade, igualzinha */
  outra(): Pedaco {
    const p = new Pedaco(this.tipo, this.fino, this.semente);
    p.derrete = this.derrete;
    p.base = this.base;
    p.grade = this.grade;
    p.pousou = this.pousou;
    p.firme = this.firme;
    for (const u of ['uT', 'uF', 'uD'] as const) p[u].value = this[u].value;
    return p;
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
/** mordidas de cada triângulo, da ponta para a casca; param antes de onde a mão segura (z > 0,018). A última leva o resto */
const DENTADAS: Mordida[] = [{ x: -0.061, z: -0.066, r: 0.036 }, { x: -0.044, z: -0.026, r: 0.029 }, { x: -0.016, z: -0.021, r: 0.025 }];
export const DENTES = DENTADAS.length + 1;
export interface Metade {
  root: THREE.Group;
  camadas: Pedaco[];
  mordidas: number;
}
export class Torrada {
  readonly root = new THREE.Group();
  readonly camadas: Pedaco[] = [];
  /** depois do corte: os dois triângulos */
  metades: Metade[] = [];
  /** quanto a tampa aperta (0..1) */
  aperto = 0;
  constructor(private tier: Tier) {}
  get temPao(): boolean {
    return this.camadas.some((c) => c.tipo === 'pao');
  }
  get fechada(): boolean {
    return this.camadas.length > 1 && this.camadas[this.camadas.length - 1].tipo === 'pao';
  }
  get recheios(): number {
    return this.camadas.filter((c) => c.tipo !== 'pao').length;
  }
  get altura(): number {
    return this.camadas.reduce((s, c) => s + c.grosso, 0) * (1 - 0.16 * this.aperto);
  }
  /** dentadas já dadas nas duas metades */
  get mordidas(): number {
    return this.metades.reduce((n, m) => n + m.mordidas, 0);
  }
  /** próxima dentada do triângulo, no referencial dele (o segundo é o primeiro girado meia volta) */
  static alvo(m: Metade): Mordida {
    return DENTADAS[m.mordidas] ?? { x: -0.012, z: 0.012, r: 0.03 };
  }
  nova(tipo: Fatia): Pedaco {
    return new Pedaco(tipo, this.tier >= 2, this.camadas.length * 1.7);
  }
  /** a fatia que vinha na mão assenta em cima das outras */
  recebe(p: Pedaco): void {
    this.root.add(p.mesh);
    // o giro já está na grade
    p.mesh.rotation.set(0, 0, 0);
    p.pousou = true;
    p.assenta = p.tipo === 'pao' ? 0.6 : 0;
    p.base = this.camadas.reduce((s, c) => s + c.grosso, 0) * 0.86;
    this.camadas.push(p);
    if (p.grade) p.molda();
    this.arruma();
  }
  /** giro de cada fatia ao cair: nenhuma fica certinha */
  get giro(): number {
    return [0.02, -0.07, 0.09, -0.05, 0.06, 0.01][this.camadas.length % 6];
  }
  private arruma(): void {
    let y = 0;
    const k = 1 - 0.16 * this.aperto;
    for (const c of this.camadas) {
      const mola = c.assenta > 0 ? 1 - 0.34 * c.assenta * Math.cos((1 - c.assenta) * 13) : 1;
      c.mesh.position.set(0, y, 0);
      c.mesh.scale.y = k * mola;
      y += c.grosso * k * mola;
    }
  }
  passo(dt: number): void {
    if (this.metades.length) return;
    for (const c of this.camadas) c.assenta = Math.max(0, c.assenta - dt * 2.2);
    this.arruma();
  }
  /** o que encosta na chapa de baixo e na de cima, já com a pressa de cada ingrediente */
  notas(a: number, b: number): [number, number] {
    const n = this.camadas.length;
    return n ? [a * PRESSA[this.camadas[0].tipo], b * PRESSA[this.camadas[n - 1].tipo]] : [a, b];
  }
  tosta(a: number, b: number): void {
    const n = this.camadas.length - 1, [na, nb] = this.notas(a, b), dentro = Math.min(a, b);
    this.camadas.forEach((c, i) => {
      if (c.tipo === 'pao') return c.tosta(i === n ? b : i ? dentro * 0.2 : a, i ? 1 : -1);
      // recheio no meio só derrete; sem pão por cima encosta no ferro e queima
      const e = Math.max(i ? 0 : na, i === n ? nb : 0);
      c.tosta(e || dentro * 0.6, 1);
      if (c.amolece(f01((Math.max(dentro, e * 0.7) - 0.28) / 0.55))) c.refaz([]);
    });
  }
  /** a faca passou: vira dois triângulos, com o queijo aparecendo no corte */
  corta(): void {
    if (this.metades.length) return;
    for (const c of this.camadas) c.mesh.rotation.y = 0;
    const b = this.camadas.map((c) => {
      const o = c.outra();
      o.mesh.position.copy(c.mesh.position);
      o.mesh.scale.copy(c.mesh.scale);
      return o;
    });
    this.metades = [this.camadas, b].map((camadas, i) => {
      const root = new THREE.Group();
      for (const c of camadas) {
        c.corte = i ? -1 : 1;
        c.refaz([]);
        root.add(c.mesh);
      }
      this.root.add(root);
      return { root, camadas, mordidas: 0 };
    });
  }
  /** arranca um pedaço do triângulo; verdadeiro quando foi o último */
  morde(m: Metade): boolean {
    m.mordidas++;
    if (m.mordidas >= DENTES) {
      m.root.visible = false;
      return true;
    }
    for (const c of m.camadas) c.refaz(DENTADAS.slice(0, m.mordidas));
    return false;
  }
  dispose(): void {
    for (const c of [...this.camadas, ...(this.metades[1]?.camadas ?? [])]) c.dispose();
  }
}
/* ---------------- chapa ---------------- */
const LX = 0.262, LZ = 0.19, PIVO: [number, number] = [0.066, -0.112];
/** placa com ranhuras arredondadas correndo para a frente */
function ranhuras(baixo: boolean): THREE.BufferGeometry {
  const nx = 170, nz = 26, g = new THREE.PlaneGeometry(LX, LZ, nx, nz).rotateX(-Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), s = Math.abs((((x / PASSO) % 1) + 1) % 1 - 0.5) * 2, fim = f01((LZ / 2 - 0.009 - Math.abs(z)) / 0.007) * f01((LX / 2 - 0.007 - Math.abs(x)) / 0.003);
    p.setY(i, 0.0042 * (1 - f01((s - 0.18) / 0.36)) ** 1.2 * fim + 0.005 * f01((Math.max(Math.abs(z) - LZ / 2, Math.abs(x) - LX / 2) + 0.0035) / 0.0035));
  }
  if (baixo) g.rotateZ(Math.PI);
  g.computeVertexNormals();
  return g;
}
export class Chapa {
  /** altura em que a comida assenta (em cima das ranhuras) */
  static readonly Y = 0.0635;
  readonly root = new THREE.Group();
  private tampa = new THREE.Group();
  private leds: THREE.MeshBasicMaterial[] = [];
  /** 1 aberta … 0 fechada */
  k = 1;
  constructor() {
    const { root, tampa } = this, H = Chapa.Y - 0.0042;
    const ferro = massa({ key: 'chapa', mat: { metalness: 0.25, clearcoat: 0.22, clearcoatRoughness: 0.45 }, glsl: 'void massa(vec3 p, vec2 q, inout vec3 c, inout float r, inout float h, inout float a){ float f = fb(p * 0.9); c = vec3(0.017, 0.017, 0.018) * (0.8 + 0.5 * f); r = 0.4 + 0.2 * f + 0.06 * n3(p * 30.0); h = n3(p * 26.0) * 0.0018; }' });
    const escova = massa({ key: 'escovado', mat: { metalness: 1, color: 0xc4c7c9 }, glsl: 'void massa(vec3 p, vec2 q, inout vec3 c, inout float r, inout float h, inout float a){ r = 0.26 + 0.16 * n3(vec3(p.x * 34.0, p.y * 34.0, p.z * 1.4)); c *= 0.86 + 0.2 * n3(vec3(p.x * 50.0, p.y * 50.0, p.z * 0.8)); }' });
    const add = (g: THREE.BufferGeometry, m: THREE.Material, pai: THREE.Object3D, x: number, y: number, z: number): THREE.Mesh => {
      const k = new THREE.Mesh(g, m);
      k.position.set(x, y, z);
      k.castShadow = k.receiveShadow = true;
      pai.add(k);
      return k;
    };
    root.add(part((b) => {
      b.use(S.rubber, 0x0c0c0d);
      for (const x of [-0.115, 0.115]) for (const z of [-0.085, 0.09]) b.cyl(0.013, 0.014, 'y', x, 0.007, z, 20, 0.002);
      b.use([0.5, 0, 0, 0], 0x141516).box(LX + 0.026, H - 0.014, LZ + 0.036, 0, 0.012 + (H - 0.014) / 2, 0.002, 0.011);
      // beirada em volta da placa e bico da gordura
      for (const s of [1, -1]) b.box(0.01, 0.014, LZ + 0.02, s * (LX / 2 + 0.005), H + 0.001, 0, 0.004).box(LX + 0.02, 0.014, 0.009, 0, H + 0.001, s * (LZ / 2 + 0.0045), 0.004);
      // dobradiças
      for (const s of [1, -1]) b.box(0.03, 0.03, 0.034, s * 0.127, 0.055, PIVO[1], 0.007).use(S.steel, 0x9da1a4).cyl(0.013, 0.02, 'x', s * 0.146, PIVO[0], PIVO[1], 26, 0.003).use(S.rubber, 0x101112).cyl(0.007, 0.024, 'x', s * 0.147, PIVO[0], PIVO[1], 20, 0.002).use([0.5, 0, 0, 0], 0x141516);
      // painel escovado com botão de girar
      b.use([0.3, 0.9, 0.05, 0], 0xb2b6b9).box(0.2, 0.027, 0.004, 0, 0.034, LZ / 2 + 0.0205, 0.0018);
      b.use(S.rubber, 0x111213).cyl(0.0125, 0.014, 'z', 0.07, 0.034, LZ / 2 + 0.028, 30, 0.003).use(S.chrome, 0xd8dadc).cyl(0.0088, 0.0155, 'z', 0.07, 0.034, LZ / 2 + 0.0285, 30, 0.002).use(S.rubber, 0x111213).box(0.0016, 0.007, 0.001, 0.07, 0.0385, LZ / 2 + 0.0366, 0);
      b.box(0.05, 0.019, 0.004, -0.052, 0.034, LZ / 2 + 0.0222, 0.002);
    }, 14, 0.05));
    add(ranhuras(false), ferro, root, 0, H, 0);
    for (const [x, c] of [[-0.063, 0xff2414], [-0.041, 0x2bff5a]]) {
      const m = new THREE.MeshBasicMaterial({ color: c });
      m.userData.c = new THREE.Color(c);
      this.leds.push(m);
      add(new THREE.BoxGeometry(0.016, 0.0095, 0.003), m, root, x, 0.034, LZ / 2 + 0.0245).castShadow = false;
    }
    /* tampa: medida fechada, com a origem na dobradiça */
    const dz = -PIVO[1], y0 = H + 0.0042 - PIVO[0];
    tampa.position.set(0, PIVO[0], PIVO[1]);
    root.add(tampa);
    add(ranhuras(true), ferro, tampa, 0, y0 + 0.0042, dz);
    const cur = new THREE.QuadraticBezierCurve(new THREE.Vector2(-0.004, 0.0), new THREE.Vector2(0.1, 0.094), new THREE.Vector2(0.236, 0.05)).getPoints(28);
    const lado = (s: number): THREE.Vector2[] => cur.map((p, i) => {
      const a = cur[Math.max(0, i - 1)], b = cur[Math.min(28, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y), w = (0.012 - 0.003 * (i / 28)) * s;
      return new THREE.Vector2(p.x - ((b.y - a.y) / l) * w, p.y + ((b.x - a.x) / l) * w);
    });
    const braco = new THREE.ExtrudeGeometry(new THREE.Shape([...lado(1), ...lado(-1).reverse()]), { depth: 0.009, bevelThickness: 0.0014, bevelSize: 0.0014, bevelSegments: 3, curveSegments: 4 }).rotateY(-Math.PI / 2);
    for (const s of [1, -1]) add(braco, escova, tampa, s * 0.149 + 0.0045, 0, 0);
    tampa.add(part((b) => {
      b.use([0.5, 0, 0, 0], 0x141516).box(LX + 0.012, 0.022, LZ + 0.014, 0, y0 + 0.0162, dz, 0.009).box(LX - 0.03, 0.012, LZ - 0.03, 0, y0 + 0.03, dz, 0.005);
      for (const s of [1, -1]) b.box(0.02, 0.026, 0.05, s * (LX / 2 + 0.002), y0 + 0.024, dz, 0.005).use(S.steel, 0x8f9397).cyl(0.006, 0.03, 'x', s * (LX / 2 + 0.01), y0 + 0.03, dz, 18, 0.002).use([0.5, 0, 0, 0], 0x141516);
      // puxador cromado com ponteira preta
      b.use(S.chrome, 0xe2e4e6).cyl(0.0105, 0.27, 'x', 0, 0.05, 0.236, 34, 0.003);
      for (const s of [1, -1]) b.use(S.rubber, 0x101112).cyl(0.0135, 0.024, 'x', s * 0.143, 0.05, 0.236, 30, 0.004);
    }, 14, 0.05));
    this.abre(1);
    this.luz(false, false);
  }
  /** `alto`: grossura da comida no meio, a tampa flutua e fica paralela */
  abre(k: number, alto = 0.03): void {
    this.k = k;
    this.tampa.rotation.x = -1.72 * k;
    this.tampa.position.y = PIVO[0] + alto * (1 - f01(k * 2.5));
    this.tampa.updateMatrixWorld(true);
  }
  /** meio do puxador no mundo */
  puxador(out = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateWorldMatrix(true, true);
    return this.tampa.localToWorld(out.set(0, 0.05, 0.236));
  }
  luz(ligada: boolean, pronta: boolean): void {
    this.leds.forEach((m, i) => m.color.copy(m.userData.c as THREE.Color).multiplyScalar(ligada && pronta === (i === 1) ? 1.6 : 0.09));
  }
}

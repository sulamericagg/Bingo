/* ============================================================
 *  TRANSAMAZÔNICA — o que a estrada de terra tem de próprio: barro que segura e escorrega, poeira que sobe
 *  no seco, lama que espirra na chuva, ponte de tábua e balsa. A cor e o sulco da pista estão no material
 *  da estrada (src/3d/road/ground.ts); do nível 2 para cima entra o barro com marca de roda (src/3d/gfx/mud.ts).
 * ============================================================ */
import * as THREE from 'three';
import { createMud, type Mud } from '../../3d/gfx/mud';
import type { Emitter } from '../../3d/gfx/particles';
import { mudProfile, type MudSample } from '../../3d/gfx/surface';
import { geom } from '../../3d/model/mb';
import { S, solidMat } from '../../3d/model/mats';
import { type Bridge, HALF, RAIL_LAT, type Rail } from '../../3d/road/road';
import type { RoadWorld } from '../../3d/road/world';
import type { Rig } from '../../3d/vehicle/rig';
import type { Jogo } from '../../games/ouro/trajeto';
import { PERFIL, SULCO } from './barral';
import type { Estrada } from './estrada';

const O = [0, 0, 0, 0, 0];
const G = 9.81;
const h1 = (n: number) => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};
/** madeira velha de sol e chuva, puxando para o cinza */
const CINZA = [0x8d7d66, 0x9c8a70, 0x776753, 0xa6947a, 0x6b5a47, 0x8a7355, 0x94866f];
const MADEIRA = [0x7a5b3d, 0x8a6a48, 0x6b4f36, 0x937352, 0x5f4632, 0x84684c];

/* ------------------------------ ponte de tábua ------------------------------ */
/** vigas de tora, tábua atravessada com fresta, duas esteiras de prancha para o pneu e corrimão de pau roliço */
export function ponteDeTabua(road: Estrada, land: RoadWorld, br: Bridge, grp: THREE.Group): void {
  const m = (br.s0 + br.s1) / 2;
  const w = (br.s1 - br.s0) / 2;
  const L = w * 2 + 3;
  road.sample(m, O);
  const chao = (z: number, x: number) => road.terrain(m + z, x, O[1]) - O[1];
  const g = geom((b) => {
    const T = HALF + 0.25;
    // pranchões do piso: grossos, tortos, nenhum do mesmo comprimento, com a ponta passando da viga
    const p = 0.44;
    const n = Math.floor(L / p);
    for (let i = 0; i < n; i++) {
      const z = -L / 2 + (i + 0.5) * p;
      const r = h1(i + br.s0);
      const r2 = h1(i * 2.3 + 5);
      b.use(S.wood, CINZA[Math.floor(h1(i * 3.7 + 1) * CINZA.length)]);
      const e = 0.14 + r2 * 0.05;
      b.box(T * 2 + 0.5 + (r - 0.35) * 1.1, e, p - 0.05 - r2 * 0.05, (r2 - 0.5) * 0.55, -e / 2 - 0.035 + r * 0.03, z, 0.018, (h1(i + 3) - 0.5) * 0.05, (h1(i + 9) - 0.5) * 0.035, (h1(i + 17) - 0.5) * 0.006);
    }
    // esteiras: pranchas compridas por trilha de roda, emendadas fora de passo
    for (const x of SULCO)
      for (let k = 0; k < 2; k++) {
        const cx = x + (k - 0.5) * 0.36;
        for (let z = -L / 2 + 0.1 + k * 2.1 - 1.6; z < L / 2; z += 4.4) {
          const a = Math.max(-L / 2 + 0.05, z);
          const e = Math.min(L / 2 - 0.05, z + 4.32);
          if (e - a < 0.3) continue;
          b.use(S.wood, CINZA[Math.floor(h1(z * 1.7 + x + k) * CINZA.length)]).box(0.33, 0.07, e - a, cx, 0, (a + e) / 2, 0.012, 0, (h1(z + x) - 0.5) * 0.02, 0);
        }
      }
    // vigas mestras de tora avermelhada; a de fora aparece de lado, com o calço de cada pranchão
    b.use(S.wood, 0x6b3a28);
    for (const x of [-T + 0.12, -2.9, -1, 1, 2.9, T - 0.12]) b.cyl(Math.abs(x) > 5 ? 0.33 : 0.27, L - 0.2, 'z', x, -0.5, 0, b.lo ? 8 : 14, 0.03);
    b.use(S.wood, 0x5a2f21);
    for (const sg of [1, -1]) for (let z = -L / 2 + 0.4; z < L / 2 - 0.2; z += 0.88) b.box(0.2, 0.2, 0.26, sg * (T + 0.14), -0.27, z, 0.03, 0, (h1(z) - 0.5) * 0.4, 0);
    // esteios de tora na água, um par de fileiras a cada 6 m: secos em cima, molhados e com limo na linha d'água
    const agua = -(br.agua ?? 3);
    const nc = Math.max(2, Math.round(L / 6));
    for (let i = 0; i <= nc; i++) {
      const z = -w + 0.3 + ((w * 2 - 0.6) * i) / nc;
      b.use(S.wood, 0x63402c).cyl(0.29, T * 2 + 0.5, 'x', 0, -1.06, z, b.lo ? 8 : 14, 0.03);
      for (const x of [-T + 0.1, -1.9, 1.9, T - 0.1]) {
        const y = Math.min(-1.8, chao(z, x)) - 0.8;
        const sg = b.lo ? 9 : 16;
        const inc = x * 1.05;
        const em = (h: number) => x + ((inc - x) * (h + 1.1)) / (y + 1.1);
        b.use(S.wood, 0x8d8064).bar([x, -1, z], [em(Math.max(y, agua + 0.75)), Math.max(y, agua + 0.75), z], 0.33, sg);
        if (y < agua + 0.75) {
          b.use(S.wood, 0x4c4a30).bar([em(agua + 0.8), agua + 0.8, z], [em(agua + 0.22), agua + 0.22, z], 0.335, sg);
          b.use(S.paint, 0x231a12).bar([em(agua + 0.24), agua + 0.24, z], [inc, y, z], 0.34, sg);
          // espuma que a corrente junta no pé
          b.use(S.paintMatte, 0xd8c9ae).cyl(0.47, 0.02, 'y', em(agua), agua + 0.015, z, sg, 0.005);
        }
      }
      b.use(S.wood, 0x6e553c).bar([-T + 0.3, agua + 0.7, z + 0.34], [T - 0.3, -1.1, z + 0.34], 0.1, 7);
    }
    // guia de tora na beirada e corrimão de pau torto, cada mourão num prumo
    for (const sg of [1, -1]) {
      b.use(S.wood, 0x7a634a).cyl(0.17, L, 'z', sg * (T - 0.1), 0.14, 0, b.lo ? 8 : 12, 0.03);
      const np = Math.round((L - 0.6) / 2.6);
      const topo = (k: number): [number, number, number] => [sg * (T + 0.08) + (h1(k * 5 + sg) - 0.5) * 0.16, 1.08 + (h1(k * 7 + sg) - 0.5) * 0.16, -L / 2 + 0.3 + ((L - 0.6) * k) / np];
      for (let k = 0; k <= np; k++) {
        const [x, y, z] = topo(k);
        b.use(S.wood, CINZA[k % CINZA.length]).bar([sg * (T + 0.02), -0.45, z], [x, y + 0.12, z], 0.095, 8);
        if (k === np) break;
        const d = topo(k + 1);
        b.use(S.wood, 0x8f7c62).bar([x, y, z], d, 0.07, 8).bar([x, y - 0.46, z], [d[0], d[1] - 0.44, d[2]], 0.058, 7);
      }
    }
  }, land.tier >= 2 ? 0 : 1);
  const q = new THREE.Mesh(g, solidMat());
  q.userData.own = true;
  q.position.set(O[0], O[1], O[2]);
  q.rotation.y = O[3];
  grp.add(q);
}
/** cerca de mourão no lugar do guarda-corpo de aço */
export function mouroes(road: Estrada, land: RoadWorld, r: Rail, sA: number, sB: number, grp: THREE.Group): void {
  const l: { x: number; y: number; z: number; k: number }[] = [];
  for (let s = Math.ceil(r.s0 / 2.6) * 2.6; s <= r.s1; s += 2.6) {
    if (s < sA || s >= sB) continue;
    const lat = r.side * (RAIL_LAT + 0.15);
    road.sample(s, O);
    l.push({ x: O[0] + Math.cos(O[3]) * lat, y: road.terrain(s, lat, O[1]), z: O[2] - Math.sin(O[3]) * lat, k: h1(s) });
  }
  if (!l.length) return;
  const o = l[0];
  const g = geom((b) => {
    l.forEach((p, i) => {
      const [x, y, z] = [p.x - o.x, p.y - o.y, p.z - o.z];
      b.use(S.wood, MADEIRA[Math.floor(p.k * 6)]).bar([x, y - 0.4, z], [x + (p.k - 0.5) * 0.12, y + 1.02 + p.k * 0.14, z], 0.085, 7);
      const n = l[i + 1];
      if (!n) return;
      b.use(S.wood, 0x8b7152);
      for (const h of [0.86, 0.5]) b.bar([x, y + h, z], [n.x - o.x, n.y - o.y + h, n.z - o.z], 0.055, 6);
    });
  }, land.tier >= 2 ? 0 : 1);
  const q = new THREE.Mesh(g, solidMat());
  q.userData.own = true;
  q.position.set(o.x, o.y, o.z);
  grp.add(q);
}

/* ------------------------------ balsa ------------------------------ */
/** comprimento do convés */
const CONVES = 40;
function cascoGeo(lo: boolean): THREE.BufferGeometry {
  return geom((b) => {
    const T = HALF + 0.5;
    const L = CONVES;
    const AZ = 0x2f5d78;
    // chata de ferro: costado azul gasto, faixa branca, fundo com zarcão
    b.use(S.paintMatte, 0x7a3424).box(T * 2 - 0.3, 0.7, L - 5, 0, -1.5, 0, 0.12);
    b.use(S.paintMatte, AZ).box(T * 2 + 0.3, 0.86, L - 3.2, 0, -0.66, 0, 0.1);
    b.use(S.paintMatte, 0xd9d4c4).box(T * 2 + 0.33, 0.16, L - 3.3, 0, -0.4, 0, 0.03);
    // convés de chapa xadrez com friso para o pneu
    b.use(S.iron, 0x6c6a63).box(T * 2, 0.16, L - 3.4, 0, -0.1, 0, 0.02);
    for (let z = -L / 2 + 2.4; z < L / 2 - 2; z += 0.9) b.use(S.iron, 0x7d7a70).box(T * 2 - 1.4, 0.03, 0.07, 0, -0.015, z, 0.008);
    b.use(S.paintMatte, 0xd2a01f);
    for (const x of [-0.06, 0.06]) b.box(0.05, 0.012, L - 6, x * 2.2, -0.012, 0, 0);
    for (const e of [1, -1]) {
      // rampa de embarque: deitada na margem
      b.use(S.iron, 0x77746a).box(T * 2 - 0.5, 0.1, 2.5, 0, -0.14, e * (L / 2 - 0.75), 0.02, e * 0.05);
      for (let x = -T + 0.8; x <= T - 0.8; x += 0.62) b.use(S.iron, 0x5f5c54).box(0.07, 0.04, 2.3, x, -0.07, e * (L / 2 - 0.75), 0.01, e * 0.05);
      for (const s of [1, -1]) {
        b.use(S.paintMatte, 0xd2a01f).cyl(0.11, 3.4, 'y', s * (T + 0.05), 1.5, e * (L / 2 - 2.2), 10, 0.03);
        b.use(S.steel, 0x55524c).bar([s * (T + 0.05), 3.1, e * (L / 2 - 2.2)], [s * (T - 0.35), 0, e * (L / 2 - 0.1)], 0.028, 5);
      }
    }
    for (const s of [1, -1]) {
      const x = s * (T + 0.05);
      b.use(S.paintMatte, 0xe2ddcf);
      for (let z = -L / 2 + 2.2; z <= L / 2 - 2.1; z += 2.225) b.cyl(0.04, 1.1, 'y', x, 0.5, z, 7, 0.01);
      for (const y of [1.06, 0.62]) b.cyl(0.035, L - 4.4, 'z', x, y, 0, 7, 0.01);
      b.use(S.paintMatte, AZ).box(0.08, 0.26, L - 4.4, x, 0.12, 0, 0.02);
      // pneu velho de defensa
      b.use(S.rubber, 0x1d1c1b);
      for (let z = -L / 2 + 4; z < L / 2 - 3; z += 5.3) b.tube(Array.from({ length: 13 }, (_, i) => [x + s * 0.2, -0.66 + Math.sin((i / 12) * Math.PI * 2) * 0.36, z + Math.cos((i / 12) * Math.PI * 2) * 0.36] as [number, number, number]), 0.12, lo ? 6 : 9, 1, false);
    }
    // rebocador amarrado do lado: casco, cabine de madeira com janela, chaminé e toldo
    // encostado no costado, com o casco dentro d'água
    const X = -(T + 1.95);
    b.at(0, -0.5, 0, () => {
    b.use(S.paintMatte, 0xb8412c).box(3.1, 1.1, 10, X, -0.75, -2, 0.3);
    b.use(S.paintMatte, 0xece6d6).box(3.2, 0.2, 10.1, X, -0.2, -2, 0.08).box(2.4, 2.1, 4.4, X, 0.95, -2.6, 0.06);
    b.use(S.paintMatte, AZ).box(2.42, 0.5, 4.42, X, 0.2, -2.6, 0.03).box(3, 0.12, 6.2, X, 2.06, -2.2, 0.05);
    b.use(S.plastic, 0x20303a);
    for (const z of [-4, -2.6, -1.2]) for (const s of [1, -1]) b.box(0.04, 0.72, 0.95, X + s * 1.2, 1.25, z, 0.01);
    b.box(1.9, 0.74, 0.04, X, 1.25, -0.38, 0.01);
    b.use(S.iron, 0x35322e).cyl(0.13, 1.6, 'y', X + 0.6, 2.8, -4.4, 10, 0.02);
    b.use(S.paintMatte, 0xd9d4c4);
    for (const s of [1, -1]) for (const z of [0.4, 2.6]) b.cyl(0.035, 1.15, 'y', X + s * 1.45, 0.4, z, 6, 0.01);
    b.use(S.rubber, 0xe06a1c).tube(Array.from({ length: 13 }, (_, i) => [X + 1.26, 0.95 + Math.sin((i / 12) * Math.PI * 2) * 0.3, 0.1 - 0.9 + Math.cos((i / 12) * Math.PI * 2) * 0.3] as [number, number, number]), 0.07, 7, 1, false);
    });
    b.use(S.rubber, 0x1d1c1b);
    for (const z of [-5, 1.4]) b.cyl(0.3, 0.3, 'x', -(T + 0.3), -0.7, z, 12, 0.06);
  }, lo ? 1 : 0);
}
/** margem: talude batido, esteio de madeira e a placa que avisa */
export function margem(road: Estrada, land: RoadWorld, br: Bridge, grp: THREE.Group): void {
  for (const [s, e] of [[br.s0 - 0.4, 1], [br.s1 + 0.4, -1]] as const) {
    road.sample(s, O);
    const g = geom((b) => {
      b.use(S.wood, 0x5a4632);
      for (let x = -HALF - 0.4; x <= HALF + 0.4; x += 0.52) b.cyl(0.24, 3.6, 'y', x, -1.98 + h1(x + s) * 0.08, e * 0.35, 8, 0.03);
      b.use(S.wood, 0x6f5740).cyl(0.2, HALF * 2 + 1.6, 'x', 0, -0.36, e * 0.72, 9, 0.02);
      // poitas onde o cabo prende
      b.use(S.iron, 0x3e3a35);
      for (const x of [-HALF - 1.5, HALF + 1.5]) b.cyl(0.2, 1.2, 'y', x, 0.1, -e * 1.6, 10, 0.04).cyl(0.3, 0.1, 'y', x, 0.68, -e * 1.6, 10, 0.03);
    }, land.tier >= 2 ? 0 : 1);
    const q = new THREE.Mesh(g, solidMat());
    q.userData.own = true;
    q.position.set(O[0], O[1], O[2]);
    q.rotation.y = O[3];
    grp.add(q);
  }
}
/** leva o caminhão de uma margem à outra: encostou na ponta e parou, ela solta o cabo e vai */
export class Balsa {
  /** 0 margem de cá … 1 margem de lá */
  private k: number;
  private v = 0;
  private espera = 0;
  private t0 = 0;
  private malha: THREE.Mesh | null = null;
  private de: number;
  private anda: number;
  private rio: Emitter | null = null;
  private fila: [{ s: number; way: 1 | -1 }, { s: number; way: 1 | -1 }];
  private desvio: [{ a: number; b: number; way: 1 | -1; off: number }, { a: number; b: number; way: 1 | -1; off: number }];
  constructor(private road: Estrada, readonly br: Bridge, s: number) {
    this.k = s > (br.s0 + br.s1) / 2 ? 1 : 0;
    this.de = br.s0 - 1.5;
    this.anda = br.s1 + 1.5 - CONVES - this.de;
    // o trânsito espera a vez encostado, nas duas margens, e deixa a rampa livre
    this.fila = [{ s: br.s0 - 22, way: 1 }, { s: br.s1 + 22, way: -1 }];
    this.desvio = [{ a: br.s0 - 210, b: br.s0 + 4, way: 1, off: -3.3 }, { a: br.s1 - 4, b: br.s1 + 210, way: -1, off: 3.3 }];
  }
  get indo(): boolean {
    return this.k > 0 && this.k < 1;
  }
  nasce(cena: THREE.Object3D, land: RoadWorld, jogo: Jogo): void {
    this.malha = new THREE.Mesh(cascoGeo(land.tier < 2), solidMat());
    cena.add(this.malha);
    this.rio = jogo.fx?.emitter('foam', { rate: 0, size: 1.1 }) ?? null;
  }
  /** antes de cada passo da física. Devolve verdadeiro se o caminhão está em cima e ela anda (ninguém dirige) */
  passo(rig: Rig, dt: number): boolean {
    const nariz = rig.s + 5;
    const { de, anda } = this;
    if (nariz < de - 60 || rig.s > this.br.s1 + 60) return false;
    if (this.k === 0) {
      const falta = de + CONVES - 1.6 - nariz;
      if (rig.v > 0 && falta < 26) rig.v = Math.min(rig.v, Math.max(0, falta * 0.55));
      this.espera = falta < 2.4 && Math.abs(rig.v) < 0.9 ? this.espera + dt : 0;
      if (this.espera < 0.9) return false;
    } else if (this.k === 1) {
      // já do outro lado: não dá para cair de ré no rio
      const rabo = rig.s - (rig.coupled && rig.tl[0] ? rig.tl[0].len + 3 : 2);
      if (rig.v < 0 && rabo < de + anda + 1.5) rig.v = 0;
      return false;
    }
    // solta devagar, cruza e encosta macio
    const falta = (1 - this.k) * anda;
    this.v = Math.min(this.v + dt * 0.55, 4.2, Math.max(0.25, Math.sqrt(falta * 0.9)));
    const d = Math.min(falta, this.v * dt);
    this.k = falta - d < 0.02 ? 1 : this.k + d / anda;
    this.road.sample((this.br.s0 + this.br.s1) / 2, O);
    const dx = Math.sin(O[3]) * d;
    const dz = Math.cos(O[3]) * d;
    for (const u of [rig.tr, ...rig.tl]) {
      u.x += dx;
      u.z += dz;
    }
    rig.v = 0;
    return true;
  }
  quadro(t: number, jogo: Jogo): void {
    const s = this.de + CONVES / 2 + this.anda * this.k;
    this.road.sample(s, O);
    if (this.malha) {
      this.malha.position.set(O[0], O[1] + 0.02, O[2]);
      this.malha.rotation.set(0, O[3], this.indo ? Math.sin(t * 0.9) * 0.004 : 0, 'YXZ');
    }
    if (this.rio) {
      this.rio.rate = this.indo ? 26 : 0;
      this.rio.pos.set(O[0] - Math.sin(O[3]) * (CONVES / 2 - 1), O[1] - 1.2, O[2] - Math.cos(O[3]) * (CONVES / 2 - 1));
    }
    const T = jogo.trafego();
    if (!T) return;
    if (!T.segura.includes(this.fila[0])) {
      T.segura.push(...this.fila);
      T.desvio.push(...this.desvio);
    }
    const dt = Math.min(0.1, Math.max(0, t - this.t0));
    this.t0 = t;
    const eu = jogo.eu().s;
    let n = 0;
    for (const c of T.cars) {
      const d = c.way > 0 ? this.br.s0 - c.s : c.s - this.br.s1;
      if (d < 4 || d > 210) continue;
      // quem parou sem ter encostado termina de encostar: a faixa da balsa fica sempre livre
      const alvo = -c.way * 3.3;
      if (c.v < 2 && Math.abs(c.off - alvo) > 0.05) c.off += Math.sign(alvo - c.off) * Math.min(Math.abs(alvo - c.off), dt * 1.3);
      // a fila não cresce para sempre: o terceiro da nossa mão some enquanto está longe
      if (c.way > 0 && c.s - eu > 130 && ++n > 2) T.clear(c.s - 0.01, c.s + 0.01);
    }
    // ninguém nasce em cima da água
    if (T.cars.some((c) => c.s > this.br.s0 - 14 && c.s < this.br.s1 + 14)) T.clear(this.br.s0 - 14, this.br.s1 + 14);
  }
  fecha(): void {
    this.malha?.geometry.dispose();
    this.malha?.removeFromParent();
    this.rio?.remove();
    this.malha = this.rio = null;
  }
}

/* ------------------------------ barro e poeira ------------------------------ */
const CEU = { clear: 0.26, cloudy: 0.46, rain: 0.74 };
export class Terra {
  private mud: Mud | null = null;
  private po: Emitter[] = [];
  private lama: Emitter[] = [];
  private deles: Emitter[] = [];
  private p: MudSample = { h: 0, water: 0, track: 0, wet: 0, grip: 0.68, drag: 0.03, soft: 0 };
  private wet: number;
  private piso: number;
  constructor(private road: Estrada, private land: RoadWorld, private jogo: Jogo, ceu: keyof typeof CEU, rico = land.tier >= 2) {
    this.wet = this.piso = CEU[ceu];
    if (rico) {
      this.mud = createMud(land.env.quality, land.env.sky, { ...PERFIL, color: '#b8693f', wetColor: '#5a2c16', water: '#8a5a38' });
      this.mud.patch(land.mat, { lat: 'vRd.x', along: 'vRd.y', mask: 'gBarro', wet: 'max(uGsWet, gAtol)' });
      this.mud.state.wet.value = this.wet;
    }
    const fx = jogo.fx;
    if (!fx) return;
    for (let i = 0; i < 2; i++) {
      this.po.push(fx.emitter('dust', { rate: 0, size: 1.7, life: 1.5, color: 0xc98a5e, radius: 0.5 }));
      this.lama.push(fx.emitter('splash', { rate: 0, size: 0.55, color: 0x6b3a20, radius: 0.25 }));
    }
    for (let i = 0; i < 3; i++) this.deles.push(fx.emitter('dust', { rate: 0, size: 1.9, life: 1.7, color: 0xc98a5e, radius: 0.7 }));
  }
  /** aderência e arrasto debaixo do caminhão (nunca prende de vez: atoleiro é força, não parede) */
  sente(rig: Rig, dt: number, out: { grip: number; drag: number }): boolean {
    if (!this.road.rota.barro(rig.s) || this.road.bridges.some((b) => rig.s > b.s0 - 2 && rig.s < b.s1 + 2)) return false;
    const k = this.fundo(rig.s - 2);
    const p = mudProfile(rig.lat, rig.s % 8192, Math.max(this.wet, k), PERFIL, this.p);
    out.grip = Math.max(0.5, 0.96 - p.wet * 0.48);
    out.drag = 0.008 + 0.05 * p.wet * p.wet;
    if (k > 0 || this.cava > 0) return this.atola(rig, dt, k, out);
    rig.patina = this.gira = 0;
    const v = Math.abs(rig.v);
    if (v > 0.05) rig.v = Math.sign(rig.v) * Math.max(0, v - Math.min(out.drag * G, 0.3 + v * 0.4) * dt);
    return true;
  }
  /** quanto o caminhão está no atoleiro: a pior roda manda (cavalo e carreta) */
  private fundo(s: number): number {
    const R = this.road.rota;
    return Math.max(R.barral(s + 4), R.barral(s), R.barral(s - 9) * 0.7);
  }
  /** buraco que a roda patinando já cavou (0..1) e há quanto tempo ela tenta sair */
  private cava = 0;
  private preso = 0;
  private gira = 0;
  /** ATOLEIRO. Embalado, passa. Pé no fundo devagar, a roda patina, joga lama e cava: segura mais. Sai aliviando o pé
   *  (a roda volta a morder), dando ré no próprio rastro ou insistindo: depois de uns segundos ela acha chão firme */
  private atola(rig: Rig, dt: number, k: number, out: { grip: number; drag: number }): boolean {
    const v = Math.abs(rig.v);
    const pe = rig.pe;
    const giro = k * Math.max(0, Math.min(1, (pe - 0.5) * 2.4)) * Math.max(0, 1 - v / 6.5);
    this.gira = giro * 9;
    rig.patina += (giro * 6.5 - rig.patina) * Math.min(1, dt * 5);
    this.preso = k > 0.3 && v < 0.6 && pe > 0.2 ? this.preso + dt : Math.max(0, this.preso - dt * (v > 1 ? 1 : 0));
    const firme = Math.max(0, Math.min(1, (this.preso - 7) / 5));
    this.cava = Math.max(0, Math.min(1, this.cava + dt * (giro * 0.3 * (1 - firme) - (pe < 0.6 ? 0.16 : 0) - v * 0.06 - (k > 0 ? 0 : 1) - firme * 0.2)));
    const re = rig.gear < 0 ? 0.55 : 1;
    out.grip = 0.96 - 0.5 * k - 0.16 * giro * (1 - firme);
    out.drag = 0.008 + (0.075 * k + 0.13 * this.cava) * re * (1 - 0.6 * firme);
    if (v > 0.02) rig.v = Math.sign(rig.v) * Math.max(0, v - Math.min(out.drag * G, 0.3 + v * 0.4 + 3 * k) * dt);
    // escorrega de lado dentro do trilho: sempre igual no mesmo lugar
    rig.tr.yaw += (Math.sin(rig.s * 0.37) * 0.03 + Math.sin(rig.s * 0.151 + 1) * 0.025) * k * Math.min(1, v / 5) * dt;
    return true;
  }
  /** molhado de agora (0 seco … 1 barral) */
  get molhado(): number {
    return this.wet;
  }
  quadro(dt: number, t: number): void {
    const { road, land, jogo, mud } = this;
    const chuva = jogo.chuva();
    this.wet = chuva > 0.05 ? Math.min(1, this.wet + dt * chuva * 0.012) : Math.max(this.piso, this.wet - dt / 480);
    land.mat.u.uLama.value = this.wet;
    const eu = jogo.eu();
    if (mud) {
      mud.update(dt, chuva, eu.s % 8192);
      mud.state.wet.value = this.wet;
      if (Math.abs(eu.v) > 0.3 && road.rota.barro(eu.s)) for (const [ds, w] of [[4.3, 0.34], [0.6, 0.6], [-0.7, 0.6], [-8.6, 0.6], [-9.9, 0.6]]) for (const l of [-0.95, 0.95]) {
        mud.molhado = Math.max(this.wet, road.rota.barral(eu.s + ds));
        mud.roll((eu.s + ds) % 8192, eu.lat + l, w, 0.8, dt, this.p, this.cava, eu.v);
      }
    }
    const seco = Math.max(0, 1 - this.wet * 1.7);
    const aqui = this.fundo(eu.s - 2);
    const poe = (e: Emitter | undefined, s: number, lat: number, v: number, k: number, cor: boolean, extra = 0) => {
      if (!e) return;
      const w = Math.abs(v) + extra;
      const on = k > 0 && road.rota.barro(s) && w > 1.2;
      e.rate = on ? k * Math.min(1.4, w / 13) * Math.min(1, w / 2.5) : 0;
      if (!on || !cor) return;
      road.sample(s, O);
      e.pos.set(O[0] + Math.cos(O[3]) * lat, O[1] + 0.25, O[2] - Math.sin(O[3]) * lat);
    };
    this.po.forEach((e, i) => poe(e, eu.s - (i ? 10 : 1), eu.lat + (i ? 0.9 : -0.9), eu.v, 34 * seco * (1 - aqui), true));
    this.lama.forEach((e, i) => poe(e, eu.s + (i ? 4 : -0.6), eu.lat + (i ? 1.2 : -1.2), eu.v, 46 * Math.max(aqui, Math.max(0, this.wet - 0.5) * 2), true, this.cava * 4 + this.gira));
    const T = jogo.trafego();
    if (T && this.deles.length) {
      const l = T.cars.filter((c) => c.s > eu.s - 60 && c.s < eu.s + 230).sort((a, b) => Math.abs(a.s - eu.s) - Math.abs(b.s - eu.s));
      this.deles.forEach((e, i) => {
        const c = l[i];
        if (!c) e.rate = 0;
        else poe(e, c.s - c.way * c.len * 0.5, -c.way * 1.9 + c.off, c.v, 24 * seco, true);
      });
    }
    void t;
  }
  fecha(): void {
    for (const e of [...this.po, ...this.lama, ...this.deles]) e.remove();
    this.mud?.dispose();
    this.mud = null;
  }
}

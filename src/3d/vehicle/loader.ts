/* ============================================================
 *  CARREGAMENTO — a cena de encher uma carreta, do jeito de cada carga, comum aos jogos de caminhão:
 *    granel  escavadeira do Garimpo tira do monte e despeja (Digger/Scooper, o mesmo braço de lá)
 *    rampa   a máquina sobe andando pelas rampas da prancha
 *    portico guindaste de pórtico pega ao lado, atravessa e pousa
 *    garra   máquina de garra pega o feixe de tora na pilha e pousa entre os fueiros
 *    garfo   empilhadeira pesada traz de lado e entrega em cima
 *  Descarregar (no galpão): escorre, rampa ao contrário ou ponte rolante.
 *  Tudo no referencial da carreta (origem no eixo de trás, frente em +z).
 *    const l = new Loader(cena, { way, trailer, cargo, color, ground }); l.step(dt) → 0..1; l.skip(); l.dispose();
 * ============================================================ */
import * as THREE from 'three';
import { makeClods, type Particles } from '../../games/garimpo/fx';
import { buildExcavator, EXC, linkBucket, type ExcavatorParts } from '../../games/garimpo/models/excavator';
import type { LowboyParts, TrailerParts } from '../../games/garimpo/models/trailers';
import { S } from '../model/mats';
import { driver } from '../model/cabin';
import { part, rpoly } from '../model/mb';
import { heapMesh, K, lamp, mound, type Ram, seat, steering, tailLamp, wheelMesh } from '../model/parts';
import { prende } from './cargo/frouxa';
import { Digger, Scooper, type Soil } from './digger';

export type LoadWay = 'granel' | 'rampa' | 'portico' | 'garfo' | 'doca' | 'garra' | 'liquido';
/** no galpão: o granel escorre por baixo, a máquina desce andando, o resto sai na ponte rolante */
export type DropWay = 'escorre' | 'rampa' | 'ponte' | 'liquido' | 'garfo' | 'doca';
export interface LoadScene {
  way: LoadWay | DropWay;
  /** tirar em vez de pôr */
  out?: boolean;
  trailer: TrailerParts;
  /** a carga montada (null = granel) */
  cargo: THREE.Object3D | null;
  /** cor do granel */
  color: number;
  /** monte de minério leva pedra; grão e café são lisos */
  pedra?: boolean;
  /** altura do chão no referencial da carreta */
  ground: (x: number, z: number) => number;
  /** altura e meia largura da carga (m) */
  h?: number;
}
const _v = new THREE.Vector3();
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** 0..1 macio entre dois instantes */
const ease = (t: number, a: number, b: number) => {
  const k = clamp((t - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};
/** braço da escavadeira: ângulos → malhas e pistões */
export function poseExcavator(g: THREE.Object3D, p: ExcavatorParts, swing: number, boomA: number, armA: number, bucketA: number, fill: number): void {
  p.house.rotation.y = swing;
  p.boom.rotation.x = -boomA;
  p.arm.rotation.x = armA;
  p.bucket.rotation.x = bucketA;
  g.updateMatrixWorld(true);
  const pin = (cyl: Ram, par: THREE.Object3D, ay: number, az: number, other: THREE.Object3D, by: number, bz: number) => {
    other.localToWorld(_v.set(0, by, bz));
    par.worldToLocal(_v);
    cyl.set(0, ay, az, _v.x, _v.y, _v.z);
  };
  const [[hy, hz], [by, bz]] = EXC.boomPin;
  const [[ay, az], [ry, rz]] = EXC.armPin;
  pin(p.cylBoom, p.house, hy, hz, p.boom, by, bz);
  pin(p.cylArm, p.boom, ay, az, p.arm, ry, rz);
  const [qy, qz] = linkBucket(p, bucketA);
  p.cylBucket.set(0, EXC.bucketPin[0], EXC.bucketPin[1], 0, qy, qz);
  p.heap.visible = fill > 0.02;
  // a terra enche do fundo para a boca, sempre de lado a lado: nunca uma pedrinha solta no meio
  const w = Math.min(1.08, 0.86 + fill * 0.24);
  p.heap.scale.set(w, 0.3 + fill * 0.8, w);
  p.heap.position.y = 0.16 - 0.24 * fill;
}
/** contorno da concha no referencial dela [y, z]: costas, fundo e ponta dos dentes */
const CONCHA = [[-0.4, 0.26], [0, 0.13], [0.33, 0.48], [0.33, 0.72], [0.2, 0.94], [-0.05, 1.12], [-0.42, 1.3]] as const;
/** altura da origem da escavadeira em cima da sola da esteira (m) */
const ESTEIRA = 0.985;
const _w = new THREE.Vector3();
/** ponto mais alto do chão debaixo das esteiras: a máquina apoia nele e nunca enterra */
function sola(chao: (x: number, z: number) => number, x: number, z: number): number {
  let y = -99;
  for (let i = -3; i <= 3; i++) for (let j = -4; j <= 4; j++) y = Math.max(y, chao(x + i * 0.49, z + j * 0.56));
  return y;
}
/** quanto a concha está abaixo do chão (m; 0 = fora). No monte ela morde até `morde`, mas nunca passa do piso */
export function conchaNoChao(g: THREE.Object3D, p: ExcavatorParts, chao: (x: number, z: number) => number, piso: (x: number, z: number) => number, morde: number): number {
  let d = 0;
  for (const [y, z] of CONCHA) for (const x of [-0.68, 0.68]) {
    p.bucket.localToWorld(_w.set(x, y, z));
    g.parent!.worldToLocal(_w);
    const [y0, y1] = [piso(_w.x, _w.z), chao(_w.x, _w.z)];
    d = Math.max(d, Math.max(y0, y1 - morde) - _w.y);
  }
  return d;
}

function gantry(): { root: THREE.Group; trolley: THREE.Group; ropes: THREE.Object3D[]; hook: THREE.Group } {
  const root = part((b) => {
    b.use(S.paint, 0xf0b21c);
    for (const z of [2.6, -2.6]) {
      b.box(17.4, 0.75, 0.42, -4.1, 9.0, z, 0.03);
      for (const x of [4.2, -12.4]) b.bar([x, 0.75, z * 1.35], [x, 8.8, z], 0.2, 8).box(0.62, 0.3, 0.62, x, 8.55, z, 0.03);
    }
    for (const x of [4.2, -12.4]) {
      b.use(S.paint, 0xf0b21c).box(0.5, 0.4, 8.0, x, 0.85, 0, 0.04).box(0.34, 0.34, 5.2, x, 8.6, 0, 0.03).bar([x, 1.2, 3.1], [x, 6.2, -2.9], 0.07, 6).bar([x, 1.2, -3.1], [x, 6.2, 2.9], 0.07, 6);
      for (const z of [3.4, -3.4]) {
        b.use(S.rubber, 0x18191b).lathe([[0.3, -0.24], [0.58, -0.24], [0.62, -0.18], [0.62, 0.18], [0.58, 0.24], [0.3, 0.24]], 'x', x, 0.62, z, 26);
        b.use(S.steel, 0xb8bdc1).cyl(0.32, 0.4, 'x', x, 0.62, z, 20, 0.03);
      }
      b.use(S.paint, 0x17181a);
      for (let i = 0; i < 4; i++) b.box(0.52, 0.42, 0.28, x, 0.85, -2.4 + i * 1.6, 0.03);
    }
    // cabine do operador e escada
    b.use(S.paint, 0x2b6cb0).box(1.2, 0.12, 1.3, 3.4, 6.4, 2.2, 0.03).box(1.2, 0.12, 1.3, 3.4, 8.2, 2.2, 0.03).box(0.08, 1.7, 1.3, 3.96, 7.3, 2.2, 0.02);
    b.use([0.1, 0.2, 0, 0], 0x1c2830).box(1.05, 1.62, 1.18, 3.36, 7.3, 2.2, 0.04);
    b.fine(() => {
      b.use(S.steel, 0xaab0b4);
      for (let i = 0; i < 16; i++) b.box(0.4, 0.03, 0.03, 4.5, 1.3 + i * 0.45, 2.9, 0.004);
      b.bar([4.3, 1.0, 2.9], [4.3, 8.4, 2.9], 0.02, 5).bar([4.7, 1.0, 2.9], [4.7, 8.4, 2.9], 0.02, 5);
    });
    b.light(0xffb020, 0.9).box(0.16, 0.16, 0.16, 4.2, 9.5, 2.6, 0.04).box(0.16, 0.16, 0.16, -12.4, 9.5, 2.6, 0.04);
  }, 90, 0.14);
  const trolley = part((b) => {
    b.use(S.paint, 0x2b2e33).box(1.5, 0.5, 5.7, 0, 9.55, 0, 0.04);
    b.use(S.steel, 0x9aa0a5).cyl(0.32, 1.2, 'x', 0, 9.95, 1.3, 20, 0.03).cyl(0.32, 1.2, 'x', 0, 9.95, -1.3, 20, 0.03);
  }, 90, 0.14);
  root.add(trolley);
  const ropes = [1, -1].map((s) => {
    const r = part((b) => {
      b.use(S.iron, 0x2a2c2f);
      for (const x of [0.4, -0.4]) b.cyl(0.028, 1, 'y', x, -0.5, s * 1.7, 6, 0);
    }, 90, 0.01);
    r.position.y = 9.4;
    trolley.add(r);
    return r;
  });
  const hook = part((b) => {
    b.use(S.paint, 0xf0b21c).box(1.3, 0.24, 4.6, 0, 0, 0, 0.03).box(2.7, 0.2, 0.24, 0, 0, 2.2, 0.03).box(2.7, 0.2, 0.24, 0, 0, -2.2, 0.03);
    b.use(S.steel, 0x9aa0a5);
    for (const z of [1.7, -1.7]) b.cyl(0.2, 0.9, 'x', 0, 0.3, z, 18, 0.02);
  }, 90, 0.1);
  trolley.add(hook);
  return { root, trolley, ropes, hook };
}
/** ponte rolante baixa, para dentro do galpão */
function bridge(): ReturnType<typeof gantry> {
  const root = part((b) => {
    b.use(S.paint, 0xf0b21c);
    for (const z of [1.9, -1.9]) b.box(10.2, 0.42, 0.26, 0, 5.95, z, 0.02);
    b.use(S.paint, 0x2b2e33).box(1.2, 0.3, 4.2, 0, 5.95, 0, 0.03);
    for (const x of [4.95, -4.95]) b.box(0.3, 0.3, 4.6, x, 5.95, 0, 0.03);
  }, 70, 0.12);
  const trolley = new THREE.Group();
  root.add(trolley);
  const ropes = [1, -1].map((s) => {
    const r = part((b) => {
      b.use(S.iron, 0x2a2c2f);
      for (const x of [0.4, -0.4]) b.cyl(0.026, 1, 'y', x, -0.5, s * 1.7, 6, 0);
    }, 70, 0.01);
    r.position.y = 5.8;
    trolley.add(r);
    return r;
  });
  const hook = part((b) => {
    b.use(S.paint, 0xf0b21c).box(0.5, 0.16, 4.4, 0, 0, 0, 0.02).box(2.5, 0.14, 0.2, 0, 0, 2.1, 0.02).box(2.5, 0.14, 0.2, 0, 0, -2.1, 0.02);
  }, 70, 0.1);
  trolley.add(hook);
  return { root, trolley, ropes, hook };
}
/** garra de tora: rotator no alto, duas bocas curvas que giram em volta de z. Origem no pino da ponta do braço; o feixe fica 1,3 m abaixo */
function garra(): { root: THREE.Group; bocas: THREE.Group[] } {
  const L = 0xd9a21b;
  const root = part((b) => {
    b.use(S.iron, 0x2f3337).both(() => b.box(0.04, 0.34, 0.16, 0.12, -0.08, 0, 0.01));
    b.use(S.steel, 0x9aa0a5).cyl(0.05, 0.34, 'x', 0, 0, 0, 12, 0.006);
    b.use(S.iron, 0x34393d).cyl(0.2, 0.2, 'y', 0, -0.3, 0, 20, 0.02).cyl(0.26, 0.05, 'y', 0, -0.41, 0, 20, 0.008);
    b.use(S.paint, L).box(0.86, 0.26, 0.84, 0, -0.56, 0, 0.04);
    b.use(S.chrome, 0xd0d4d8).cyl(0.035, 0.7, 'x', 0, -0.76, 0.2, 10, 0).cyl(0.035, 0.7, 'x', 0, -0.76, -0.2, 10, 0);
    b.fine(() => b.use(S.rubber, 0x141516).tube([[0.1, 0.05, 0.12], [0.34, -0.1, 0.2], [0.3, -0.42, 0.24]], 0.02, 6, 4).tube([[-0.1, 0.05, 0.12], [-0.34, -0.1, 0.2], [-0.3, -0.42, 0.24]], 0.02, 6, 4));
  }, 70, 0.1);
  const bocas = [1, -1].map((s) => {
    const g = part((b) => {
      const P: [number, number][] = [[-0.1, 0.12], [0.35, 0.1], [0.72, 0.0], [0.94, -0.24], [1.0, -0.55], [0.92, -0.92], [0.62, -1.22], [0.12, -1.34], [0.14, -1.27], [0.52, -1.1], [0.78, -0.85], [0.86, -0.54], [0.78, -0.28], [0.58, -0.12], [0.3, -0.06], [-0.08, -0.08]];
      b.use(S.paint, L);
      for (const z of [-0.36, 0, 0.36]) b.at(0, 0, z, () => b.plate(P.slice().reverse(), 0.05, 0, 0, 0, 0.008), 0, (s * Math.PI) / 2, 0);
      b.use(S.iron, 0x3a3e42);
      for (const [x, y] of [[0.0, 0.02], [0.9, -0.3], [0.93, -0.72], [0.7, -1.1], [0.2, -1.3]]) b.cyl(0.035, 0.78, 'z', s * x, y, 0, 10, 0.004);
    }, 70, 0.06);
    g.position.set(s * 0.3, -0.62, 0);
    root.add(g);
    return g;
  });
  return { root, bocas };
}
/** empilhadeira de contrapeso, frente em +z: chassi com caixa de roda, contrapeso fundido redondo, posto aberto com teto de grade, torre dupla */
/** escala do desenho para uma máquina de 2,5 t: 2,8 m sem o garfo, 1,4 m de largura */
const EMP = 0.66;
export function forklift(oper = false): { root: THREE.Group; fork: THREE.Group; wheels: THREE.Object3D[]; torre: THREE.Group } {
  const Y = 0xeca21a;
  const G = 0x26292c;
  const RODAS = [[0.55, 0.55], [-1.9, 0.46]] as const;
  const root = new THREE.Group();
  const corpo = part((b) => {
    const n = b.lo ? 3 : 7;
    const vao = (z: number, r: number): [number, number][] => Array.from({ length: (b.lo ? 8 : 16) + 1 }, (_, i) => { const a = (i / (b.lo ? 8 : 16)) * Math.PI; return [z - Math.cos(a) * r, r - 0.07 + Math.sin(a) * r]; });
    b.mud = { y0: 0.2, y1: 1.1, k: 0.45 };
    // miolo do chassi, para-lama da frente e contrapeso
    b.use(S.iron, G).plate(rpoly([[-2.4, 0.34, 0.1], [0.95, 0.34, 0.12], [0.95, 0.98, 0.1], [-2.4, 1.05, 0.1]], 0.1, n), 1.46, 0, 0, 0, 0.03);
    b.use(S.paint, Y);
    b.both(() => b.plate([[-0.42, 0.48], ...vao(0.55, 0.64), [1.24, 0.48], [1.2, 1.2], [1.05, 1.3], [-0.2, 1.3], [-0.42, 1.18]], 0.44, 0.96, 0, 0, 0.05));
    b.plate([...rpoly([[-1.34, 0.4, 0.05], [-1.2, 1.5, 0.12], [-1.45, 1.78, 0.2], [-2.62, 1.72, 0.42], [-2.98, 1.2, 0.4], [-2.9, 0.4, 0.2]], 0.1, n).slice().reverse(), ...vao(-1.9, 0.54)], 2.12, 0, 0, 0, 0.17);
    // capô do motor sob o banco
    b.use(S.plastic, 0x34383b).plate(rpoly([[-1.5, 1.0, 0.03], [-0.3, 1.0, 0.04], [-0.36, 1.5, 0.12], [-1.5, 1.62, 0.1]], 0.1, n), 1.3, 0, 0, 0, 0.06);
    b.mud = null;
    if (!b.far) {
      // grelha e engate do contrapeso, degraus, piso
      b.use(S.plastic, 0x17191a);
      for (let i = 0; i < 5; i++) b.box(0.9, 0.035, 0.05, 0, 1.0 + i * 0.09, -2.965 + i * 0.012, 0);
      b.use(S.iron, 0x3a3e42).cyl(0.05, 0.3, 'y', 0, 0.62, -2.98, 10, 0.01).box(0.26, 0.05, 0.16, 0, 0.5, -2.95, 0).box(0.26, 0.05, 0.16, 0, 0.74, -2.95, 0);
      b.use(S.steel, 0x767c80).both(() => b.box(0.3, 0.04, 0.5, 0.92, 0.66, -0.72, 0).box(0.03, 0.34, 0.5, 0.78, 0.82, -0.72, 0));
      b.use(S.rubber, 0x1b1d1f).box(1.4, 0.04, 0.95, 0, 1.0, 0.18, 0);
      // painel, coluna, volante, alavancas, banco
      b.use(S.plastic, 0x202326).plate(rpoly([[0.56, 1.0, 0.03], [0.92, 1.0, 0.03], [0.86, 1.72, 0.08], [0.66, 1.66, 0.06]], 0.06, n), 1.3, 0, 0, 0, 0.03).bar([0.1, 1.1, 0.6], [0.1, 1.86, 0.03], 0.04, 7);
      b.light(0x9fe0c0, 0.4).box(0.24, 0.12, 0.012, -0.34, 1.66, 0.65, 0, 0.3);
      steering(b, 0.1, 1.9, 0, 0.25);
      for (let i = 0; i < 3; i++) b.use(S.chrome, 0xc4c9cc).bar([-0.28 - i * 0.11, 1.68, 0.72], [-0.28 - i * 0.11, 1.92, 0.64], 0.013, 5).use(S.plastic, [0xc4281c, 0x17191a, 0x17191a][i]).ball(0.034, -0.28 - i * 0.11, 1.94, 0.63, b.lo ? 6 : 10);
      seat(b, 0.1, 1.5, -0.72, { color: 0x24272a, base: 0.05, arms: !b.lo });
      // botijão deitado em cima do contrapeso, com cinta e mangueira
      b.use(S.paint, 0xc9ccc8).lathe([[0, -0.46], [0.1, -0.46], [0.17, -0.4], [0.19, -0.32], [0.19, 0.32], [0.17, 0.4], [0.1, 0.46], [0, 0.46]], 'x', 0, 1.98, -2.12, b.lo ? 27 : 22);
      b.use(S.iron, G).both(() => b.box(0.05, 0.42, 0.44, 0.24, 1.95, -2.12, 0)).box(0.7, 0.06, 0.4, 0, 1.76, -2.12, 0);
      b.use(S.rubber, 0x141516).tube([[0.48, 1.98, -2.12], [0.6, 1.95, -2.0], [0.58, 1.6, -1.6]], 0.018, 5, 4);
    }
    // teto de proteção: colunas dobradas, quadro e grade
    b.use(S.paint, G);
    b.both(() => b.tube([[0.7, 1.05, 0.94], [0.69, 1.8, 0.78], [0.64, 2.86, 0.34], [0.62, 2.98, 0.2], [0.62, 3.02, 0], [0.62, 3.0, -1.36], [0.64, 2.9, -1.52], [0.7, 1.7, -1.72]], 0.052, b.lo ? 6 : 10, b.lo ? 2 : 4));
    b.bar([-0.64, 2.95, 0.24], [0.64, 2.95, 0.24], 0.045, 7).bar([-0.64, 2.99, -1.38], [0.64, 2.99, -1.38], 0.045, 7);
    if (!b.far) for (let i = 0; i < 7; i++) b.box(0.035, 0.06, 1.62, -0.48 + i * 0.16, 3.0, -0.57, 0);
    // faróis, giroflex, lanternas, faixa refletiva
    b.both(() => {
      lamp(b, 0.72, 2.45, 0.6, 0.085, {});
      tailLamp(b, 0.8, 1.5, -2.86, 0.2, 0.12, K.red);
      if (!b.far) b.light(0xf2efe6, 0.24).box(0.012, 0.06, 0.8, 1.066, 1.34, -2.0, 0);
    });
    b.use(S.plastic, 0x17191a).cyl(0.075, 0.05, 'y', 0.4, 3.06, -1.1, 10, 0).light(0xffa020, 0.9).cyl(0.06, 0.12, 'y', 0.4, 3.14, -1.1, b.lo ? 20 : 14, 0.02);
    b.decal('hazard', 1.1, 0.14, 0, 1.5, -2.92, Math.PI, 0.32);
    // torre: trilho de fora em U, trilho de dentro, travessas, dois cilindros, correntes na polia e cilindros de inclinação
    b.use(S.iron, 0x34393d);
    b.both(() => {
      b.box(0.05, 3.5, 0.22, 0.68, 1.85, 1.16, 0).box(0.12, 3.5, 0.03, 0.63, 1.85, 1.06, 0).box(0.12, 3.5, 0.03, 0.63, 1.85, 1.26, 0);
      b.use(S.chrome, 0xd0d4d8).cyl(0.045, 3.1, 'y', 0.4, 1.9, 1.08, b.lo ? 18 : 14, 0).use(S.iron, 0x2b2f33).cyl(0.07, 2.0, 'y', 0.4, 1.35, 1.08, b.lo ? 18 : 14, 0.01);
      b.use(S.chrome, 0xc4c9cc).bar([0.6, 0.82, 0.5], [0.62, 1.42, 1.06], 0.03, 7).use(S.iron, 0x34393d);
    });
    for (const [y, z] of [[0.42, 1.12], [2.3, 1.04], [3.54, 1.16]]) b.box(1.36, 0.14, 0.1, 0, y, z, 0);
  }, 60, 0.12);
  // gente não encolhe junto: senta no banco na medida de verdade e o volante chega perto
  if (oper) root.add(part((b) => b.at(0, 0, 0, (q) => {
    driver(q, 0.066, 1.1, -0.46, [0.066, 1.254, 0], 3);
    // canela e botina até o assoalho
    for (const s of [1, -1]) {
      q.use(S.leather, 0x33415c).tube([[0.066 + s * 0.09, 0.93, 0.01], [0.066 + s * 0.1, 0.82, 0.05], [0.066 + s * 0.1, 0.73, 0.04]], 0.055, 8, 3);
      q.use(S.rubber, 0x1c1a18).box(0.095, 0.08, 0.25, 0.066 + s * 0.1, 0.71, 0.08, 0.03);
    }
  }), 60, 0.12));
  // estágio de dentro da torre: sobe quando o garfo passa da altura do peito
  const torre = part((b) => {
    b.both(() => {
      b.use(S.iron, 0x4a5055).box(0.05, 3.35, 0.14, 0.55, 1.86, 1.16, 0);
      if (b.far) return;
      b.use(S.steel, 0x8f9598).cyl(0.09, 0.05, 'x', 0.22, 3.46, 1.17, b.lo ? 20 : 16, 0);
      b.use(S.iron, 0x5a5f62);
      if (b.lo) b.box(0.035, 2.6, 0.02, 0.22, 2.16, 1.26, 0);
      else for (let y = 0.9; y < 3.45; y += 0.075) b.box(y % 0.15 < 0.075 ? 0.045 : 0.03, 0.062, 0.022, 0.22, y, 1.26, 0);
    });
    b.use(S.iron, 0x34393d).box(1.1, 0.12, 0.1, 0, 3.4, 1.16, 0).box(1.1, 0.12, 0.1, 0, 0.5, 1.16, 0);
  }, 60, 0.1);
  const fork = part((b) => {
    b.use(S.iron, 0x3b4045).box(1.24, 0.13, 0.08, 0, 0.12, 1.33, 0).box(1.24, 0.13, 0.08, 0, 0.62, 1.33, 0);
    b.both(() => b.box(0.08, 0.66, 0.1, 0.42, 0.37, 1.29, 0).box(0.05, 1.35, 0.05, 0.6, 0.72, 1.33, 0));
    b.box(1.24, 0.05, 0.05, 0, 1.4, 1.33, 0);
    if (!b.far) for (let i = 0; i < 6; i++) b.box(0.025, 0.74, 0.025, -0.43 + i * 0.172, 1.03, 1.33, 0);
    // garfo em L que afina na ponta
    b.use(S.steel, 0x7a8186).both(() => b.plate([[1.37, -0.035], [3.72, -0.035], [3.8, -0.02], [3.8, -0.008], [2.5, 0.042], [1.5, 0.05], [1.45, 0.1], [1.45, 0.78], [1.37, 0.78]], 0.15, 0.42, 0, 0, 0.008));
  }, 60, 0.1);
  // o garfo anda em metros de verdade: só o desenho dele encolhe
  const garfo = new THREE.Group();
  garfo.add(fork);
  const torres = new THREE.Group();
  torres.add(torre);
  for (const g of [corpo, fork, torre]) g.scale.setScalar(EMP);
  root.add(corpo, garfo, torres);
  const wheels: THREE.Object3D[] = [];
  for (const s of [1, -1]) for (const [z, r] of RODAS) {
    const w = wheelMesh(r, 0.36, 0xe4e2da, 'road', 40);
    w.position.set(s * 0.98, r, z);
    if (s < 0) w.rotation.y = Math.PI;
    wheels.push(w);
    corpo.add(w);
  }
  return { root, fork: garfo, wheels, torre: torres };
}

/** braço de encher tanque por cima: coluna, lança que gira e tubo que desce na boca */
function fillArm(): THREE.Group {
  const g = new THREE.Group();
  g.add(part((b) => {
    b.use(S.concrete, 0xa9a59b).box(1.0, 0.24, 1.0, 0, 0.06, 0, 0.03);
    b.use(S.paint, 0xe8a01c).cyl(0.13, 4.5, 'y', 0, 2.3, 0, 18, 0.01).box(0.42, 0.03, 0.42, 0, 0.2, 0, 0.004);
    b.use(S.steel, 0xb9bdc1).tube([[-0.32, 0.1, 0], [-0.32, 3.9, 0], [-0.3, 4.3, 0], [0, 4.46, 0]], 0.07, 10, 3);
    b.use(S.paint, 0xf4f1ea).box(0.06, 0.4, 0.34, 0.14, 1.5, 0, 0.02).use(S.paint, 0xc3281c).box(0.03, 0.07, 0.07, 0.18, 1.42, 0, 0.01);
    for (const s of [1, -1]) b.use(S.paint, 0xf2b20f).cyl(0.06, 0.9, 'y', 0.6, 0.45, s * 0.7, 12, 0.02);
  }, 40));
  const boom = part((b) => {
    b.use(S.steel, 0xb9bdc1).cyl(0.13, 0.2, 'y', 0, 0, 0, 18, 0.02).bar([0, 0, 0], [2.98, 0, 0], 0.07, 12).ball(0.11, 2.98, 0, 0, 14);
    b.use(S.paint, 0xe8a01c).bar([0, 0.42, 0], [2.0, 0.05, 0], 0.025, 8).cyl(0.05, 0.5, 'y', 0, 0.25, 0, 10, 0.01);
  }, 40);
  boom.position.y = 4.55;
  g.add(boom);
  const drop = part((b) => {
    b.use(S.steel, 0xc9ced2).cyl(0.075, 1.5, 'y', 2.98, -0.62, 0, 16, 0.01).use(S.rubber, 0x17181a).lathe([[0.075, -1.12], [0.2, -1.1], [0.2, -1.06], [0.075, -0.96]], 'y', 2.98, 0, 0, 18);
  }, 40);
  boom.add(drop);
  g.userData.moves = [boom, drop];
  return g;
}
/** descarga de tanque: mangote da caixa de válvulas até a boca no chão, com cones em volta */
function drain(ground: (x: number, z: number) => number, z0: number): THREE.Group {
  const z = z0 + 6.46;
  const x = -3.0;
  const y = ground(x, z);
  return part((b) => {
    b.use(S.concrete, 0xa9a59b).box(1.1, 0.06, 1.1, x, y + 0.01, z, 0.01);
    b.use(S.paint, 0xc3281c).lathe([[0.3, 0], [0.3, 0.05], [0.2, 0.07], [0.12, 0.07], [0.12, 0.3], [0, 0.3]], 'y', x, y + 0.03, z, 24);
    b.use(S.rubber, 0x1c1d20).tube([[-1.24, 0.93, z], [-1.6, 0.86, z], [-1.95, Math.max(y + 0.14, 0.3), z + 0.12], [-2.4, y + 0.16, z + 0.1], [-2.8, y + 0.42, z], [x, y + 0.42, z], [x, y + 0.3, z]], 0.06, 12, 6);
    b.use(S.chrome, 0xd0d5d9).cyl(0.082, 0.14, 'x', -1.26, 0.93, z, 16, 0.01).cyl(0.085, 0.1, 'y', x, y + 0.36, z, 16, 0.01);
    for (const [cx, cz] of [[-3.8, z - 1.1], [-3.8, z + 1.1], [-1.9, z - 1.3], [-1.9, z + 1.3]]) {
      const h = ground(cx, cz);
      b.use(S.plastic, 0xf0641a).box(0.36, 0.035, 0.36, cx, h + 0.018, cz, 0.008).lathe([[0.14, 0.03], [0.105, 0.25], [0.075, 0.42], [0.03, 0.68], [0, 0.69]], 'y', cx, h, cz, 16);
      b.use(S.plastic, 0xf6f3ec).lathe([[0.107, 0.25], [0.077, 0.42]], 'y', cx, h, cz, 16);
    }
  }, 40);
}
export class Loader {
  readonly root = new THREE.Group();
  /** 0..1 em cima da carreta */
  done = 0;
  /** aconteceu agora: encher, encostar, trancar (som) */
  onHit: ((k: 'terra' | 'pouso' | 'motor') => void) | null = null;
  private t = 0;
  private hit = 0;
  private home = new THREE.Vector3();
  private clods: Particles | null = null;
  private dig: { d: Digger; s: Scooper; p: ExcavatorParts; pile: THREE.Object3D; left: number } | null = null;
  private crane: ReturnType<typeof gantry> | null = null;
  private lift: ReturnType<typeof forklift> | null = null;
  private log: { p: ExcavatorParts; g: THREE.Object3D; gr: ReturnType<typeof garra>; soltas: THREE.Object3D[]; x: number; z: number } | null = null;

  constructor(
    scene: THREE.Object3D,
    readonly o: LoadScene,
  ) {
    const { trailer: tr, way, cargo } = o;
    const { root } = this;
    root.position.copy(tr.root.position);
    root.rotation.set(0, tr.root.rotation.y, 0);
    scene.add(root);
    const zc = (tr.bay.z0 + tr.bay.z1) / 2;
    if (way === 'granel') {
      const X = -5.3;
      const P = X - 5.7;
      const gx = o.ground(X, zc);
      const gp = o.ground(P, zc);
      const p = buildExcavator();
      const g = new THREE.Group();
      g.add(p.body);
      // a origem da máquina fica no giro, quase 1 m acima da sola da esteira: no zero ela afundava inteira no pátio
      g.position.set(X, Math.max(gx, sola(o.ground, X, zc)) + ESTEIRA + 0.04, zc);
      root.add(g);
      const c = new THREE.Color(o.color);
      // o que vem na concha é o mesmo que está no monte
      const h0 = p.heap;
      p.heap = heapMesh((b) => b.at(0, 0, 0, () => mound(b, 0.545, 0.36, 0.22, { seed: 4, skirt: 0.26, taper: 0.62, round: 0.35, clods: o.pedra === false ? 0 : 26, color: c.getHex() }), Math.PI + 0.06));
      p.heap.position.copy(h0.position);
      h0.parent!.add(p.heap);
      h0.removeFromParent();
      const pile = part((b) => mound(b, 3, 3, 1.9, { seed: 9, clods: o.pedra === false ? 0 : 46, color: c.getHex(), skirt: 0.4, round: 0.7 }), 60);
      pile.position.set(P, gp, zc);
      root.add(pile);
      this.clods = makeClods(220);
      root.add(this.clods.mesh);
      const pos = g.position;
      const q = new THREE.Quaternion();
      const inBay = (x: number, z: number) => Math.abs(x) < tr.bay.hw && z > tr.bay.z0 && z < tr.bay.z1;
      const soil: Soil = {
        out: { wet: 0.1, sand: 0.5, grav: 0.2 },
        heightAt: (x, z) => {
          if (inBay(x, z)) return tr.bay.floor + (tr.bay.top - tr.bay.floor) * (0.3 + 0.75 * this.done);
          const k = 1 - ((x - P) ** 2 + (z - zc) ** 2) / 9;
          return k > 0 ? gp + 1.9 * this.dig!.left * k : gp;
        },
        dig: (_x, _y, _z, _r, max) => {
          this.dig!.left = Math.max(0.45, this.dig!.left - max * 0.05);
          return Math.max(0, max);
        },
        pour: (_x, _z, v) => void (this.done = Math.min(1, this.done + v / (1.9 * 3 * 0.96))),
        stir: () => undefined,
        tamp: () => undefined,
      };
      const d = new Digger({ pos, q, yaw: () => 0, toWorld: (l, out) => out.copy(l).add(pos) }, soil);
      d.swing = -1.2;
      d.onChunk = (x, y, z, k, dump) => {
        for (let i = 0; i < (dump ? 9 : 5); i++) this.clods!.spawn(x + (Math.random() - 0.5) * 1.1, y + Math.random() * 0.3, z + (Math.random() - 0.5) * 1.1, (Math.random() - 0.5) * 1.2, dump ? -1 : 1.4, (Math.random() - 0.5) * 1.2, 0.05 + Math.random() * 0.09 * k, c.r, c.g, c.b);
        this.ring('terra', 0.5);
      };
      this.dig = { d, s: new Scooper(d), p, pile, left: 1 };
      this.arm();
    }
    if (cargo) {
      this.home.copy(cargo.position);
      tr.load.visible = true;
      if (way === 'portico') {
        this.crane = gantry();
        this.crane.root.position.set(0, o.ground(4, zc), zc);
        this.base = zc;
        root.add(this.crane.root);
      }
      if (way === 'garra') {
        const p = buildExcavator();
        const g = new THREE.Group();
        const X = -4.8;
        g.add(p.body);
        g.position.set(X, sola(o.ground, X, zc) + ESTEIRA + 0.04, zc);
        // no lugar da concha entra a garra
        for (const q of [...p.bucket.children, p.link, p.rocker, p.cylBucket] as THREE.Object3D[]) q.visible = false;
        const pilha = cargo.userData.pilha() as THREE.Object3D;
        pilha.position.set(X - 5.2, o.ground(X - 5.2, zc) - 0.1, zc - (cargo.userData.pilhaZ as number));
        const gr = garra();
        root.add(g, pilha, gr.root);
        const soltas = cargo.userData.pegas() as THREE.Object3D[];
        for (const c of soltas) (c.userData.solta = true), cargo.add(c);
        this.log = { p, g, gr, soltas, x: X, z: zc };
      }
      if (way === 'garfo' || way === 'doca') {
        this.lift = forklift(true);
        root.add(this.lift.root);
      }
      if (way === 'ponte') {
        this.crane = bridge();
        root.add(this.crane.root);
      }
      this.pose();
    }
    if (way === 'liquido') {
      this.pipe = o.out ? drain(o.ground, tr.bay.z0) : fillArm();
      if (!o.out) {
        this.pipe.position.set(-2.9, o.ground(-2.9, zc), zc);
        this.pipe.userData.top = tr.bay.top;
      }
      root.add(this.pipe);
      this.pose();
    }
    if (way === 'escorre') {
      this.clods = makeClods(260);
      root.add(this.clods.mesh);
      const c = new THREE.Color(o.color);
      this.left = part((b) => mound(b, 1.5, 1.9, 0.8, { seed: 4, clods: 30, color: c.getHex(), skirt: 0.3, round: 0.8 }), 40);
      root.add(this.left);
      this.pose();
    }
  }
  private left: THREE.Object3D | null = null;
  private pipe: THREE.Object3D | null = null;
  private ring(k: 'terra' | 'pouso' | 'motor', gap: number): void {
    if (this.t - this.hit < gap) return;
    this.hit = this.t;
    this.onHit?.(k);
  }
  /** pior mergulho da concha no chão desde o começo (conferência) */
  fundo = 0;
  private arm(): void {
    const { d, p, pile, left } = this.dig!;
    const g = p.body.parent!;
    const chao = (x: number, z: number) => d.g.heightAt(x, z);
    // fora do monte a concha não entra no chão: a lança sobe o que faltar
    let sobe = 0;
    for (let i = 0; i < 8; i++) {
      poseExcavator(g, p, d.swing, d.boomA + sobe, d.armA, d.bucketA, d.vol / d.cap);
      const f = conchaNoChao(g, p, (x, z) => (Math.abs(x) < 1.7 ? -9 : chao(x, z)), (x, z) => (Math.abs(x) < 1.7 ? -9 : this.o.ground(x, z)), 0.55);
      if (i === 7) this.fundo = Math.max(this.fundo, f);
      if (f < 0.01) break;
      sobe += f / 4.2;
    }
    pile.scale.set(1, left, 1);
  }
  /** quanto dura a cena sem escavadeira (s) */
  private static LEN = { granel: 0, rampa: 8.5, portico: 10, garfo: 34, doca: 34, garra: 30, liquido: 9, escorre: 6, ponte: 9 };
  /** terminou: o pórtico roda para trás e sai de cima; a escavadeira recolhe o braço */
  private rest(dt: number): void {
    if (this.o.way === 'portico' && this.away < 1) {
      this.away = Math.min(1, this.away + dt / 7);
      this.crane!.root.position.z = this.base - 34 * ease(this.away, 0, 1);
    }
  }
  private away = 0;
  private base = 0;
  step(dt: number): number {
    if (this.done >= 1 && !this.dig && !this.o.out) this.rest(dt);
    this.t += dt;
    if (this.dig) {
      const { d, s } = this.dig;
      if (this.done < 1) {
        const { bay } = this.o.trailer;
        const L = bay.z1 - bay.z0;
        const n = Math.min(2, Math.floor(this.done * 3 + 0.02));
        const zc = (bay.z0 + bay.z1) / 2;
        s.run(dt, { from: { x: d.v.pos.x - 5.7, z: zc, r: 2.6 }, to: { x: 0, z: zc + [-0.27, 0.0, 0.27][n] * L } }, 2.1);
      } else d.fold(dt);
      this.arm();
      this.clods!.update(dt, { heightAt: (x: number, z: number) => (Math.abs(x) < 1.2 ? this.o.trailer.bay.floor + 0.5 : this.o.ground(x, z)) } as never, () => -99);
      return this.done;
    }
    const T = Loader.LEN[this.o.way];
    const was = this.done;
    this.done = Math.min(1, this.t / T);
    this.pose();
    if (this.clods) {
      const c = new THREE.Color(this.o.color);
      const { bay } = this.o.trailer;
      const zs = [0.3, 0.72].map((k) => mix(bay.z0, bay.z1, k));
      if (this.done < 0.92)
        for (const z of zs) for (let i = 0; i < 2; i++) this.clods.spawn((Math.random() - 0.5) * 0.5, 0.95, z + (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 1.6, -2, (Math.random() - 0.5) * 1.6, 0.04 + Math.random() * 0.06, c.r, c.g, c.b);
      this.clods.update(dt, { heightAt: (x: number, z: number) => this.o.ground(x, z) } as never, () => -99);
      if (this.done < 0.92) this.ring('terra', 0.5);
      return this.done;
    }
    if (this.pipe && this.done > 0.2 && this.done < 0.84) this.ring('motor', 0.9);
    if (was < 0.72 && this.done >= 0.72) this.ring('pouso', 0);
    return this.done;
  }
  private pose(): void {
    const { cargo, trailer: tr, way, ground } = this.o;
    if (this.left) {
      const z = mix(tr.bay.z0, tr.bay.z1, 0.3);
      this.left.position.set(0, ground(0, z), z);
      this.left.scale.setScalar(0.05 + 0.95 * Math.sqrt(this.done));
    }
    if (this.pipe && !this.o.out) {
      // o braço gira para cima da boca, desce o tubo, enche e volta
      const over = ease(this.done, 0.02, 0.14) - ease(this.done, 0.9, 1);
      const down = ease(this.done, 0.14, 0.2) - ease(this.done, 0.84, 0.9);
      const [boom, drop] = this.pipe.userData.moves as THREE.Object3D[];
      boom.rotation.y = -1.5 * (1 - over);
      drop.position.y = 0.55 * (1 - down);
    }
    if (!cargo) return;
    // cinta, corrente e calço: nunca antes de a carga estar no lugar. Entram uma a uma, da frente para trás, e saem primeiro na descarga
    const posta = this.o.out ? 1 - this.done : this.done;
    prende(cargo, posta >= 1 ? 1 : ease(posta, this.o.out ? 0.96 : 0.9, 0.995));
    const H = this.home;
    const k = this.o.out && way !== 'ponte' ? 1 - this.done : this.done;
    const lx = tr.load.position;
    // do referencial da carreta para o do grupo de carga
    const put = (x: number, y: number, z: number, pitch = 0) => {
      cargo.position.set(H.x + x, y - lx.y, H.z + z);
      cargo.rotation.x = pitch;
    };
    if (way === 'rampa') {
      const { ramps } = tr as LowboyParts;
      const lay = ease(k, 0, 0.14) - ease(k, 0.86, 1);
      for (const r of ramps) r.rotation.x = -0.12 - 1.98 * lay;
      const z0 = tr.bay.z0 - 0.1;
      const run = z0 - lx.z - 8.6;
      const z = run * (1 - ease(k, 0.14, 0.84));
      const top = lx.y;
      const at = (q: number) => {
        const g = ground(0, q);
        const e = clamp((q - (z0 - 1.5)) / 1.5, 0, 1);
        return g + (top - g) * e;
      };
      const c = lx.z + z;
      const a = at(c + 1.7);
      const b = at(c - 1.7);
      put(0, (a + b) / 2, z, -Math.atan2(a - b, 3.4));
      if (k > 0.14 && k < 0.84) this.ring('motor', 0.9);
      return;
    }
    if (way === 'ponte') {
      // ganchos descem, pegam, levantam um palmo e levam para fora pela porta de trás
      const c = this.crane!;
      const h = this.o.h ?? 2.6;
      const up = Math.min(5.15 - h, lx.y + 0.45);
      const y = mix(lx.y, up, ease(k, 0.24, 0.4));
      const z = -17 * ease(k, 0.4, 1);
      put(0, y, z);
      const by = y + h + 0.2 + (1 - ease(k, 0, 0.2)) * Math.max(0, 5.4 - (y + h));
      c.root.position.set(0, 0, lx.z + z);
      c.hook.position.set(0, by, 0);
      for (const r of c.ropes) r.scale.y = Math.max(0.05, 5.75 - by);
      if (k > 0.4) this.ring('motor', 0.9);
      return;
    }
    if (way === 'portico') {
      const c = this.crane!;
      const x = mix(-7.6, 0, ease(k, 0.34, 0.66));
      const g = ground(-7.6, lx.z);
      const h = this.o.h ?? 2.6;
      const up = Math.min(8.2 - h, lx.y + 1.5);
      const y = k < 0.5 ? mix(g, up, ease(k, 0.16, 0.36)) : mix(up, lx.y, ease(k, 0.64, 0.8));
      put(x, y, 0);
      const free = k < 0.16 ? 1 - ease(k, 0, 0.15) : ease(k, 0.82, 1);
      const hy = y + h + 0.25 + free * Math.max(0.6, 8.3 - (y + h));
      c.trolley.position.x = x;
      const by = hy - c.root.position.y;
      c.hook.position.set(0, by, 0);
      for (const r of c.ropes) r.scale.y = Math.max(0.05, 9.4 - by - 0.3);
      this.laco(c.hook, h, k > 0.16 && k < 0.82);
      return;
    }
    if (this.log) return this.toras();
    if (this.filas()) return;
    const f = this.lift!;
    const x = mix(-9.5, 0, ease(k, 0.16, 0.7));
    const g = ground(-9.5, lx.z);
    const hi = lx.y + 0.35;
    const y = k < 0.7 ? mix(g + 0.05, hi, ease(k, 0.02, 0.26)) : mix(hi, lx.y, ease(k, 0.7, 0.78));
    put(x, y, 0);
    const back = -7 * ease(k, 0.8, 1);
    const far = 2.6;
    f.root.rotation.y = Math.PI / 2;
    f.root.position.set(x - far + back, ground(x - far + back, lx.z), lx.z);
    f.fork.position.y = Math.max(0.04, y - f.root.position.y - 0.05 - ease(k, 0.78, 0.8) * 0.12);
    const turn = (x + back) / 0.55;
    for (const w of f.wheels) w.rotation.x = turn;
    if (k > 0.1 && k < 0.7) this.ring('motor', 0.9);
  }
  /**
   *  Carga em fileiras: uma viagem de empilhadeira para cada. No baú ela entra por trás e a primeira fileira vai lá na frente;
   *  na carga seca ela encosta de lado. A última coisa é passar as cintas.
   */
  private filas(): boolean {
    const { cargo, trailer: tr, way, ground } = this.o;
    const fs = cargo!.children.filter((c) => c.userData.fila !== undefined);
    if (fs.length < 2) return false;
    const f = this.lift!;
    const n = fs.length;
    const lx = tr.load.position;
    // o caminho de volta é o mesmo filme de trás para a frente. Antes a porta abre, depois ela fecha, e só então vem a cinta
    const D = this.o.out ? 1 - this.done : this.done;
    const t = clamp((D - 0.12) / 0.68, 0, 0.9999) * n;
    const i = Math.floor(t);
    const k = D >= 0.8 ? 1 : t - i;
    const doca = way === 'doca';
    cargo!.position.copy(this.home);
    fs.forEach((c, j) => {
      const vez = n - 1 - j; // a da frente entra primeiro
      c.visible = vez <= i && D > 0.12;
      if (vez < i || D >= 0.8) c.position.set(0, 0, 0);
    });
    const c = fs[n - 1 - i];
    // centro da fileira no referencial da carga
    const zc = (c.userData.zc ??= new THREE.Box3().setFromObject(c.children[c.children.length - 1]).getCenter(new THREE.Vector3()).applyMatrix4(cargo!.matrixWorld.clone().invert()).z) as number;
    const vai = ease(k, 0.02, 0.62);
    const solta = ease(k, 0.66, 0.74);
    const volta = ease(k, 0.76, 1);
    if (doca) {
      // rampa de doca: a empilhadeira anda no nível do assoalho
      const z0 = tr.bay.z0 - 5.2 - (lx.z + zc);
      const dz = z0 * (1 - vai);
      if (k < 0.74) c.position.set(0, 0.12 * (1 - solta), dz);
      const lado = ((c.userData.lado as number) ?? 0) * 0.61;
      const z = lx.z + zc + dz - 1.7 + (z0 - 1) * volta;
      f.root.rotation.y = 0;
      const chao = ground(0, Math.min(z, tr.bay.z0 - 2));
      const sobe = Math.max(0, Math.min(1, (z - (tr.bay.z0 - 5.5)) / 4.5));
      f.root.position.set(lado, mix(chao, tr.bay.floor, sobe), z);
      if (k < 0.74) c.position.y += f.root.position.y - tr.bay.floor;
      f.fork.position.y = 0.06 + 0.12 * (1 - solta);
      for (const w of f.wheels) w.rotation.x = z / 0.36;
    } else {
      // cada palete entra pelo lado dele
      const sd = (c.userData.lado as number) ?? -1;
      const x = mix(sd * 7, 0, vai);
      const g = ground(sd * 7, lx.z + zc);
      const hi = lx.y + 0.3;
      const y = k < 0.66 ? mix(g + 0.05, hi, ease(k, 0.02, 0.3)) : mix(hi, lx.y, solta);
      if (k < 0.74) c.position.set(x, y - lx.y, 0);
      const bx = x + sd * (2.22 + 5 * volta);
      f.root.rotation.y = (-sd * Math.PI) / 2;
      f.root.position.set(bx, ground(bx, lx.z + zc), lx.z + zc);
      // já de ré, o garfo desce para andar baixo
      f.fork.position.y = Math.max(0.05, mix(y - f.root.position.y - 0.05, 0.12, ease(k, 0.82, 1)));
      for (const w of f.wheels) w.rotation.x = bx / 0.36;
    }
    f.torre.position.y = Math.max(0, f.fork.position.y - 1.05);
    if (k > 0.05 && k < 0.6) this.ring('motor', 0.9);
    if (k >= 0.72 && k < 0.78) this.ring('pouso', 0.8);
    return true;
  }
  private cintas: THREE.Object3D | null = null;
  /** duas cintas de içar em volta da carga, presas no balancim: nada sobe solto no ar */
  private laco(hook: THREE.Group, h: number, tem: boolean): void {
    if (!this.cintas) {
      this.cintas = part((b) => {
        b.use([0.78, 0, 0.12, 0.1], 0xe07a1c);
        for (const z of [2.1, -2.1]) {
          const P = [[0.5, -0.05], [1.34, -0.34], [1.34, -h - 0.3], [-1.34, -h - 0.3], [-1.34, -0.34], [-0.5, -0.05]];
          for (let i = 1; i < P.length; i++) b.surf((u, v) => [mix(P[i - 1][0], P[i][0], u), mix(P[i - 1][1], P[i][1], u), z - 0.05 + v * 0.1], 1, 1, { two: 0.006 });
        }
      }, 90, 0.05);
      hook.add(this.cintas);
    }
    this.cintas.visible = tem;
  }
  /** uma viagem da garra para cada feixe: desce na pilha, fecha, gira por cima dos fueiros e pousa */
  private toras(): void {
    const { p, g, gr, soltas, x: X, z: Z } = this.log!;
    const { cargo, trailer: tr, ground } = this.o;
    const lx = tr.load.position;
    const n = soltas.length;
    const D = this.o.out ? 1 - this.done : this.done;
    const pronta = D >= 0.96;
    for (const c of cargo!.children) if (!c.userData.solta && !c.userData.amarra) c.visible = pronta;
    const t = clamp(D / 0.95, 0, 0.9999) * n;
    const i = Math.floor(t);
    const k = D >= 0.95 ? 1 : t - i;
    const alvo = (j: number): [number, number, number] => {
      const m = soltas[clamp(j, 0, n - 1)].userData.meio as number[];
      const dx = m[0] - X;
      const dz = lx.z + m[2] - Z;
      return [Math.atan2(dx, dz), Math.hypot(dx, dz), lx.y + m[1] + 1.3];
    };
    const px = X - 5.2;
    // o braço passa pela frente da máquina, nunca por cima da cabine do caminhão
    const pega: [number, number, number] = [-Math.PI / 2, 5.2, ground(px, Z) + 1.95 + 1.3];
    const de = i ? alvo(i - 1) : ([0.2, 5, 5] as [number, number, number]);
    const para = alvo(i);
    const alto = lx.y + 4.55;
    let a: number;
    let r: number;
    let y: number;
    if (k < 0.4) {
      const v = ease(k, 0.02, 0.22);
      a = mix(de[0], pega[0], v);
      r = mix(de[1], pega[1], v);
      y = mix(alto, pega[2], ease(k, 0.2, 0.31));
    } else {
      const v = ease(k, 0.5, 0.73);
      a = mix(pega[0], para[0], v);
      r = mix(pega[1], para[1], v);
      y = k < 0.6 ? mix(pega[2], alto, ease(k, 0.4, 0.52)) : mix(alto, para[2], ease(k, 0.72, 0.84));
      if (k > 0.89) y = mix(para[2], alto, ease(k, 0.89, 1));
    }
    const aberta = k < 0.4 ? 1 - ease(k, 0.32, 0.38) : ease(k, 0.84, 0.89);
    // dois ossos: lança e braço até o pino da garra
    const h = y - g.position.y - 0.95;
    const q = r - 1.2;
    const d = Math.min(EXC.boomL + EXC.armL - 0.05, Math.hypot(q, h));
    const dobra = Math.acos(clamp((d * d - EXC.boomL ** 2 - EXC.armL ** 2) / (2 * EXC.boomL * EXC.armL), -1, 1));
    const sobe = Math.atan2(h, q) + Math.atan2(EXC.armL * Math.sin(dobra), EXC.boomL + EXC.armL * Math.cos(dobra));
    this.root.updateWorldMatrix(true, false);
    poseExcavator(g, p, a, sobe, dobra, 0, 0);
    gr.root.position.copy(this.root.worldToLocal(p.bucket.getWorldPosition(_v)));
    // balança um tico quando gira
    gr.root.rotation.z = Math.sin(this.t * 3.1) * 0.025;
    gr.bocas.forEach((m, j) => (m.rotation.z = (j ? -1 : 1) * 0.62 * aberta));
    soltas.forEach((c, j) => {
      const m = c.userData.meio as number[];
      const leva = j === i && k >= 0.36 && k < 0.86;
      c.visible = !pronta && (j < i || (j === i && k >= 0.36));
      if (leva) c.position.set(gr.root.position.x - m[0] - lx.x, gr.root.position.y - 1.3 - m[1] - lx.y, gr.root.position.z - m[2] - lx.z);
      else c.position.set(0, 0, 0);
    });
    cargo!.position.copy(this.home);
    if (k > 0.02 && k < 0.9 && D < 0.95) this.ring('motor', 0.9);
    if (k >= 0.84 && k < 0.88) this.ring('pouso', 0.8);
  }
  /** pula para o fim */
  skip(): void {
    this.done = 1;
    this.t = Loader.LEN[this.o.way];
    this.pose();
  }
  dispose(): void {
    const { cargo } = this.o;
    if (cargo) {
      cargo.position.copy(this.home);
      cargo.rotation.x = 0;
      cargo.visible = !this.o.out;
      for (const c of cargo.children) if (c.userData.fila !== undefined) c.position.set(0, 0, 0);
      for (const c of this.log?.soltas ?? []) {
        c.removeFromParent();
        c.traverse((q) => (q as THREE.Mesh).geometry?.dispose());
      }
      for (const c of cargo.children) c.visible = true;
      prende(cargo, 1);
    }
    this.root.removeFromParent();
    this.root.traverse((q) => (q as THREE.Mesh).geometry?.dispose());
  }
}

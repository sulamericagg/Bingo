/* ============================================================
 *  JANGADA BLOOP — objetos de colocar refeitos (parte 2): cama, horta, lampião, âncora e bandeira.
 *  Feitos com o kit de modelagem comum (src/3d/model: Mb, um material sólido, 3 níveis).
 *  De perto = estes; de longe (≥ 13 m) = o modelo antigo (pieceGeo), como o dono pediu.
 *  Mesmas medidas e pivôs que o raft.ts usa (brilho do lampião em (0,3; 1,3), corrente da âncora em
 *  (0,75; 0,8), pano da bandeira em 2,25, plantas da horta em 0,38).
 *  Baú, purificador, fogueira, vela e bancada são do agente de modelos (props.ts).
 * ============================================================ */
import * as THREE from 'three';
import { Mb, levels, type P2, type P3 } from '../../3d/model/mb';
import { S, type Surf } from '../../3d/model/mats';
import { rnd, tone } from '../../3d/model/build';
import { DECK } from './models';
import { HEAD3, MAKE3 } from './props3';

const DRIFT: Surf = [0.84, 0, 0.16, 0];
const CLOTH: Surf = [0.95, 0, 0, 0];
const ROPE: Surf = [0.92, 0, 0, 0];
const RUST: Surf = [0.66, 0.5, 0.3, 0.04];
const WOOD = 0xa87646;
const WOOD_D = 0x7a5232;
const ROPE_C = 0xd9c79a;

/** amarração de corda: três voltas em torno de um poste vertical */
function lash(b: Mb, x: number, y: number, z: number, r: number): void {
  b.fine(() => {
    b.use(ROPE, ROPE_C);
    for (let i = -1; i <= 1; i++) b.cyl(r, 0.022, 'y', x, y + i * 0.024, z, 10, 0.006);
  });
}
/** rolo de corda deitado */
function coil(b: Mb, x: number, y: number, z: number, r: number): void {
  b.use(ROPE, ROPE_C);
  for (let i = 0; i < 3; i++) b.lathe([[r - i * 0.035 - 0.03, -0.016], [r - i * 0.035, -0.016], [r - i * 0.035, 0.016], [r - i * 0.035 - 0.03, 0.016]], 'y', x, y + i * 0.03, z, 12);
}

/* ------------------------------ cama ------------------------------ */
function bed(b: Mb): void {
  const y = DECK;
  // pés de tronco (os da cabeceira sobem) e travessas
  b.use(DRIFT, WOOD_D);
  for (const sx of [-1, 1]) {
    b.cyl(0.05, 0.36, 'y', sx * 0.42, y + 0.18, 0.62, 8, 0.012, 0.042);
    b.cyl(0.05, 0.86, 'y', sx * 0.42, y + 0.43, -0.66, 8, 0.012, 0.04);
    b.use(DRIFT, tone(WOOD, 0.9 + sx * 0.06)).box(0.07, 0.11, 1.3, sx * 0.42, y + 0.27, -0.02, 0.012);
    b.use(DRIFT, WOOD_D);
  }
  b.use(DRIFT, tone(WOOD, 0.95)).box(0.84, 0.1, 0.06, 0, y + 0.27, 0.62, 0.012).box(0.84, 0.1, 0.06, 0, y + 0.27, -0.66, 0.012);
  // estrado de ripas
  if (!b.far) for (let i = 0; i < 6; i++) b.use(DRIFT, tone(WOOD, 0.8 + 0.3 * rnd(i + 3))).box(0.8, 0.025, 0.13, 0, y + 0.3, -0.52 + i * 0.21, 0.005);
  // cabeceira: três tábuas em pé e um travessão
  for (let i = -1; i <= 1; i++) b.use(DRIFT, tone(WOOD, 0.85 + 0.25 * rnd(i + 11))).box(0.255, 0.46 + (i ? 0 : 0.06), 0.035, i * 0.265, y + 0.58 + (i ? 0 : 0.03), -0.66, 0.012);
  b.use(DRIFT, WOOD_D).box(0.9, 0.05, 0.07, 0, y + 0.86, -0.66, 0.02);
  // colchão de palha (listrado), travesseiro e manta dobrada
  b.use(CLOTH, 0xe9e0c8).box(0.84, 0.16, 1.24, 0, y + 0.39, -0.01, 0.06);
  b.fine(() => {
    b.use(CLOTH, 0x7fb4e0);
    for (let i = -3; i <= 3; i++) b.box(0.035, 0.012, 1.14, i * 0.11, y + 0.468, -0.01, 0.004);
  });
  b.use(CLOTH, 0xfafafa).ball(0.2, 0, y + 0.52, -0.42, 12, 1.55, 0.36, 0.72);
  b.use(CLOTH, 0xf08ab0).box(0.88, 0.05, 0.66, 0, y + 0.485, 0.27, 0.022);
  b.use(CLOTH, 0xf8b4cc).box(0.88, 0.075, 0.13, 0, y + 0.5, -0.07, 0.03);
  b.fine(() => {
    // remendo e franja da manta
    b.use(CLOTH, 0xffd34a).box(0.16, 0.012, 0.16, 0.22, y + 0.513, 0.34, 0.004, 0, 0.3, 0);
    b.use(CLOTH, 0xf8b4cc);
    for (let i = -4; i <= 4; i++) b.box(0.03, 0.02, 0.05, i * 0.095, y + 0.475, 0.62, 0.004);
  });
  for (const sx of [-1, 1]) {
    lash(b, sx * 0.42, y + 0.3, 0.62, 0.058);
    lash(b, sx * 0.42, y + 0.3, -0.66, 0.058);
    lash(b, sx * 0.42, y + 0.8, -0.66, 0.05);
  }
}

/* ------------------------------ horta ------------------------------ */
function planter(b: Mb): void {
  const y = DECK;
  const W = 1.1;
  // caixote de tábuas com cantoneiras
  for (let s = 0; s < 4; s++)
    b.at(0, 0, 0, () => {
      for (let i = 0; i < 3; i++) b.use(DRIFT, tone(WOOD, 0.78 + 0.34 * rnd(s * 5 + i))).box(W - 0.06, 0.118, 0.04, 0, y + 0.07 + i * 0.125, W / 2 - 0.02, b.lo ? 0 : 0.01);
      b.use(DRIFT, WOOD_D).box(0.085, 0.42, 0.085, W / 2 - 0.035, y + 0.21, W / 2 - 0.035, 0.014);
      b.fine(() => {
        b.use(S.iron, 0x5a5f66);
        for (const x of [-0.36, 0, 0.36]) for (let i = 0; i < 3; i++) b.ball(0.012, x, y + 0.07 + i * 0.125, W / 2 + 0.002, 6, 1, 1, 0.5);
      });
    }, 0, (s * Math.PI) / 2, 0);
  // borda de cima, terra fofa com sulcos e uma pazinha espetada
  b.use(DRIFT, tone(WOOD, 1.08));
  for (let s = 0; s < 4; s++) b.at(0, 0, 0, () => b.box(W + 0.02, 0.03, 0.09, 0, y + 0.425, W / 2 - 0.035, 0.008), 0, (s * Math.PI) / 2, 0);
  b.use(S.soil, 0x4e3220).box(W - 0.14, 0.08, W - 0.14, 0, y + 0.34, 0, 0.01);
  if (!b.far) for (let i = -2; i <= 2; i++) b.use(S.soil, i % 2 ? 0x5c3c26 : 0x47301f).box(0.13, 0.05, W - 0.2, i * 0.18, y + 0.375, 0, 0.02);
  b.fine(() => {
    b.use(S.steel, 0xaab2bc).box(0.07, 0.12, 0.012, 0.4, y + 0.44, -0.38, 0.004, -0.3, 0.5, 0);
    b.use(DRIFT, 0xc84a3a).cyl(0.016, 0.12, 'y', 0.4, y + 0.55, -0.4, 8, 0.004);
    // regador de lata no canto
    b.use(S.steel, 0x6fb7d8).lathe([[0, 0], [0.07, 0], [0.075, 0.13], [0.06, 0.14]], 'y', -0.68, y, 0.4, 10);
    b.tube([[-0.62, y + 0.05, 0.4], [-0.54, y + 0.1, 0.4], [-0.48, y + 0.17, 0.4]], 0.014, 6, 2);
  });
}

/* ------------------------------ lampião ------------------------------ */
function lamp(b: Mb): void {
  const y = DECK;
  // pé em cruz, poste de bambu com nós e mão-francesa
  b.use(DRIFT, WOOD_D).box(0.5, 0.05, 0.1, 0, y + 0.025, 0, 0.012).box(0.1, 0.05, 0.5, 0, y + 0.03, 0, 0.012);
  b.use(DRIFT, 0xc9b25e).cyl(0.045, 1.56, 'y', 0, y + 0.78, 0, 10, 0.01, 0.036);
  if (!b.far) {
    b.use(DRIFT, 0xa8924a);
    for (const h of [0.34, 0.72, 1.08, 1.4]) b.cyl(0.05, 0.022, 'y', 0, y + h, 0, 10, 0.006);
    b.use(DRIFT, WOOD_D).bar([0.04, y + 0.06, 0.04], [0.02, y + 0.3, 0.02], 0.018, 5).bar([-0.04, y + 0.06, -0.04], [-0.02, y + 0.3, -0.02], 0.018, 5);
  }
  // braço curvo com gancho
  b.use(DRIFT, WOOD_D).tube([[0, y + 1.42, 0], [0.1, y + 1.6, 0], [0.24, y + 1.66, 0], [0.31, y + 1.62, 0]], 0.022, 7, 4);
  b.use(DRIFT, WOOD_D).bar([0, y + 1.25, 0], [0.16, y + 1.6, 0], 0.014, 5);
  lash(b, 0, y + 1.44, 0, 0.05);
  // lanterna: argola, chapéu, quatro hastes, fundo e bojo de vidro (o miolo aceso é a malha de brilho do raft.ts)
  const lx = 0.3;
  const ly = y + 1.3;
  b.use(S.iron, 0x3e434a);
  b.fine(() => b.lathe([[0.026, -0.008], [0.034, -0.008], [0.034, 0.008], [0.026, 0.008]], 'z', lx, ly + 0.3, 0, 10));
  b.lathe([[0, 0.27], [0.03, 0.26], [0.05, 0.22], [0.17, 0.17], [0.18, 0.15], [0.14, 0.15]], 'y', lx, ly, 0, 12);
  b.lathe([[0, -0.2], [0.16, -0.2], [0.17, -0.17], [0.14, -0.16]], 'y', lx, ly, 0, 12);
  if (!b.far) for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    b.bar([lx + Math.cos(a) * 0.15, ly - 0.17, Math.sin(a) * 0.15], [lx + Math.cos(a) * 0.15, ly + 0.16, Math.sin(a) * 0.15], 0.009, 5);
  }
  b.fine(() => b.glass(0xffe9a8, 0.16).lathe([[0.1, -0.16], [0.135, -0.08], [0.14, 0.04], [0.1, 0.15]], 'y', lx, ly, 0, 12));
}

/* ------------------------------ âncora (molinete) ------------------------------ */
function anchor(b: Mb): void {
  const y = DECK;
  // base de duas vigas e dois cavaletes em A
  b.use(DRIFT, WOOD_D).box(1.0, 0.07, 0.1, 0, y + 0.035, 0.2, 0.014).box(1.0, 0.07, 0.1, 0, y + 0.035, -0.2, 0.014);
  for (const sx of [-1, 1]) {
    b.use(DRIFT, tone(WOOD, 0.92)).bar([sx * 0.36, y + 0.07, 0.2], [sx * 0.36, y + 0.66, 0], 0.04, 6).bar([sx * 0.36, y + 0.07, -0.2], [sx * 0.36, y + 0.66, 0], 0.04, 6);
    b.use(RUST, 0x6a6e76).cyl(0.07, 0.03, 'x', sx * 0.4, y + 0.62, 0, 10, 0.006);
  }
  // tambor com a corda enrolada e flanges
  b.use(DRIFT, WOOD).cyl(0.11, 0.66, 'x', 0, y + 0.62, 0, 12, 0.01);
  b.use(RUST, 0x5a5e66).cyl(0.2, 0.025, 'x', -0.3, y + 0.62, 0, 14, 0.006).cyl(0.2, 0.025, 'x', 0.3, y + 0.62, 0, 14, 0.006);
  if (!b.far) for (let i = 0; i < 9; i++) b.use(ROPE, tone(ROPE_C, 0.88 + 0.2 * rnd(i))).cyl(0.145, 0.056, 'x', -0.24 + i * 0.06, y + 0.62, 0, 12, 0.02);
  else b.use(ROPE, ROPE_C).cyl(0.145, 0.5, 'x', 0, y + 0.62, 0, 10, 0.02);
  // manivela
  b.use(RUST, 0x6a6e76).bar([-0.42, y + 0.62, 0], [-0.52, y + 0.62, 0], 0.022, 6).bar([-0.52, y + 0.62, 0], [-0.52, y + 0.86, 0.1], 0.02, 6);
  b.use(DRIFT, 0xc84a3a).cyl(0.03, 0.16, 'x', -0.6, y + 0.86, 0.1, 8, 0.008);
  // pau de carga para fora da jangada com roldana: a corrente desce daqui
  b.use(DRIFT, WOOD_D).bar([0.36, y + 0.4, 0], [0.76, y + 0.88, 0], 0.035, 6);
  b.use(RUST, 0x4a4e56).cyl(0.07, 0.04, 'z', 0.75, y + 0.86, 0, 10, 0.008);
  b.fine(() => {
    b.use(ROPE, ROPE_C).bar([0.1, y + 0.76, 0], [0.74, y + 0.93, 0], 0.012, 5);
    b.use(RUST, 0x6a6e76).bar([0.75, y + 0.86, -0.03], [0.75, y + 0.86, 0.03], 0.012, 5);
  });
  // âncora de reserva deitada na base: haste, cepo e duas unhas
  b.use(RUST, 0x3c4048).bar([-0.3, y + 0.1, -0.36], [0.34, y + 0.1, -0.36], 0.024, 6);
  b.tube([[0.2, y + 0.1, -0.52], [0.36, y + 0.1, -0.44], [0.4, y + 0.1, -0.36], [0.36, y + 0.1, -0.28], [0.2, y + 0.1, -0.2]], 0.022, 6, 3);
  b.fine(() => {
    b.use(RUST, 0x3c4048).box(0.07, 0.02, 0.09, 0.19, y + 0.1, -0.53, 0.004, 0, 0.5, 0).box(0.07, 0.02, 0.09, 0.19, y + 0.1, -0.19, 0.004, 0, -0.5, 0);
    b.use(DRIFT, WOOD_D).box(0.05, 0.05, 0.3, -0.24, y + 0.1, -0.36, 0.01);
    b.use(RUST, 0x6a6e76).lathe([[0.03, -0.007], [0.042, -0.007], [0.042, 0.007], [0.03, 0.007]], 'y', -0.33, y + 0.1, -0.36, 8);
  });
}

/* ------------------------------ bandeira ------------------------------ */
function flag(b: Mb): void {
  const y = DECK;
  // pé: cruzeta com calços e pedra de peso
  b.use(DRIFT, WOOD_D).box(0.56, 0.055, 0.1, 0, y + 0.03, 0, 0.012).box(0.1, 0.055, 0.56, 0, y + 0.035, 0, 0.012);
  if (!b.far) for (let s = 0; s < 4; s++) b.at(0, 0, 0, () => b.use(DRIFT, tone(WOOD, 0.9)).bar([0.2, y + 0.06, 0], [0.03, y + 0.34, 0], 0.02, 5), 0, (s * Math.PI) / 2 + Math.PI / 4, 0);
  // mastro afilado com faixas pintadas, cunho e adriça
  b.use(DRIFT, 0xb98c56).cyl(0.045, 2.58, 'y', 0, y + 1.29, 0, 10, 0.01, 0.026);
  if (!b.far) {
    b.use(S.paintMatte, 0xff4fa3).cyl(0.047, 0.1, 'y', 0, y + 0.5, 0, 10, 0.006, 0.045).cyl(0.031, 0.08, 'y', 0, y + 2.48, 0, 10, 0.006, 0.029);
    b.use(S.paintMatte, 0xf3efe6).cyl(0.046, 0.05, 'y', 0, y + 0.58, 0, 10, 0.006, 0.045);
  }
  b.use(S.chrome, 0xffcc33).ball(0.07, 0, y + 2.63, 0, 12);
  b.fine(() => {
    b.use(S.chrome, 0xffcc33).cyl(0.03, 0.02, 'y', 0, y + 2.565, 0, 10, 0.004);
    b.use(RUST, 0x5a5e66).box(0.02, 0.03, 0.14, 0.05, y + 0.95, 0, 0.006);
    b.use(ROPE, ROPE_C).bar([0.05, y + 0.95, 0.02], [0.035, y + 2.5, 0.01], 0.006, 4).bar([0.05, y + 0.95, -0.02], [0.035, y + 1.95, -0.01], 0.006, 4);
    for (let i = 0; i < 4; i++) b.cyl(0.02, 0.014, 'x', 0.05, y + 0.95, -0.05 + i * 0.034, 6, 0.003);
  });
  coil(b, 0.2, y + 0.07, -0.2, 0.11);
}

const MAKE: Partial<Record<string, (b: Mb) => void>> = { bed, planter, lamp, anchor, flag, ...MAKE3 };
/** esta peça tem modelo novo aqui? */
export const hasProp2 = (k: string): boolean => !!MAKE[k];
const cache = new Map<string, THREE.Object3D>();
/**
 * Modelo novo da peça com níveis: completo de perto, médio, e de longe a malha antiga (`far`).
 * Cada chamada devolve um clone (geometria e material são compartilhados).
 */
export function prop2(k: string, far: () => THREE.Object3D, head = false): THREE.Object3D | null {
  const fn = head ? HEAD3[k] : MAKE[k];
  if (!fn) return null;
  const ck = head ? k + '/head' : k;
  let m = cache.get(ck);
  if (!m) {
    m = levels((lvl) => {
      if (lvl === 2) return [far()];
      const b = new Mb(lvl, 0.12);
      fn(b);
      return b.build();
    }, 13);
    cache.set(ck, m);
  }
  return m.clone();
}
export type { P2, P3 };

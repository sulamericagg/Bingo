/* ============================================================
 *  JANGADA BLOOP — objetos de colocar refeitos (parte 3): dessalinizador, placa solar, bateria,
 *  estufa (canteiro e arcos), canhão d'água, balestra, lança-rede e estacas.
 *  Mesmo kit comum (src/3d/model: Mb). Medidas e pivôs iguais aos do modelo antigo (models.ts),
 *  que continua sendo a versão de longe. As cabeças do canhão e da balestra giram à parte (HEAD3).
 * ============================================================ */
import { type Mb } from '../../3d/model/mb';
import { S, type Surf } from '../../3d/model/mats';
import { rnd, tone } from '../../3d/model/build';
import { CELL, DECK } from './models';

const DRIFT: Surf = [0.84, 0, 0.16, 0];
const ROPE: Surf = [0.92, 0, 0, 0];
const ENAMEL: Surf = [0.36, 0, 0.06, 0];
const WOOD = 0xa87646;
const WOOD_D = 0x7a5232;
const ROPE_C = 0xd9c79a;
const STEEL = 0x9aa4b4;
const DARK = 0x39414c;

/** abraçadeira (anel fino) em volta de um tubo vertical */
const band = (b: Mb, x: number, y: number, z: number, r: number, h = 0.05, c = STEEL): void => {
  b.use(S.steel, c).lathe([[r - 0.006, -h / 2], [r + 0.012, -h / 2], [r + 0.012, h / 2], [r - 0.006, h / 2]], 'y', x, y, z, 16);
};

/* ------------------------------ dessalinizador ------------------------------ */
function desal(b: Mb): void {
  const y = DECK;
  // base de ferro com pés, tanque esmaltado, duas cintas azuis e cúpula de vidro com a água
  b.use(S.iron, DARK).lathe([[0, 0], [0.42, 0], [0.42, 0.05], [0.37, 0.16], [0.33, 0.2], [0, 0.2]], 'y', 0, y, 0, 18);
  b.use(ENAMEL, 0xe6eef4).lathe([[0.33, 0.2], [0.335, 0.24], [0.335, 0.76], [0.32, 0.81], [0, 0.81]], 'y', 0, y, 0, 20);
  band(b, 0, y + 0.36, 0, 0.335, 0.07, 0x3fa4ee);
  band(b, 0, y + 0.66, 0, 0.335, 0.07, 0x3fa4ee);
  b.fine(() => b.glass(0x9fdcff, 0.3).lathe([[0.31, 0.8], [0.3, 0.9], [0.22, 0.97], [0.08, 1.0], [0, 1.0]], 'y', 0, y, 0, 18));
  b.use(S.steel, STEEL).lathe([[0, 0.98], [0.07, 0.98], [0.075, 1.02], [0.06, 1.1], [0.02, 1.12], [0, 1.12]], 'y', 0, y, 0, 12);
  // cano que sobe do mar, com cotovelo e flange
  b.use(S.steel, 0x8792a4).tube([[0.46, y + 0.02, 0.2], [0.46, y + 0.72, 0.2], [0.44, y + 0.8, 0.19], [0.3, y + 0.8, 0.13]], 0.045, 8, 5);
  if (!b.far) {
    band(b, 0.46, y + 0.3, 0.2, 0.045, 0.03);
    band(b, 0.46, y + 0.62, 0.2, 0.045, 0.03);
    // parafusos da base
    b.use(S.steel, STEEL);
    for (let i = 0; i < 6; i++) b.cyl(0.018, 0.02, 'y', Math.cos(i * 1.047 + 0.4) * 0.385, y + 0.065, Math.sin(i * 1.047 + 0.4) * 0.385, 6, 0.004);
  }
  // torneira de latão e balde de ripas com alça
  b.use(S.worn, 0xe0b040).cyl(0.03, 0.2, 'x', -0.42, y + 0.4, 0, 8, 0.006).cyl(0.026, 0.09, 'y', -0.5, y + 0.37, 0, 8, 0.005);
  b.fine(() => b.use(S.paint, 0xe8483e).box(0.09, 0.016, 0.03, -0.44, y + 0.445, 0, 0.006));
  b.use(DRIFT, WOOD).lathe([[0, 0], [0.11, 0], [0.15, 0.2], [0.135, 0.2], [0.1, 0.03], [0, 0.03]], 'y', -0.52, y, 0, 12);
  band(b, -0.52, y + 0.06, 0, 0.122, 0.018, 0x6b7280);
  band(b, -0.52, y + 0.16, 0, 0.142, 0.018, 0x6b7280);
  b.fine(() => b.use(S.iron, DARK).tube([[-0.52, y + 0.2, -0.14], [-0.52, y + 0.3, -0.08], [-0.52, y + 0.33, 0], [-0.52, y + 0.3, 0.08], [-0.52, y + 0.2, 0.14]], 0.008, 5, 3));
  // manômetro na frente
  b.use(S.steel, STEEL).cyl(0.095, 0.035, 'z', 0, y + 0.52, -0.345, 14, 0.008);
  b.use(ENAMEL, 0xffffff).cyl(0.08, 0.012, 'z', 0, y + 0.52, -0.366, 14);
  b.fine(() => b.use(S.paint, 0xe8483e).at(0, y + 0.52, -0.375, (q) => q.box(0.012, 0.07, 0.006, 0, 0.025, 0), 0, 0, -0.6));
}

/* ------------------------------ placa solar ------------------------------ */
function solar(b: Mb): void {
  const y = DECK;
  // cavalete de tubo: dois patins, pés de trás altos e da frente baixos, travessas
  b.use(S.steel, 0x8f99aa);
  for (const sx of [-1, 1]) {
    b.box(0.05, 0.04, 0.74, sx * 0.5, y + 0.02, 0, 0.012);
    b.bar([sx * 0.5, y + 0.03, -0.3], [sx * 0.5, y + 0.84, -0.33], 0.026, 7);
    b.bar([sx * 0.5, y + 0.03, 0.32], [sx * 0.5, y + 0.41, 0.35], 0.026, 7);
    if (!b.far) b.bar([sx * 0.5, y + 0.06, 0.26], [sx * 0.5, y + 0.6, -0.3], 0.014, 5);
  }
  b.bar([-0.6, y + 0.42, 0.37], [0.6, y + 0.42, 0.37], 0.022, 6).bar([-0.6, y + 0.84, -0.35], [0.6, y + 0.84, -0.35], 0.022, 6);
  // a placa (inclinada para o céu): fundo, moldura de alumínio, seis células e fios
  b.at(0, y + 0.635, 0.01, (q) => {
    q.use(S.plastic, 0x1d2738).box(1.2, 0.035, 0.84, 0, 0, 0, 0.012);
    q.use(S.steel, 0xc9d1de).box(1.24, 0.05, 0.035, 0, 0.004, -0.42, 0.01).box(1.24, 0.05, 0.035, 0, 0.004, 0.42, 0.01).box(0.035, 0.05, 0.84, -0.62, 0.004, 0, 0.01).box(0.035, 0.05, 0.84, 0.62, 0.004, 0, 0.01);
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 2; j++) q.use([0.14, 0.2, 0, 0], (i + j) % 2 ? 0x2c5fd0 : 0x3a74e8).box(0.37, 0.012, 0.375, -0.39 + i * 0.39, 0.02, -0.2 + j * 0.4, 0.008);
    q.fine(() => {
      q.use(S.steel, 0xdfe6f0);
      for (let i = 0; i < 3; i++) for (const o of [-0.09, 0.09]) q.box(0.006, 0.004, 0.76, -0.39 + i * 0.39 + o, 0.028, 0);
    });
  }, -0.55);
  // caixa de ligação e fio amarelo até o chão
  b.use(S.plastic, DARK).box(0.12, 0.14, 0.07, 0.5, y + 0.52, -0.36, 0.015);
  b.use(S.rubber, 0xf2c230).tube([[0.5, y + 0.46, -0.36], [0.56, y + 0.25, -0.34], [0.6, y + 0.06, -0.26], [0.66, y + 0.02, -0.1]], 0.016, 6, 4);
}

/* ------------------------------ bateria ------------------------------ */
function battery(b: Mb): void {
  const y = DECK;
  // caixa de plástico com faixas, tampa, alça e dois polos
  b.use(S.plastic, 0x4b5a6b).box(0.78, 0.56, 0.6, 0, y + 0.3, 0, 0.045);
  b.use(S.paint, 0x52d267).box(0.795, 0.12, 0.615, 0, y + 0.42, 0, 0.03);
  b.use(S.paint, 0xf7cf3f).box(0.795, 0.055, 0.615, 0, y + 0.16, 0, 0.02);
  b.use(S.plastic, 0x27303b).box(0.82, 0.05, 0.64, 0, y + 0.6, 0, 0.02);
  if (!b.far) {
    // nervuras da caixa e tampinhas de enchimento
    b.use(S.plastic, 0x414e5d);
    for (let i = -2; i <= 2; i++) b.box(0.03, 0.2, 0.012, i * 0.14, y + 0.28, 0.302, 0.005);
    b.use(S.plastic, 0x3a4552);
    for (let i = -1; i <= 1; i++) b.cyl(0.04, 0.02, 'y', i * 0.1, y + 0.635, 0.16, 10, 0.005);
  }
  for (const sx of [-1, 1]) {
    b.use(S.plastic, sx < 0 ? 0xe8483e : 0x2f63d6).cyl(0.075, 0.03, 'y', sx * 0.22, y + 0.64, -0.04, 12, 0.006);
    b.use(S.worn, 0xb9bfc8).cyl(0.045, 0.1, 'y', sx * 0.22, y + 0.7, -0.04, 10, 0.008, 0.036);
  }
  // raio na frente (duas lascas) e alça de corda
  b.fine(() => {
    b.use(S.paint, 0xfff3a0).at(0.03, y + 0.4, -0.305, (q) => q.box(0.085, 0.2, 0.012, 0, 0, 0, 0.004), 0, 0, 0.5).at(-0.03, y + 0.26, -0.305, (q) => q.box(0.085, 0.2, 0.012, 0, 0, 0, 0.004), 0, 0, 0.5);
    b.use(ROPE, ROPE_C).tube([[-0.34, y + 0.6, 0.2], [-0.2, y + 0.74, 0.22], [0.2, y + 0.74, 0.22], [0.34, y + 0.6, 0.2]], 0.016, 6, 5);
  });
  // cabo preto do polo até o chão
  b.use(S.rubber, 0x20262e).tube([[0.22, y + 0.75, -0.04], [0.3, y + 0.82, 0.08], [0.44, y + 0.5, 0.2], [0.5, y + 0.03, 0.28]], 0.018, 6, 5);
}

/* ------------------------------ estufa (canteiro e arcos; o vidro e as plantas são do raft.ts) ------------------------------ */
function greenhouse(b: Mb): void {
  const y = DECK;
  // canteiro de tábuas em volta, cantoneiras, terra
  for (let s = 0; s < 4; s++) {
    const a = (s * Math.PI) / 2;
    for (let i = 0; i < 2; i++)
      b.use(DRIFT, tone(WOOD, 0.82 + 0.3 * rnd(s * 5 + i))).at(Math.sin(a) * 0.635, y + 0.085 + i * 0.145, Math.cos(a) * 0.635, (q) => q.box(1.3, 0.135, 0.045, 0, 0, 0, 0.012), 0, a);
  }
  b.use(DRIFT, WOOD_D);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.09, 0.36, 0.09, sx * 0.62, y + 0.18, sz * 0.62, 0.018);
  b.use(S.soil, 0x4f3420).box(1.22, 0.06, 1.22, 0, y + 0.28, 0, 0.01);
  // aro de base e quatro arcos de tubo branco, com o pino no alto
  b.use(ENAMEL, 0xe9f0f6).lathe([[0.6, 0.31], [0.66, 0.31], [0.66, 0.35], [0.6, 0.35]], 'y', 0, y, 0, 24);
  for (let pl = 0; pl < 4; pl++) {
    const ry = (pl * Math.PI) / 4;
    const pts: [number, number, number][] = [];
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10) * Math.PI;
      pts.push([Math.cos(a) * 0.63 * Math.cos(ry), y + 0.33 + Math.sin(a) * 1.02, -Math.cos(a) * 0.63 * Math.sin(ry)]);
    }
    b.tube(pts, 0.016, 6, 2);
  }
  b.use(S.worn, 0xe8b840).ball(0.055, 0, y + 1.37, 0, 10);
  if (!b.far) {
    // trinco e dobradiças da portinha
    b.use(S.steel, STEEL).box(0.06, 0.03, 0.02, 0, y + 0.24, -0.665, 0.006);
    // regador ao lado
    b.use(S.paint, 0x3fa4ee).lathe([[0, 0], [0.07, 0], [0.08, 0.14], [0.06, 0.15], [0, 0.15]], 'y', 0.56, y + 0.32, 0.5, 10);
    b.bar([0.62, y + 0.4, 0.5], [0.74, y + 0.5, 0.5], 0.012, 5);
  }
}

/* ------------------------------ canhão d'água (base) ------------------------------ */
function cannon(b: Mb): void {
  const y = DECK;
  b.use(S.iron, DARK).lathe([[0, 0], [0.45, 0], [0.45, 0.05], [0.4, 0.14], [0, 0.14]], 'y', 0, y, 0, 18);
  // tanque de água com cintas e visor, pedestal e mangueira
  b.use(ENAMEL, 0x3fa4ee).lathe([[0.3, 0.14], [0.31, 0.18], [0.31, 0.46], [0.28, 0.5], [0, 0.5]], 'y', 0, y, 0, 18);
  band(b, 0, y + 0.2, 0, 0.31, 0.05, 0xc8d0e0);
  band(b, 0, y + 0.44, 0, 0.31, 0.05, 0xc8d0e0);
  b.fine(() => b.glass(0xcdefff, 0.35).box(0.05, 0.16, 0.02, 0, y + 0.32, -0.31, 0.008));
  b.use(S.steel, STEEL).lathe([[0.17, 0.5], [0.15, 0.56], [0.11, 0.7], [0.13, 0.74], [0, 0.74]], 'y', 0, y, 0, 14);
  b.use(S.rubber, 0x2b323c).tube([[0.38, y + 0.02, 0.1], [0.4, y + 0.3, 0.1], [0.34, y + 0.48, 0.08], [0.16, y + 0.6, 0.04]], 0.035, 7, 5);
  if (!b.far) {
    b.use(S.steel, STEEL);
    for (let i = 0; i < 6; i++) b.cyl(0.018, 0.02, 'y', Math.cos(i * 1.047) * 0.41, y + 0.06, Math.sin(i * 1.047) * 0.41, 6, 0.004);
  }
}
function cannonHead(b: Mb): void {
  // forquilha amarela, cano azul com anéis, bico branco, reservatório de vidro e manopla
  b.use(S.paint, 0xf7cf3f).ball(0.19, 0, 0.12, 0, 14, 1, 0.9, 1);
  b.use(ENAMEL, 0x2f7fd8).lathe([[0, -0.02], [0.125, -0.02], [0.13, 0.02], [0.12, 0.3], [0.1, 0.78], [0, 0.78]], 'z', 0, 0.16, 0.02, 14);
  b.use(S.steel, 0xc8d0e0).lathe([[0.118, 0.27], [0.135, 0.27], [0.135, 0.33], [0.118, 0.33]], 'z', 0, 0.16, 0.02, 14);
  b.use(ENAMEL, 0xffffff).lathe([[0.1, 0.76], [0.135, 0.8], [0.14, 0.9], [0.09, 0.9], [0.075, 0.78]], 'z', 0, 0.16, 0.02, 14);
  b.fine(() => b.glass(0x9fdcff, 0.35).ball(0.125, 0, 0.33, -0.2, 12));
  b.use(S.steel, STEEL).cyl(0.03, 0.08, 'y', 0, 0.23, -0.2, 8, 0.006);
  b.use(S.iron, DARK).bar([0, 0.2, -0.05], [0, 0.34, -0.3], 0.02, 6);
  b.use(S.rubber, 0x2b323c).cyl(0.03, 0.16, 'x', 0, 0.35, -0.32, 8, 0.01);
}

/* ------------------------------ balestra (base e cabeça) ------------------------------ */
function turret(b: Mb): void {
  const y = DECK;
  b.use(DRIFT, tone(WOOD, 0.9)).box(0.7, 0.07, 0.34, 0, y + 0.035, -0.18, 0.015).box(0.7, 0.07, 0.34, 0, y + 0.035, 0.18, 0.015);
  b.use(DRIFT, WOOD_D);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.bar([sx * 0.29, y + 0.06, sz * 0.29], [sx * 0.1, y + 0.68, sz * 0.1], 0.04, 7);
  if (!b.far) {
    b.use(DRIFT, WOOD);
    b.bar([-0.2, y + 0.36, -0.2], [0.2, y + 0.36, -0.2], 0.022, 5).bar([-0.2, y + 0.36, 0.2], [0.2, y + 0.36, 0.2], 0.022, 5).bar([-0.2, y + 0.36, -0.2], [-0.2, y + 0.36, 0.2], 0.022, 5).bar([0.2, y + 0.36, -0.2], [0.2, y + 0.36, 0.2], 0.022, 5);
    b.fine(() => {
      b.use(ROPE, ROPE_C);
      for (let i = -1; i <= 1; i++) b.cyl(0.125, 0.02, 'y', 0, y + 0.6 + i * 0.024, 0, 10, 0.006);
    });
  }
  b.use(S.iron, 0x5a626e).lathe([[0, 0.64], [0.14, 0.64], [0.14, 0.72], [0.1, 0.76], [0, 0.76]], 'y', 0, y, 0, 12);
}
function turretHead(b: Mb): void {
  // coronha, arco de duas lâminas curvas, corda, virote com ponta, gatilho e carretel
  b.use(DRIFT, WOOD).box(0.13, 0.11, 1.2, 0, 0.1, 0.12, 0.03);
  b.use(DRIFT, WOOD_D).box(0.15, 0.03, 0.9, 0, 0.165, 0.2, 0.01);
  for (const sx of [-1, 1]) b.use(DRIFT, 0xc8935a).tube([[0, 0.14, 0.66], [sx * 0.22, 0.14, 0.62], [sx * 0.42, 0.14, 0.5], [sx * 0.56, 0.14, 0.32]], 0.03, 6, 5);
  b.use(S.iron, 0x5a626e).box(0.2, 0.09, 0.08, 0, 0.14, 0.66, 0.02);
  b.fine(() => b.use(ROPE, 0xf2f2f2).bar([-0.56, 0.14, 0.32], [0, 0.17, -0.22], 0.007, 4).bar([0.56, 0.14, 0.32], [0, 0.17, -0.22], 0.007, 4));
  b.use(DRIFT, 0xe8dcc0).cyl(0.02, 1.05, 'z', 0, 0.2, 0.36, 6, 0.004);
  b.use(S.steel, 0xe3e9f1).cyl(0.045, 0.2, 'z', 0, 0.2, 0.98, 8, 0, 0.004);
  if (!b.far) {
    b.use(S.paint, 0xe8483e);
    for (const rz of [0, 2.09, 4.19]) b.at(0, 0.2, -0.12, (q) => q.box(0.004, 0.06, 0.12, 0, 0.04, 0), 0, 0, rz);
  }
  b.use(DRIFT, WOOD_D).bar([0, 0.06, -0.36], [0, -0.1, -0.44], 0.028, 6).box(0.3, 0.045, 0.045, 0, 0.16, -0.46, 0.014);
  b.use(DRIFT, 0xe8c27a).cyl(0.09, 0.1, 'x', 0.13, 0.12, -0.2, 12, 0.012);
  b.fine(() => b.use(ROPE, ROPE_C).cyl(0.075, 0.07, 'x', 0.13, 0.12, -0.2, 12, 0.02));
}

/* ------------------------------ lança-rede ------------------------------ */
function trap(b: Mb): void {
  const y = DECK;
  // base de duas tábuas, cavalete, calha inclinada com guias, mola e a rede enrolada com boias
  b.use(DRIFT, tone(WOOD, 0.85)).box(0.78, 0.07, 0.29, 0, y + 0.035, -0.16, 0.014).box(0.78, 0.07, 0.29, 0, y + 0.035, 0.16, 0.014);
  b.use(DRIFT, WOOD_D);
  for (const sx of [-1, 1]) b.bar([sx * 0.28, y + 0.07, -0.2], [sx * 0.28, y + 0.6, -0.1], 0.036, 6).bar([sx * 0.28, y + 0.07, 0.24], [sx * 0.28, y + 0.38, 0.2], 0.036, 6);
  b.at(0, y + 0.5, 0.02, (q) => {
    q.use(DRIFT, 0xb98450).box(0.5, 0.05, 0.74, 0, 0, 0, 0.012);
    q.use(DRIFT, WOOD_D).box(0.05, 0.1, 0.74, -0.25, 0.05, 0, 0.012).box(0.05, 0.1, 0.74, 0.25, 0.05, 0, 0.012);
    // rede enrolada, amarrada com duas voltas, e as boias
    q.use(ROPE, 0xf1ead2).ball(0.19, 0, 0.17, 0.08, 12, 1.05, 0.72, 1.25);
    q.fine(() => {
      q.use(ROPE, 0xb9a878);
      for (const z of [-0.02, 0.18]) q.lathe([[0.15, -0.012], [0.175, -0.012], [0.175, 0.012], [0.15, 0.012]], 'z', 0, 0.17, z, 12);
    });
    for (const sx of [-1, 1]) q.use(S.plastic, 0xff7a4a).ball(0.065, sx * 0.17, 0.26, 0.26, 10);
  }, -0.42);
  // mola de aço e gatilho
  b.use(S.steel, STEEL);
  const sp: [number, number, number][] = [];
  for (let i = 0; i <= 20; i++) sp.push([Math.cos(i * 1.25) * 0.055, y + 0.2 + i * 0.012, -0.24 + Math.sin(i * 1.25) * 0.055 - i * 0.004]);
  b.fine(() => b.tube(sp, 0.012, 5, 1));
  if (b.lo) b.cyl(0.06, 0.26, 'y', 0, y + 0.32, -0.26, 6);
  b.use(S.iron, DARK).bar([0.3, y + 0.3, -0.14], [0.42, y + 0.44, -0.14], 0.016, 5);
  // rolo de corda no chão
  b.use(ROPE, ROPE_C).lathe([[0.04, 0], [0.11, 0], [0.11, 0.06], [0.04, 0.06]], 'y', 0.3, y + 0.07, 0.18, 12);
}

/* ------------------------------ estacas (na água, em volta da jangada) ------------------------------ */
function spikes(b: Mb): void {
  // duas toras boiando amarradas por travessas, com pontas afiadas para fora e para cima
  for (const z of [-0.38, 0.38]) {
    b.use(DRIFT, tone(0x9a6a3a, z < 0 ? 0.92 : 1.05)).cyl(0.12, CELL * 0.95, 'x', 0, 0.03, z, 10, 0.03);
    if (!b.far) b.use(DRIFT, 0xcdaa74).cyl(0.085, 0.006, 'x', CELL * 0.475, 0.03, z, 10).cyl(0.085, 0.006, 'x', -CELL * 0.475, 0.03, z, 10);
  }
  for (const x of [-0.5, 0.5]) {
    b.use(DRIFT, 0xd9b574).box(0.075, 0.06, 0.9, x, 0.13, 0, 0.015);
    b.fine(() => {
      b.use(ROPE, ROPE_C);
      for (const z of [-0.38, 0.38]) for (let i = -1; i <= 1; i++) b.cyl(0.128, 0.018, 'x', x + i * 0.022, 0.035, z, 10, 0.005);
    });
  }
  for (let i = 0; i < 5; i++) {
    const x = -0.56 + i * 0.28;
    const s = i % 2 ? 1 : -1;
    b.at(x, 0.42, s * 0.2, (q) => {
      q.use(DRIFT, tone(0xdcbf8c, 0.9 + 0.2 * rnd(i + 2))).cyl(0.06, 0.74, 'y', 0, -0.13, 0, 7, 0.01, 0.052);
      q.use(DRIFT, 0xf3e6c4).cyl(0.052, 0.3, 'y', 0, 0.39, 0, 7, 0, 0.006);
    }, s * 0.55);
  }
}

export const MAKE3: Partial<Record<string, (b: Mb) => void>> = { desal, solar, battery, greenhouse, cannon, turret, trap, spikes };
/** cabeças que giram à parte (pivô na origem, como o headGeo antigo) */
export const HEAD3: Partial<Record<string, (b: Mb) => void>> = { cannon: cannonHead, turret: turretHead };

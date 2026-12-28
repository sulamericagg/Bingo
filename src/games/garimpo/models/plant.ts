/* ============================================================
 *  GARIMPO — lavadora (moega, peneira giratória, calha, esteira de rejeito) e portal da mina.
 *  Mesmas posições de antes: moega em z ≈ 6, peneira em y = 2,35 ao longo de z, calha em x = −2,55,
 *  esteira saindo por z = −3 até −9,5. O portal tem a boca em z = 0 virada para +z.
 * ============================================================ */
import * as THREE from 'three';
import { iBeam, rnd, signBoard, tone, turn } from '../../../3d/model/build';
import { S } from '../../../3d/model/mats';
import { type Mb, type P3, part } from '../../../3d/model/mb';
import { K } from '../../../3d/model/parts';

const YEL = 0xe0a21c;
const GRY = 0x515b62;
const seg = (b: Mb, n: number) => (b.lo ? Math.max(4, Math.round(n / 2)) : n);

/** guarda-corpo de tubo amarelo ao longo de z */
function pipeRail(b: Mb, x: number, y: number, z0: number, z1: number): void {
  b.use([0.42, 0.25, 0.2, 0.05], YEL);
  for (const h of [0.5, 1.0]) b.bar([x, y + h, z0], [x, y + h, z1], 0.026, seg(b, 9));
  const n = Math.max(1, Math.round(Math.abs(z1 - z0) / (b.lo ? 2.2 : 1.1)));
  for (let i = 0; i <= n; i++) b.bar([x, y, z0 + ((z1 - z0) * i) / n], [x, y + 1, z0 + ((z1 - z0) * i) / n], 0.026, seg(b, 9));
}
/** refletor de obra (vira para baixo e +z) */
function flood(b: Mb, x: number, y: number, z: number, ry = 0): void {
  if (b.far) return;
  b.at(x, y, z, () => {
    b.use(S.paintMatte, K.charD).box(0.34, 0.24, 0.1, 0, 0, 0, b.lo ? 0 : 0.02, 0.45);
    b.light(0xfff0cc, 0.9).box(0.28, 0.18, 0.012, 0, -0.022, 0.05, 0, 0.45);
  }, 0, ry, 0);
}

function frame(b: Mb): void {
  b.mud = { y0: 0, y1: 1.4, k: 0.5 };
  // batente de concreto para o caminhão de ré
  b.use([0.95, 0, 0.12, 0.25], 0xa8a196).box(5.2, 0.5, 0.45, 0, 0.17, 8.25, b.lo ? 0 : 0.05);
  b.decal('hazard', 5.0, 0.24, 0, 0.27, 8.482);
  // ---- moega: quatro chapas inclinadas com nervuras, grade em cima
  const T = 2.62;
  const B = 1.25;
  const O = 2.2;
  const I = 0.75;
  for (let q = 0; q < 4; q++)
    turn(b, 0, 0, 6, (q * Math.PI) / 2, () => {
      b.use([0.45, 0.3, 0.3, 0.2], q === 0 ? tone(YEL, 0.95) : YEL);
      b.surf((u, v) => [(u - 0.5) * 2 * (I + (O - I) * v), B + (T - B) * v, I + (O - I) * v], b.lo ? 1 : 6, b.lo ? 1 : 4, { two: 0.03, wear: (_x, y) => Math.max(0, (y - 2.3) * 1.6) });
      b.use([0.45, 0.35, 0.25, 0.15], tone(YEL, 0.85)).box(O * 2 + 0.12, 0.14, 0.12, 0, T + 0.02, O + 0.03, b.lo ? 0 : 0.012);
      if (b.far) return;
      for (const x of [-1.3, -0.45, 0.45, 1.3]) b.bar([x * 0.45, B + 0.12, I + 0.2], [x, T - 0.05, O + 0.04], 0.035, seg(b, 6));
    });
  b.use([0.5, 0.7, 0.3, 0.15], 0x6c7479);
  const g = b.lo ? 6 : 12;
  for (let i = 0; i < g; i++) b.box(0.05, 0.09, O * 2 - 0.1, ((i + 0.5) / g - 0.5) * 4.2, T - 0.02, 6, 0);
  b.box(4.2, 0.06, 0.07, 0, T - 0.08, 6, 0);
  for (const x of [1.95, -1.95]) for (const z of [4.1, 7.9]) {
    iBeam(b, x, 1.3, z, 0.2, 0.16, 2.6, GRY, 'y');
    b.use([0.55, 0.3, 0.2, 0.35], GRY).box(0.4, 0.04, 0.4, x, 0.05, z, 0);
  }
  if (!b.far) for (const x of [1.95, -1.95]) b.use([0.5, 0.3, 0.2, 0.2], GRY).bar([x, 0.2, 4.1], [x, 1.9, 7.9], 0.03, seg(b, 8)).bar([x, 1.9, 4.1], [x, 0.2, 7.9], 0.03, seg(b, 8));
  b.decal('warn', 0.55, 0.55, 1.4, 1.95, 7.86, 0, 0.75);
  // alimentador: correia curta da boca da moega até a peneira
  b.at(0, 1.62, 3.95, () => {
    b.use(S.rubber, K.black).box(0.95, 0.07, 2.7, 0, 0.06, 0, b.lo ? 0 : 0.02);
    b.use([0.45, 0.3, 0.25, 0.15], YEL);
    for (const s of [1, -1]) b.box(0.07, 0.24, 2.7, s * 0.53, 0.05, 0, b.lo ? 0 : 0.01);
    b.use(S.iron, K.charD).cyl(0.12, 1.0, 'x', 0, 0, 1.3, seg(b, 14), 0).cyl(0.12, 1.0, 'x', 0, 0, -1.3, seg(b, 14), 0);
  }, 0.36);
  // ---- pórtico da peneira
  for (const z of [-2.7, 0, 2.6])
    for (const s of [1, -1]) {
      iBeam(b, s * 1.5, 1.15, z, 0.18, 0.16, 2.3, YEL, 'y');
      b.use([0.55, 0.3, 0.2, 0.35], GRY).box(0.38, 0.04, 0.36, s * 1.5, 0.05, z, 0);
    }
  for (const s of [1, -1]) {
    iBeam(b, s * 1.5, 1.05, 0, 0.2, 0.14, 6.2, GRY, 'z');
    if (!b.far) b.use([0.5, 0.3, 0.2, 0.1], tone(YEL, 0.85)).bar([s * 1.5, 0.15, -2.7], [s * 1.5, 2.1, 0], 0.03, seg(b, 8)).bar([s * 1.5, 0.15, 2.6], [s * 1.5, 2.1, 0], 0.03, seg(b, 8));
  }
  for (const z of [-2.35, 2.3]) {
    iBeam(b, 0, 1.15, z, 0.2, 0.14, 3.0, GRY, 'x');
    // roletes de apoio sob os aros
    for (const s of [1, -1]) b.use([0.5, 0.6, 0.15, 0.05], 0x33383c).cyl(0.16, 0.22, 'z', s * 0.68, 1.43, z, seg(b, 20), b.lo ? 0 : 0.012).box(0.3, 0.18, 0.12, s * 0.68, 1.3, z + 0.18, 0);
  }
  // bandeja que recolhe a lama fina e joga na calha
  b.use([0.45, 0.6, 0.3, 0.2], 0x7d858b).surf((u, v) => [1.2 - u * 3.2, 1.22 - u * 0.24 + 0.06 * Math.abs(2 * v - 1), -2.0 + v * 3.9], b.lo ? 2 : 6, b.lo ? 2 : 8, { two: 0.02, flip: true });
  // cobertura leve sobre a peneira + holofotes
  // motor e redutor na cabeceira
  b.at(1.02, 1.25, 1.55, () => {
    b.use([0.4, 0.3, 0.2, 0.05], 0x2f6fa0).cyl(0.2, 0.55, 'z', 0, 0.12, 0, seg(b, 20), b.lo ? 0 : 0.03);
    b.fine(() => {
      for (let i = 0; i < 12; i++) b.box(0.012, 0.03, 0.42, Math.cos(i * 0.524) * 0.21, 0.12 + Math.sin(i * 0.524) * 0.21, 0, 0, 0, 0, i * 0.524);
    });
    b.use(S.iron, K.charD).box(0.32, 0.3, 0.24, 0, 0.1, -0.42, b.lo ? 0 : 0.03).box(0.4, 0.06, 0.9, 0, -0.12, -0.1, 0);
  });
  // ---- passarela com guarda-corpo e escada
  b.use([0.5, 0.6, 0.25, 0.1], 0x8b9399);
  if (b.lo) b.box(0.9, 0.06, 6.4, 2.12, 2.25, 0, 0);
  else {
    for (let i = 0; i < 30; i++) b.box(0.86, 0.035, 0.05, 2.12, 2.25, -3.13 + i * 0.216, 0);
    for (let i = 0; i < 6; i++) b.box(0.03, 0.05, 6.4, 1.72 + i * 0.16, 2.24, 0, 0);
  }
  b.use([0.45, 0.3, 0.2, 0.05], YEL).box(0.05, 0.16, 6.4, 2.58, 2.24, 0, 0).box(0.05, 0.16, 6.4, 1.66, 2.24, 0, 0);
  for (const z of [-2.7, 0, 2.6]) b.use([0.5, 0.3, 0.2, 0.1], GRY).box(1.1, 0.1, 0.1, 2.05, 2.14, z, 0).bar([1.55, 1.4, z], [2.5, 2.1, z], 0.03, seg(b, 8));
  pipeRail(b, 2.56, 2.28, -3.15, 3.18);
  for (const x of [1.72, 2.52]) b.use([0.45, 0.3, 0.2, 0.15], YEL).bar([x, 2.22, -3.2], [x, 0.05, -4.9], 0.045, seg(b, 8));
  for (let i = 0; i < 9; i++) b.use([0.5, 0.6, 0.25, 0.2], 0x8b9399).box(0.78, 0.035, 0.22, 2.12, 2.0 - i * 0.235, -3.36 - i * 0.184, 0);
  if (!b.far) b.use([0.42, 0.25, 0.2, 0.05], YEL).bar([2.56, 3.28, -3.15], [2.56, 1.1, -4.9], 0.026, seg(b, 9)).bar([2.56, 1.1, -4.9], [2.56, 0.05, -4.9], 0.026, seg(b, 9));
  // ---- calha: caixa de chapa com carpete e taliscas, sobre cavaletes
  b.at(-2.55, 0.75, -0.5, () => {
    b.use([0.45, 0.6, 0.25, 0.1], 0x8f979c).box(1.24, 0.05, 5.3, 0, -0.02, 0, 0);
    for (const s of [1, -1]) b.box(0.045, 0.42, 5.3, s * 0.62, 0.15, 0, b.lo ? 0 : 0.008).box(0.09, 0.04, 5.3, s * 0.62, 0.36, 0, 0);
    b.use([0.98, 0, 0, 0.1], 0x2f5a34).box(1.16, 0.03, 5.2, 0, 0.03, 0, 0);
    const n = b.far ? 0 : b.lo ? 9 : 20;
    b.use(S.steel, 0x6f777c);
    for (let i = 0; i < n; i++) b.box(1.16, 0.075, 0.025, 0, 0.08, -2.4 + (i / n) * 5.0, 0, -0.5);
  }, 0.12);
  for (const z of [-2.6, -0.5, 1.7]) {
    const y = 0.72 + (-0.5 - z) * 0.12;
    b.use([0.5, 0.3, 0.2, 0.3], GRY);
    for (const s of [1, -1]) b.bar([-2.55 + s * 0.58, y, z], [-2.55 + s * 0.78, 0, z], 0.035, seg(b, 8));
    if (!b.far) b.bar([-3.2, y * 0.4, z], [-1.9, y * 0.4, z], 0.025, seg(b, 6));
  }
  // caixote de despesca no pé da calha
  b.use([0.45, 0.3, 0.2, 0.1], 0x2f6fa0).box(1.0, 0.36, 0.6, -2.55, 0.18, 2.55, b.lo ? 0 : 0.02);
  b.use([0.4, 0, 0, 0], 0x5d4a33).box(0.9, 0.02, 0.5, -2.55, 0.355, 2.55, 0);
  // ---- caixa-d'água na base, com bomba e canos até a peneira
  b.use([0.95, 0, 0.1, 0.25], 0xa8a196).box(2.3, 0.56, 2.3, 3.95, 0.24, -2.6, b.lo ? 0 : 0.04);
  b.use([0.42, 0, 0.08, 0.08], 0x2f7fc0).lathe([[0, 0], [0.98, 0], [1.0, 0.04], [1.0, 0.5], [1.03, 0.54], [1.0, 0.58], [1.0, 1.08], [1.03, 1.12], [1.0, 1.16], [1.0, 1.66], [1.04, 1.72], [0.98, 1.8], [0.4, 2.02], [0.38, 2.1], [0, 2.1]], 'y', 3.95, 0.52, -2.6, b.lo ? 14 : 34);
  if (!b.far) {
    b.use(S.steel, 0x9aa1a6).tube([[3.95, 0.75, -1.6], [3.95, 0.7, -1.1], [3.4, 0.7, -0.9], [2.9, 0.7, -0.9], [2.9, 2.0, -0.9], [2.9, 3.55, -0.9], [1.4, 3.62, -0.9], [0, 3.62, -0.9]], 0.06, seg(b, 12), b.lo ? 1 : 4);
    // cano de chuveiro sobre a peneira
    b.bar([0, 3.62, -2.3], [0, 3.62, 2.2], 0.05, seg(b, 12));
    for (const z of [-2.2, 2.1]) b.use([0.5, 0.3, 0.2, 0.05], GRY).bar([-1.5, 2.25, z], [0, 3.6, z], 0.028, seg(b, 7)).bar([1.5, 2.25, z], [0, 3.6, z], 0.028, seg(b, 7));
    b.use([0.4, 0.3, 0.2, 0.1], 0xc0281e).cyl(0.2, 0.5, 'z', 3.0, 0.72, -1.0, seg(b, 18), b.lo ? 0 : 0.03);
    b.use([0.4, 0.3, 0.1, 0], 0xc0281e).tube([[3.32, 0.82, -0.9], [3.32, 0.9, -0.9]], 0.02, 5, 1).cyl(0.12, 0.025, 'y', 3.32, 0.92, -0.9, seg(b, 14), 0);
    // quadro elétrico
    b.use([0.45, 0.3, 0.15, 0.1], 0x77838a).box(0.6, 0.8, 0.24, 1.9, 1.35, 3.2, b.lo ? 0 : 0.02);
    b.use([0.5, 0.3, 0.2, 0.2], GRY).box(0.08, 1.0, 0.08, 1.9, 0.5, 3.2, 0);
    b.light(0x4dff7a, 1).cyl(0.025, 0.02, 'z', 1.78, 1.62, 3.33, 8, 0);
    b.light(0xff4a2a, 0.7).cyl(0.025, 0.02, 'z', 1.9, 1.62, 3.33, 8, 0);
    b.decal('warn', 0.22, 0.22, 1.9, 1.3, 3.324);
  }
  // cofre do concentrado
  b.use([0.4, 0.4, 0.2, 0.1], 0x3c4a45).box(0.95, 0.85, 0.85, -2.6, 0.45, -3.85, b.lo ? 0 : 0.03);
  b.use([0.38, 0.4, 0.15, 0], 0x4c5d56).box(0.8, 0.68, 0.04, -2.6, 0.45, -3.42, b.lo ? 0 : 0.012);
  b.decal('gold', 0.66, 0.34, -2.6, 0.5, -3.395);
  // letreiros nos dois lados e refletores
  turn(b, 2.62, 2.82, 1.25, Math.PI / 2, () => {
    signBoard(b, 0, 0, 0, 3.4, 0.6, 0x23282b, 0);
    b.decal('logoWideW', 3.15, 0.525, 0, 0, 0.03);
  });
  turn(b, -1.62, 1.82, 1.3, -Math.PI / 2, () => {
    signBoard(b, 0, 0.16, 0, 2.3, 0.42, 0xf2b41f, 0);
    b.decal('logoWide', 2.15, 0.36, 0, 0.16, 0.03);
  });
  for (const z of [-2.7, 2.6]) {
    b.use([0.5, 0.3, 0.2, 0.05], GRY).bar([-1.5, 2.2, z], [-1.5, 4.2, z], 0.035, seg(b, 8));
    flood(b, -1.5, 4.2, z, -Math.PI / 2);
  }
}

/** peneira: tambor vazado com aros, coroa dentada e pás por dentro (eixo x; quem monta gira) */
function drumScreen(b: Mb): void {
  const L = 5.6;
  const R = 0.97;
  const shellAt = (x: number, w: number, c: number) => {
    b.use([0.45, 0.6, 0.35, 0.25], c).lathe([[R, -w / 2], [R, w / 2], [R - 0.03, w / 2], [R - 0.03, -w / 2], [R, -w / 2]], 'x', x, 0, 0, b.lo ? 18 : 40);
  };
  shellAt(-2.45, 0.7, 0x8b9399);
  shellAt(2.45, 0.7, 0x8b9399);
  shellAt(0, 0.36, 0x8b9399);
  // telas: barras ao comprido e anéis finos, com o cascalho escuro atrás
  b.use([1, 0, 0, 0.4], 0x6a4a35).cyl(R - 0.09, L - 0.3, 'x', 0, 0, 0, b.lo ? 14 : 30, 0);
  b.use([0.5, 0.65, 0.3, 0.3], 0x727a7f);
  const n = b.far ? 0 : b.lo ? 18 : 44;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    b.at(0, Math.cos(a) * (R - 0.02), Math.sin(a) * (R - 0.02), () => b.box(L - 0.9, 0.022, b.lo ? 0.05 : 0.03, 0, 0, 0, 0), a);
  }
  if (!b.lo) for (let i = 0; i < 26; i++) {
    const x = -2.05 + i * 0.164;
    if (Math.abs(x) > 0.2) b.lathe([[R - 0.012, -0.01], [R + 0.008, -0.01], [R + 0.008, 0.01], [R - 0.012, 0.01], [R - 0.012, -0.01]], 'x', x, 0, 0, 40);
  }
  // aros de rolamento e coroa
  for (const x of [-2.3, 2.35]) b.use([0.3, 0.85, 0.1, 0.05], 0xa3aab0).lathe([[R, -0.09], [R + 0.08, -0.09], [R + 0.08, 0.09], [R, 0.09]], 'x', x, 0, 0, b.lo ? 20 : 44);
  b.use([0.45, 0.6, 0.2, 0.05], 0xc98812).lathe([[R, -0.07], [R + 0.05, -0.07], [R + 0.05, 0.07], [R, 0.07]], 'x', -1.62, 0, 0, b.lo ? 20 : 44);
  const t = b.far ? 0 : b.lo ? 20 : 44;
  for (let i = 0; i < t; i++) {
    const a = (i / t) * Math.PI * 2;
    b.at(-1.62, Math.cos(a) * (R + 0.07), Math.sin(a) * (R + 0.07), () => b.box(0.12, 0.07, 0.06, 0, 0, 0, 0), a);
  }
  // bocas: anel e pás
  b.use([0.45, 0.5, 0.3, 0.2], YEL);
  for (const x of [-2.8, 2.8]) b.lathe([[R - 0.2, -0.02], [R + 0.02, -0.02], [R + 0.02, 0.02], [R - 0.2, 0.02], [R - 0.2, -0.02]], 'x', x, 0, 0, b.lo ? 18 : 40);
  if (!b.far) for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    for (const x of [-2.72, 2.72]) b.at(x, Math.cos(a) * 0.72, Math.sin(a) * 0.72, () => b.box(0.05, 0.34, 0.05, 0, 0, 0, 0), a);
  }
}

/** transportador: correia com taliscas, treliça, roletes, tambores (centro na correia, ao longo de z) */
function conveyor(b: Mb, len: number, w = 0.95): void {
  const h = len / 2;
  b.use([0.85, 0, 0.05, 0.25], K.black).box(w, 0.045, len, 0, 0.05, 0, 0).box(w, 0.035, len - 0.3, 0, -0.24, 0, 0);
  const n = b.far ? 0 : Math.round(len / (b.lo ? 1.0 : 0.42));
  b.use([0.85, 0, 0.05, 0.2], 0x2c2d30);
  for (let i = 0; i < n; i++) {
    const z = ((i + 0.5) / n - 0.5) * len;
    for (const s of [1, -1]) b.at(s * w * 0.21, 0.085, z, () => b.box(w * 0.46, 0.035, 0.05, 0, 0, 0, 0), 0, s * 0.45, 0);
  }
  b.use(S.iron, 0x565d62);
  for (const z of [h, -h]) b.cyl(0.17, w + 0.06, 'x', 0, -0.09, z, seg(b, 20), 0);
  for (const s of [1, -1]) {
    b.use([0.45, 0.3, 0.25, 0.1], YEL).box(0.07, 0.13, len, s * (w / 2 + 0.07), 0.02, 0, b.lo ? 0 : 0.01).box(0.05, 0.07, len, s * (w / 2 + 0.07), -0.4, 0, 0);
    if (b.far) continue;
    const m = Math.round(len / (b.lo ? 1.4 : 0.7));
    for (let i = 0; i < m; i++) {
      const z0 = ((i / m) - 0.5) * len;
      const z1 = (((i + 1) / m) - 0.5) * len;
      b.bar([s * (w / 2 + 0.07), i % 2 ? 0 : -0.4, z0], [s * (w / 2 + 0.07), i % 2 ? -0.4 : 0, z1], 0.02, seg(b, 6));
    }
  }
  b.fine(() => {
    b.use(S.steel, 0x8b9298);
    for (let i = 1; i < len / 0.55; i++) b.cyl(0.05, w + 0.1, 'x', 0, -0.03, -h + i * 0.55, 10, 0);
  });
}

let waterT: THREE.Texture | null = null;
export function waterTexture(): THREE.Texture {
  if (waterT) return waterT;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const x = c.getContext('2d')!;
  x.fillStyle = '#7cc4ec';
  x.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 60; i++) {
    x.fillStyle = `rgba(255,255,255,${0.25 + Math.random() * 0.5})`;
    x.fillRect(Math.random() * 64, Math.random() * 256, 2 + Math.random() * 10, 2 + Math.random() * 6);
  }
  waterT = new THREE.CanvasTexture(c);
  waterT.wrapS = waterT.wrapT = THREE.RepeatWrapping;
  waterT.repeat.set(1, 2);
  return waterT;
}

export function buildPlant(): { root: THREE.Group; trommel: THREE.Object3D; belt: THREE.Object3D; water: THREE.Mesh } {
  const root = part(frame, 40, 0.14);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 5.1), new THREE.MeshPhongMaterial({ map: waterTexture(), color: 0xb5a184, transparent: true, opacity: 0.72, shininess: 90, depthWrite: false }));
  water.rotation.x = -Math.PI / 2 + 0.12;
  water.position.set(-2.55, 0.86, -0.5);
  root.add(water);
  const trommel = new THREE.Group();
  trommel.add(part(drumScreen, 40, 0.14));
  trommel.rotation.y = Math.PI / 2;
  trommel.position.set(0, 2.35, 0);
  root.add(trommel);
  const belt = part((b) => {
    conveyor(b, 7);
    // pés: param no chão (a esteira sobe para trás)
    for (const [z, y] of [[2.1, -1.44], [-0.4, -2.2], [-2.9, -2.94]] as const) {
      b.use([0.5, 0.3, 0.22, 0.25], GRY);
      for (const s of [1, -1]) b.bar([s * 0.55, -0.35, z], [s * 0.8, y, z - y * 0.33], 0.045, seg(b, 8));
      if (!b.far) b.bar([-0.68, y * 0.6, z - y * 0.2], [0.68, y * 0.6, z - y * 0.2], 0.03, seg(b, 7));
    }
    // cascalho em cima
    if (!b.far) for (let i = 0; i < (b.lo ? 14 : 46); i++) b.use(S.soil, tone(0x9a7a5e, 0.75 + 0.5 * rnd(i))).ball(0.05 + 0.05 * rnd(i + 5), (rnd(i + 1) - 0.5) * 0.6, 0.1, -3.2 + 6.4 * rnd(i + 2), b.lo ? 4 : 6);
  }, 40, 0.12);
  belt.position.set(0, 2.2, -6.2);
  belt.rotation.x = 0.32;
  root.add(belt);
  return { root, trommel, belt, water };
}

/* ------------------------------ portal da mina ------------------------------ */
/** batentes de tora na encosta, túnel em perspectiva, trilhos, e a esteira que leva o minério à baia (6,1; 5,6) */
export function buildPortal(): THREE.Group {
  return part((b) => {
    b.mud = { y0: 0, y1: 1.6, k: 0.55 };
    const TIM = 0x7b5535;
    // galeria: quadros cada vez menores e mais escuros
    b.use([1, 0, 0, 0], 0x070504).box(3.5, 3.7, 0.06, 0, 1.75, 0.0, 0);
    for (let i = 4; i >= 1; i--) {
      const k = 1 - i * 0.135;
      const z = 0.3 - i * 0.06;
      const c = tone(TIM, 0.78 - i * 0.15);
      const y = i * 0.1;
      b.use([0.9, 0, 0.1, 0], c);
      for (const s of [1, -1]) b.box(0.3 * k, 3.2 * k, 0.05, s * 1.55 * k, y + 1.6 * k, z, 0);
      b.box(3.4 * k, 0.32 * k, 0.05, 0, y + 3.3 * k, z, 0);
      // tábuas da parede entre um quadro e outro
      b.use([0.95, 0, 0.1, 0], tone(0x5c4028, 0.7 - i * 0.13)).box(0.24 * k, 3.1 * k, 0.03, 1.36 * k, y + 1.55 * k, z - 0.02, 0).box(0.24 * k, 3.1 * k, 0.03, -1.36 * k, y + 1.55 * k, z - 0.02, 0);
    }
    if (!b.far) for (const [x, y, k] of [[0.95, 2.45, 0.05], [-0.62, 2.0, 0.035], [0.4, 1.72, 0.022]] as const) b.light(0xffc466, 1).ball(k, x, y, 0.26 - k * 0.6, b.lo ? 5 : 10);
    // quadro principal: toras com encaixe, sapatas e mãos-francesas
    for (const s of [1, -1]) {
      b.use([0.88, 0, 0.3, 0.1], TIM).cyl(0.23, 3.7, 'y', s * 1.82, 1.8, 0.24, seg(b, 18), b.lo ? 0 : 0.02);
      b.use([0.88, 0, 0.3, 0.1], tone(TIM, 0.86)).cyl(0.2, 3.3, 'y', s * 2.2, 1.6, -0.12, seg(b, 16), 0);
      b.use([0.95, 0, 0.1, 0.3], 0x958b7d).box(0.72, 0.3, 0.7, s * 1.9, 0.08, 0.24, b.lo ? 0 : 0.05);
      b.at(s * 1.42, 3.05, 0.3, () => b.use([0.88, 0, 0.25, 0.05], TIM).box(0.16, 1.0, 0.18, 0, 0, 0, b.lo ? 0 : 0.02), 0, 0, -s * 0.75);
      if (!b.far) for (const y of [0.9, 2.6]) b.use(S.iron, 0x3a3d40).cyl(0.245, 0.09, 'y', s * 1.82, y, 0.24, seg(b, 18), 0);
      // muro de pedra seca dos lados
      const n = b.far ? 3 : b.lo ? 10 : 24;
      for (let i = 0; i < n; i++) {
        const q = i + (s > 0 ? 40 : 0);
        const row = Math.floor((i / n) * 6);
        b.use([0.96, 0, 0.05, 0.2], tone(0x8f8272, 0.75 + 0.45 * rnd(q)));
        b.at(s * (2.6 + 0.75 * rnd(q + 3) + (5 - row) * 0.05), 0.22 + row * 0.44, -0.25 + 0.2 * rnd(q + 6), () => b.box(0.62 + 0.2 * rnd(q + 1), 0.46, 0.6, 0, 0, 0, b.lo ? 0 : 0.11), 0, rnd(q + 8) * 0.6 - 0.3, rnd(q + 4) * 0.24 - 0.12);
      }
    }
    b.use([0.88, 0, 0.3, 0.08], TIM).cyl(0.25, 5.0, 'x', 0, 3.72, 0.24, seg(b, 18), b.lo ? 0 : 0.02);
    b.use([0.88, 0, 0.3, 0.08], tone(TIM, 0.86)).cyl(0.2, 4.7, 'x', 0, 4.12, -0.14, seg(b, 16), 0);
    // telhadinho de zinco na boca
    b.at(0, 4.45, -0.55, () => {
      b.use([0.5, 0.45, 0.4, 0.1], 0x93826f);
      const n = b.far ? 1 : b.lo ? 12 : 24;
      b.surf((u, v) => {
        const q = Math.round(u * n * 2);
        return [(u - 0.5) * 5.1, (q % 2) * 0.05 - v * 0.42, v * 1.75];
      }, n * 2, 1, { two: 0.01, crease: 25, flip: true });
    });
    for (const s of [1, -1]) b.use([0.88, 0, 0.25, 0.05], TIM).bar([s * 2.2, 3.4, 0.1], [s * 2.2, 4.02, 1.05], 0.06, seg(b, 8));
    // placa pendurada por correntes e lampião
    b.use(S.wood, 0x6b4a30).box(2.3, 0.62, 0.07, 0, 3.2, 0.56, b.lo ? 0 : 0.015);
    b.decal('logoWideW', 2.15, 0.36, 0, 3.2, 0.597);
    if (!b.far) {
      b.use(S.iron, 0x3a3d40);
      for (const s of [1, -1]) b.bar([s * 0.95, 3.5, 0.56], [s * 0.95, 3.95, 0.5], 0.012, 4);
      b.decal('warn', 0.5, 0.5, -1.82, 1.75, 0.485);
      b.use(S.iron, 0x3a3d40).tube([[1.82, 2.5, 0.4], [1.82, 2.66, 0.56], [1.82, 2.5, 0.64]], 0.015, seg(b, 7), b.lo ? 1 : 3).cyl(0.09, 0.04, 'y', 1.82, 2.46, 0.64, seg(b, 14), 0).cyl(0.08, 0.05, 'y', 1.82, 2.2, 0.64, seg(b, 14), 0);
      b.light(0xffc466, 1).cyl(0.06, 0.2, 'y', 1.82, 2.33, 0.64, seg(b, 12), 0.02);
    }
    // trilhos com dormentes e um vagonete de minério encostado ao lado
    for (let i = 0; i < 6; i++) b.use([0.88, 0, 0.3, 0.45], tone(TIM, 0.75 + 0.3 * rnd(i))).box(1.35, 0.11, 0.2, 0.02 * i, 0.05, 0.3 + i * 0.62, b.lo ? 0 : 0.015, 0, 0.05 * (rnd(i + 2) - 0.5));
    for (const s of [1, -1]) iBeam(b, s * 0.42, 0.16, 1.8, 0.11, 0.06, 3.6, 0x77706a, 'z');
    b.at(-2.75, 0.02, 1.7, () => {
      b.use(S.iron, 0x3a3d40);
      for (const s of [1, -1]) for (const z of [0.36, -0.36]) b.cyl(0.17, 0.06, 'x', s * 0.42, 0.17, z, seg(b, 20), b.lo ? 0 : 0.012);
      b.box(0.7, 0.1, 1.1, 0, 0.26, 0, 0);
      b.use([0.5, 0.45, 0.45, 0.2], 0x8a4a2e);
      for (let q = 0; q < 4; q++)
        turn(b, 0, 0.32, 0, (q * Math.PI) / 2, () => {
          const [w0, w1, d0, d1] = q % 2 ? [0.45, 0.66, 0.3, 0.45] : [0.3, 0.45, 0.45, 0.66];
          b.surf((u, v) => [(u - 0.5) * 2 * (w0 + (w1 - w0) * v), v * 0.6, d0 + (d1 - d0) * v], 1, 1, { two: 0.025 });
        });
      for (let i = 0; i < (b.far ? 3 : b.lo ? 12 : 30); i++) b.use([0.9, 0.1, 0, 0], tone(i % 7 === 0 ? 0xd9a62e : 0x7a6a5c, 0.8 + 0.4 * rnd(i))).ball(0.1 + 0.05 * rnd(i + 3), (rnd(i + 1) - 0.5) * 0.65, 0.86 + 0.13 * rnd(i + 7), (rnd(i + 2) - 0.5) * 1.0, b.lo ? 4 : 6);
    }, 0, 0.35, 0);
    // esteira: da boca (1,5; 0,55; 0,7) à cabeça sobre a baia (6,1; 3,25; 5,6)
    const A: P3 = [1.5, 0.55, 0.7];
    const B: P3 = [6.1, 3.25, 5.6];
    const dx = B[0] - A[0];
    const dy = B[1] - A[1];
    const dz = B[2] - A[2];
    const hl = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz);
    b.at((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2, () => b.at(0, 0, 0, () => conveyor(b, Math.hypot(hl, dy), 0.9), -Math.atan2(dy, hl)), 0, yaw, 0);
    for (const f of [0.24, 0.48, 0.7]) {
      const [x, y, z] = [A[0] + dx * f, A[1] + dy * f - 0.42, A[2] + dz * f];
      turn(b, x, 0, z, yaw, () => {
        b.use([0.5, 0.3, 0.22, 0.25], GRY);
        for (const s of [1, -1]) b.bar([s * 0.5, y, 0], [s * 0.78, 0, 0], 0.05, seg(b, 9)).box(0.3, 0.04, 0.3, s * 0.78, 0.03, 0, 0);
        if (!b.far) b.bar([-0.7, y * 0.3, 0], [0.55, y * 0.85, 0], 0.025, seg(b, 6)).bar([0.7, y * 0.3, 0], [-0.55, y * 0.85, 0], 0.025, seg(b, 6));
      });
    }
    // bica de descarga
    b.use([0.45, 0.35, 0.35, 0.15], YEL);
    for (let q = 0; q < 4; q++) turn(b, 6.1, 0, 5.6, (q * Math.PI) / 2, () => b.surf((u, v) => [(u - 0.5) * 2 * (0.42 + 0.36 * v), 3.0 + v * 0.95, 0.42 + 0.36 * v], 1, 1, { two: 0.03 }));
    flood(b, 2.0, 4.25, 0.35, 0.2);
    flood(b, -2.0, 4.25, 0.35, -0.2);
  }, 40, 0.14);
}

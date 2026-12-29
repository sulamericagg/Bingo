/* ============================================================
 *  DESASTRES 3 — a CIDADE: praça com chafariz cercada por quatro ruas e oito quarteirões. Dois arranha-céus
 *  de verdade (escada por dentro, passarela no alto), sobrado com café e terraço, edifício-garagem com rampas;
 *  o resto do quarteirão é de fachadas que lascam. Além do cruzamento seguinte a cidade continua até a névoa.
 *  Nada aqui depende do sorteio para ficar de pé: quem segura o quê está em `kit.block(nome, apoios)`.
 * ============================================================ */
import * as THREE from 'three';
import { carCrushed, carM, KS, model, S, type Kit, type LBox, type Model } from '../../../3d/break';
import { column, columnRem, FH, ironRail, faixa, parapet, ridgeCap, roofHalf, slab, ST, underStair, underStairBoxes, uStair, wall, wallBoxes, wallHoles, type WallO, wallRem, WT, type Hole } from '../../../3d/break/pieces';
import { abajur, bench, chair, cone, elevador, hydrant, lampCeil, plant, picture, portaria, rug, shelf, sofa, streetLamp, table, trash } from '../../../3d/break/props';
import { AH, caldoM, cornijaM, enrolarM, type Estilo, ESTILOS, fundosM, GH, lojaM, mioloM, portariaM, quinaM, type Ramo, toldoM, topoM, vaoM, type Vao } from '../../../3d/city/facade';
import { longe } from '../../../3d/city/far';
import { CALC, chao, type Quadra } from '../../../3d/city/ground';
import { bancaM, barreiraM, canteiroM, cavaleteM, chafarizM, semaforoM } from '../../../3d/city/street';
import { iBeam } from '../../../3d/model/build';
import { rnd, tone } from '../../../3d/model/build';
import { Mb } from '../../../3d/model/mb';
import type { Tier } from '../../../core/quality';
import { Nav } from './nav';

/** meia-praça, meia-rua, eixo das ruas, linha das fachadas, fundo do quarteirão */
const P = 8.5;
const HW = 3.2;
const EX = P + HW;
const F = 17;
const FIM = 29.8;
const Y = CALC;
export interface CidadeHouse {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  inner: { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number };
}
export interface Cidade {
  /** abrigos, na mesma ordem de kit.shelters */
  houses: CidadeHouse[];
  high: { x: number; y: number; z: number }[];
  open: { x: number; z: number }[];
  /** árvores: x, y do pé, z, escala */
  trees: [number, number, number, number][];
  /** canteiros com grama: centro e meia-largura */
  beds: [number, number, number][];
  nav: Nav;
  climbs: { name: string; path: { x: number; y: number; z: number }[] }[];
  /** paredes invisíveis que fecham o mapa */
  muros: { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number }[];
}
type Lado = 'n' | 's' | 'l' | 'o';
const RY: Record<Lado, number> = { n: 0, s: Math.PI, l: Math.PI / 2, o: -Math.PI / 2 };

/** fachada do quarteirão: miolo maciço e pele em vãos */
function predio(kit: Kit, bl: number, x0: number, z0: number, x1: number, z1: number, andares: number, e: Estilo, ruas: Lado[], lojas: Ramo[], seed: number): void {
  const w = x1 - x0;
  const d = z1 - z0;
  const h = GH + andares * AH;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  kit.put(bl, mioloM(+(w - 0.58).toFixed(2), +h.toFixed(2), +(d - 0.58).toFixed(2), e), cx, Y, cz, { kind: 'slab', hp: 60, boxes: [[-w / 2, 0, -d / 2, w / 2, h + 0.05, d / 2]] });
  for (const L of ['n', 's', 'l', 'o'] as Lado[]) {
    const lw = L === 'n' || L === 's' ? w : d;
    const px = L === 'l' ? x1 : L === 'o' ? x0 : cx;
    const pz = L === 'n' ? z1 : L === 's' ? z0 : cz;
    const [ux, uz] = [Math.cos(RY[L]), -Math.sin(RY[L])];
    if (!ruas.includes(L)) {
      kit.put(bl, fundosM(+lw.toFixed(2), +(h + 0.95).toFixed(2), e), px, Y, pz, { ry: RY[L] });
      continue;
    }
    const n = Math.max(1, Math.round(lw / 3.1));
    const bw = +(lw / n).toFixed(3);
    const tipos: Vao[] = e.mat === 'concreto' ? ['faixa', 'faixa', 'faixa'] : e.venez ? ['dupla', 'sacada', 'floreira'] : e.id % 2 ? ['sacada', 'larga', 'arCond'] : ['larga', 'dupla', 'sacada'];
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) * bw - lw / 2;
      const X = px + ux * u;
      const Z = pz + uz * u;
      const q = (seed * 7 + i * 3 + (L === 'l' ? 1 : L === 'o' ? 2 : 0)) % 11;
      const o = { ry: RY[L], kind: 'wall' as const, boxes: 'none' as const };
      const meio = n > 2 ? i === Math.floor(n / 2) : i === n - 1 && n > 1;
      if (meio && ruas[0] === L) kit.put(bl, portariaM(bw, e), X, Y, Z, o);
      else if (!lojas.length || q === 5) kit.put(bl, enrolarM(bw, e), X, Y, Z, o);
      else {
        const r = lojas[(i + (meio ? 1 : 0) + (L === ruas[0] ? 0 : 1)) % lojas.length];
        kit.put(bl, lojaM(bw, r, e, i % 2 === 0), X, Y, Z, o);
        if (r !== 'banco' && r !== 'moda') kit.put(bl, toldoM(+(bw - 0.4).toFixed(2), r), X, Y + 2.88, Z, { ry: RY[L], deb: 'none' });
      }
      const tp = tipos[(i === 0 || i === n - 1 ? 0 : 1 + (i % 2)) % 3];
      for (let f = 0; f < andares; f++) kit.put(bl, vaoM(bw, tp === 'arCond' && (f + i) % 3 ? 'larga' : tp, e, (f * 2 + i + seed) % 4), X, Y + GH + f * AH, Z, o);
      kit.put(bl, cornijaM(bw, e), X, Y + h, Z, { ry: RY[L], kind: 'rail', deb: 'concrete', boxes: 'none' });
    }
    if (lw > 6) kit.put(bl, caldoM(+(h - 0.4).toFixed(2)), px + ux * (lw / 2 - 0.35), Y, pz + uz * (lw / 2 - 0.35), { ry: RY[L] });
  }
  // quinas onde duas ruas se encontram
  for (const [a, b, x, z] of [['n', 'l', x1, z1], ['n', 'o', x0, z1], ['s', 'l', x1, z0], ['s', 'o', x0, z0]] as const) if (ruas.includes(a) && ruas.includes(b)) kit.put(bl, quinaM(+(h + 0.9).toFixed(2), e), x - Math.sign(x - cx) * 0.13, Y, z - Math.sign(z - cz) * 0.13);
  kit.put(bl, topoM(0), cx + w * 0.14, Y + h, cz - d * 0.12, { ry: seed, kind: 'deco', deb: 'brick' });
  if (w * d > 40) kit.put(bl, topoM(1), cx - w * 0.24, Y + h, cz + d * 0.22, { ry: seed * 2, kind: 'deco', deb: 'metal' });
}

/* ------------------------------ arranha-céu ------------------------------ */
const pele = (w: number, tom: number): Model =>
  model(`pele${w}|${tom}`, (b) => {
    const h = FH - ST;
    const M = [0.4, 0.55, 0.08, 0.03] as const;
    b.use([0.25, 0.35, 0.05, 0], tom ? 0x2c4a58 : 0x46525a).box(w - 0.02, 0.5, 0.06, 0, 0.25, -0.05, 0);
    // por dentro o peitoril é pintado (o azul-escuro parecia um vão no piso)
    b.use([0.92, 0, 0.02, 0.02], 0xe0d8c8).box(w - 0.06, 0.47, 0.03, 0, 0.235, -0.1, 0);
    b.use(M, 0xb4babd);
    const n = Math.max(1, Math.round(w / 1.27));
    for (let i = 0; i <= n; i++) b.box(0.06, h, 0.16, -w / 2 + 0.042 + ((w - 0.084) * i) / n, h / 2, 0.0, b.lo ? 0 : 0.008);
    for (const y of [0.03, 0.5, h - 0.03]) b.box(w - 0.024, 0.06, 0.12, 0, y, -0.01, b.lo ? 0 : 0.008);
    // de longe o vidro é uma chapa que espelha o céu (sem transparência)
    if (b.far) b.use([0.1, 0.35, 0, 0], tom ? 0x5d8798 : 0x71868c).box(w - 0.08, h - 0.58, 0.03, 0, 0.5 + (h - 0.56) / 2, -0.03, 0);
    b.glass(tom ? 0x7fb2c4 : 0x9fb4b6, 0.3).box(w - 0.08, h - 0.58, 0.014, 0, 0.5 + (h - 0.56) / 2, -0.03, 0);
  });
const cinta = (w: number, tom: number): Model =>
  model(`cinta${w}|${tom}`, (b) => {
    b.use([0.35, 0.4, 0.08, 0.05], tom ? 0x24404d : 0x3b464e).box(w, ST + 0.06, 0.14, 0, -ST / 2, 0.02, b.lo ? 0 : 0.012);
    b.use([0.35, 0.6, 0.05, 0], 0xb9c0c3).box(w, 0.035, 0.17, 0, 0.012, 0.03, 0);
  });
const nucleo = (w: number, jan: boolean): Model =>
  model(`nucleo${w}|${jan}`, (b) => {
    const h = FH - ST;
    b.use(KS.concrete, 0xaaa69b).face([[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]], 0.18, 0, 0, -0.09, 0, jan ? [[[-0.5, 1.1], [0.5, 1.1], [0.5, 2.2], [-0.5, 2.2]]] : []);
    // por dentro: parede pintada com rodapé (o concreto fica só por fora)
    b.use([0.9, 0, 0.02, 0.02], 0xe6ddcb).face([[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]], 0.02, 0, 0, -0.19, 0, jan ? [[[-0.5, 1.1], [0.5, 1.1], [0.5, 2.2], [-0.5, 2.2]]] : []);
    if (!b.far) b.use([0.6, 0, 0.1, 0.03], 0x8a6a4c).box(w, 0.1, 0.02, 0, 0.05, -0.21, 0);
    if (jan && !b.far) for (const y of [1.08, 2.22]) b.use([0.6, 0, 0.1, 0], 0xf2ede2).box(1.16, 0.06, 0.05, 0, y, -0.21, 0);
    if (jan) b.use([0.4, 0.5, 0.1, 0], 0x8a9195).box(1.0, 0.05, 0.06, 0, 1.64, -0.08, 0).glass(0x9fb4b6, 0.3).box(0.98, 1.08, 0.012, 0, 1.65, -0.09, 0);
  });
/** forro de gesso com luminárias embutidas */
const forro = (w: number, d: number): Model =>
  model(`forro${w}|${d}`, (b) => {
    b.use([0.92, 0, 0.02, 0.01], 0xe9e5da).box(w, 0.03, d, 0, 0, 0, 0);
    if (b.far) return;
    for (const s of [-1, 1]) {
      b.use([0.5, 0.2, 0.05, 0], 0xf4f2ec).box(1.3, 0.02, 0.36, s * w * 0.24, -0.022, 0, 0);
      b.light(0xfff2d8, 0.9).box(1.2, 0.012, 0.28, s * w * 0.24, -0.032, 0, 0);
    }
  });
/** piso de portaria: placas grandes de pedra clara, junta fina e soleira escura em volta */
const pisoPedra = (w: number, d: number): Model =>
  model(`pisop${w}|${d}`, (b) => {
    b.use([0.35, 0, 0.05, 0.02], 0x76716a).box(w, 0.008, d, 0, 0.004, 0, 0);
    if (b.lo) return void b.use([0.3, 0, 0.05, 0.02], 0xb9b1a3).box(w - 0.24, 0.012, d - 0.24, 0, 0.006, 0, 0);
    const [nx, nz] = [Math.max(1, Math.round((w - 0.24) / 1.2)), Math.max(1, Math.round((d - 0.24) / 1.2))];
    const [sx, sz] = [(w - 0.24) / nx, (d - 0.24) / nz];
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) b.use([0.26, 0, 0.06, 0.02], tone(0xb9b1a3, 0.95 + 0.1 * rnd(i * 7 + j * 3 + w))).box(sx - 0.006, 0.012, sz - 0.006, -w / 2 + 0.12 + (i + 0.5) * sx, 0.006, -d / 2 + 0.12 + (j + 0.5) * sz, 0);
  });
/** meia laje de garagem: cimento, duas vagas pintadas com batente e manchas de óleo (q = lado) */
const VAGAS = [2.42, 5.07, 7.72, 10.37];
const vagasM = (w: number, d: number, q: 1 | -1, tr: boolean): Model =>
  model(`vagas${w}|${d}|${q}|${tr}`, (b) => {
    b.use(KS.cement, 0xb0a28c).box(w, 0.008, d, 0, 0.004, 0, 0);
    if (!tr) return;
    const zt = -d / 2;
    b.use(KS.road, 0xd9d4c6);
    for (const x of [1.1, 3.75, 6.35]) b.box(0.09, 0.011, 4.3, q * (-w / 2 + x), 0.0055, zt + 2.4, 0);
    for (const x of [2.42, 5.07]) {
      const xx = q * (-w / 2 + x);
      b.use(KS.concrete, 0xb0aa9d).box(1.5, 0.1, 0.14, xx, 0.05, zt + 0.55, b.lo ? 0 : 0.02);
      if (b.far) continue;
      for (let i = 0; i < 3; i++) {
        const [a, c, r] = [rnd(x + i * 3.1), rnd(x * 2 + i), 0.07 + 0.2 * rnd(x * 5 + i * 1.7)];
        b.use([0.62, 0, 0, 0], tone(0x3a362f, 0.85 + 0.3 * a)).cyl(r, 0.002, 'y', xx + (a - 0.5) * 0.9, 0.0105, zt + 1.4 + c * 2.2, b.lo ? 8 : 16, 0);
      }
    }
  });
const deckPonte = (L: number, w: number): Model =>
  model(`dponte${L}|${w}`, (b) => {
    b.use(KS.concrete, 0xb0aca1).box(L, 0.16, w, 0, -0.1, 0, 0);
    b.use([0.55, 0, 0.1, 0.06], 0x4c5458).box(L, 0.02, w - 0.2, 0, -0.01, 0, 0);
    for (const s of [-1, 1]) iBeam(b, 0, -0.38, s * (w / 2 - 0.1), 0.42, 0.18, L, 0x6e4840, 'x');
    if (!b.far) for (let i = 0; i <= 2; i++) iBeam(b, (i - 1) * (L / 2 - 0.08), -0.32, 0, 0.22, 0.12, w - 0.2, 0x63423b, 'z');
  });
const gaiola = (L: number, w: number): Model =>
  model(`gaiola${L}|${w}`, (b) => {
    const h = 2.55;
    const A = [0.5, 0.25, 0.2, 0.06] as const;
    for (const s of [-1, 1]) {
      const z = s * (w / 2 - 0.05);
      b.use(A, 0x7b453b).bar([-L / 2, h, z], [L / 2, h, z], 0.05, 6);
      for (const q of [-1, 1]) b.bar([(q * L) / 2 - q * 0.05, 0, z], [(q * L) / 2 - q * 0.05, h, z], 0.05, 6);
      b.bar([-L / 2, 0.05, z], [0, h, z], 0.032, 5).bar([L / 2, 0.05, z], [0, h, z], 0.032, 5);
      b.use([0.4, 0.55, 0.08, 0], 0xb4babd).box(L, 0.05, 0.06, 0, 1.05, z, 0);
      b.glass(0xa9ccd4, 0.2).box(L - 0.12, 0.98, 0.012, 0, 0.54, z, 0);
    }
    b.use(A, 0x7b453b);
    for (const q of [-1, 0, 1]) b.bar([(q * L) / 2 - q * 0.05, h, -w / 2], [(q * L) / 2 - q * 0.05, h, w / 2], 0.04, 6);
    b.use([0.4, 0.5, 0.15, 0.1], 0x8f999d).box(L, 0.05, w + 0.3, 0, h + 0.07, 0, 0);
    b.light(0xfff0d0, 0.8).box(L * 0.5, 0.03, 0.12, 0, h - 0.0, 0, 0);
  });

interface Torre {
  /** pilares de cada andar */
  cols: number[][];
  bl: number[];
  slabs: number[];
}
interface TorreO {
  /** canto da fachada do lado da rua: x onde u = T e sentido de u */
  xRua: number;
  sx: 1 | -1;
  /** z da frente e sentido para dentro */
  zF: number;
  sz: 1 | -1;
  T: number;
  D: number;
  N: number;
  nome: string;
  tom: number;
  /** andar com porta para a passarela (lado da rua) */
  ponte?: number;
  /** primeiro andar acima do vizinho, do lado do núcleo e no fundo: abaixo disso a parede é cega */
  livre?: [number, number];
  /** só a estrutura, com guarda-corpo (mirante) */
  aberta?: boolean;
  piso?: boolean;
}
export function torre(kit: Kit, c: Cidade, o: TorreO): Torre {
  const { T, D, N, sx, sz, tom } = o;
  const X = (u: number) => o.xRua - sx * (T - u);
  const Z = (v: number) => o.zF + sz * v;
  const ry = { rua: sx > 0 ? Math.PI / 2 : -Math.PI / 2, nuc: sx > 0 ? -Math.PI / 2 : Math.PI / 2, frente: sz > 0 ? Math.PI : 0, fundo: sz > 0 ? 0 : Math.PI };
  const out: Torre = { cols: [], bl: [], slabs: [] };
  const sh = kit.shelter();
  const VS = 4; // começo da escada
  const SW = 2.4;
  const U0 = 0.62;
  const esc = X(U0 + SW / 2);
  const sd = D - VS - 0.25;
  const run = sd - 1.15;
  // faixa do lance que sobe do piso e do que chega no piso de cima (trocam quando a torre é espelhada)
  const [uSobe, uChega] = sx * sz > 0 ? [U0 + 0.62, U0 + SW - 0.62] : [U0 + SW - 0.62, U0 + 0.62];
  let antes = -1;
  const hS = FH - ST;
  const nf = Math.round(T / 2.53);
  const wf = +(T / nf).toFixed(3);
  const uc = o.aberta ? T / 2 : Math.floor(nf / 2) * wf - 0.12;
  const porta = o.aberta ? T / 4 : (Math.floor(nf / 2) + 0.5) * wf;
  const nl = Math.round(D / 2.53);
  const wl = +(D / nl).toFixed(3);
  for (let L = 0; L <= N; L++) {
    const y = Y + L * FH;
    const b = kit.block(`${o.nome} ${L}`, L ? out.cols[L - 1] : [], 1);
    out.bl.push(b);
    let piso = -1;
    if (!L && o.piso) kit.put(b, slab(T, D, 'raw', false), X(T / 2), y, Z(D / 2), { kind: 'slab', hp: 20 });
    if (L) {
      const top = L === N ? 'raw' : L % 3 === 1 ? 'tile' : 'wood';
      piso = kit.put(b, slab(T, VS, top), X(T / 2), y, Z(VS / 2), { kind: 'slab', shelter: L === 1 && N < 4 ? sh : undefined });
      const uw = T - U0 - SW - 0.02;
      kit.put(b, slab(+uw.toFixed(2), +(D - VS).toFixed(2), top), X(U0 + SW + 0.02 + uw / 2), y, Z(VS + (D - VS) / 2), { kind: 'slab', shelter: L === 1 && N < 4 ? sh : undefined });
      kit.put(b, slab(+(U0 - 0.02).toFixed(2), +(D - VS).toFixed(2), 'raw', false), X((U0 - 0.02) / 2), y, Z(VS + (D - VS) / 2), { kind: 'slab' });
      out.slabs.push(piso);
      for (let i = 0; i < nf; i++) kit.put(b, cinta(wf, tom), X((i + 0.5) * wf), y, Z(0), { ry: ry.frente });
      for (let i = 0; i < nl; i++) kit.put(b, cinta(wl, tom), X(T), y, Z((i + 0.5) * wl), { ry: ry.rua });
      if (!o.aberta) {
        kit.put(b, faixa(T, 0xa09b90), X(T / 2), y, Z(D), { ry: ry.fundo });
        kit.put(b, faixa(D, 0xa09b90), X(0), y, Z(D / 2), { ry: ry.nuc });
      }
    }
    // ligação do robô: piso → escada → piso de cima
    const no = c.nav.add(X(4.6), y, Z(2.2), piso);
    const pe = c.nav.add(X(uSobe), y, Z(VS - 0.75), piso);
    const alto = c.nav.add(X(uChega), y, Z(VS - 0.75), piso);
    c.nav.link(pe, no, alto);
    if (antes >= 0) {
      const y0 = y - FH;
      const m0 = c.nav.add(X(uSobe), y0 + FH / 2, Z(VS + run + 0.55), piso);
      const m1 = c.nav.add(X(uChega), y0 + FH / 2, Z(VS + run + 0.55), piso);
      c.nav.link(antes, m0, m1, alto);
    }
    antes = pe;
    if (L === N) {
      // cobertura: platibanda, guarda-corpo da escada, casa de máquinas
      const pp = (md: Model, u: number, v: number, r: number, bx: LBox[]) => kit.put(b, md, X(u), y, Z(v), { ry: r, kind: 'rail', deb: 'concrete', boxes: bx });
      const cor = tom ? 0x7f949c : 0x9aa3a6;
      pp(parapet(T, cor), T / 2, 0.1, 0, [[-T / 2, 0, -0.1, T / 2, 0.98, 0.1]]);
      pp(parapet(T, cor), T / 2, D - 0.1, 0, [[-T / 2, 0, -0.1, T / 2, 0.98, 0.1]]);
      pp(parapet(D, cor), T - 0.1, D / 2, Math.PI / 2, [[-D / 2, 0, -0.1, D / 2, 0.98, 0.1]]);
      pp(parapet(D, cor), 0.1, D / 2, Math.PI / 2, [[-D / 2, 0, -0.1, D / 2, 0.98, 0.1]]);
      kit.put(b, ironRail(+(D - VS).toFixed(2)), X(U0 + SW + 0.05), y, Z(VS + (D - VS) / 2), { ry: Math.PI / 2, kind: 'rail', boxes: [[-(D - VS) / 2, 0, -0.04, (D - VS) / 2, 1, 0.04]] });
      kit.put(b, ironRail(1.15), X(uSobe), y, Z(VS), { kind: 'rail', boxes: [[-0.58, 0, -0.04, 0.58, 1, 0.04]] });
      if (N > 3) kit.put(b, topoM(1), X(T - 1.7), y, Z(D - 1.7), { kind: 'prop', deb: 'metal', ry: 0.4 });
      c.high.push({ x: X(T * 0.55), y, z: Z(2) });
      break;
    }
    // pilares (o do meio fica no batente da porta, não na frente dela)
    const cs: number[] = [];
    for (const [u, v] of [[0.32, 0.36], [uc, 0.36], [T - 0.36, 0.36], [0.32, D - 0.3], [U0 + SW + 0.32, D - 0.34], [T - 0.36, D - 0.34]]) cs.push(kit.put(b, column(hS, L < 2 ? 0.46 : 0.42), X(u), y, Z(v), { kind: 'col', rem: columnRem(hS, L < 2 ? 0.46 : 0.42), hp: L < 2 ? 1.25 : 1, shelter: L === 0 ? sh : undefined }));
    out.cols.push(cs);
    // escada: dois lances e patamar
    const hx = SW / 2;
    const [zb, zt] = [Z(VS), Z(VS + run)];
    const r2 = (u0: number, u1: number, hb: number, ht: number) => {
      const [xa, xb] = [X(U0 + u0), X(U0 + u1)].sort((p, q) => p - q);
      return { x0: xa, x1: xb, z0: Math.min(zb, zt), z1: Math.max(zb, zt), h0: zb < zt ? hb : ht, h1: zb < zt ? ht : hb, axis: 'z' as const };
    };
    if (L === 0) kit.put(b, underStair(SW, +sd.toFixed(2)), esc, y, Z(VS + sd / 2), { ry: sz > 0 ? 0 : Math.PI, kind: 'prop', boxes: underStairBoxes(SW, sd) });
    kit.put(b, uStair(SW, +sd.toFixed(2)), esc, y, Z(VS + sd / 2), {
      ry: sz > 0 ? 0 : Math.PI,
      kind: 'stair',
      boxes: [[-hx, FH / 2 - 0.2, -sd / 2 + run, hx, FH / 2, sd / 2]],
      oneWay: true,
      ramp: [r2(sx * sz > 0 ? 0 : hx, sx * sz > 0 ? hx : SW, y, y + FH / 2), r2(sx * sz > 0 ? hx : 0, sx * sz > 0 ? SW : hx, y + FH, y + FH / 2)],
    });
    if (o.aberta) {
      const g = (w2: number, u: number, v: number, lado: boolean, dy = 0) => kit.put(b, ironRail(+w2.toFixed(2)), X(u), y + dy, Z(v), { ry: lado ? Math.PI / 2 : 0, kind: 'rail', boxes: [[-w2 / 2, 0, -0.04, w2 / 2, 1, 0.04]] });
      if (L) {
        for (const s of [0, 1]) g(T / 2 - 0.3, T / 4 + (s * T) / 2, 0.12, false), g(D / 2 - 0.3, T - 0.12, D / 4 + (s * D) / 2, true);
        g(T - U0 - SW - 0.6, (T + U0 + SW) / 2, D - 0.12, false);
        g(VS - 0.5, 0.12, VS / 2, true);
        g(D - VS - 0.3, U0 + SW + 0.05, VS + (D - VS) / 2, true);
      }
      g(D - VS - 0.4, 0.3, VS + (D - VS) / 2, true);
      g(SW, U0 + SW / 2, D - 0.1, false, FH / 2); // no patamar
      if (L === 0) kit.put(b, bench(), X(T - 1.4), y, Z(D - 0.8), { ry: ry.frente, kind: 'prop', boxes: [[-0.85, 0, -0.3, 0.85, 0.48, 0.25]] });
      continue;
    }
    // pele de vidro na frente e na rua; concreto nas costas
    const auto: LBox[] = [[-wf / 2, 0, -0.1, wf / 2, hS, 0.08]];
    for (let i = 0; i < nf; i++) {
      if (L === 0 && i === Math.floor(nf / 2)) continue;
      kit.put(b, pele(wf, tom), X((i + 0.5) * wf), y, Z(0), { ry: ry.frente, kind: 'glass', hp: 2.2, boxes: auto });
    }
    for (let i = 0; i < nl; i++) {
      if (L === o.ponte && i === 1) continue;
      kit.put(b, pele(wl, tom), X(T), y, Z((i + 0.5) * wl), { ry: ry.rua, kind: 'glass', hp: 2.2, boxes: [[-wl / 2, 0, -0.1, wl / 2, hS, 0.08]] });
    }
    for (let i = 0; i < nl; i++) kit.put(b, nucleo(wl, i === 1 && L >= (o.livre?.[0] ?? 1)), X(0), y, Z((i + 0.5) * wl), { ry: ry.nuc, kind: 'wall', deb: 'concrete', boxes: [[-wl / 2, 0, -0.18, wl / 2, hS, 0]], shelter: L === 0 ? sh : undefined });
    for (let i = 0; i < nf; i++) kit.put(b, nucleo(wf, i > 0 && L >= (o.livre?.[1] ?? 1)), X((i + 0.5) * wf), y, Z(D), { ry: ry.fundo, kind: 'wall', deb: 'concrete', boxes: [[-wf / 2, 0, -0.18, wf / 2, hS, 0]], shelter: L === 0 ? sh : undefined });
    kit.put(b, forro(+(T - 0.5).toFixed(2), VS - 0.7), X(T / 2), y + hS - 0.3, Z(VS / 2 + 0.05), { kind: 'deco', deb: 'concrete' });
    // móveis
    const mv = (md: Model, u: number, v: number, r = 0, kind: 'prop' | 'deco' = 'prop', dy = 0) => kit.put(b, md, X(u), y + dy, Z(v), { ry: r, kind });
    const quad = (i: number, u: number, v: number, r: number) => mv(picture(i), u, v, r, 'deco', 1.35);
    const um = (U0 + SW + T) / 2; // meio do fundo, ao lado da escada
    kit.put(b, forro(+(T - U0 - SW - 0.5).toFixed(2), +(D - VS - 0.8).toFixed(2)), X(um), y + hS - 0.3, Z(VS + (D - VS) / 2), { kind: 'deco', deb: 'concrete' });
    // elevador no fundo de todo andar, um em cima do outro
    mv(elevador(L), um - 0.75, D - 0.2, ry.frente, 'deco');
    if (L === 0) {
      kit.put(b, pisoPedra(+(T - 0.4).toFixed(2), +(VS - 0.2).toFixed(2)), X(T / 2), y, Z(VS / 2 + 0.05), { kind: 'deco', deb: 'concrete' });
      kit.put(b, pisoPedra(+(T - U0 - SW - 0.14).toFixed(2), +(D - VS - 0.17).toFixed(2)), X(um), y, Z(VS - 0.05 + (D - VS - 0.17) / 2), { kind: 'deco', deb: 'concrete' });
      mv(elevador(L + 1), um + 0.95, D - 0.2, ry.frente, 'deco');
      mv(rug(0x5b5f5c, 1.9, 1.2), porta, 1.05, 0, 'deco', 0.012);
      mv(portaria(), T - 1.55, 4.3, ry.frente);
      mv(chair(), T - 1.2, 5.1, ry.frente);
      mv(sofa(0x6f5a4b), T - 0.75, 1.75, ry.nuc);
      mv(plant(), T - 0.6, 3.25);
      mv(plant(), 0.8, 0.9);
      quad(tom, 0.21, 1.75, ry.rua);
      quad(tom + 1, 0.21, 2.75, ry.rua);
    } else if (L % 2) {
      mv(table(1.5, 0.75), T - 1.4, 1.2, 0);
      mv(chair(), T - 1.4, 2.0, ry.frente);
      mv(table(1.5, 0.75), T - 1.4, D - 2.9, 0);
      mv(chair(), T - 1.4, D - 2.1, ry.frente);
      mv(shelf(), T - 0.9, D - 0.36, ry.frente);
      mv(plant(), 0.8, 0.9);
      quad(L, 0.21, 2.2, ry.rua);
    } else {
      mv(rug([0x6f6a5c, 0x5c6a72, 0x77625a][(L / 2) % 3], 2, 1.5), T - 2.2, 1.5, 0, 'deco', 0.004);
      mv(sofa([0x54707a, 0x7c5f4a, 0x66705a][(L / 2) % 3]), T - 0.9, 1.5, ry.nuc);
      mv(abajur(), T - 0.7, 2.85);
      mv(plant(), T - 0.8, D - 0.9);
      mv(shelf(), T - 2.4, D - 0.36, ry.frente);
      quad(L, 0.21, 2.2, ry.rua);
    }
  }
  c.houses.push(caixa(X(0), Z(0), X(T), Z(D), Y + FH - ST));
  c.climbs.push({ name: `escada da ${o.nome}`, path: [] });
  c.climbs[c.climbs.length - 1].path.push({ x: X(porta), y: Y, z: Z(-1.5) }, { x: X(porta), y: Y, z: Z(1.4) });
  for (let L = 0; L < N; L++) {
    const y = Y + L * FH;
    const a = X(uSobe);
    const d = X(uChega);
    c.climbs[c.climbs.length - 1].path.push({ x: a, y, z: Z(VS - 0.75) }, { x: a, y: y + FH / 2, z: Z(VS + run + 0.55) }, { x: d, y: y + FH / 2, z: Z(VS + run + 0.55) }, { x: d, y: y + FH, z: Z(VS - 0.75) });
  }
  return out;
}
const caixa = (xa: number, za: number, xb: number, zb: number, h: number): CidadeHouse => {
  const [x0, x1] = [xa, xb].sort((p, q) => p - q);
  const [z0, z1] = [za, zb].sort((p, q) => p - q);
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, h, inner: { x0: x0 + 0.2, y0: 0, z0: z0 + 0.2, x1: x1 - 0.2, y1: h, z1: z1 - 0.2 } };
};

/* ------------------------------ sobrado do café ------------------------------ */
export interface SobradoO {
  cor: number;
  /** vitrine e toldo no térreo; sem isto é casa de morar */
  loja?: boolean;
  /** cobertura de telha sobre o terraço (cor) ou laje aberta */
  telha?: number;
  out?: WallO['out'];
  venez?: number;
  /** piso próprio (fora da calçada da cidade) */
  piso?: boolean;
}
const poste = (h: number): Model => model(`poste${h}`, (b) => b.use(S.wood, 0x7a5436).box(0.16, h, 0.16, 0, h / 2, 0, b.lo ? 0 : 0.012).box(0.24, 0.12, 0.24, 0, 0.06, 0, b.lo ? 0 : 0.01));
/** dois andares de alvenaria com terraço: frente (+z) em z1 */
export function sobrado(kit: Kit, c: Cidade, x0: number, z1: number, w: number, d: number, o: SobradoO): void {
  const sh = kit.shelter();
  const cx = x0 + w / 2;
  const hS = FH - ST;
  const cor = o.cor;
  const sd = 3.75;
  const run = sd - 1.15;
  const SW = 2.2;
  const zE = z1 - d + 0.2; // fundo da escada
  let cols: number[] = [];
  const W = (b: number, o: WallO, holes: Hole[], ww: number, x: number, y: number, z: number, r: number, L: number, seed: number) =>
    kit.put(b, wall(ww, holes, o), x, y, z, { ry: r, kind: 'wall', boxes: wallBoxes(ww, hS, holes, -WT, 0, true), hole: wallHoles(ww, holes, o), rem: wallRem(ww, cor, seed), remBox: [-ww / 2, 0, -WT, ww / 2, 0.45, 0], shelter: L === 0 ? sh : undefined });
  const O: WallO = { out: o.out ?? 'plaster', color: cor, inside: 0xeadfc8, band: o.out && o.out !== 'plaster' ? undefined : tone(cor, 0.72), frame: 0xf4efe4 };
  let antes = -1;
  for (let L = 0; L <= 2; L++) {
    const y = Y + L * FH;
    const b = kit.block('sobrado ' + L, cols, 1);
    let piso = -1;
    if (!L && o.piso) {
      kit.put(b, slab(w, d, 'wood', false), cx, y, z1 - d / 2, { kind: 'slab', hp: 20 });
      kit.put(b, slab(1.7, 0.9, 'raw', false), cx + w / 4, y - 0.02, z1 + 0.45, { kind: 'slab', hp: 20 });
    }
    if (L) {
      const top = L === 2 ? 'tile' : 'wood';
      piso = kit.put(b, slab(w, +(d - sd - 0.2).toFixed(2), top), cx, y, z1 - (d - sd - 0.2) / 2, { kind: 'slab', shelter: L === 1 ? sh : undefined });
      kit.put(b, slab(+(w - SW - 0.25).toFixed(2), sd + 0.2, top), x0 + SW + 0.25 + (w - SW - 0.25) / 2, y, z1 - d + (sd + 0.2) / 2, { kind: 'slab', shelter: L === 1 ? sh : undefined });
    }
    if (L) {
      const cf = tone(o.telha !== undefined || o.loja ? cor : 0xe8e0d0, o.loja ? 0.8 : 1.08);
      for (const s of [0, 1]) kit.put(b, faixa(+(w + 0.05).toFixed(2), cf), cx, y, s ? z1 - d : z1, { ry: s ? Math.PI : 0 });
      for (const s of [0, 1]) kit.put(b, faixa(+(d - 0.02).toFixed(2), cf), s ? x0 : x0 + w, y, z1 - d / 2, { ry: s ? -Math.PI / 2 : Math.PI / 2 });
    }
    // escada em U encostada no fundo, do lado oeste; entra pela frente
    const ex = x0 + 0.22 + SW / 2;
    const zf = zE + sd;
    const no = c.nav.add(cx + 1.2, y, z1 - 2.4, piso);
    const pe = c.nav.add(ex + SW / 4 + 0.02, y, zf + 0.75, piso);
    const alto = c.nav.add(ex - SW / 4 - 0.02, y, zf + 0.75, piso);
    c.nav.link(pe, no, alto);
    if (antes >= 0) {
      const m0 = c.nav.add(ex + SW / 4, y - FH / 2, zE + 0.55, piso);
      const m1 = c.nav.add(ex - SW / 4, y - FH / 2, zE + 0.55, piso);
      c.nav.link(antes, m0, m1, alto);
    }
    antes = pe;
    if (L === 2) {
      const pp = (md: Model, x: number, z: number, r: number, bx: LBox[]) => kit.put(b, md, x, y, z, { ry: r, kind: 'rail', deb: 'concrete', boxes: bx });
      for (const z of [z1 - 0.1, z1 - d + 0.1]) pp(parapet(w, cor), cx, z, 0, [[-w / 2, 0, -0.1, w / 2, 0.98, 0.1]]);
      for (const x of [x0 + 0.1, x0 + w - 0.1]) pp(parapet(d, cor), x, z1 - d / 2, Math.PI / 2, [[-d / 2, 0, -0.1, d / 2, 0.98, 0.1]]);
      kit.put(b, ironRail(sd), x0 + SW + 0.3, y, zE + sd / 2, { ry: Math.PI / 2, kind: 'rail', boxes: [[-sd / 2, 0, -0.04, sd / 2, 1, 0.04]] });
      kit.put(b, ironRail(1.05), ex + SW / 4, y, zf, { kind: 'rail', boxes: [[-0.52, 0, -0.04, 0.52, 1, 0.04]] });
      for (const [x, z] of [[cx - 1.4, z1 - 1.5], [cx + 1.7, z1 - 1.6]]) {
        kit.put(b, table(0.9, 0.9), x, y, z, { kind: 'prop' });
        kit.put(b, chair(), x - 0.8, y, z, { kind: 'prop', ry: Math.PI / 2 });
        kit.put(b, chair(), x + 0.8, y, z, { kind: 'prop', ry: -Math.PI / 2 });
        if (o.telha === undefined) kit.put(b, guardaSol(), x, y, z, { kind: 'deco', deb: 'metal' });
      }
      if (o.telha !== undefined) {
        // varanda coberta: postes de madeira e duas águas de telha de barro
        const zm = z1 - d / 2;
        const hp = 2.15;
        const pit = 0.42;
        const ps: number[] = [];
        for (const px of [x0 + 0.14, x0 + w - 0.14]) for (const pz of [z1 - 0.14, zm, z1 - d + 0.14]) ps.push(kit.put(b, poste(pz === zm ? +(hp + (d / 2) * Math.tan(pit) - 0.1).toFixed(2) : hp), px, y, pz, { kind: 'col', hp: 0.35, deb: 'wood' }));
        const tb = kit.block('telhado', ps, 1);
        const yt = y + hp + (d / 2 - 0.1) * Math.tan(pit) + 0.12;
        const len = +((d / 2 + 0.45) / Math.cos(pit)).toFixed(2);
        for (const s of [0, 1]) for (const i of [0, 1]) kit.put(tb, roofHalf(+((w + 0.7) / 2).toFixed(2), len, pit, o.telha, 1 + i + s * 2), cx + (i ? 1 : -1) * ((w + 0.7) / 4), yt, zm, { ry: s ? Math.PI : 0, kind: 'roof', deb: 'tile', boxes: 'none' });
        for (const i of [0, 1]) kit.put(tb, ridgeCap(+((w + 0.7) / 2).toFixed(2), o.telha), cx + (i ? 1 : -1) * ((w + 0.7) / 4), yt + 0.05, zm, { kind: 'deco', deb: 'tile' });
      }
      kit.put(b, plant(), x0 + w - 0.6, y, z1 - 0.6, { kind: 'prop' });
      kit.put(b, plant(), x0 + w - 0.6, y, z1 - d + 0.6, { kind: 'prop' });
      c.high.push({ x: cx + 0.2, y, z: z1 - 3.2 });
      break;
    }
    const cs: number[] = [];
    for (const x of [x0 + 0.32, x0 + w - 0.32]) for (const z of [z1 - 0.32, x < cx ? zE + sd + 1.3 : z1 - d / 2 + 0.3, z1 - d + 0.32]) cs.push(kit.put(b, column(hS, 0.28), x, y, z, { kind: 'col', rem: columnRem(hS, 0.28), hp: 0.9, boxes: [[-0.15, 0, -0.15, 0.15, hS, 0.15]], shelter: L === 0 ? sh : undefined }));
    cols = cs;
    if (L === 0) kit.put(b, underStair(SW, sd), ex, y, zE + sd / 2, { ry: Math.PI, kind: 'prop', boxes: underStairBoxes(SW, sd) });
    kit.put(b, uStair(SW, sd, FH, 0x7a4a2c), ex, y, zE + sd / 2, {
      ry: Math.PI,
      kind: 'stair',
      boxes: [[-SW / 2, FH / 2 - 0.2, -sd / 2 + run, SW / 2, FH / 2, sd / 2]],
      oneWay: true,
      ramp: [
        { x0: ex, x1: ex + SW / 2, z0: zf - run, z1: zf, h0: y + FH / 2, h1: y, axis: 'z' },
        { x0: ex - SW / 2, x1: ex, z0: zf - run, z1: zf, h0: y + FH / 2, h1: y + FH, axis: 'z' },
      ],
    });
    const w2 = w / 2;
    const seedL = L * 5;
    if (L === 0 && !o.loja) {
      const h1: Hole[] = [[-0.68, 0.85, 0.68, 2.3]];
      const h2: Hole[] = [[-0.52, 0, 0.52, 2.2]];
      W(b, { ...O, curtain: 0xefe0c4, shutters: o.venez }, h1, w2, cx - w2 / 2, y, z1, 0, L, 1);
      W(b, { ...O, door: 0x7a4a2c }, h2, w2, cx + w2 / 2, y, z1, 0, L, 2);
      kit.put(b, sofa([0x8a6350, 0x54707a, 0x6d7357][Math.round(x0 * 3 + 300) % 3]), x0 + w - 0.62, y, z1 - 2.6, { kind: 'prop', ry: -Math.PI / 2 });
      kit.put(b, table(1.4, 0.8), cx + 0.6, y, z1 - 5.4, { kind: 'prop' });
      kit.put(b, chair(), cx + 0.6, y, z1 - 6.2, { kind: 'prop' });
      kit.put(b, plant(), x0 + 0.6, y, z1 - 0.7, { kind: 'prop' });
      kit.put(b, picture(2), x0 + 0.24, y + 1.35, z1 - (o.piso ? 3.5 : 2.4), { kind: 'deco', ry: Math.PI / 2 });
      kit.put(b, rug(0x7a6a58, 2.2, 1.6), x0 + w - 2.1, y + 0.004, z1 - 2.6, { kind: 'deco', ry: Math.PI / 2 });
      kit.put(b, abajur(), x0 + w - 0.55, y, z1 - 3.95, { kind: 'prop' });
      kit.put(b, shelf(), x0 + w - 0.42, y, z1 - 5.6, { kind: 'prop', ry: -Math.PI / 2 });
    } else if (L === 0) {
      const h1: Hole[] = [[-1.35, 0.5, 1.35, 2.5]];
      const h2: Hole[] = [[-0.6, 0, 0.6, 2.4]];
      W(b, { ...O, shop: true }, h1, w2, cx - w2 / 2, y, z1, 0, L, 1);
      W(b, O, h2, w2, cx + w2 / 2, y, z1, 0, L, 2);
      kit.put(b, toldoM(+(w - 0.6).toFixed(2), 'cafe'), cx, y + 2.72, z1 + 0.02, { deb: 'none' });
      kit.put(b, balcao(), x0 + w - 1.1, y, z1 - 4.4, { kind: 'prop', ry: -Math.PI / 2, hp: 2 });
      kit.put(b, table(0.9, 0.9), cx - 1.6, y, z1 - 1.6, { kind: 'prop' });
      kit.put(b, chair(), cx - 2.4, y, z1 - 1.6, { kind: 'prop', ry: Math.PI / 2 });
      kit.put(b, shelf(), x0 + w - 0.5, y, z1 - 6.6, { kind: 'prop', ry: -Math.PI / 2 });
      kit.put(b, table(0.9, 0.9), x0 + w - 3.6, y, z1 - 5.6, { kind: 'prop' });
      kit.put(b, chair(), x0 + w - 3.6, y, z1 - 6.4, { kind: 'prop' });
      kit.put(b, chair(), x0 + w - 2.8, y, z1 - 5.6, { kind: 'prop', ry: -Math.PI / 2 });
      kit.put(b, plant(), x0 + 0.6, y, z1 - 0.7, { kind: 'prop' });
      kit.put(b, picture(2), x0 + 0.24, y + 1.35, z1 - 2.6, { kind: 'deco', ry: Math.PI / 2 });
      kit.put(b, picture(5), x0 + w - 0.24, y + 1.35, z1 - 2.2, { kind: 'deco', ry: -Math.PI / 2 });
    } else {
      const h1: Hole[] = [[-0.68, 0.85, 0.68, 2.35]];
      for (const s of [-1, 1]) W(b, { ...O, band: undefined, curtain: 0xefe0c4, shutters: o.venez }, h1, w2, cx + (s * w2) / 2, y, z1, 0, L, 3 + s);
      kit.put(b, rug(0x5f6b70, 2, 1.4), cx + 1.4, y + 0.004, z1 - 2.2, { kind: 'deco' });
      kit.put(b, sofa(0x7c5f4a), cx + 1.4, y, z1 - 1.1, { kind: 'prop', ry: Math.PI });
      kit.put(b, table(1.4, 0.8), cx + 1.3, y, z1 - 3, { kind: 'prop' });
      kit.put(b, shelf(), x0 + w - 0.5, y, z1 - 6, { kind: 'prop', ry: -Math.PI / 2 });
      kit.put(b, plant(), x0 + w - 0.7, y, z1 - 0.7, { kind: 'prop' });
    }
    kit.put(b, lampCeil(), cx + 1.1, y + hS, z1 - 2.6, { kind: 'deco' });
    kit.put(b, lampCeil(), cx + 0.8, y + hS, z1 - 5.4, { kind: 'deco' });
    // laterais e fundo
    // (as laterais ficam 1 cm para fora e 2 cm mais curtas: cobrem o topo das paredes da frente e do fundo)
    const d2 = +((d - 0.04) / 2).toFixed(3);
    const none: Hole[] = [];
    // casa solta (vila): janelas também dos lados e atrás; na cidade as laterais encostam nos vizinhos
    const jl: Hole[] = o.piso ? [[-0.68, 0.85, 0.68, 2.3]] : none;
    const OL: WallO = o.piso ? { ...O, band: undefined, curtain: 0xefe0c4, shutters: o.venez } : { ...O, band: undefined };
    for (const s of [0, 1]) {
      const z = z1 - 0.02 - d2 / 2 - s * d2;
      W(b, OL, s ? none : jl, d2, x0 - 0.012, y, z, -Math.PI / 2, L, seedL + 6 + s);
      W(b, OL, s ? none : jl, d2, x0 + w + 0.012, y, z, Math.PI / 2, L, seedL + 8 + s);
      W(b, OL, s ? jl : none, w2, cx + (s ? 1 : -1) * (w2 / 2), y, z1 - d, Math.PI, L, seedL + 10 + s);
    }
  }
  c.houses.push(caixa(x0, z1 - d, x0 + w, z1, Y + FH - ST));
  const ex = x0 + 0.22 + SW / 2;
  const zf = zE + sd;
  const path = [{ x: cx + w / 4, y: Y, z: z1 + 1.4 }, { x: cx + w / 4, y: Y, z: z1 - 2.4 }];
  for (let L = 0; L < 2; L++) {
    const y = Y + L * FH;
    path.push({ x: ex + SW / 4, y, z: zf + 0.75 }, { x: ex + SW / 4, y: y + FH / 2, z: zE + 0.55 }, { x: ex - SW / 4, y: y + FH / 2, z: zE + 0.55 }, { x: ex - SW / 4, y: y + FH, z: zf + 0.75 });
  }
  c.climbs.push({ name: 'escada do sobrado', path });
}
const guardaSol = (): Model =>
  model('guardasol', (b) => {
    b.use(S.wood, 0x8a6240).cyl(0.025, 2.3, 'y', 0, 1.15, 0, 8, 0);
    const n = 8;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2;
      const a1 = ((i + 1) / n) * Math.PI * 2;
      b.use([0.95, 0, 0.02, 0.05], i % 2 ? 0xf1eadb : 0x4c6b5a).surf((u, v) => {
        const r = 1.25 * u;
        const sag = 1 - 0.05 * Math.sin(v * Math.PI) * u;
        const a = a0 + (a1 - a0) * v;
        return [Math.sin(a) * r * sag, 2.35 - 0.5 * u * u, Math.cos(a) * r * sag];
      }, b.lo ? 2 : 5, b.lo ? 1 : 4, { two: 0.006, crease: 60 });
    }
  });
const balcao = (): Model =>
  model('balcao', (b) => {
    b.use([0.5, 0, 0.12, 0.05], 0x3b2a20).box(2.6, 0.98, 0.6, 0, 0.49, 0, b.lo ? 0 : 0.015);
    for (let i = 0; i < 4; i++) b.use([0.5, 0, 0.1, 0.05], 0x5a4030).box(0.52, 0.7, 0.02, -0.96 + i * 0.64, 0.5, 0.305, b.lo ? 0 : 0.008);
    b.use([0.25, 0, 0.05, 0], 0xe8e0d0).box(2.7, 0.05, 0.72, 0, 1.0, 0.02, b.lo ? 0 : 0.015);
    b.use(S.chrome, 0xc6ccd0).box(0.7, 0.42, 0.42, 0.75, 1.24, 0, b.lo ? 0 : 0.05);
    b.use(S.paint, 0xb83a2a).box(0.72, 0.1, 0.44, 0.75, 1.42, 0, 0.02);
    b.glass(0xcfe4e8, 0.2).box(0.9, 0.34, 0.4, -0.6, 1.2, 0, 0);
    for (let i = 0; i < 5; i++) b.use([0.7, 0, 0, 0], [0xc98a42, 0xe8b8c4, 0x7a4a2c][i % 3]).ball(0.075, -0.94 + i * 0.17, 1.09, 0.02, 8, 1, 0.7, 1);
  });

/* ------------------------------ edifício-garagem ------------------------------ */
const rampaM = (L: number, w: number, h: number): Model =>
  model(`rampa${L}-${w}-${h}`, (b) => {
    const a = Math.atan2(h, L);
    b.at(0, h / 2, 0, () => {
      const l = Math.hypot(L, h);
      b.use(KS.concrete, 0xa8a499).box(l, 0.22, w - 0.03, 0, -0.11, 0, 0);
      b.use(KS.concrete, 0x8f8b81);
      if (!b.lo) for (let i = 0; i < Math.floor(l / 0.35); i++) b.box(0.03, 0.012, w - 0.4, -l / 2 + 0.2 + i * 0.35, 0.003, 0, 0);
      b.use(KS.concrete, 0xb9b4a8);
      for (const s of [-1, 1]) b.box(l, 0.55, 0.14, 0, 0.2, s * (w / 2 - 0.085), 0);
      for (const s of [-1, 1]) b.use([0.5, 0, 0.3, 0.1], 0xe0b02c).box(l, 0.1, 0.012, 0, 0.36, s * (w / 2 - 0.16), 0);
    }, 0, 0, a);
  });
/** alvenaria embaixo da rampa, com porta de serviço dos dois lados (comprimento em z) */
const depositoM = (R: number): Model =>
  model('deposito' + R, (b) => {
    b.use(KS.concrete, 0xb3aea3).plate([[-R / 2 + 1.2, 0], [R / 2 - 0.02, 0], [R / 2 - 0.02, FH - 0.32], [-R / 2 + 1.2, FH * (1.2 / R) - 0.3]], 2.7, 0, 0, 0, 0);
    for (const q of [-1, 1]) {
      b.use([0.5, 0.3, 0.2, 0.1], 0x5d666b).box(0.05, 1.95, 0.85, q * 1.36, 0.98, R / 2 - 1.2, b.lo ? 0 : 0.01);
      b.use(S.steel, 0x8d9498).box(0.07, 0.05, 0.95, q * 1.36, 1.98, R / 2 - 1.2, 0);
      if (!b.far) for (let i = 0; i < 5; i++) b.use([0.5, 0.3, 0.2, 0.1], 0x4a5256).box(0.02, 0.03, 0.55, q * 1.39, 1.45 + i * 0.07, R / 2 - 1.2, 0);
    }
  });
function garagem(kit: Kit, c: Cidade, cores: number[]): void {
  const sh = kit.shelter();
  const [x0, x1, z0, z1] = [F, FIM, -6.4, 6.4];
  const W = x1 - x0;
  const RZ = z1 - 2.9; // faixa da rampa
  const hS = FH - ST;
  const [ra, rb] = [x0 + 1.9, x1 - 1.9];
  let cols: number[] = [];
  let antes = -1;
  const path = [{ x: x0 - 1.4, y: Y, z: z0 + 5 }];
  for (let L = 0; L <= 3; L++) {
    const y = Y + L * FH;
    const b = kit.block('garagem ' + L, cols, 0.9);
    let piso = -1;
    if (L) {
      const dz = RZ - z0;
      for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const id = kit.put(b, slab(W / 2, +(dz / 2).toFixed(2)), x0 + W / 4 + (i * W) / 2, y, z0 + dz / 4 + (j * dz) / 2, { kind: 'slab', shelter: L === 1 ? sh : undefined });
        if (!i && j) piso = id;
      }
      // cabeceiras da rampa
      kit.put(b, slab(+(x1 - rb).toFixed(2), 2.9, 'raw', false), (x1 + rb) / 2, y, RZ + 1.45, { kind: 'slab' });
      // viga da beirada do vão da rampa: a mureta apoia nela
      const va = L < 3 ? ra : x0;
      kit.put(b, slab(+(rb - va).toFixed(2), 0.3, 'raw', false), (va + rb) / 2, y, z1 - 0.15, { kind: 'slab' });
      if (L < 3) kit.put(b, slab(+(ra - x0).toFixed(2), 2.9, 'raw', false), (x0 + ra) / 2, y, RZ + 1.45, { kind: 'slab' });
    }
    const base = c.nav.add(x0 + 1.25, y, RZ - 1.2, piso);
    const pe = c.nav.add(x0 + 1.25, y, RZ + 1.45, L ? piso : -1);
    c.nav.link(base, pe);
    c.nav.add(x0 + W / 2, y, RZ - 1.2, piso);
    if (antes >= 0) {
      const tp = c.nav.add(x1 - 1.25, y, RZ + 1.45, piso);
      const td = c.nav.add(x1 - 1.25, y, RZ - 1.2, piso);
      c.nav.link(antes, tp, td);
      path.push({ x: x1 - 1.25, y, z: RZ + 1.45 }, { x: x1 - 1.25, y, z: RZ - 1.2 });
    }
    path.push({ x: x0 + 1.25, y, z: RZ - 1.2 });
    if (L < 3) path.push({ x: x0 + 1.25, y, z: RZ + 1.45 });
    antes = pe;
    const mur = (w: number, x: number, z: number, r: number) => kit.put(b, parapet(+w.toFixed(2), 0xb7b2a6, 0.9), x, y, z, { ry: r, kind: 'rail', deb: 'concrete', hp: 2, boxes: [[-w / 2, 0, -0.1, w / 2, 0.94, 0.1]] });
    if (L) {
      for (const s of [0, 1]) mur(W / 2, x0 + W / 4 + (s * W) / 2, z0 + 0.1, 0);
      for (const x of [x0 + 0.1, x1 - 0.1]) for (const s of [0, 1]) mur((z1 - z0) / 2, x, z0 + (z1 - z0) * (0.25 + 0.5 * s), Math.PI / 2);
      for (const s of [0, 1]) mur(W / 2, x0 + W / 4 + (s * W) / 2, z1 - 0.1, 0);
      mur(rb - ra, (ra + rb) / 2, RZ + 0.02, 0);
    } else {
      mur(W, x0 + W / 2, z0 + 0.1, 0);
      mur(W, x0 + W / 2, z1 - 0.1, 0);
      mur(z1 - z0, x1 - 0.1, 0, Math.PI / 2);
    }
    // piso de cimento com vagas
    {
      const dz = RZ - z0;
      for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) kit.put(b, vagasM(+(W / 2).toFixed(2), +(dz / 2).toFixed(2), i ? -1 : 1, j === 0), x0 + W / 4 + (i * W) / 2, y, z0 + dz / 4 + (j * dz) / 2, { kind: 'deco', deb: 'none' });
    }
    // carros nas vagas
    const vagas = [[2, 3], [0, 3], [1, 2], [0, 3]][L].map((k) => [x0 + VAGAS[k], z0 + 2.75]);
    vagas.forEach(([x, z], i) => carro(kit, b, x, y, z, i % 2 ? 0 : Math.PI, cores[(L * 2 + i) % cores.length], 0.5));
    if (L === 3) {
      kit.put(b, streetLamp(3.4), x1 - 0.5, y, z0 + 4.4, { ry: -Math.PI / 2, kind: 'frame', boxes: [[-0.1, 0, -0.1, 0.1, 3, 0.1]] });
      c.high.push({ x: x0 + 3.4, y, z: 1.2 }, { x: x1 - 3, y, z: 1.2 });
      break;
    }
    const cs: number[] = [];
    for (const x of [x0 + 0.31, x0 + W / 2, x1 - 0.31]) for (const z of [z0 + 0.42, RZ - 0.25, z1 - 0.3]) {
      if (z > RZ && x > ra && x < rb) continue;
      cs.push(kit.put(b, column(hS, 0.42), x, y, z, { kind: 'col', rem: columnRem(hS, 0.42), hp: 1.1, shelter: L === 0 ? sh : undefined }));
    }
    cols = cs;
    if (L === 0) {
      // embaixo da rampa do térreo é depósito fechado: era um bolso onde se ficava preso
      const R = rb - ra;
      const bx: LBox[] = [];
      for (let i = 1; i < 5; i++) bx.push([-1.36, 0, -R / 2 + (R * i) / 5, 1.36, (FH * i) / 5 - 0.32, -R / 2 + (R * (i + 1)) / 5]);
      kit.put(b, depositoM(+R.toFixed(2)), (ra + rb) / 2, y, RZ + 1.45, { ry: Math.PI / 2, kind: 'prop', boxes: bx });
    }
    kit.put(b, rampaM(+(rb - ra).toFixed(2), 2.8, FH), (ra + rb) / 2, y, RZ + 1.45, {
      kind: 'stair',
      boxes: 'none',
      ramp: [{ x0: ra, x1: rb, z0: RZ + 0.05, z1: z1 - 0.05, h0: y, h1: y + FH, axis: 'x' }],
    });
  }
  c.houses.push(caixa(x0, z0, x1, RZ, Y + FH - ST));
  c.climbs.push({ name: 'rampas da garagem', path });
}

/* ------------------------------ carro ------------------------------ */
const CB: LBox[] = [[-0.86, 0.05, -1.95, 0.86, 0.92, 1.95], [-0.72, 0.9, -1.5, 0.72, 1.44, 0.55]];
const AM: { c: [number, number, number]; b: LBox[] }[] = [
  { c: [0, 1.3, -0.4], b: [[-0.9, 0.05, -1.95, 0.9, 0.86, 1.95]] },
  { c: [0, 0.8, 1.5], b: [[-0.88, 0.05, -1.95, 0.88, 0.62, 1.95], [-0.72, 0.6, -1.7, 0.72, 1.4, 0.5]] },
  { c: [0, 0.8, -1.6], b: [[-0.88, 0.05, -1.95, 0.88, 0.62, 1.95], [-0.72, 0.6, -1.0, 0.72, 1.4, 0.6]] },
];
export function carro(kit: Kit, bl: number, x: number, y: number, z: number, ry: number, cor: number, weak = 1): number {
  return kit.put(bl, carM(cor), x, y, z, { ry, kind: 'frame', hp: 1 / weak, boxes: CB, keep: true, deb: 'metal', hole: AM.map((a, i) => ({ md: carCrushed(cor, i), boxes: a.b, c: a.c })) });
}
export const CORES = [0xd3d1ca, 0x4a4d50, 0x3b4c61, 0x9da0a1, 0x5f2f2c, 0x232528, 0xb4aa97, 0x46544c];

/* ------------------------------ a cidade toda ------------------------------ */
export function buildCidade(kit: Kit, scene: THREE.Object3D, tier: Tier, r: () => number): Cidade {
  const c: Cidade = { houses: [], high: [], open: [], trees: [], beds: [], nav: new Nav((p) => kit.partOk(p)), climbs: [], muros: [] };
  const E = ESTILOS;
  const s0 = Math.floor(r() * 50);
  // ---- chão e horizonte ----
  const g = new Mb(tier <= 1 ? 1 : 0, 0.13);
  const q3 = [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j): Quadra => {
    const [a, b] = [i * EX * 2, j * EX * 2];
    return { x0: a - P, z0: b - P, x1: a + P, z1: b + P, piso: !i && !j ? 1 : 0 };
  }));
  const f = new Mb(tier <= 1 ? 1 : 0, 0.13);
  const an = tier <= 0 ? 4 : tier === 1 ? 5 : 6;
  const qf = longe(f, EX * 2, P, an, s0 + 400);
  const eixos: number[] = [];
  for (let k = 0; k < an + 1; k++) eixos.push(EX * (2 * k + 1), -EX * (2 * k + 1));
  chao(g, [...q3, ...qf], { eixos, hw: HW, perto: 46, R: EX * 2 * (an + 1) });
  for (const [mb, sombra] of [[g, false], [f, false]] as const)
    for (const o of mb.build()) {
      const m = o as THREE.Mesh;
      m.material = mb === g ? kit.mats.ground : kit.mats.m.solid;
      m.receiveShadow = mb === g;
      m.castShadow = sombra;
      m.matrixAutoUpdate = false;
      scene.add(m);
    }

  // ---- fachadas fixas ----
  const bl = kit.block('quarteirões', [], 0.16);
  const pr = (x0: number, z0: number, x1: number, z1: number, n: number, e: number, ruas: Lado[], lojas: Ramo[], s: number) => predio(kit, bl, x0, z0, x1, z1, n, E[e], ruas, lojas, s);
  const T = 7.6;
  // norte: arranha-céu A (na rua leste), vizinho a oeste e fundos
  pr(-6.4, F, -1.24, FIM, 4, 1, ['s', 'o'], ['livro', 'flor'], 1);
  pr(-1.24, F + T + 0.04, 6.4, FIM, 3, 5, ['l'], ['moda'], 2);
  // nordeste: arranha-céu B na esquina
  pr(F + T + 0.04, F, FIM, FIM, 4, 0, ['s'], ['pao', 'moda'], 3);
  pr(F, F + T + 0.04, F + T + 0.04, FIM, 3, 2, ['o'], ['cafe'], 4);
  // sul: sobrado (oeste) com prédio alto atrás; banco a leste
  pr(-6.4, -FIM, 0, -F - 8.44, 4, 3, ['o'], ['livro'], 5);
  pr(0.04, -FIM, 6.4, -F, 4, 2, ['n', 'l'], ['banco', 'banco'], 6);
  // oeste: dois prédios de lojas
  pr(-FIM, -6.4, -F, 0, 4, 0, ['l', 's'], ['cafe', 'livro'], 7);
  pr(-FIM, 0.04, -F, 6.4, 3, 4, ['l', 'n'], ['flor', 'pao'], 8);
  // esquinas noroeste, sudoeste, sudeste
  pr(-FIM, F, -F, F + 6.4, 5, 3, ['s', 'l'], ['moda', 'cafe'], 9);
  pr(-FIM, F + 6.44, -F, FIM, 3, 6, ['l'], ['pao'], 10);
  pr(-FIM, -F - 6.4, -F, -F, 4, 6, ['n', 'l'], ['flor', 'livro'], 11);
  pr(-FIM, -FIM, -F, -F - 6.44, 5, 1, ['l'], ['moda'], 12);
  pr(F, -F - 6.4, FIM, -F, 4, 4, ['n', 'o'], ['pao', 'cafe'], 13);
  pr(F, -FIM, FIM, -F - 6.44, 5, 5, ['o'], ['moda'], 14);

  // ---- arranha-céus, passarela, sobrado, garagem ----
  const PT = 5;
  const A = torre(kit, c, { xRua: 6.4, sx: 1, zF: F, sz: 1, T, D: T, N: 9, nome: 'torre A', tom: 1, ponte: PT, livre: [Math.ceil((GH + 4 * AH) / FH), Math.ceil((GH + 3 * AH) / FH)] });
  const B = torre(kit, c, { xRua: F, sx: -1, zF: F, sz: 1, T, D: T, N: 8, nome: 'torre B', tom: 0, ponte: PT, livre: [Math.ceil((GH + 4 * AH) / FH), Math.ceil((GH + 3 * AH) / FH)] });
  {
    const b = kit.block('passarela', [A.cols[PT - 1][2], A.cols[PT - 1][5], B.cols[PT - 1][2], B.cols[PT - 1][5]]);
    const y = Y + PT * FH;
    const z = F + T / 2;
    const L = +((F - 6.4 - 0.12) / 3).toFixed(3);
    let d = -1;
    for (let i = 0; i < 3; i++) {
      const x = 6.46 + (i + 0.5) * L;
      const id = kit.put(b, deckPonte(L, 2.4), x, y, z, { kind: 'slab', hp: 0.8, oneWay: true, boxes: [[-L / 2 - 0.05, -0.2, -1.2, L / 2 + 0.05, 0, 1.2]] });
      if (i === 1) d = id;
      kit.put(b, gaiola(L, 2.4), x, y, z, { kind: 'frame', boxes: [[-L / 2, 0, 1.08, L / 2, 1.05, 1.2], [-L / 2, 0, -1.2, L / 2, 1.05, -1.08]] });
    }
    const n0 = c.nav.add(6.0, y, z, A.slabs[PT - 1]);
    const n1 = c.nav.add((6.4 + F) / 2, y, z, d);
    const n2 = c.nav.add(F + 0.5, y, z, B.slabs[PT - 1]);
    c.nav.link(n0, n1, n2);
    c.high.push({ x: (6.4 + F) / 2, y, z });
  }
  sobrado(kit, c, -6.4, -F, 6.4, 8.4, { cor: 0x7d8f97, loja: true, venez: 0x3a4a52 });
  garagem(kit, c, CORES);

  // ---- praça ----
  const pz = kit.block('praça', [], 1);
  const ch: LBox[] = [[-2.0, 0, -1.0, 2.0, 0.55, 1.0], [-1.0, 0, -2.0, 1.0, 0.55, 2.0], [-1.6, 0, -1.6, 1.6, 0.55, 1.6], [-0.3, 0.5, -0.3, 0.3, 2, 0.3]];
  kit.put(pz, chafarizM(), 0, Y, 0, { kind: 'slab', hp: 1.2, boxes: ch });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const [x, z] = [sx * 4.75, sz * 4.75];
    kit.put(pz, canteiroM(3.3, 3.3), x, Y, z, { kind: 'slab', hp: 1.5, boxes: [[-1.65, 0, -1.65, 1.65, 0.42, 1.65]] });
    c.beds.push([x, z, 1.43]);
    c.trees.push([x + sx * 0.3, Y + 0.3, z + sz * 0.3, 0.8 + r() * 0.15]);
    kit.put(pz, bench(), x, Y, sz * 2.62, { ry: sz > 0 ? Math.PI : 0, kind: 'prop', hp: 1.5, boxes: [[-0.85, 0, -0.3, 0.85, 0.48, 0.25], [-0.85, 0.4, -0.36, 0.85, 0.95, -0.2]] });
    kit.put(pz, streetLamp(4.4), sx * 7.2, Y, sz * 2.4, { ry: sx > 0 ? -Math.PI / 2 : Math.PI / 2, kind: 'frame', boxes: [[-0.1, 0, -0.1, 0.1, 4, 0.1]] });
  }
  kit.put(pz, trash(), 2.6, Y, 7.4, { kind: 'prop' });
  kit.put(pz, trash(), -2.6, Y, -7.4, { kind: 'prop' });
  kit.put(pz, hydrant(), 7.9, Y, 4.6, { kind: 'prop', hp: 2, deb: 'metal' });

  // ---- ruas: semáforos, postes, bancos, carros ----
  const rua = kit.block('rua', [], 1);
  const poste: LBox[] = [[-0.1, 0, -0.1, 0.1, 4.6, 0.1]];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    // na quina da praça: foco para quem vem pela rua de fora
    kit.put(rua, semaforoM(0), sx * (P - 0.55), Y, sz * (P - 2.6), { ry: sx > 0 ? 0 : Math.PI, kind: 'frame', boxes: poste });
    kit.put(rua, semaforoM(2), sx * (F - 2.1 + 0.55 + 0.0), Y, sz * (F + 0.7), { ry: sx > 0 ? Math.PI : 0, kind: 'frame', boxes: poste });
    // postes e árvores da calçada de fora
    kit.put(rua, streetLamp(5), sx * 15.6, Y, sz * 26.4, { ry: sx > 0 ? -Math.PI / 2 : Math.PI / 2, kind: 'frame', boxes: poste });
    kit.put(rua, streetLamp(5), sx * 26.4, Y, sz * 15.6, { ry: sz > 0 ? Math.PI : 0, kind: 'frame', boxes: poste });
    c.trees.push([sx * 15.5, Y, sz * 22, 0.56], [sx * 22, Y, sz * 15.5, 0.56]);
  }
  for (const s of [-1, 1]) {
    c.trees.push([-4.2, Y, s * 15.6, 0.55], [4.2, Y, s * 15.6, 0.52]);
    c.trees.push([-15.6, Y, s * 3.6, 0.55]);
  }
  kit.put(rua, bancaM(), -7.0, Y, 0.0, { ry: Math.PI / 2, kind: 'frame', hp: 1.4, deb: 'metal', boxes: [[-1.35, 0, -0.9, 1.35, 2.5, 0.9]] });
  const vagas: [number, number, number][] = [
    [-2.6, -P - 1.1, -Math.PI / 2], [2.4, -P - 1.15, -Math.PI / 2], [1.4, P + 1.1, Math.PI / 2], [P + 1.12, 1.6, 0], [-P - 1.12, -2.4, Math.PI],
    [-F + 2.1 + 1.12, -1.6, 0], [-F + 2.1 + 1.1, 24, 0], [F - 2.1 - 1.12, -23.5, Math.PI], [-24, -F + 2.1 + 1.1, -Math.PI / 2], [23.4, F - 2.1 - 1.1, -Math.PI / 2], [P - 1.1 + 2.3, 24.4, 0], [-3, F - 2.1 - 1.12, -Math.PI / 2],
  ];
  vagas.forEach(([x, z, a], i) => carro(kit, rua, x, 0, z, a + (r() - 0.5) * 0.05, CORES[(i * 3 + s0) % CORES.length]));
  // trânsito parado além das barreiras
  const lg = kit.block('longe', [], 0);
  const nT = tier <= 0 ? 8 : 18;
  for (let i = 0; i < nT; i++) {
    const e = eixos[i % 4];
    const m = i % 2 ? 1 : -1;
    const u = (i % 4 < 2 ? 1 : -1) * (40 + ((i * 17.3 + s0) % 60));
    const ax = i % 3 === 0;
    if (Math.abs(Math.abs(u) - EX * 3) < 5) continue;
    kit.put(lg, carM(CORES[(i + 2) % CORES.length]), ax ? u : e + m * 1.7, 0, ax ? e - m * 1.7 : u, { ry: ax ? (m > 0 ? Math.PI / 2 : -Math.PI / 2) : m > 0 ? 0 : Math.PI, boxes: 'none', kind: 'slab', hp: 99 });
  }
  // barreiras de obra fechando as oito pontas
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const ax of [0, 1]) {
    const k = FIM - 0.6;
    for (let i = 0; i < 4; i++) {
      const w = EX - 3.6 + i * 2.2;
      const [x, z] = ax ? [sx * w, sz * k] : [sx * k, sz * w];
      if (i === 1 || i === 2) kit.put(rua, barreiraM(), x, 0, z, { ry: (ax ? 0 : Math.PI / 2) + (r() - 0.5) * 0.12, kind: 'slab', hp: 1.5, boxes: [[-1, 0, -0.3, 1, 0.9, 0.3]] });
      else kit.put(rua, cavaleteM(), x, Y, z, { ry: ax ? (sz > 0 ? Math.PI : 0) : sx > 0 ? -Math.PI / 2 : Math.PI / 2, kind: 'prop', boxes: [[-0.9, 0, -0.3, 0.9, 1.1, 0.3]] });
    }
    for (const w of [EX - 2.4, EX + 0.1, EX + 2.6]) kit.put(rua, cone(), ax ? sx * w : sx * (k - 0.9), 0, ax ? sz * (k - 0.9) : sz * w, { kind: 'prop', hp: 0.3, deb: 'none' });
    const [a, b] = [6.3, F + 0.1];
    c.muros.push(ax ? { x0: sx > 0 ? a : -b, x1: sx > 0 ? b : -a, y0: -1, y1: 40, z0: sz * k - 0.35, z1: sz * k + 0.35 } : { x0: sx * k - 0.35, x1: sx * k + 0.35, y0: -1, y1: 40, z0: sz > 0 ? a : -b, z1: sz > 0 ? b : -a });
  }
  // por cima dos telhados ninguém sai do quarteirão
  for (const s of [-1, 1]) {
    c.muros.push({ x0: s * 30.6 - 0.4, x1: s * 30.6 + 0.4, y0: 0, y1: 60, z0: -31, z1: 31 }, { z0: s * 30.6 - 0.4, z1: s * 30.6 + 0.4, y0: 0, y1: 60, x0: -31, x1: 31 });
  }

  // ---- lugares abertos e caminhos ----
  c.open.push({ x: 0, z: -5.2 }, { x: 0, z: 5.2 }, { x: 5.2, z: 0 }, { x: EX, z: -EX }, { x: -EX, z: -EX }, { x: -EX, z: EX }, { x: EX, z: 0 }, { x: 0, z: -EX }, { x: 23, z: -EX }, { x: -23, z: EX }, { x: -EX, z: 23 });
  const N = c.nav;
  for (const a of [-1, 1]) {
    for (const b of [-1, 1]) {
      N.add(a * 2.75, Y, b * 2.0);
      N.add(a * 2.0, Y, b * 2.9);
      N.add(a * 7.9, Y, b * 7.4);
      N.add(a * EX, 0, b * EX);
      N.add(a * 16, Y, b * 16);
      N.add(a * EX, 0, b * 21);
      N.add(a * EX, 0, b * 26.5);
      N.add(a * 21, 0, b * EX);
      N.add(a * 26.5, 0, b * EX);
      N.add(a * 2.2, Y, b * 7.6);
      N.add(a * 7.6, Y, b * 2.0);
    }
    for (const u of [-6.2, 0, 6.2]) {
      N.add(u, 0, a * EX);
      N.add(a * EX, 0, u);
      N.add(u, Y, a * 16.3);
      N.add(a * 16.3, Y, u);
    }
  }
  // entradas
  N.add(6.4 - T / 2, Y, F - 0.7);
  N.add(6.4 - T / 2, Y, F + 1.2);
  N.add(F + T / 2, Y, F - 0.7);
  N.add(F + T / 2, Y, F + 1.2);
  N.add(-1.6, Y, -F + 0.8);
  N.add(-1.6, Y, -F - 1.2);
  N.add(F - 0.6, Y, RZg - 1.2);
  return c;
}
const RZg = 6.4 - 2.9;

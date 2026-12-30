/* ============================================================
 *  ÔNIBUS — urbano, rodoviário alto e escolar, desenho nosso, viações inventadas.
 *  Origem no chão, no meio; frente em +z; motorista em +x; porta em −x.
 *  Três níveis: de perto (salão, painel, degraus, porta que abre, motor), médio até 60 m, silhueta depois; troca pontilhada.
 *  Quem monta cena usa `Onibus.porta(k)`, `alerta(liga)`, `motor(k)`, `degraus` e `corredor` (pontos no referencial do ônibus).
 * ============================================================ */
import { lotacao } from './passageiros';
import * as THREE from 'three';
import { driver } from '../model/cabin';
import { hull } from '../model/hull';
import { lod } from '../model/level';
import { S, solidMat, type Surf } from '../model/mats';
import { Mb, type P2, type P3, rpoly } from '../model/mb';
import { K, lamp, seat, steering } from '../model/parts';
import { fadeMaterial } from '../vis/fade';

export type Tipo = 'onibus' | 'urbano' | 'escolar';
/** viações inventadas: nome, fundo, cor da onda, filete, desenho (0 onda que sobe, 1 cinta dupla, 2 cortes inclinados) */
export const VIACAO: [string, number, number, number, 0 | 1 | 2][] = [
  ['Viação Ipê Amarelo', 0x123a2b, 0xe2a91a, 0xf0ece2, 0],
  ['Expresso Quero-Quero', 0x14284c, 0x2f74b8, 0xe8eaec, 1],
  ['Rápido Tatu-Bola', 0x5c1020, 0xc8321c, 0xe9d9b4, 2],
  ['Viação Lobo-Guará', 0x15171a, 0xd9601c, 0xcfd3d5, 0],
  ['Auto Viação Jabuticaba', 0x2c1538, 0x8a2f6e, 0xd8d2dc, 2],
  ['Transportes Capivara', 0xe9e6dc, 0x2f7a52, 0x1d4a34, 1],
  ['Expresso Cutia Veloz', 0xd5d9dc, 0x1d3f6e, 0xc4281c, 0],
];
interface Molde {
  sil: [number, number, number][];
  yb: number; H: number; hw: number;
  eixos: number[]; r: number;
  /** vão da porta e alturas dela */
  porta: [number, number]; pt: number;
  /** janelas: altura e divisões */
  J: [number, number]; vidros: number[];
  /** para-brisa: de onde a onde */
  pb: [number, number]; pbx: number;
  /** curva da frente: recuo da quina e onde começa */
  quina: number; zq: number;
  piso: number; mot: number;
  grade: [number, number]; farol: number;
  tras: [number, number];
  capo?: boolean; malas?: number[]; ar?: boolean;
}
export const MOLDE: Record<Tipo, Molde> = {
  // urbano: frente quase em pé, porta à frente da roda e outra no meio
  urbano: {
    sil: [[-5.88, 0.36, 0.14], [5.72, 0.36, 0.12], [5.94, 0.62, 0.16], [5.98, 1.22, 0.2], [5.74, 2.78, 0.5], [5.36, 3.16, 0.4], [-5.68, 3.16, 0.26], [-5.92, 2.86, 0.24], [-5.96, 0.9, 0.2]],
    yb: 0.36, H: 3.16, hw: 1.25, eixos: [3.42, -2.55], r: 0.5, porta: [4.12, 5.2], pt: 2.72,
    J: [1.72, 2.62], vidros: [-5.3, -4.0, -2.7, -1.4, -0.1, 1.2, 2.5, 3.95], pb: [1.36, 2.96], pbx: 1.17, quina: 0.4, zq: 4.9,
    piso: 0.98, mot: 4.42, grade: [0.66, 1.2], farol: 0.86, tras: [1.9, 2.72],
  },
  // rodoviário alto: bagageiro embaixo, três eixos, testa inclinada
  onibus: {
    sil: [[-6.12, 0.34, 0.14], [6.02, 0.34, 0.14], [6.24, 0.62, 0.18], [6.28, 1.3, 0.24], [5.86, 3.12, 0.6], [5.3, 3.62, 0.5], [-5.86, 3.62, 0.3], [-6.18, 3.24, 0.3], [-6.24, 1.1, 0.3]],
    yb: 0.34, H: 3.62, hw: 1.28, eixos: [3.7, -2.8, -4.1], r: 0.5, porta: [4.42, 5.46], pt: 2.96,
    J: [2.0, 2.98], vidros: [-5.5, -3.95, -2.4, -0.85, 0.7, 2.25, 4.2], pb: [1.5, 3.3], pbx: 1.2, quina: 0.46, zq: 5.0,
    piso: 1.34, mot: 4.72, grade: [0.7, 1.26], farol: 0.9, tras: [2.1, 2.98], malas: [2.3, 0.9, -0.5, -1.72], ar: true,
  },
  // escolar: micro de capô curto, porta atrás da roda da frente
  escolar: {
    sil: [[-3.94, 0.42, 0.12], [3.86, 0.42, 0.12], [4.06, 0.66, 0.16], [4.06, 1.16, 0.22], [3.42, 1.42, 0.16], [2.98, 2.56, 0.36], [2.62, 2.82, 0.3], [-3.74, 2.82, 0.24], [-3.96, 2.5, 0.24], [-4.0, 0.95, 0.2]],
    yb: 0.42, H: 2.82, hw: 1.08, eixos: [2.86, -2.2], r: 0.41, porta: [1.3, 2.2], pt: 2.42,
    J: [1.54, 2.34], vidros: [-3.5, -2.36, -1.22, -0.08, 1.12], pb: [1.45, 2.5], pbx: 0.97, quina: 0.26, zq: 2.7,
    piso: 0.88, mot: 1.72, grade: [0.72, 1.06], farol: 0.88, tras: [1.62, 2.3], capo: true,
  },
};
const VERNIZ: Surf = [0.13, 0, 0.015, 0];
const ALU: Surf = [0.2, 0.92, 0, 0];
const mix = (a: number, c: number, k: number) => a + (c - a) * k;
const macio = (a: number, c: number, v: number) => { const k = Math.max(0, Math.min(1, (v - a) / (c - a))); return k * k * (3 - 2 * k); };

/** contorno com as caixas de roda recortadas em arco na borda de baixo */
export function arcos(sil: P2[], yb: number, cy: number, r: number, eixos: readonly number[], n: number): P2[] {
  const out: P2[] = [];
  const a0 = Math.asin(Math.max(-0.98, Math.min(0.98, (yb - cy) / r)));
  const w = Math.cos(a0) * r;
  const l = [...eixos].sort((p, q) => p - q);
  sil.forEach((p, i) => {
    out.push(p);
    const q = sil[(i + 1) % sil.length];
    if (Math.abs(p[1] - yb) > 0.02 || Math.abs(q[1] - yb) > 0.02 || q[0] <= p[0]) return;
    for (const c of l) {
      if (c - w < p[0] || c + w > q[0]) continue;
      for (let k = 0; k <= n; k++) {
        const a = a0 + ((Math.PI - 2 * a0) * k) / n;
        out.push([c - Math.cos(a) * r, cy + Math.sin(a) * r]);
      }
    }
  });
  return out;
}
/** lados que rendem `n` de verdade no nível médio (o construtor corta a 45 %) */
const L_ = (b: Mb, n: number) => (b.lo ? Math.round(n / 0.62) : n);

/** carroceria e salão num nível; porta, tampa do motor e pisca ficam em grupos próprios */
function corpo(b: Mb, T: Tipo, M: Molde, viacao: number, id: number): void {
  const [, base0, A, C, desenho] = VIACAO[viacao % VIACAO.length];
  const esc = T === 'escolar';
  const base = esc ? 0xe8a612 : base0;
  const { hw: w, eixos } = M;
  const n = b.far ? 2 : b.lo ? 4 : 8;
  const perto = !b.lo;
  const Ra = M.r + 0.1;
  const zf = Math.max(...M.sil.map((p) => p[0]));
  const sil = rpoly(M.sil, 0.2, n);
  /** z da frente (sg 1) ou da traseira (−1) na altura y, já com a curva da quina em x */
  const curvar = (p: { x: number; z: number }) => {
    const k = Math.min(1, Math.abs(p.x) / w) ** 2.6;
    if (p.z > M.zq) p.z -= M.quina * k * macio(M.zq, zf, p.z);
    const zt = sil[0][0];
    if (p.z < zt + 0.7) p.z += 0.14 * k * macio(-zt - 0.7, -zt, -p.z);
  };
  const face = (y: number, sg: number): number => {
    let z = -sg * 99;
    sil.forEach((p, i) => { const q = sil[(i + 1) % sil.length]; if ((p[1] - y) * (q[1] - y) <= 0 && p[1] !== q[1]) { const v = p[0] + ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1]); if (sg * v > sg * z) z = v; } });
    return z;
  };
  const em = (x: number, y: number, sg = 1): number => { const p = { x, z: face(y, sg) }; curvar(p); return p.z; };
  const giro = (x: number, y: number): number => Math.atan2(em(x - 0.05, y) - em(x + 0.05, y), 0.1);
  /** chapa atravessada encostada na frente ou na traseira: [y, saliência][] de baixo para cima */
  const curva = (hx: number, perfil: P2[], sg: 1 | -1) => {
    const m = perfil.length - 1;
    b.surf((u, k) => { const q = perfil[Math.round(k * m)]; const x = (u * 2 - 1) * hx; return [x, q[0], em(x, q[0], sg) + sg * q[1]]; }, b.lo ? 8 : 22, m, { flip: sg < 0, crease: 38 });
  };
  /** remendo na lateral, no lado s, entre duas linhas */
  const lateral = (s: number, z0: number, z1: number, lo: (z: number) => number, hi: (z: number) => number, cor: number, off = b.lo ? 0.012 : 0.005) => {
    const topo = (z: number) => eixos.reduce((m, c) => (Math.abs(z - c) < Ra + 0.05 ? Math.max(m, M.r + Math.sqrt((Ra + 0.05) ** 2 - (z - c) ** 2)) : m), M.yb + 0.03);
    const p = M.porta;
    const vao = s < 0 ? [[z0, Math.min(z1, p[0] - 0.05)], [Math.max(z0, p[1] + 0.05), z1]] : [[z0, z1]];
    b.warp = curvar;
    for (const [a, c] of vao) if (c - a > 0.05)
      b.use(VERNIZ, cor).surf((u, v) => { const z = mix(a, c, u); const y0 = Math.max(lo(z), topo(z)); return [s * (w + off), mix(y0, Math.max(y0, hi(z)), v), z]; }, Math.max(2, Math.round((c - a) * (b.lo ? 2.5 : 7))), 1, { flip: s > 0 });
    b.warp = null;
  };

  /* ---------------- casco ---------------- */
  const [J0, J1] = M.J;
  const q = b.lo ? 2 : 5;
  const jan = (a: number, c: number, y0 = J0, y1 = J1): P2[] => rpoly([[a, y0], [c, y0], [c, y1], [a, y1]], 0.09, q);
  const V = M.vidros;
  const L: P2[][] = V.slice(0, -1).map((z, i) => jan(z + 0.05, V[i + 1] - 0.05));
  const zm = V[V.length - 1] + 0.05;
  const topoM = J1 + 0.04;
  const fim = Math.min(face(J0, 1), face(topoM, 1)) - (esc ? 0.16 : 0.5);
  // janela do motorista: mais baixa, com o corte da frente inclinado
  const motor: P2[] = rpoly([[zm, J0 - 0.06], [fim + (esc ? 0.3 : 0.12), J0 - 0.2], [fim, topoM], [zm, topoM]], 0.1, q);
  const [p0, p1] = M.porta;
  const vaoPorta: P2[] = rpoly([[p0, M.yb + 0.06, 0.03], [p1, M.yb + 0.06, 0.03], [p1, M.pt, 0.08], [p0, M.pt, 0.08]], 0.04, q);
  const direita = T === 'urbano' ? L.filter((_, i) => i !== 3) : L;
  const Rj = direita.filter((v) => v.every((e) => e[0] < p0 - 0.03 || e[0] > p1 + 0.03));
  if (esc) Rj.push(rpoly([[2.34, J0 - 0.02], [fim + 0.26, J0 - 0.1], [fim, topoM], [2.34, topoM]], 0.08, q));
  // segunda porta do urbano, no meio
  const p2: [number, number] | null = T === 'urbano' ? [-1.3, -0.2] : null;
  if (p2) for (const c of [-1.02, -0.48]) Rj.push(rpoly([[c - 0.19, 0.86], [c + 0.19, 0.86], [c + 0.19, 2.6], [c - 0.19, 2.6]], 0.12, q));
  b.warp = curvar;
  b.mud = { y0: 0.3, y1: 0.95, k: 0.42 };
  hull(b, {
    sil: arcos(sil, M.yb, M.r, Ra, eixos, b.far ? 5 : b.lo ? 10 : 22), hw: w, r: 0.13, t: 0.05, color: base, surf: VERNIZ,
    inner: 0xd6d1c4, innerSurf: [0.8, 0, 0, 0], innerK: 0.12, cz: 0, glass: b.lo ? 0x0d1418 : 0x141e23, glassA: b.lo ? 0.94 : 0.62, seal: 0x0c0d0f,
    left: [...L, motor], right: b.far ? Rj : Rj, vaos: b.far ? [] : [vaoPorta],
    open: [{ by: 'y', a: M.pb[0], b: M.pb[1], side: 'f', hx: M.pbx, cor: b.lo ? 0x17242b : 0x2b3c44, alfa: b.lo ? 0.9 : 0.36 }, { by: 'y', a: M.tras[0], b: M.tras[1], side: 'b', hx: w - 0.24 }, ...(b.far ? [] : [{ by: 'y' as const, a: 0.78, b: 1.46, side: 'b' as const, hx: 0.8, bare: true }])],
  });
  b.warp = null;
  if (b.far) b.use(S.plastic, 0x101416).box(0.02, M.pt - M.yb - 0.1, p1 - p0, -w - 0.01, (M.pt + M.yb) / 2, (p0 + p1) / 2, 0);
  // túnel das rodas
  b.use(S.rubber, 0x0f1011);
  for (const c of eixos) b.surf((u, k) => { const a = -0.12 + (Math.PI + 0.24) * u; return [(k * 2 - 1) * (w - 0.03), M.r + Math.sin(a) * (Ra - 0.004), c - Math.cos(a) * (Ra - 0.004)]; }, b.far ? 5 : b.lo ? 10 : 20, 1, { two: 0.003, crease: 60 });

  /* ---------------- pintura ---------------- */
  const zt = sil[0][0] + 0.16;
  const topoP = esc ? 0 : M.H - 0.34;
  for (const s of [1, -1]) {
    if (esc) {
      lateral(s, zt, zf - 1.1, () => J0 - 0.42, () => J0 - 0.12, 0x15171a);
      continue;
    }
    if (desenho === 0) {
      const o = (z: number) => mix(0.5, J0 - 0.34, Math.pow((z - zt) / (zf - zt), 0.6));
      lateral(s, zt, zf - 0.75, o, (z) => mix(topoP, J0 - 0.1, macio(V[0] - 0.55, V[0] - 0.05, z)), A);
      lateral(s, zt + 1.6, zf - 0.55, (z) => o(z) - 0.17, (z) => o(z) - 0.06, C);
    } else if (desenho === 1) {
      lateral(s, zt, zf - 0.6, () => 1.02, () => J0 - 0.12, A);
      lateral(s, zt, zf - 0.6, () => 0.9, () => 0.97, C);
      lateral(s, zt, V[0] - 0.06, () => J0 - 0.12, () => topoP, A);
    } else for (const [a, l, cor] of [[V[0] - 0.4, 1.5, A], [V[0] + 1.35, 0.35, C], [V[0] + 2.0, 0.16, A]] as const) {
      const t = 0.75;
      lateral(s, a, a + l + t, (z) => mix(M.yb, J0 - 0.1, macio(a + l, a + l + t, z)), (z) => mix(M.yb, J0 - 0.1, macio(a, a + t, z)), cor);
    }
  }
  /* ---------------- laterais ---------------- */
  for (const s of [1, -1]) b.at(0, 0, 0, () => {
    const x = s * (w + (b.lo ? 0.016 : 0.009));
    if (b.far) return;
    // faixa preta de vidro colado: colunas entre as janelas
    b.use(VERNIZ, 0x0b0d0f);
    for (const z of V.slice(0, -1)) if (!(s < 0 && p2 && z > p2[0] - 0.2 && z < p2[1] + 0.2)) b.box(0.012, J1 - J0 + 0.02, 0.1, x - s * 0.004, (J0 + J1) / 2, z, 0);
    // janela de correr em cima e friso cromado fino em volta
    for (const v of s > 0 ? L : direita) {
      const a = Math.min(...v.map((e) => e[0]));
      const c = Math.max(...v.map((e) => e[0]));
      if (s < 0 && c > p0) continue;
      if (T !== 'onibus') b.use(S.steel, 0x8c9296).box(0.014, 0.022, c - a - 0.04, x - s * 0.02, J1 - 0.28, (a + c) / 2, 0).box(0.014, 0.26, 0.018, x - s * 0.02, J1 - 0.14, (a + c) / 2, 0);
    }
    // friso de alumínio na cintura, saia com emendas, faixa refletiva, luzes laterais
    b.use(ALU, 0xaeb4b8);
    const faixas = (y: number, h: number, z0: number, z1: number) => { for (const [a, c] of s < 0 ? [[z0, p0 - 0.04], [p1 + 0.04, z1]] : [[z0, z1]]) if (c - a > 0.1) b.box(0.014, h, c - a, x, y, (a + c) / 2, 0); };
    if (!esc) faixas(J0 - 0.1, 0.018, zt, M.zq);
    b.use(S.rubber, 0x0d0e10);
    const emendas = M.malas ? [] : V.filter((_, i) => i % 2 === 0);
    for (const z of emendas) if (eixos.every((e) => Math.abs(e - z) > Ra + 0.1) && !(s < 0 && z > p0 - 0.1 && z < p1 + 0.1)) b.box(0.006, J0 - 0.62, 0.01, x, (J0 + 0.42) / 2 - 0.02, z, 0);
    if (M.malas) for (const z of M.malas) {
      const l = z < -1 ? 0.98 : 1.3;
      const y1 = M.piso - 0.04;
      b.use(S.rubber, 0x0d0e10);
      for (const e of [1, -1]) b.box(0.008, y1 - 0.46, 0.014, x, (y1 + 0.46) / 2, z + (e * l) / 2, 0);
      b.box(0.008, 0.014, l, x, y1, z, 0).box(0.008, 0.014, l, x, 0.46, z, 0);
      b.use(ALU, 0xd5d9db).box(0.022, 0.05, 0.17, x + s * 0.008, 0.6, z, perto ? 0.008 : 0).use(S.rubber, 0x15171a).box(0.012, 0.03, 0.09, x + s * 0.02, 0.6, z, 0);
    }
    for (let z = zt + 0.5, i = 0; z < zf - 0.9; z += 0.62, i++) {
      if (eixos.some((e) => Math.abs(e - z) < Ra + 0.2) || (s < 0 && z > p0 - 0.2 && z < p1 + 0.2)) continue;
      b.light(0xc4281c, 0.24).box(0.008, 0.05, 0.16, x, 0.47, z, 0).light(0xf4f1e8, 0.24).box(0.008, 0.05, 0.16, x, 0.47, z + 0.16, 0);
      if (i % 3 === 1) b.light(K.amber, 0.55).box(0.018, 0.045, 0.1, x + s * 0.004, 0.6, z + 0.08, perto ? 0.008 : 0);
    }
    // borda da caixa de roda e para-barro
    for (const z of eixos) {
      b.use(S.rubber, 0x101113).surf((u, k) => { const a = -0.1 + (Math.PI + 0.2) * u; const r = Ra + k * 0.04; return [s * (w + 0.012 + 0.012 * Math.sin(k * Math.PI)), M.r + Math.sin(a) * r, z - Math.cos(a) * r]; }, b.lo ? 12 : 30, b.lo ? 1 : 2, { two: 0.004 });
      b.use(S.rubber, 0x141517).box(0.42, 0.34, 0.016, s * (w - 0.3), 0.33, z - Ra - 0.05, 0);
    }
    // retrovisor de braço: desce da quina de cima, casca redonda e espelho virado para trás
    const yt = Math.min(M.H - 0.42, M.pb[1] - 0.05);
    const xz = em(s * (w - 0.1), yt);
    const zr = xz + (esc ? 0.3 : 0.42);
    b.use(S.plastic, 0x141618).tube([[s * (w - 0.12), yt, xz - 0.12], [s * (w + 0.1), yt + 0.02, xz + 0.12], [s * (w + 0.2), yt - 0.08, zr], [s * (w + 0.2), yt - 0.24, zr + 0.02]], 0.026, perto ? 9 : 8, perto ? 7 : 4);
    b.use(VERNIZ, 0x141618).box(0.23, 0.46, 0.13, s * (w + 0.2), yt - 0.45, zr + 0.02, perto ? 0.055 : 0.04);
    b.fine(() => b.use([0.03, 1, 0, 0], 0xb8c4cc).box(0.18, 0.4, 0.006, s * (w + 0.2), yt - 0.45, zr - 0.047, 0.002));
  });

  /* ---------------- frente ---------------- */
  const [g0, g1] = M.grade;
  const yFar = M.farol;
  if (b.far) {
    b.use(S.plastic, 0x101214);
    curva(0.5, [[g0, 0.01], [g1, 0.01]], 1);
    for (const s of [1, -1]) b.light(0xf6f3e6, 0.45).box(0.36, 0.16, 0.04, s * (w - 0.38), yFar, em(w - 0.38, yFar) + 0.01, 0, 0, s * giro(w - 0.38, yFar));
  } else {
    // borracha em volta do para-brisa e coluna do meio
    b.use(S.rubber, 0x0a0b0c);
    curva(M.pbx + 0.03, [[M.pb[0] - 0.03, 0.006], [M.pb[0] + 0.02, 0.008]], 1);
    curva(M.pbx + 0.03, [[M.pb[1] - 0.02, 0.008], [M.pb[1] + 0.03, 0.006]], 1);
    const N = b.lo ? 3 : 7;
    for (let i = 0; i < N; i++) {
      const ya = mix(M.pb[0], M.pb[1], i / N);
      const yb = mix(M.pb[0], M.pb[1], (i + 1) / N);
      b.bar([0, ya, em(0, ya) + 0.002], [0, yb, em(0, yb) + 0.002], 0.018, 5);
    }
    // grade: fundo preto e lâminas da cor da lataria, com filete claro
    const gx = w * (esc ? 0.42 : 0.5);
    b.use(S.plastic, 0x07080a);
    curva(gx + 0.03, [[g0 - 0.02, 0.004], [g1 + 0.02, 0.004]], 1);
    const nl = b.lo ? 5 : 7;
    for (let i = 0; i < nl; i++) {
      const y = mix(g0 + 0.03, g1 - 0.03, i / (nl - 1));
      b.use(VERNIZ, base);
      curva(gx - 0.03 * Math.abs(i - (nl - 1) / 2), [[y - 0.024, 0.008], [y - 0.012, 0.05], [y + 0.012, 0.055], [y + 0.026, 0.008]], 1);
    }
    b.use(ALU, 0xc9ced1);
    curva(gx + 0.05, [[g1 + 0.035, 0.008], [g1 + 0.05, 0.03], [g1 + 0.065, 0.008]], 1);
    // quatro faróis redondos em concha preta, pisca na quina, neblina no para-choque
    for (const s of [1, -1]) {
      const [xa, xb] = esc ? [w - 0.56, w - 0.32] : [w - 0.55, w - 0.29];
      const xc = (xa + xb) / 2;
      const ry = s * giro(xc, yFar);
      b.use(VERNIZ, 0x090a0c).at(s * xc, yFar, em(xc, yFar) - 0.012, () => b.face(rpoly([[-0.27, -0.13], [0.27, -0.13], [0.27, 0.13], [-0.27, 0.13]], 0.12, q), 0.05, 0, 0, 0, perto ? 0.012 : 0), 0, ry);
      for (const [x, r] of [[xa, 0.092], [xb, 0.1]]) {
        const z = em(x, yFar) + 0.022;
        b.at(s * x, yFar, z, () => {
          b.use([0.06, 1, 0, 0], 0xe8ecee).lathe([[0, -0.07], [r * 0.5, -0.055], [r * 0.85, -0.02], [r, 0.016], [r * 1.08, 0.018], [r * 1.1, 0]], 'z', 0, 0, 0, L_(b, 24));
          b.light(0xfffaf0, 0.85).ball(r * 0.36, 0, 0, -0.012, L_(b, 14), 1, 1, 0.7);
          b.fine(() => {
            b.glass(0xf4faff, 0.12).lathe([[r, 0.016], [r * 0.7, 0.036], [0, 0.046]], 'z', 0, 0, 0, 24);
            b.light(0xeaf4ff, 0.75);
            for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; b.box(0.012, 0.006, 0.004, Math.cos(a) * r * 0.93, Math.sin(a) * r * 0.93, 0.018, 0, 0, 0, a); }
          });
        }, 0, s * giro(x, yFar));
      }
      const xp = w - 0.09;
      b.light(K.amber, 0.45).box(0.1, 0.16, 0.05, s * xp, yFar, em(xp, yFar) + 0.004, perto ? 0.018 : 0, 0, s * giro(xp, yFar));
      const xn = w - 0.42;
      lamp(b, s * xn, M.yb + 0.16, em(xn, M.yb + 0.16) + 0.075, 0.052, { ry: s * giro(xn, M.yb + 0.16), k: 0.8 });
    }
    // para-choque de quina redonda, com boca e filete
    b.use(VERNIZ, base);
    curva(w - 0.012, [[M.yb + 0.01, -0.06], [M.yb + 0.015, 0.035], [M.yb + 0.05, 0.06], [M.yb + 0.24, 0.062], [M.yb + 0.275, 0.04], [M.yb + 0.28, 0]], 1);
    b.use(S.plastic, 0x0c0d0f);
    curva(0.62, [[M.yb + 0.07, 0.066], [M.yb + 0.21, 0.068]], 1);
    // limpadores em pé
    const yl = M.pb[0] - 0.02;
    for (const s of [1, -1]) {
      const x0 = s * (esc ? 0.18 : 0.26);
      const y1 = mix(M.pb[0], M.pb[1], 0.52);
      b.use(S.plastic, 0x0b0c0d).cyl(0.03, 0.04, 'z', x0, yl, em(x0, yl) + 0.025, 10, 0).bar([x0, yl, em(x0, yl) + 0.045], [x0 + s * 0.05, y1 - 0.2, em(x0, y1 - 0.2) + 0.05], 0.011, 6).bar([x0 + s * 0.03, yl + 0.14, em(x0, yl + 0.14) + 0.022], [x0 + s * 0.07, y1, em(x0, y1) + 0.022], 0.009, 5);
    }
    // luzes de posição na testa
    if (!esc) for (const s of [1, -1]) b.light(0xf4f1e8, 0.5).cyl(0.04, 0.02, 'z', s * (w - 0.24), M.H - 0.3, em(w - 0.24, M.H - 0.3) + 0.01, L_(b, 12), 0);
    b.use(S.plastic, 0xf0eee6).box(0.42, 0.13, 0.012, 0, M.yb + 0.14, face(M.yb + 0.14, 1) + 0.075, 0.003).decal('plate', 0.4, 0.13, 0, M.yb + 0.14, face(M.yb + 0.14, 1) + 0.083);
  }
  if (esc) {
    // capô curto: vinco, friso e trincos
    b.use(S.rubber, 0x15171a);
    if (!b.far) for (const s of [1, -1]) b.bar([s * 0.56, 1.215, 3.98], [s * 0.7, 1.41, 3.46], 0.008, 4);
    for (const s of [1, -1]) b.light(K.amber, 0.45).box(0.16, 0.1, 0.05, s * 0.86, M.H - 0.18, em(0.8, M.H - 0.18) + 0.02, 0).light(K.red, 0.4).box(0.16, 0.1, 0.05, s * 0.8, M.H - 0.24, em(0.8, M.H - 0.24, -1) - 0.015, 0);
  }

  /* ---------------- traseira ---------------- */
  for (const s of [1, -1]) {
    const x = w - 0.17;
    b.use(S.plastic, 0x0d0e10).box(0.22, 0.78, 0.04, s * x, 1.2, em(x, 1.2, -1) - 0.004, 0);
    if (b.far) b.light(K.red, 0.4).box(0.16, 0.5, 0.03, s * x, 1.2, em(x, 1.2, -1) - 0.03, 0);
    else for (const [y, c] of [[1.45, K.red], [1.2, K.amber], [0.95, K.red]] as const) {
      b.use([0.1, 1, 0, 0], 0xd9dddf).lathe([[0.1, 0.006], [0.1, -0.02], [0.088, -0.022]], 'z', s * x, y, em(x, y, -1) - 0.026, L_(b, 20));
      b.light(c, 0.42).lathe([[0, -0.03], [0.06, -0.026], [0.09, -0.012], [0.09, 0]], 'z', s * x, y, em(x, y, -1) - 0.026, L_(b, 20));
    }
  }
  b.use(VERNIZ, base);
  curva(w - 0.012, [[M.yb + 0.3, 0], [M.yb + 0.27, 0.05], [M.yb + 0.05, 0.06], [M.yb + 0.01, 0.03]].reverse() as P2[], -1);
  b.light(K.red, 0.35).box(0.7, 0.05, 0.03, 0, M.H - 0.34, face(M.H - 0.34, -1) - 0.012, 0);
  if (!b.far) {
    const zp = face(M.yb + 0.16, -1) - 0.072;
    b.use(S.plastic, 0xf0eee6).box(0.42, 0.13, 0.012, 0, M.yb + 0.16, zp, 0.003).decal('plate', 0.4, 0.13, 0, M.yb + 0.16, zp - 0.008, Math.PI);
    // vão do motor: cofre preto, bloco, cárter, polias com correia, radiador e mangueira
    const zc = face(1.1, -1);
    b.use(S.iron, 0x15171a).box(1.7, 0.03, 0.9, 0, 0.74, zc + 0.5, 0).box(1.7, 0.78, 0.03, 0, 1.12, zc + 0.95, 0);
    b.fine(() => {
      b.use(S.iron, 0x6d7a80).box(0.72, 0.5, 0.5, 0.1, 1.02, zc + 0.6, 0.04).use(S.iron, 0x394146).box(0.78, 0.09, 0.42, 0.1, 1.31, zc + 0.6, 0.02);
      for (let i = 0; i < 3; i++) b.use(S.steel, 0x9aa2a6).box(0.18, 0.07, 0.34, -0.14 + i * 0.24, 1.38, zc + 0.6, 0.02);
      for (const [x, y, r] of [[-0.06, 0.92, 0.12], [0.26, 1.02, 0.09], [0.1, 1.24, 0.07]]) b.use(S.steel, 0xa9afb2).cyl(r, 0.05, 'z', x, y, zc + 0.32, 20, 0.006).use(S.rubber, 0x101113).cyl(r * 1.05, 0.02, 'z', x, y, zc + 0.31, 20, 0);
      b.use(S.rubber, 0x101113).tube([[-0.18, 0.92, zc + 0.31], [0.02, 1.27, zc + 0.31], [0.17, 1.27, zc + 0.31], [0.36, 1.02, zc + 0.31], [-0.02, 0.8, zc + 0.31]], 0.012, 5, 4);
      b.use(ALU, 0x7f878b).box(0.42, 0.56, 0.08, -0.56, 1.1, zc + 0.36, 0.01).use(S.rubber, 0x16181a).tube([[-0.5, 1.36, zc + 0.36], [-0.3, 1.46, zc + 0.4], [-0.1, 1.34, zc + 0.5]], 0.035, 9, 5).tube([[-0.5, 0.86, zc + 0.36], [-0.3, 0.8, zc + 0.36], [-0.1, 0.86, zc + 0.44]], 0.03, 8, 4);
      b.use(S.paint, 0xc4281c).cyl(0.055, 0.2, 'y', 0.56, 1.0, zc + 0.36, 14, 0.01).use(S.plastic, 0xe6e2d4).box(0.16, 0.2, 0.14, 0.62, 1.32, zc + 0.42, 0.03);
    });
  }
  /* ---------------- teto ---------------- */
  if (M.ar) b.use(S.plastic, 0xdfe0dc).loft([[-2.9, 0.62, 0], [-2.5, 0.9, 0.19], [-0.2, 0.9, 0.21], [0.35, 0.62, 0]].map(([z, h, y]) => [[-h - 0.06, M.H - 0.06, z], [-h, M.H + y * 0.75, z], [-h * 0.7, M.H + y, z], [h * 0.7, M.H + y, z], [h, M.H + y * 0.75, z], [h + 0.06, M.H - 0.06, z]] as P3[]), 34, true);
  for (const z of M.ar ? [2.6] : esc ? [0.4] : [2.6, -2.8]) b.use(S.plastic, 0xc9cbc7).box(0.78, 0.09, 0.78, 0, M.H + 0.02, z, perto ? 0.035 : 0);

  /* ---------------- por dentro ---------------- */
  const P = M.piso;
  if (b.far) return;
  const xd = -w + 0.62;
  const zi = sil[0][0] + 1.05;
  const pisoZ = esc ? 2.5 : zf - 0.62;
  b.use(S.rubber, 0x2b2c2e).box(w * 2 - 0.12, 0.05, p0 - zi, 0, P - 0.025, (p0 + zi) / 2, 0).box(w - 0.06 - xd, 0.05, pisoZ - p0, (w - 0.06 + xd) / 2, P - 0.025, (pisoZ + p0) / 2, 0);
  // três degraus de alumínio, com espelho e antiderrapante
  const y0 = M.yb + 0.06;
  const dg = (P - y0) / 3;
  for (let i = 0; i < 3; i++) {
    const y = y0 + i * dg;
    const x = -w + 0.05 + (i * (0.57)) / 3;
    b.use(ALU, 0xb9bfc3).box(0.62 - i * 0.19, 0.03, p1 - p0 - 0.02, x + (0.62 - i * 0.19) / 2, y - 0.0, (p0 + p1) / 2, 0).box(0.02, dg, p1 - p0 - 0.02, x + 0.19, y + dg / 2, (p0 + p1) / 2, 0);
    b.use(S.rubber, 0x1a1c1e).box(0.03, 0.012, p1 - p0 - 0.03, x + 0.02, y + 0.02, (p0 + p1) / 2, 0);
    b.fine(() => { b.use(ALU, 0xdde1e3); for (let k = 0; k < 9; k++) for (const e of [0.075, 0.13]) b.box(0.03, 0.004, 0.05, x + e, y + 0.017, p0 + 0.08 + k * ((p1 - p0 - 0.16) / 8), 0, 0, (k + (e > 0.1 ? 1 : 0)) % 2 ? 0.7 : -0.7); });
  }
  b.use(ALU, 0x8f969a).box(0.6, P - y0, 0.02, -w + 0.34, (P + y0) / 2, p0 + 0.0, 0).box(0.6, P - y0, 0.02, -w + 0.34, (P + y0) / 2, p1 - 0.0, 0);
  // poltronas com encosto alto e capa clara
  const passo = 0.8;
  const cor = [0x3b4a63, 0x5a2f3c, 0x2f5548, 0x4a4650][viacao % 4];
  const zs = esc ? p0 - 0.35 : p0 - 0.55;
  const xs = esc ? [0.72, 0.3, -0.72, -0.3] : [0.92, 0.47, -0.92, -0.47];
  for (let z = zs, i = 0; z > zi + 0.55; z -= passo, i++) for (const x of xs) {
    if (p2 && x < 0 && z > p2[0] - 0.3 && z < p2[1] + 0.3) continue;
    if (b.lo) { b.use(S.leather, cor).box(0.42, 0.9, 0.16, x, P + 0.75, z - 0.24, 0); continue; }
    b.use(S.leather, cor).box(0.42, 0.13, 0.44, x, P + 0.44, z, 0.045).box(0.42, 0.76, 0.12, x, P + 0.8, z - 0.24, 0.05, -0.14);
    b.use(S.leather, 0xe4ddcf).box(0.3, 0.18, 0.012, x, P + 1.06, z - 0.21, 0.004, -0.14);
    b.use(S.plastic, 0x1c1e20).box(0.36, 0.34, 0.3, x, P + 0.2, z, 0.02);
    if (Math.abs(x) < 0.6) b.use(S.chrome, 0xc9ced1).tube([[x - 0.15, P + 1.16, z - 0.31], [x, P + 1.25, z - 0.33], [x + 0.15, P + 1.16, z - 0.31]], 0.013, 6, 4);
  }
  // cortina recolhida nas colunas, luz de teto, barra e porta-pacotes
  if (perto) {
    if (T === 'onibus') { b.use(S.leather, 0x7a4a3c); for (const s of [1, -1]) for (const z of V.slice(1, -1)) for (const e of [0.12, 0.16, -0.12, -0.16]) b.box(0.025, J1 - J0 + 0.05, 0.05, s * (w - 0.08), (J0 + J1) / 2, z + e, 0.01); }
    b.light(0xfff2d8, 0.7).box(0.12, 0.02, p0 - zi - 0.4, 0, M.H - 0.1, (p0 + zi) / 2, 0);
    for (const s of [1, -1]) b.use(S.chrome, 0xc9ced1).bar([s * 0.3, M.H - 0.32, zi + 0.3], [s * 0.3, M.H - 0.32, p0 - 0.1], 0.016, 7);
    if (T !== 'urbano') b.use(S.plastic, 0xc9c4b6).both(() => b.box(0.36, 0.05, p0 - zi - 0.6, w - 0.26, J1 + 0.16, (p0 + zi) / 2 - 0.1, 0.012));
    else { b.use(S.chrome, 0xe0b020); for (const z of [p0 - 0.12, 1.7, 0.2, -1.6, -3.4]) for (const s of [1, -1]) b.bar([s * 0.3, P, z], [s * 0.3, M.H - 0.3, z], 0.016, 8); }
    // posto do motorista: banco alto, painel em concha, volante deitado, capô do motor, barra, divisória com cortina
    const zM = M.mot;
    const xM = esc ? 0.5 : 0.72;
    const hip = P + 0.52;
    const zd = Math.min(em(xM, P + 0.75) - 0.42, zM + 0.92);
    seat(b, xM, P, zM - 0.04, { color: 0x1e2022, base: hip - P - 0.115, arms: true });
    b.use(S.leather, 0x24262a).box(0.32, 0.24, 0.1, xM, hip + 0.82, zM - 0.36, 0.045, -0.12);
    b.use(S.leather, 0x7a2f8a).bar([xM + 0.2, hip + 0.72, zM - 0.27], [xM - 0.14, hip + 0.08, zM + 0.06], 0.014, 4);
    const volta = (hx0: number, hx1: number, z0: number, y0: number, y1: number) => b.surf((u, v) => { const x = mix(hx0, hx1, u); return [x, y1 - Math.pow(1 - v, 3) * 0.05 - (1 - Math.sin((v * Math.PI) / 2)) * 0, mix(z0, em(x, y1) - 0.06, v)]; }, 14, 6, { two: 0.03, crease: 50 }).surf((u, v) => { const x = mix(hx0, hx1, u); return [x, mix(y0, y1 - 0.05, v), z0 + 0.16 * Math.sin((1 - v) * 1.4)]; }, 14, 5, { two: 0.03, crease: 50 });
    b.use(S.plastic, 0x17191b);
    const yP = Math.min(M.pb[0] - 0.02, P + 0.86);
    volta(esc ? -0.9 : -0.36, w - 0.1, zd, P, yP);
    b.use(S.plastic, 0x0e1012).box(0.44, 0.17, 0.2, xM, yP + 0.03, zd + 0.1, 0.05, -0.5);
    for (const [x, r] of [[-0.12, 0.052], [0, 0.06], [0.12, 0.052]]) b.light(0xe8f0f2, 0.5).at(xM + x, yP + 0.055, zd + 0.0, () => b.cyl(r, 0.006, 'z', 0, 0, 0.0, 18, 0).use(S.plastic, 0x111214).cyl(r * 0.82, 0.008, 'z', 0, 0, -0.002, 18, 0).light(0xff5a2a, 0.9).box(0.006, r * 0.7, 0.01, 0, r * 0.25, -0.003, 0, 0, 0, x * 5), -0.5, 0);
    for (let i = 0; i < 6; i++) b.light([0x9fe0c0, 0xf0b040, 0xc4281c][i % 3], 0.6).box(0.03, 0.02, 0.008, xM - 0.46 + (i % 3) * 0.05, yP - 0.09 - Math.floor(i / 3) * 0.05, zd - 0.012, 0);
    b.use(S.plastic, 0x141618).bar([xM, P + 0.06, zd + 0.12], [xM, yP - 0.02, zd - 0.14], 0.045, 10);
    steering(b, xM, yP + 0.03, zd - 0.17, 0.235, -1.12);
    // alavanca, freio de mão, cortininha de sol, retrovisor de dentro
    b.use(S.chrome, 0xc9ced1).tube([[xM - 0.42, P, zM + 0.4], [xM - 0.44, P + 0.4, zM + 0.36], [xM - 0.36, P + 0.72, zM + 0.3]], 0.014, 7, 4).use(S.plastic, 0x111214).ball(0.035, xM - 0.36, P + 0.74, zM + 0.3, 12);
    b.use(S.plastic, 0x1c1e21).box(w - 0.3, 0.2, 0.02, 0.5, M.pb[1] - (esc ? 0.12 : 0.42), em(0.5, M.pb[1] - 0.42) - 0.16, 0.006, 0.25).box(0.34, 0.13, 0.03, -0.02, M.pb[1] - (esc ? 0.16 : 0.46), em(0, M.pb[1] - 0.46) - 0.2, 0.012);
    if (!esc) {
      // capô do motor da frente, alto e redondo, com a barra de apoio que o contorna
      b.use(S.plastic, 0x232629).plate(rpoly([[p0 - 0.02, P - 0.02, 0.02], [zd + 0.24, P - 0.02, 0.02], [zd + 0.16, P + 0.56, 0.16], [p0 + 0.16, P + 0.5, 0.24]], 0.1, 8), 0.62, 0.06, 0, 0, 0.13);
      b.use(S.plastic, 0x1a1c1e).tube([[-0.27, P + 0.28, p0 + 0.1], [-0.29, P + 0.78, p0 + 0.12], [-0.29, P + 0.86, p0 + 0.2], [-0.29, P + 0.86, p0 + 0.62], [-0.29, P + 0.78, p0 + 0.7], [-0.27, P + 0.4, p0 + 0.72]], 0.021, 10, 6);
    }
    b.use(S.plastic, 0xb9b3a4).box(w - 0.32, 0.86, 0.03, (w + 0.24) / 2, P + 0.43, zM - 0.52, 0.01).use(S.chrome, 0xc9ced1).bar([0.24, P, zM - 0.52], [0.24, M.H - 0.12, zM - 0.52], 0.018, 8).bar([0.24, P + 1.5, zM - 0.52], [w - 0.1, P + 1.5, zM - 0.52], 0.012, 6);
    b.use(S.leather, 0x6a2a3a);
    for (let i = 0; i < 6; i++) b.box(0.05, 0.62, 0.03, w - 0.14 - i * 0.055, P + 1.18, zM - 0.52 + (i % 2) * 0.02, 0.012);
    // corrimão da porta: um tubo dobrado de cada lado do vão
    b.use(S.chrome, 0xd6dadc);
    for (const z of [p0 + 0.09, p1 - 0.09]) b.tube([[-w + 0.7, P - 0.02, z], [-w + 0.68, P + 0.5, z], [-w + 0.5, P + 0.86, z], [-w + 0.3, P + 0.6, z], [-w + 0.24, y0 + 0.36, z]], 0.017, 10, 6);
    b.light(0xfff2d8, 0.8).box(0.5, 0.02, 0.2, -0.55, M.H - 0.1, (p0 + p1) / 2, 0);
    driver(b, xM, hip + 0.02, zM - 0.02, [xM, yP + 0.02, zd - 0.17], id);
  }
}
/** uma folha da porta, com o eixo na dobradiça em z = 0 e a folha crescendo para +z·lado */
function folha(b: Mb, M: Molde, base: number, lado: number): void {
  const l = (M.porta[1] - M.porta[0]) / 2 - 0.03;
  const y0 = M.yb + 0.08;
  const y1 = M.pt - 0.04;
  const q = b.lo ? 3 : 7;
  const P = (a: number, c: number, r: number, y: number, Y: number): P2[] => rpoly([[lado * a, y], [lado * c, y], [lado * c, Y], [lado * a, Y]], r, q);
  const v = P(0.09, l - 0.08, 0.13, y0 + 0.44, y1 - 0.12);
  b.use(VERNIZ, base).plate(P(0, l, 0.03, y0, y1), 0.036, 0, 0, 0, b.lo ? 0 : 0.006, [v]);
  b.use(S.rubber, 0x0b0c0d).plate(P(0.07, l - 0.06, 0.15, y0 + 0.42, y1 - 0.1), 0.044, 0, 0, 0, 0, [v]).box(0.03, y1 - y0, 0.02, 0, (y0 + y1) / 2, lado * (l + 0.008), 0);
  b.glass(0x16232a, b.lo ? 0.85 : 0.5).plate(v, 0.01, 0, 0, 0, 0);
  b.fine(() => {
    b.use(S.chrome, 0xd9dddf).tube([[0.03, y0 + 0.5, lado * (l - 0.05)], [0.075, y0 + 0.62, lado * (l - 0.05)], [0.075, y0 + 1.18, lado * (l - 0.05)], [0.03, y0 + 1.3, lado * (l - 0.05)]], 0.013, 8, 5);
    b.use(ALU, 0xaeb4b8).box(0.004, 0.16, l - 0.08, -0.021, y0 + 0.14, (lado * l) / 2, 0);
    for (const y of [y0 + 0.2, y1 - 0.2]) b.use(S.steel, 0x7d8488).cyl(0.018, 0.12, 'y', 0.012, y, 0, 10, 0);
  });
}
/** tampa traseira do motor, com o eixo em cima (y = 0) e a chapa para baixo */
function tampa(b: Mb, base: number): void {
  b.use(VERNIZ, base).box(1.62, 0.69, 0.035, 0, -0.345, 0, b.lo ? 0 : 0.014);
  b.use(S.plastic, 0x0c0d0f).box(1.3, 0.44, 0.012, 0, -0.33, -0.018, 0);
  const n = b.lo ? 5 : 9;
  for (let i = 0; i < n; i++) b.use(VERNIZ, base).box(1.28, 0.022, 0.03, 0, -0.14 - (i * 0.39) / (n - 1), -0.026, 0, 0.6);
  b.use(S.chrome, 0xc9ced1).box(0.16, 0.035, 0.03, 0, -0.62, -0.03, b.lo ? 0 : 0.008);
}

/* ------------------------------ roda ------------------------------ */
const RODA = new Map<string, THREE.BufferGeometry>();
/** pneu com friso e ombro, aro de alumínio polido furado, calota do cubo e porcas; funda = roda de trás, disco para dentro */
function roda(b: Mb, r: number, w: number, funda: boolean): void {
  const h = w / 2;
  const ri = r * 0.6;
  const duplo = funda ? [h * 0.55, -h * 0.55] : [0];
  const t = funda ? h * 0.44 : h;
  for (const x of duplo) b.use(S.rubber, 0x17181a).lathe([[ri * 0.98, -t * 0.86], [r * 0.74, -t], [r * 0.88, -t * 0.97], [r * 0.965, -t * 0.82], [r * 0.995, -t * 0.5], ...(b.lo ? [] : ([[r, -t * 0.36], [r * 0.97, -t * 0.33], [r * 0.97, -t * 0.27], [r, -t * 0.24], [r, t * 0.24], [r * 0.97, t * 0.27], [r * 0.97, t * 0.33], [r, t * 0.36]] as P2[])), [r * 0.995, t * 0.5], [r * 0.965, t * 0.82], [r * 0.88, t * 0.97], [r * 0.74, t], [ri * 0.98, t * 0.86]], 'x', x, 0, 0, b.far ? 44 : b.lo ? 52 : 40);
  const X = h;
  const d = funda ? h * 0.12 : h * 0.7;
  b.use(ALU, 0xd9dde0).lathe([[0, d], [ri * 0.5, d], [ri * 0.62, d + 0.012], [ri * 0.84, d - 0.004], [ri * 0.9, d + 0.02], [ri * 0.94, X * 0.9], [ri * 1.03, X * 0.96], [ri * 1.05, X * 0.9], [ri * 1.0, X * 0.8]].reverse() as P2[], 'x', 0, 0, 0, b.far ? 36 : b.lo ? 46 : 36);
  b.use(S.iron, 0x1b1d1f).cyl(ri * 0.95, w * 0.7, 'x', -h * 0.28, 0, 0, b.lo ? 30 : 20, 0);
  if (b.far) return;
  const nf = 10;
  for (let i = 0; i < nf; i++) b.at(0, 0, 0, () => {
    b.use(S.rubber, 0x08090a).cyl(ri * 0.092, 0.012, 'x', d + 0.004, ri * 0.74, 0, b.lo ? 16 : 14, 0);
    b.fine(() => b.use(S.chrome, 0xe4e8ea).cyl(ri * 0.045, 0.05, 'x', d + 0.02, ri * 0.4, 0, 6, 0.004));
  }, (i / nf) * Math.PI * 2, 0, 0);
  b.use(S.chrome, 0xd9dddf).lathe([[ri * 0.3, d], [ri * 0.29, d + 0.035], [ri * 0.24, d + 0.075], [ri * 0.12, d + 0.09], [0, d + 0.09]].reverse() as P2[], 'x', 0, 0, 0, b.lo ? 30 : 22);
}

/* ------------------------------ troca pontilhada ------------------------------ */
const DUR = 0.35;
let mats: Map<THREE.Material, THREE.Material> | null = null;
/** cópia do material que aceita a troca pontilhada (o original serve o jogo todo) */
function pontilha(m: THREE.Material): THREE.Material {
  mats ??= new Map();
  let c = mats.get(m);
  if (!c) {
    c = m.clone();
    c.onBeforeCompile = m.onBeforeCompile;
    c.customProgramCacheKey = m.customProgramCacheKey;
    mats.set(m, fadeMaterial(c));
  }
  return c;
}
/** níveis de distância que se trocam com pontilhado, por tempo: nada de estalo */
export class Troca extends THREE.LOD {
  private f: THREE.InstancedBufferAttribute[] = [];
  private agora = -1;
  private sai = -1;
  private t0 = 0;
  poe(o: THREE.Object3D[], d: number): this {
    const g = new THREE.Group();
    const a = new THREE.InstancedBufferAttribute(new Float32Array(1), 1);
    a.setUsage(THREE.DynamicDrawUsage);
    for (const m of o) {
      const q = m as THREE.Mesh;
      q.geometry.setAttribute('aFade', a);
      q.material = pontilha(q.material as THREE.Material);
      g.add(q);
    }
    this.f.push(a);
    this.addLevel(g, d, 0.08);
    return this;
  }
  override update(cam: THREE.Camera): void {
    A_.setFromMatrixPosition(cam.matrixWorld);
    const d = A_.distanceTo(B_.setFromMatrixPosition(this.matrixWorld)) / ((cam as THREE.PerspectiveCamera).zoom || 1);
    const l = this.levels;
    let i = l.length - 1;
    while (i > 0 && d < l[i].distance * (this.agora >= i ? 0.92 : 1)) i--;
    const t = performance.now() / 1000;
    if (i !== this.agora) {
      this.sai = this.agora < 0 || Math.abs(i - this.agora) > 1 ? -1 : this.agora;
      this.agora = i;
      this.t0 = t;
    }
    const k = this.sai < 0 ? 1 : Math.min(1, (t - this.t0) / DUR);
    if (k >= 1) this.sai = -1;
    l.forEach((v, j) => {
      v.object.visible = j === i || j === this.sai;
      const e = j === i ? (k < 1 ? Math.max(0.02, k) : 0) : j === this.sai ? -Math.max(0.02, k) : 0;
      const a = this.f[j];
      if (a.array[0] !== e) (a.array[0] = e), (a.needsUpdate = true);
    });
  }
}
const A_ = new THREE.Vector3();
const B_ = new THREE.Vector3();
/** o completo só a poucos metros; médio até ~60 m; silhueta depois */
export function niveis(fn: (b: Mb) => void, cut = 0.1, perto = lod() ? 13 : 24, longe = 60): Troca {
  const T = new Troca();
  for (const l of [0, 1, 2] as const) {
    const b = new Mb(l, cut);
    fn(b);
    T.poe(b.build(), [0, perto, longe][l]);
  }
  return T;
}

/* ------------------------------ letreiros ------------------------------ */
const DESTINO = ['GOIÂNIA', 'CUIABÁ', 'BELÉM', 'CAMPO GRANDE', 'PORTO ALEGRE', 'FEIRA DE SANTANA', 'CASCAVEL', 'MONTES CLAROS'];
const LINHA = ['204 CENTRO', '318 RODOVIÁRIA', '107 VILA NOVA', '512 MERCADO', '226 HOSPITAL', '431 DISTRITO', '119 PRAÇA', '640 TERMINAL'];
let placa: THREE.Material | null = null;
/** uma textura só para todos: destinos e linhas em luz âmbar, nome das viações e ESCOLAR */
function matPlaca(): THREE.Material {
  if (placa) return placa;
  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 2048;
  const x = cv.getContext('2d')!;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const t = (s: string, cx: number, cy: number, h: number, mw: number, cor: string, f: string) => { x.font = `${f} ${h}px Fredoka, system-ui, sans-serif`; x.fillStyle = cor; x.fillText(s, cx, cy, mw); };
  [...DESTINO, ...LINHA].forEach((d, i) => {
    const X = (i % 2) * 512;
    const Y = (i >> 1) * 80;
    x.fillStyle = '#060708';
    x.fillRect(X, Y, 512, 80);
    t(d, X + 256, Y + 43, 60, 480, '#ffb52e', '700');
    x.fillStyle = 'rgba(6,7,8,.55)';
    for (let k = 0; k < 512; k += 5) x.fillRect(X + k, Y, 1.4, 80);
    for (let k = 0; k < 80; k += 5) x.fillRect(X, Y + k, 512, 1.4);
  });
  VIACAO.forEach(([n, base, a, c], i) => t(n, 512, 700 + i * 110, 84, 1000, '#' + (new THREE.Color(base).getHSL({ h: 0, s: 0, l: 0 }).l > 0.5 ? a : c).toString(16).padStart(6, '0'), 'italic 700'));
  t('ESCOLAR', 512, 1500, 100, 760, '#f2b51c', '700');
  const m = new THREE.CanvasTexture(cv);
  m.colorSpace = THREE.SRGBColorSpace;
  m.anisotropy = 4;
  return (placa = new THREE.MeshLambertMaterial({ map: m, alphaTest: 0.4, emissive: 0xffffff, emissiveMap: m, emissiveIntensity: 0.45 }));
}
function letreiros(T: Tipo, M: Molde, v: number, id: number): THREE.Mesh {
  const P: number[] = [];
  const U: number[] = [];
  const I: number[] = [];
  const p = new THREE.Vector3();
  const e = new THREE.Euler();
  const poe = (w: number, h: number, x: number, y: number, z: number, ry: number, rx: number, c: [number, number, number, number]) => {
    const j = P.length / 3;
    e.set(rx, ry, 0, 'YXZ');
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      p.set((a * w) / 2, (b * h) / 2, 0).applyEuler(e);
      P.push(x + p.x, y + p.y, z + p.z);
      U.push((c[0] + ((a + 1) / 2) * c[2]) / 1024, 1 - (c[1] + ((1 - b) / 2) * c[3]) / 2048);
    }
    I.push(j, j + 1, j + 2, j, j + 2, j + 3);
  };
  const L = M.sil;
  const frente = (y: number) => { for (let i = 1; i < 6; i++) { const a = L[i], b = L[i + 1]; if (a[1] <= y && b[1] >= y) return [a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1] || 1), Math.atan2(a[0] - b[0], b[1] - a[1])]; } return [L[2][0], 0]; };
  if (T === 'escolar') {
    const n: [number, number, number, number] = [292, 1446, 440, 104];
    for (const s of [1, -1]) for (const z of s > 0 ? [-2.4, 0.4] : [-2.6, -0.2]) poe(0.98, 0.23, s * (M.hw + 0.022), M.J[0] - 0.27, z, (s * Math.PI) / 2, 0, n);
    const [z, k] = frente(2.4);
    poe(0.9, 0.17, 0, 2.38, z - 0.09, 0, -k, n);
    poe(0.8, 0.18, 0, 2.44, L[8][0] - 0.02, Math.PI, 0, n);
  } else {
    const d = (T === 'urbano' ? 8 : 0) + (id % 8);
    const y = M.pb[1] - 0.17;
    const [z, k] = frente(y);
    poe(1.62, 0.25, 0, y, z - 0.09, 0, -k, [(d % 2) * 512, (d >> 1) * 80, 512, 80]);
    const n: [number, number, number, number] = [0, 645 + (v % VIACAO.length) * 110, 1024, 110];
    const yn = (M.J[1] + M.H - 0.12) / 2;
    for (const s of [1, -1]) poe(2.9, 0.31, s * (M.hw + 0.012), yn, 0.4, (s * Math.PI) / 2, 0, n);
    poe(1.5, 0.161, 0, M.tras[0] - 0.16, L[8][0] + (T === 'urbano' ? 0.0 : 0.01), Math.PI, 0, n);
    const [zg] = frente(M.pb[0] - 0.09);
    poe(0.92, 0.099, 0, M.pb[0] - 0.09, zg + 0.012, 0, 0, n);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, matPlaca());
  m.userData.own = true;
  return m;
}

/* ------------------------------ montagem ------------------------------ */
export interface Onibus {
  root: THREE.Group;
  wheels: THREE.Object3D[];
  r: number;
  len: number;
  luz: { x: number; yf: number; zf: number; yr: number; zr: number };
  /** 0 fechada … 1 aberta */
  porta(k: number): void;
  /** pisca-alerta: quem anima chama ligando e desligando */
  alerta(liga: boolean): void;
  /** tampa do motor, atrás: 0 fechada … 1 aberta */
  motor(k: number): void;
  /** do chão até o piso, no referencial do ônibus: [chão, 1º, 2º, 3º degrau, piso junto da porta] */
  degraus: THREE.Vector3[];
  /** pelo corredor, da porta para o fundo */
  corredor: THREE.Vector3[];
}
export function monta(T: Tipo, id = 0): Onibus {
  const M = MOLDE[T];
  const v = id % VIACAO.length;
  const base = T === 'escolar' ? 0xe8a612 : VIACAO[v][1];
  const root = new THREE.Group();
  root.add(niveis((b) => corpo(b, T, M, v, id)), letreiros(T, M, v, id));
  // porta de duas folhas: some na silhueta de longe
  const folhas = [1, -1].map((s) => {
    const g = new THREE.Group();
    g.position.set(-M.hw + 0.03, 0, s > 0 ? M.porta[0] + 0.01 : M.porta[1] - 0.01);
    const t = new Troca();
    for (const l of [0, 1] as const) { const b = new Mb(l, 0.1); folha(b, M, base, s); t.poe(b.build(), l ? (lod() ? 13 : 24) : 0); }
    t.poe([], 60);
    g.add(t);
    root.add(g);
    return g;
  });
  const cap = new THREE.Group();
  const zt = M.sil[M.sil.length - 1][0];
  cap.position.set(0, 1.465, zt + 0.0);
  const tc = new Troca();
  for (const l of [0, 1] as const) { const b = new Mb(l, 0.1); tampa(b, base); tc.poe(b.build(), l ? (lod() ? 13 : 24) : 0); }
  tc.poe([], 60);
  cap.add(tc);
  root.add(cap);
  const zf = Math.max(...M.sil.map((p) => p[0]));
  // pisca-alerta: quatro pontos âmbar, uma malha
  const pb = new Mb(1, 0.1);
  for (const s of [1, -1]) pb.light(0xffa21c, 1).box(0.13, 0.19, 0.06, s * (M.hw - 0.09), M.farol, zf - M.quina * 0.82, 0).cyl(0.095, 0.03, 'z', s * (M.hw - 0.17), 1.2, zt - 0.03 + 0.06, 30, 0).box(0.03, 0.06, 0.13, s * (M.hw + 0.02), M.farol + 0.2, 0.6, 0);
  const pisca = pb.build()[0] as THREE.Mesh;
  pisca.visible = false;
  root.add(pisca);
  // gente sentada: a mesma conta das poltronas
  {
    const [q0] = M.porta;
    const q2: [number, number] | null = T === 'urbano' ? [-1.3, -0.2] : null;
    const l: [number, number, number][] = [];
    for (let z = T === 'escolar' ? q0 - 0.35 : q0 - 0.55; z > M.sil[0][0] + 1.6; z -= 0.8) for (const x of T === 'escolar' ? [0.72, 0.3, -0.72, -0.3] : [0.92, 0.47, -0.92, -0.47]) if (!(q2 && x < 0 && z > q2[0] - 0.3 && z < q2[1] + 0.3)) l.push([x, M.piso, z]);
    root.add(lotacao(l, id));
  }
  const wheels: THREE.Object3D[] = [];
  for (const s of [1, -1]) M.eixos.forEach((z, k) => {
    const w = k ? 0.5 : 0.28;
    const t = new Troca();
    for (const l of [0, 1, 2] as const) {
      const c = [M.r, w, l, lod()].join();
      if (!RODA.has(c)) { const b = new Mb(l, 0.05); roda(b, M.r, w, k > 0); RODA.set(c, b.geometry()); }
      const g = RODA.get(c)!;
      // mesma geometria em todas as rodas; o véu da troca é de cada uma
      const e = new THREE.BufferGeometry();
      for (const n in g.attributes) if (n !== 'aFade') e.setAttribute(n, g.attributes[n]);
      e.setIndex(g.index);
      e.boundingSphere = g.boundingSphere;
      const m = new THREE.Mesh(e, solidMat());
      m.castShadow = l < 2;
      t.poe([m], [0, lod() ? 13 : 24, 60][l]);
    }
    if (s < 0) t.rotation.y = Math.PI;
    const g = new THREE.Group();
    g.position.set(s * (M.hw - 0.05 - w / 2), M.r, z);
    g.add(t);
    root.add(g);
    wheels.push(g);
  });
  const zp = (M.porta[0] + M.porta[1]) / 2;
  const y0 = M.yb + 0.075;
  const dg = (M.piso - M.yb - 0.06) / 3;
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const degraus = [V(-M.hw - 0.42, 0, zp), V(-M.hw + 0.15, y0, zp), V(-M.hw + 0.34, y0 + dg, zp), V(-M.hw + 0.53, y0 + dg * 2, zp), V(-M.hw + 0.76, M.piso, M.porta[0] + 0.12)];
  const corredor = [V(-0.3, M.piso, M.porta[0] - 0.12), V(0, M.piso, M.porta[0] - 0.7)];
  for (let z = M.porta[0] - 1.6; z > zt + 1.8; z -= 1.2) corredor.push(V(0, M.piso, z));
  return {
    root, wheels, r: M.r, len: zf - zt, degraus, corredor,
    luz: { x: M.hw - 0.29, yf: M.farol, zf: zf - M.quina * 0.3 + 0.06, yr: 1.45, zr: zt - 0.02 },
    porta: (k) => { const e = Math.max(0, Math.min(1, k)); folhas.forEach((g, i) => (g.rotation.y = (i ? -1 : 1) * e * 1.48)); },
    alerta: (l) => { pisca.visible = l; },
    motor: (k) => { cap.rotation.x = Math.max(0, Math.min(1, k)) * 1.75; },
  };
}

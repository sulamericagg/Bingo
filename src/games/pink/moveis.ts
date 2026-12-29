/* ============================================================
 *  BLOOP PINK — móveis de loja e Mercadinho com detalhe de verdade e partes que mexem:
 *  prateleira, gôndola, geladeira (portas), freezer (tampas, gelo), açougue (vitrine curva, balança,
 *  ganchos), banca de feira (caixotes cheios), padaria (cestos), caixa (esteira, gaveta, balança),
 *  carrinhos e cestinhas. Frente = +z (cliente), chão em y = 0.
 *  Peças lisas viram UMA malha (cor por vértice); a arte (letreiro, preço, vime) é outra só.
 * ============================================================ */
import * as THREE from 'three';
import { artePlane, arteMat } from './arte';
import { isGrocery } from './brand';
import { slotSpecs, type FurnKind } from './data';
import { STEP, STEP_H } from './npc';
import { GB, geoQuality } from './geo';
import type { Kit } from './mats';
import { Builder, rbox } from './shapes';
import { PILE_TILT } from './stack';

export interface Moving {
  /** porta, tampa, gaveta: 0 fechado … 1 aberto */
  open?: (k: number) => void;
  /** esteira do caixa andando (metros) */
  belt?: (m: number) => void;
}
const CYL = (rt: number, rb: number, h: number, seg = 14) => new THREE.CylinderGeometry(rt, rb, h, geoQuality() < 1 ? Math.max(6, Math.round(seg * 0.6)) : seg, 1);
const bar = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
/** tubo arredondado por pontos */
function pipe(pts: [number, number, number][], r: number, seg = 6, steps = 0): THREE.BufferGeometry {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.15);
  return new THREE.TubeGeometry(c, steps || pts.length * (geoQuality() < 1 ? 2 : 5), r, geoQuality() < 1 ? 4 : seg, false);
}
/** peça do gerador de formas (GB) convertida para o Builder: só posição/normal */
function gb(q: 0 | 1 | 2, f: (g: GB) => void): THREE.BufferGeometry {
  const g = new GB(q);
  g.pen({ c: '#ffffff', r: 0.5 });
  f(g);
  const o = g.geometry();
  for (const k of ['pcol', 'pmt', 'pluv']) o.deleteAttribute(k);
  return o;
}

interface P {
  lac: THREE.MeshStandardMaterial;
  acc: THREE.MeshStandardMaterial;
  accDk: THREE.MeshStandardMaterial;
  back: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial;
  steel: THREE.MeshStandardMaterial;
  gold: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  white: THREE.MeshStandardMaterial;
  led: THREE.MeshStandardMaterial;
  cold: THREE.MeshStandardMaterial;
  arte: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
}
function pal(kit: Kit): P {
  const gro = isGrocery();
  return {
    lac: kit.plain('lacq', '#f7f1ef', 0.32, 0, { envK: 0.7 }),
    acc: kit.plain('mAcc', gro ? '#66b84e' : '#f08cb4', 0.34, 0, { envK: 0.8 }),
    accDk: kit.plain('mAccD', gro ? '#3a8a3e' : '#d6568e', 0.4, 0, { envK: 0.7 }),
    back: kit.plain('mBack', gro ? '#e6efd9' : '#f7d3e0', 0.5, 0, { envK: 0.5 }),
    dark: kit.plain('black', '#2a2530', 0.45, 0.1),
    chrome: kit.plain('chrome', '#e9e9ef', 0.12, 1, { envK: 1.4 }),
    steel: kit.plain('mSteel', '#c4cad2', 0.32, 0.85, { envK: 1.1 }),
    gold: kit.plain('gold', '#d6ad6a', 0.26, 1, { envK: 1.2 }),
    rubber: kit.plain('mRubber', '#3a3a42', 0.85),
    white: kit.plain('mWhite', '#ffffff', 0.38, 0, { envK: 0.6 }),
    led: kit.plain('led', '#ffffff', 0.5, 0, { emissive: '#fff1f7', ei: 1.2 }),
    cold: kit.plain('fridgeLight', '#eaf6ff', 0.4, 0, { emissive: '#dff2ff', ei: 0.45 }),
    arte: arteMat(kit),
    glass: kit.glass('fridgeGlass', '#e6f6ff', 0.16),
  };
}
/** pés niveladores */
function feet(b: Builder, m: P, w: number, d: number): void {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(CYL(0.018, 0.026, 0.03, 8), m.dark, sx * w, 0.015, sz * d);
}

/** devolve as partes móveis, ou null se este móvel continua no furniture.ts */
export function buildMovel(kit: Kit, kind: FurnKind, W: number, D: number, H: number, b: Builder, root: THREE.Group): Moving | null {
  const m = pal(kit);
  const hi = kit.tier >= 2;
  const mid = kit.tier >= 1;
  /** grupo que mexe (porta, tampa) montado à parte */
  const part = (x: number, y: number, z: number, f: (p: Builder) => void): THREE.Group => {
    const p = new Builder();
    f(p);
    const g = p.build({ shadow: false, receive: true });
    g.position.set(x, y, z);
    root.add(g);
    return g;
  };
  const rail = (y: number, z: number, w: number, u: number, face = 1, h = 0.042) => {
    // trilho de preço inclinado para o cliente, com o acabamento em cima e embaixo
    b.add(rbox(w, h + 0.008, 0.014, 0.004, 1), m.white, 0, y, z);
    b.add(artePlane('rail', w - 0.006, h, u, u + 0.5), m.arte, 0, y, z + face * 0.0085, 0, face > 0 ? 0 : Math.PI, 0);
  };

  switch (kind) {
    case 'shelf':
    case 'shelfLux': {
      const lux = kind === 'shelfLux';
      const ys = lux ? [0.14, 0.52, 0.9, 1.28, 1.62] : [0.14, 0.52, 0.9, 1.28];
      const frame = lux ? m.gold : m.lac;
      // montantes com frente arredondada e filete colorido
      for (const sx of [-1, 1]) {
        b.add(rbox(0.036, H, D - 0.02, 0.012, 2), frame, sx * (W / 2 - 0.018), H / 2, -0.01);
        b.add(rbox(0.046, H - 0.02, 0.03, 0.014, 2), lux ? m.gold : m.acc, sx * (W / 2 - 0.023), H / 2, D / 2 - 0.015);
        // painel lateral de dentro (mais claro) + parafusos
        if (!lux) b.add(rbox(0.004, H - 0.24, D - 0.1, 0, 1), m.back, sx * (W / 2 - 0.0385), H / 2 + 0.05, -0.02);
        if (hi) for (const y of [0.3, 1.0, H - 0.25]) b.add(CYL(0.008, 0.008, 0.004, 8), m.chrome, sx * (W / 2 + 0.001), y, D / 2 - 0.06, 0, 0, Math.PI / 2);
      }
      // fundo em ripas (canaleta) com vão escuro entre elas
      b.add(bar(W - 0.07, H - 0.16, 0.012), lux ? kit.plain('mBackLux', '#fbe3ec', 0.4) : m.accDk, 0, (H - 0.16) / 2 + 0.12, -D / 2 + 0.022);
      const n = lux ? 5 : 8;
      const bh = (H - 0.18) / n;
      for (let i = 0; i < n; i++) b.add(rbox(W - 0.074, bh - 0.012, 0.012, 0.004, 1), lux ? kit.plain('mBackLux', '#fbe3ec', 0.4) : m.back, 0, 0.13 + bh * (i + 0.5), -D / 2 + 0.032);
      // rodapé recuado com grade
      b.add(rbox(W - 0.08, 0.1, D - 0.08, 0.006, 1), m.dark, 0, 0.055, -0.02);
      if (mid) b.add(bar(W - 0.12, 0.012, 0.006), m.steel, 0, 0.075, D / 2 - 0.058);
      feet(b, m, W / 2 - 0.06, D / 2 - 0.06);
      ys.forEach((y, i) => {
        // tábua com mão-francesa embaixo e trilho de preço na frente
        if (lux) {
          b.add(rbox(W - 0.08, 0.02, D - 0.06, 0.005, 1), kit.glass('shelfglass', '#e8fbff', 0.32), 0, y + 0.002, 0);
          b.add(rbox(W - 0.078, 0.014, 0.014, 0.004, 1), m.gold, 0, y + 0.004, -D / 2 + 0.05);
          b.add(rbox(W - 0.1, 0.006, 0.012, 0.002, 1), m.led, 0, y - 0.018, D / 2 - 0.052);
        } else {
          b.add(rbox(W - 0.076, 0.022, D - 0.05, 0.007, 1), m.lac, 0, y + 0.002, 0.002);
          if (mid && y > 0.2) for (const sx of [-1, 1]) b.add(bar(0.012, 0.05, D - 0.12), m.steel, sx * (W / 2 - 0.05), y - 0.034, -0.02);
        }
        rail(y - 0.002, D / 2 - 0.016, W - 0.094, (i % 2) * 0.5);
      });
      // testeira: caixa arredondada com o letreiro inteiro e luz embaixo
      b.add(rbox(W, 0.05, D, 0.016, 2), frame, 0, H + 0.02, 0);
      b.add(rbox(W + 0.012, 0.21, 0.05, 0.022, 2), lux ? m.gold : m.acc, 0, H - 0.085, D / 2 - 0.05);
      b.add(artePlane('head', W - 0.05, 0.17), m.arte, 0, H - 0.085, D / 2 - 0.0238);
      b.add(rbox(W - 0.14, 0.01, 0.03, 0.003, 1), m.led, 0, H - 0.194, D / 2 - 0.07);
      return {};
    }
    case 'gondola': {
      const w = 1.2;
      b.add(rbox(w - 0.06, H, 0.05, 0.01, 1), m.back, 0, H / 2, 0);
      if (mid) for (let i = 1; i < 6; i++) for (const s of [-1, 1]) b.add(bar(w - 0.09, 0.008, 0.002), m.accDk, 0, 0.12 + i * 0.2, s * 0.026);
      for (const sx of [-1, 1]) {
        b.add(rbox(0.04, H, D - 0.02, 0.018, 2), m.lac, sx * (w / 2 - 0.02), H / 2, 0);
        for (const sz of [-1, 1]) b.add(rbox(0.05, H - 0.02, 0.03, 0.014, 2), m.acc, sx * (w / 2 - 0.02), H / 2, sz * (D / 2 - 0.015));
      }
      b.add(rbox(w - 0.08, 0.1, D - 0.08, 0.006, 1), m.dark, 0, 0.055, 0);
      feet(b, m, w / 2 - 0.05, D / 2 - 0.05);
      [0.14, 0.52, 0.9].forEach((y, i) => {
        b.add(rbox(w - 0.076, 0.022, D - 0.05, 0.007, 1), m.lac, 0, y + 0.002, 0);
        for (const sz of [-1, 1]) {
          rail(y - 0.002, sz * (D / 2 - 0.018), w - 0.094, (i % 2) * 0.5, sz);
          if (mid && y > 0.2) for (const sx of [-1, 1]) b.add(bar(0.012, 0.045, D / 2 - 0.1), m.steel, sx * (w / 2 - 0.05), y - 0.032, sz * (D / 4 - 0.01));
        }
      });
      b.add(rbox(w + 0.03, 0.045, D + 0.02, 0.018, 2), m.lac, 0, H + 0.02, 0);
      // letreiro dos dois lados, em dois postes
      for (const sx of [-1, 1]) b.add(CYL(0.012, 0.012, 0.2, 8), m.chrome, sx * 0.4, H + 0.1, 0);
      b.add(rbox(w - 0.08, 0.2, 0.036, 0.016, 2), m.acc, 0, H + 0.2, 0);
      for (const s of [-1, 1]) b.add(artePlane('head', w - 0.13, 0.17), m.arte, 0, H + 0.2, s * 0.0188, 0, s > 0 ? 0 : Math.PI, 0);
      // cabeceiras: pôster com moldura + ilhinha de promoção com grade
      for (const sx of [-1, 1]) {
        b.add(rbox(0.022, 1.02, D - 0.1, 0.01, 1), m.white, sx * (w / 2 + 0.005), 0.84, 0);
        b.add(artePlane(sx > 0 ? 'poster' : 'poster2', D - 0.15, 0.96), m.arte, sx * (w / 2 + 0.0168), 0.84, 0, 0, sx * (Math.PI / 2), 0);
        b.add(rbox(0.115, 0.05, D - 0.14, 0.012, 1), m.acc, sx * (w / 2 + 0.06), 0.3, 0);
        b.add(rbox(0.012, 0.03, D - 0.14, 0.004, 1), m.chrome, sx * (w / 2 + 0.117), 0.37, 0);
        for (const sz of [-1, 0, 1]) b.add(bar(0.008, 0.05, 0.008), m.chrome, sx * (w / 2 + 0.117), 0.345, sz * (D / 2 - 0.09));
      }
      return {};
    }
    case 'fridge': {
      const body = kit.plain('fridgeBody', isGrocery() ? '#f2f6f4' : '#f8f1f4', 0.28, 0.15, { envK: 0.9 });
      const iz = D / 2 - 0.075; // plano das portas
      b.add(rbox(W, H - 0.1, 0.05, 0.016, 1), body, 0, H / 2 + 0.05, -D / 2 + 0.025);
      for (const sx of [-1, 1]) b.add(rbox(0.05, H - 0.1, D - 0.07, 0.016, 2), body, sx * (W / 2 - 0.025), H / 2 + 0.05, -0.035);
      // testeira arredondada com letreiro e visor de temperatura
      b.add(rbox(W + 0.01, 0.24, D, 0.035, 3), kit.plain('mColdTop', '#2f86d0', 0.3, 0.1, { envK: 0.9 }), 0, H - 0.1, 0);
      b.add(artePlane('headCold', W - 0.24, 0.145), m.arte, -0.08, H - 0.1, D / 2 + 0.0015);
      b.add(rbox(0.13, 0.085, 0.014, 0.006, 1), m.dark, W / 2 - 0.105, H - 0.1, D / 2 + 0.003);
      b.add(artePlane('tCold', 0.11, 0.066), m.arte, W / 2 - 0.105, H - 0.1, D / 2 + 0.0108);
      // casa de máquinas embaixo, com grelha
      b.add(rbox(W - 0.02, 0.15, D - 0.05, 0.02, 1), kit.plain('fridgeBase', '#3a3a44', 0.5), 0, 0.1, -0.02);
      for (let i = 0; i < (hi ? 6 : 3); i++) b.add(rbox(W - 0.16, hi ? 0.01 : 0.018, 0.012, 0.003, 1), m.steel, 0, 0.055 + i * (hi ? 0.02 : 0.04), D / 2 - 0.043, 0.5);
      feet(b, m, W / 2 - 0.06, D / 2 - 0.07);
      // luz fria: painel do fundo + duas colunas de LED
      b.add(new THREE.PlaneGeometry(W - 0.1, H - 0.42), m.cold, 0, H / 2 - 0.02, -D / 2 + 0.052);
      for (const sx of [-1, 1]) b.add(rbox(0.016, H - 0.46, 0.022, 0.006, 1), m.led, sx * (W / 2 - 0.06), H / 2 - 0.02, iz - 0.05);
      b.add(rbox(W - 0.12, 0.012, 0.03, 0.004, 1), m.led, 0, H - 0.226, iz - 0.06);
      // prateleiras aramadas com trilho
      const wire = m.chrome;
      [0.2, 0.62, 1.04, 1.46].forEach((y, i) => {
        if (hi) {
          for (let k = 0; k < 13; k++) b.add(bar(0.005, 0.006, D - 0.2), wire, -W / 2 + 0.09 + (k * (W - 0.18)) / 12, y + 0.013, -0.045);
          for (const z of [-D / 2 + 0.09, -0.05, D / 2 - 0.15]) b.add(bar(W - 0.12, 0.007, 0.007), wire, 0, y + 0.007, z);
          b.add(bar(W - 0.13, 0.002, D - 0.21), kit.glass('shelfglass', '#e8fbff', 0.32), 0, y + 0.009, -0.045);
        } else b.add(bar(W - 0.12, 0.012, D - 0.19), m.steel, 0, y + 0.01, -0.045);
        b.add(rbox(W - 0.112, 0.042, 0.01, 0.003, 1), m.white, 0, y, D / 2 - 0.133);
        b.add(artePlane('rail', W - 0.12, 0.036, (i % 2) * 0.5, (i % 2) * 0.5 + 0.5), m.arte, 0, y, D / 2 - 0.1268);
      });
      // duas portas de vidro com moldura, borracha e puxador
      const dh = H - 0.41;
      const dw = W / 2 - 0.006;
      const door = (s: number) =>
        part(s * (W / 2 - 0.004), 0.19 + dh / 2, iz, (p) => {
          const cx = (-s * dw) / 2;
          const fr = kit.plain('mDoorFrame', '#dfe6ec', 0.25, 0.6, { envK: 1.1 });
          for (const k of [-1, 1]) {
            p.add(rbox(0.045, dh, 0.034, 0.01, 1), fr, cx + k * (dw / 2 - 0.0225), 0, 0.017);
            p.add(rbox(dw - 0.06, 0.05, 0.034, 0.01, 1), fr, cx, k * (dh / 2 - 0.025), 0.017);
            // borracha de vedação
            p.add(bar(0.014, dh - 0.03, 0.01), m.rubber, cx + k * (dw / 2 - 0.03), 0, -0.004);
            p.add(bar(dw - 0.05, 0.014, 0.01), m.rubber, cx, k * (dh / 2 - 0.03), -0.004);
            // dobradiças
            p.add(CYL(0.012, 0.012, 0.05, 8), m.steel, -s * 0.004, k * (dh / 2 - 0.06), 0.022);
          }
          p.add(new THREE.PlaneGeometry(dw - 0.08, dh - 0.09), m.glass, cx, 0, 0.018);
          // reflexo diagonal no vidro
          p.add(pipe([[cx - s * (dw / 2 - 0.022), -0.2, 0.036], [cx - s * (dw / 2 - 0.022), -0.17, 0.072], [cx - s * (dw / 2 - 0.022), 0.17, 0.072], [cx - s * (dw / 2 - 0.022), 0.2, 0.036]], 0.011, 8), m.chrome);
        });
      const dl = door(-1);
      const dr = door(1);
      return {
        open: (k) => {
          dl.rotation.y = -k * 1.35;
          dr.rotation.y = k * 1.35;
        },
      };
    }
    case 'freezer': {
      const body = kit.plain('fridgeBody', isGrocery() ? '#f2f6f4' : '#f8f1f4', 0.28, 0.15, { envK: 0.9 });
      const blue = kit.plain('mColdTop', '#2f86d0', 0.3, 0.1, { envK: 0.9 });
      const hh = H - 0.05;
      const inY = 0.56;
      // cuba: paredes grossas com cantos redondos
      for (const sz of [-1, 1]) b.add(rbox(W, hh - 0.08, 0.07, 0.03, 3), body, 0, (hh + 0.08) / 2, sz * (D / 2 - 0.035));
      for (const sx of [-1, 1]) b.add(rbox(0.07, hh - 0.08, D, 0.03, 3), body, sx * (W / 2 - 0.035), (hh + 0.08) / 2, 0);
      b.add(rbox(W - 0.1, inY - 0.1, D - 0.1, 0.01, 1), body, 0, inY / 2 + 0.04, 0);
      // para-choque azul, faixa e grelha do motor, visor
      for (const sz of [-1, 1]) b.add(rbox(W + 0.03, 0.06, 0.085, 0.028, 3), blue, 0, hh - 0.02, sz * (D / 2 - 0.0275));
      for (const sx of [-1, 1]) b.add(rbox(0.085, 0.06, D + 0.03, 0.028, 3), blue, sx * (W / 2 - 0.0275), hh - 0.02, 0);
      b.add(artePlane('headCold', 1.0, 0.144), m.arte, 0, 0.56, D / 2 + 0.0015);
      b.add(rbox(W + 0.02, 0.05, D + 0.02, 0.022, 2), m.dark, 0, 0.1, 0);
      for (let i = 0; i < (hi ? 7 : 3); i++) b.add(rbox(0.26, 0.01, 0.012, 0.003, 1), m.steel, W / 2 - 0.24, 0.17 + i * (hi ? 0.026 : 0.06), D / 2 + 0.002, 0.5);
      b.add(rbox(0.13, 0.08, 0.012, 0.006, 1), m.dark, -W / 2 + 0.16, 0.3, D / 2 + 0.002);
      b.add(artePlane('tFrost', 0.11, 0.062), m.arte, -W / 2 + 0.16, 0.3, D / 2 + 0.0088);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(CYL(0.035, 0.035, 0.03, 10).rotateZ(Math.PI / 2), m.rubber, sx * (W / 2 - 0.12), 0.036, sz * (D / 2 - 0.1));
      // interior iluminado, gelo acumulado nas bordas e divisórias de arame
      const ice = kit.plain('freezerIn', '#cfe8f8', 0.5, 0, { emissive: '#bfe4ff', ei: 0.3 });
      b.add(new THREE.PlaneGeometry(W - 0.12, D - 0.12).rotateX(-Math.PI / 2), ice, 0, inY + 0.004, 0);
      const iw = W / 2 - 0.071;
      const id = D / 2 - 0.071;
      for (const sz of [-1, 1]) b.add(new THREE.PlaneGeometry(iw * 2, hh - inY), ice, 0, (hh + inY) / 2, sz * id, 0, sz > 0 ? Math.PI : 0, 0);
      for (const sx of [-1, 1]) b.add(new THREE.PlaneGeometry(id * 2, hh - inY), ice, sx * iw, (hh + inY) / 2, 0, 0, sx > 0 ? -Math.PI / 2 : Math.PI / 2, 0);
      const snow = kit.plain('mSnow', '#ffffff', 0.7, 0, { envK: 0.6 });
      const per = hi ? 46 : mid ? 26 : 12;
      for (let i = 0; i < per; i++) {
        // torrões de gelo colados na borda de cima
        const t = (i / per) * 2 * (iw + id) * 2;
        const L = [2 * iw, 2 * id, 2 * iw, 2 * id];
        let e = 0;
        let q = t;
        while (e < 3 && q > L[e]) q -= L[e++];
        const x = e === 0 ? -iw + q : e === 1 ? iw : e === 2 ? iw - q : -iw;
        const z = e === 0 ? id : e === 1 ? id - q : e === 2 ? -id : -id + q;
        const s = 0.026 + 0.018 * Math.abs(Math.sin(i * 7.3));
        const g = new THREE.IcosahedronGeometry(1, hi ? 1 : 0);
        g.scale(e % 2 ? s * 0.55 : s * 1.7, s * (0.7 + 0.5 * Math.abs(Math.cos(i * 3.1))), e % 2 ? s * 1.7 : s * 0.55);
        b.add(g, snow, x, hh - 0.075 - 0.03 * Math.abs(Math.sin(i * 2.7)), z);
      }
      for (let i = 0; i < (hi ? 12 : 5); i++) b.add(new THREE.IcosahedronGeometry(0.018 + 0.01 * Math.abs(Math.sin(i * 5)), 0), snow, Math.sin(i * 12.9) * (iw - 0.04), inY + 0.012, Math.cos(i * 7.7) * (id - 0.04), i, i * 2, 0);
      if (mid) for (const x of [-0.36, 0, 0.36]) {
        for (const y of [inY + 0.05, inY + 0.12, inY + 0.19]) b.add(bar(0.006, 0.006, id * 2), m.chrome, x, y, 0);
        for (const z of [-id * 0.98, -0.17, 0, 0.17, id * 0.98]) b.add(bar(0.006, 0.2, 0.006), m.chrome, x, inY + 0.1, z);
      }
      // trilhos e duas tampas de vidro de correr
      for (const sz of [-1, 1]) b.add(rbox(W - 0.1, 0.016, 0.022, 0.004, 1), m.steel, 0, hh + 0.017, sz * (D / 2 - 0.045));
      const lid = (s: number, y: number) =>
        part((s * (W - 0.12)) / 4, y, 0, (p) => {
          const w = (W - 0.12) / 2 + 0.03;
          const d = D - 0.12;
          for (const k of [-1, 1]) {
            p.add(rbox(w, 0.018, 0.03, 0.006, 1), blue, 0, 0, k * (d / 2 - 0.015));
            p.add(rbox(0.03, 0.018, d - 0.05, 0.006, 1), blue, k * (w / 2 - 0.015), 0, 0);
          }
          p.add(rbox(w - 0.05, 0.004, d - 0.05, 0, 1), kit.glass('freezerLid', '#e6f6ff', 0.12), 0, 0, 0);
          p.add(rbox(0.022, 0.02, 0.18, 0.008, 1), m.dark, -s * (w / 2 - 0.045), 0.014, 0);
        });
      const gl = kit.glass('freezerLid', '#e6f6ff', 0.12);
      gl.envMapIntensity = 0.3;
      const l0 = lid(-1, hh + 0.022);
      const l1 = lid(1, hh + 0.044);
      const x0 = l0.position.x;
      const x1 = l1.position.x;
      return {
        open: (k) => {
          l0.position.x = x0;
          l1.position.x = x1 + (x0 - x1) * k * 0.92;
        },
      };
    }
    case 'butcher': {
      const red = kit.plain('butcherRed', '#c8242e', 0.35, 0, { envK: 0.8 });
      const inox = kit.plain('mInox', '#d2d8de', 0.24, 0.9, { envK: 1.2 });
      const A = 0.2;
      // base com azulejo branco, faixa vermelha e rodapé
      b.add(rbox(W, 0.6, D - 0.08, 0.02, 2), m.white, 0, 0.4, -0.04);
      if (mid) {
        const g = kit.plain('mGrout', '#cdd3d8', 0.8);
        for (let i = 1; i < 12; i++) b.add(bar(0.004, 0.44, 0.003), g, -W / 2 + (i * W) / 12, 0.36, D / 2 - 0.079);
        for (const y of [0.29, 0.435]) b.add(bar(W - 0.03, 0.004, 0.003), g, 0, y, D / 2 - 0.079);
      }
      b.add(rbox(W + 0.01, 0.1, D - 0.04, 0.02, 2), red, 0, 0.65, -0.02);
      b.add(artePlane('meat', 0.42, 0.1085), m.arte, 0, 0.46, D / 2 - 0.0765);
      b.add(rbox(W - 0.06, 0.1, D - 0.16, 0.01, 1), m.dark, 0, 0.05, -0.04);
      // berço refrigerado: laterais de inox, fundo inclinado com gelo
      for (const sx of [-1, 1]) b.add(rbox(0.035, 0.2, D - 0.04, 0.012, 1), inox, sx * (W / 2 - 0.018), 0.78, -0.02);
      b.add(rbox(W, 0.13, 0.045, 0.018, 2), inox, 0, 0.75, D / 2 - 0.03);
      const iceM = kit.plain('butcherIce', '#b9d3e2', 0.35, 0, { envK: 0.9 });
      const ydeck = 0.846; // meio do fundo inclinado em z = 0.03
      b.add(new THREE.PlaneGeometry(W - 0.07, 0.66).rotateX(-Math.PI / 2), iceM, 0, ydeck - 0.018, 0.03, A);
      if (mid) {
        const n = hi ? 90 : 36;
        const snow = kit.plain('mSnow', '#ffffff', 0.7, 0, { envK: 0.6 });
        for (let i = 0; i < n; i++) {
          // gelo picado nas bordas e entre as bandejas
          const col = i % 3;
          const x = col === 0 ? ((i * 0.618) % 1) * (W - 0.12) - W / 2 + 0.06 : -0.8 + (Math.floor(i / 3) % 5) * 0.4 + Math.sin(i * 9) * 0.03;
          const zz = col === 0 ? (i % 2 ? 0.345 : 0.0) : -0.28 + ((i * 0.37) % 1) * 0.6;
          b.add(new THREE.IcosahedronGeometry(0.014 + 0.012 * ((i * 0.77) % 1), 0), snow, x, ydeck - 0.012 - Math.sin(A) * (zz - 0.03) * 1.0, zz, i, i * 1.7, 0);
        }
        // raminhos de salsa separando as fileiras
        const leaf = kit.plain('mParsley', '#4fa63a', 0.7, 0, { envK: 0.4 });
        for (let i = 0; i < (hi ? 22 : 10); i++) b.add(new THREE.IcosahedronGeometry(0.018, 0), leaf, -W / 2 + 0.07 + (i * (W - 0.14)) / (hi ? 21 : 9), ydeck + 0.002 + Math.sin(i * 5) * 0.004, 0.028 + Math.sin(i * 3) * 0.008, i, i, 0, 1.2, 0.8, 1);
      }
      // vidro curvo da vitrine + laterais + perfil cromado
      const yTop = 1.24;
      const zF = D / 2 - 0.02;
      const zT = -0.08;
      const curve = (t: number): [number, number] => {
        const a = t * (Math.PI / 2);
        return [0.81 + (yTop - 0.81) * Math.sin(a), zT + (zF - zT) * Math.pow(Math.cos(a), 0.62)];
      };
      const cg = new THREE.PlaneGeometry(W - 0.03, 1, 1, hi ? 14 : 6);
      const cp = cg.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < cp.count; i++) {
        const [y, z] = curve(cp.getY(i) + 0.5);
        cp.setXYZ(i, cp.getX(i), y, z);
      }
      cg.computeVertexNormals();
      const vg = kit.glass('meatGlass', '#eaf6fb', 0.055);
      b.add(cg, vg);
      for (const sx of [-1, 1]) {
        const sh = new THREE.Shape();
        sh.moveTo(-zT, 0.86);
        for (let i = 0; i <= 10; i++) {
          const [y, z] = curve(1 - i / 10);
          sh.lineTo(-z, y);
        }
        sh.lineTo(-zF, 0.8);
        const sg = new THREE.ShapeGeometry(sh);
        b.add(sg, vg, sx * (W / 2 - 0.018), 0, 0, 0, Math.PI / 2, 0);
        if (mid) b.add(pipe(Array.from({ length: 7 }, (_, i) => [sx * (W / 2 - 0.016), curve(i / 6)[0], curve(i / 6)[1]] as [number, number, number]), 0.008, 6), m.chrome);
      }
      b.add(rbox(W, 0.022, 0.03, 0.008, 1), m.chrome, 0, 0.822, zF);
      // balcão de trabalho em cima, com luz por baixo
      b.add(rbox(W, 0.03, 0.4, 0.012, 2), inox, 0, yTop + 0.012, -D / 2 + 0.2);
      b.add(rbox(W - 0.1, 0.012, 0.03, 0.004, 1), m.led, 0, yTop - 0.01, zT - 0.02);
      for (const sx of [-1, 1]) b.add(rbox(0.04, yTop - 0.8, 0.05, 0.01, 1), inox, sx * (W / 2 - 0.03), (yTop + 0.8) / 2, -D / 2 + 0.05);
      // balança de prato com visor
      b.add(rbox(0.3, 0.05, 0.26, 0.018, 2), m.white, -0.5, yTop + 0.052, -0.24);
      b.add(rbox(0.29, 0.012, 0.23, 0.005, 1), inox, -0.5, yTop + 0.092, -0.24);
      b.add(CYL(0.018, 0.022, 0.05, 10), m.dark, -0.5, yTop + 0.075, -0.24);
      b.add(CYL(0.012, 0.012, 0.2, 8), m.chrome, -0.5, yTop + 0.16, -0.36);
      b.add(rbox(0.2, 0.1, 0.03, 0.01, 1), m.white, -0.5, yTop + 0.28, -0.36);
      for (const s of [-1, 1]) b.add(artePlane('scale', 0.17, 0.068), m.arte, -0.5, yTop + 0.28, -0.36 + s * 0.0158, 0, s > 0 ? 0 : Math.PI, 0);
      // tábua com cutelo cravado
      b.add(rbox(0.34, 0.035, 0.22, 0.012, 2), kit.plain('mBoard', '#d8a468', 0.75), 0.42, yTop + 0.045, -0.25);
      b.add(rbox(0.15, 0.085, 0.004, 0.0015, 1), m.chrome, 0.42, yTop + 0.1, -0.25, 0, 0.35, -0.18);
      b.add(rbox(0.1, 0.026, 0.022, 0.008, 1), kit.plain('mHandle', '#5a3420', 0.5), 0.54, yTop + 0.105, -0.294, 0, 0.35, -0.18);
      // varal com ganchos, linguiças e presunto + placa AÇOUGUE
      const yb = 2.02;
      for (const sx of [-1, 1]) b.add(CYL(0.016, 0.016, yb - yTop + 0.08, 8), m.chrome, sx * (W / 2 - 0.06), (yb + yTop) / 2 + 0.05, -D / 2 + 0.06);
      b.add(CYL(0.012, 0.012, W - 0.1, 8).rotateZ(Math.PI / 2), m.chrome, 0, yb - 0.14, -D / 2 + 0.06);
      b.add(rbox(0.98, 0.27, 0.035, 0.02, 2), red, 0, yb + 0.08, -D / 2 + 0.06);
      b.add(artePlane('meat', 0.93, 0.24), m.arte, 0, yb + 0.08, -D / 2 + 0.0785);
      const saus = kit.plain('mSaus', '#b8482e', 0.36, 0, { envK: 0.8 });
      const ham = kit.plain('mHam', '#c86a4a', 0.42, 0, { envK: 0.7 });
      const fat = kit.plain('mFat', '#f2dcc4', 0.55);
      for (let i = 0; i < 6; i++) {
        const x = -0.7 + i * 0.28;
        b.add(pipe([[x, yb - 0.13, -D / 2 + 0.06], [x, yb - 0.17, -D / 2 + 0.075], [x, yb - 0.2, -D / 2 + 0.06], [x, yb - 0.18, -D / 2 + 0.045]], 0.0045, 5), m.steel);
        const z = -D / 2 + 0.06;
        if (i % 3 === 1) {
          // presunto pendurado (gota) com osso
          const g = gb(hi ? 2 : mid ? 1 : 0, (v) => v.rev([[0.0001, -0.3], [0.05, -0.29], [0.088, -0.22], [0.08, -0.13], [0.04, -0.05], [0.018, 0], [0.0001, 0.004]], { fz: 0.75 }));
          b.add(g, ham, x, yb - 0.2, z);
          b.add(CYL(0.012, 0.014, 0.05, 8), fat, x, yb - 0.19, z);
          b.add(CYL(0.052, 0.03, 0.02, 12), fat, x, yb - 0.49, z, 0, 0, 0, 1, 1, 0.75);
        } else {
          // gomos de linguiça amarrados
          for (let k = 0; k < 4; k++) {
            const a = k * 0.9 + i;
            const g = new THREE.CapsuleGeometry(0.017, 0.055, hi ? 4 : 2, hi ? 10 : 6);
            b.add(g, saus, x + Math.sin(a) * 0.008, yb - 0.245 - k * 0.088, z + Math.cos(a) * 0.006, 0, 0, Math.sin(a * 2) * 0.12);
            if (mid) b.add(new THREE.SphereGeometry(0.006, 6, 4), fat, x, yb - 0.201 - k * 0.088, z);
          }
        }
      }
      return {};
    }
    case 'crate': {
      const wood = kit.surf('crateWood', 'woodLight', { rough: 1, color: '#e2b67e', envK: 0.4 });
      const woodD = kit.surf('crateWoodD', 'woodLight', { rough: 1, color: '#b07c48', envK: 0.4 });
      // cavalete: pernas inclinadas, travessas e parafusos
      for (const sx of [-1, 1]) {
        b.add(rbox(0.05, 1.52, 0.05, 0.008, 1), woodD, sx * (W / 2 - 0.03), 0.76, -D / 2 + 0.05);
        b.add(rbox(0.05, 0.5, 0.05, 0.008, 1), woodD, sx * (W / 2 - 0.03), 0.25, D / 2 - 0.06);
        b.add(rbox(0.036, 0.05, 0.86, 0.008, 1), woodD, sx * (W / 2 - 0.03), 0.6, 0.0, Math.atan2(0.3, 0.4));
        b.add(rbox(0.036, 0.05, 0.76, 0.008, 1), woodD, sx * (W / 2 - 0.03), 0.16, 0);
        if (hi) for (const y of [0.42, 0.8, 1.4]) b.add(CYL(0.01, 0.01, 0.006, 8).rotateZ(Math.PI / 2), m.steel, sx * (W / 2 - 0.003), y, -D / 2 + 0.05);
      }
      b.add(rbox(W - 0.06, 0.05, 0.03, 0.008, 1), woodD, 0, 0.16, 0.3);
      // placa: HORTIFRUTI com cobertura listradinha
      b.add(rbox(W + 0.06, 0.03, 0.26, 0.01, 1), m.acc, 0, 1.56, -D / 2 + 0.14, 0.28);
      for (let i = 0; i < 7; i++) b.add(rbox(0.1, 0.008, 0.262, 0.002, 1), m.white, -W / 2 + 0.07 + i * 0.21, 1.5735, -D / 2 + 0.144, 0.28);
      b.add(rbox(1.08, 0.27, 0.03, 0.012, 1), m.accDk, 0, 1.38, -D / 2 + 0.05);
      b.add(artePlane('veg', 0.96, 0.246), m.arte, 0, 1.38, -D / 2 + 0.0658);
      // caixotes de ripas com alça vazada
      const S = slotSpecs('crate');
      S.forEach((s, i) => {
        const cw = 0.436;
        const cd = 0.37;
        const g = new Builder();
        g.add(bar(cw, 0.014, cd), wood, 0, -0.012, 0);
        const rows = mid ? 3 : 1;
        const rh = mid ? 0.036 : 0.12;
        for (let k = 0; k < rows; k++) {
          const y = mid ? 0.014 + k * 0.043 : 0.052;
          for (const sz of [-1, 1]) g.add(rbox(cw, rh, 0.012, 0.003, 1), wood, 0, y, sz * (cd / 2 - 0.006));
          for (const sx of [-1, 1]) g.add(rbox(0.012, rh, cd - 0.02, 0.003, 1), wood, sx * (cw / 2 - 0.006), y, 0);
        }
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(rbox(0.024, 0.135, 0.024, 0.004, 1), woodD, sx * (cw / 2 - 0.02), 0.05, sz * (cd / 2 - 0.02));
        // suporte da etiqueta de preço (a etiqueta de verdade vem de etiquetas.ts)
        g.add(rbox(0.182, 0.072, 0.006, 0.003, 1), m.dark, 0.08 * (i % 2 ? 1 : -1), 0.095, cd / 2 + 0.006);
        const cg = g.build();
        cg.position.set(s.x, s.y, s.z);
        cg.rotation.x = PILE_TILT;
        cg.updateMatrixWorld(true);
        absorb(b, cg);
      });
      // embaixo: caixote de reserva com sacos e a lousa
      b.add(rbox(0.36, 0.33, 0.02, 0.008, 1), woodD, 0.42, 0.24, 0.35, -0.16);
      b.add(artePlane('chalk', 0.32, 0.288), m.arte, 0.42, 0.243, 0.3625, -0.16);
      return {};
    }
    case 'bakery': {
      const wood = kit.surf('bakeWood', 'woodLight', { rough: 0.9, color: '#b98350', envK: 0.5 });
      const straw = kit.plain('mStraw', '#d8a25c', 0.75, 0, { envK: 0.4 });
      // armário aberto com teto de duas águas e luz quente
      for (const sx of [-1, 1]) {
        b.add(rbox(0.05, H + 0.1, 0.05, 0.01, 1), wood, sx * (W / 2 - 0.03), (H + 0.1) / 2, -D / 2 + 0.05);
        b.add(rbox(0.05, 1.0, 0.05, 0.01, 1), wood, sx * (W / 2 - 0.03), 0.5, D / 2 - 0.1);
        b.add(rbox(0.045, 0.05, 0.66, 0.01, 1), wood, sx * (W / 2 - 0.03), 1.0, -0.02);
      }
      b.add(rbox(W - 0.06, H - 0.35, 0.02, 0.005, 1), kit.surf('bakeBack', 'woodLight', { rough: 1, color: '#f0d2a4', envK: 0.4 }), 0, H / 2 + 0.05, -D / 2 + 0.035);
      b.add(rbox(W - 0.02, 0.14, D - 0.16, 0.015, 1), wood, 0, 0.2, -0.03);
      b.add(rbox(W + 0.1, 0.028, 0.34, 0.01, 1), kit.plain('mRoof', '#c8553a', 0.6), 0, H + 0.1, -D / 2 + 0.2, 0.42);
      for (let i = 0; i < 6; i++) b.add(rbox(0.12, 0.008, 0.342, 0.002, 1), kit.plain('mCream', '#fff3dc', 0.6), -W / 2 + 0.05 + i * 0.26, H + 0.114, -D / 2 + 0.206, 0.42);
      b.add(rbox(1.02, 0.262, 0.03, 0.012, 1), wood, 0, H - 0.09, -D / 2 + 0.24);
      b.add(artePlane('bread', 0.94, 0.236), m.arte, 0, H - 0.09, -D / 2 + 0.2562);
      b.add(rbox(W - 0.2, 0.012, 0.03, 0.004, 1), kit.plain('mWarm', '#fff2dc', 0.5, 0, { emissive: '#ffd9a0', ei: 1.1 }), 0, H - 0.235, -D / 2 + 0.22);
      // cestos de vime forrados com pano xadrez
      slotSpecs('bakery').forEach((s, i) => {
        const g = new Builder();
        const w = 0.425;
        const d = 0.37;
        const h = 0.105;
        for (const [gw, x, z, ry] of [[w, 0, d / 2, 0], [w, 0, -d / 2, Math.PI], [d, w / 2, 0, Math.PI / 2], [d, -w / 2, 0, -Math.PI / 2]] as const) {
          const pl = artePlane('wicker', gw, h);
          g.add(pl, m.arte, x, h / 2 - 0.02, z, 0, ry, 0);
          g.add(artePlane('wicker', gw - 0.02, h, 0, 1, 0, 1), m.arte, x * 0.965, h / 2 - 0.02, z * 0.965, 0, ry + Math.PI, 0);
        }
        // pano dobrado para fora da borda
        g.add(artePlane('gingham', w - 0.03, d - 0.03).rotateX(-Math.PI / 2), m.arte, 0, -0.004, 0);
        g.add(artePlane('gingham', 0.2, 0.062, 0, 1, 0, 0.35), m.arte, 0, h - 0.045, d / 2 + 0.0045);
        const r = 0.011;
        const y = h - 0.018;
        g.add(pipe([[-w / 2, y, d / 2], [0, y, d / 2 + 0.004], [w / 2, y, d / 2]], r, 7), straw);
        g.add(pipe([[-w / 2, y, -d / 2], [w / 2, y, -d / 2]], r, 7), straw);
        for (const sx of [-1, 1]) {
          g.add(pipe([[sx * (w / 2), y, -d / 2], [sx * (w / 2), y, d / 2]], r, 7), straw);
          if (mid) g.add(pipe([[sx * (w / 2 + 0.004), y, -0.06], [sx * (w / 2 + 0.012), y + 0.045, -0.035], [sx * (w / 2 + 0.012), y + 0.045, 0.035], [sx * (w / 2 + 0.004), y, 0.06]], 0.007, 6), straw);
        }
        g.add(rbox(0.158, 0.063, 0.006, 0.003, 1), m.dark, -0.1, 0.05, d / 2 + 0.012);
        const cg = g.build();
        cg.position.set(s.x, s.y, s.z);
        cg.rotation.x = PILE_TILT;
        cg.updateMatrixWorld(true);
        absorb(b, cg);
        // apoio embaixo de cada fileira
        if (i % 3 === 0) b.add(rbox(W - 0.08, 0.025, 0.34, 0.006, 1), wood, 0, s.y - 0.045, s.z - 0.01, PILE_TILT);
      });
      // sacos de papel e pegador na base
      const paper = kit.plain('mKraft', '#c89a68', 0.9, 0, { envK: 0.3 });
      for (let i = 0; i < 3; i++) b.add(rbox(0.13, 0.2, 0.08, 0.006, 1), paper, 0.36 + i * 0.05, 0.37, 0.16 - i * 0.05, 0, 0.2 - i * 0.15, 0.04 * i);
      b.add(rbox(0.012, 0.005, 0.24, 0.002, 1), m.chrome, -0.3, 0.285, 0.18, 0, 0.5, 0);
      b.add(rbox(0.012, 0.005, 0.24, 0.002, 1), m.chrome, -0.27, 0.285, 0.18, 0, 0.62, 0);
      return {};
    }
    case 'carts': {
      for (let i = 0; i < 2; i++) {
        const c = buildCart(kit);
        c.position.set(-0.38, 0, 0.02 - i * 0.2 + 0.08);
        c.updateMatrixWorld(true);
        absorb(b, c);
      }
      // pilha de cestinhas num suporte com rodinhas
      b.add(rbox(0.46, 0.05, 0.36, 0.015, 1), m.dark, 0.42, 0.08, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(CYL(0.025, 0.025, 0.02, 10).rotateZ(Math.PI / 2), m.rubber, 0.42 + sx * 0.19, 0.03, sz * 0.14);
      for (let i = 0; i < 6; i++) {
        const c = buildBasket(kit, i % 2 ? 'b' : 'a', i === 5);
        c.position.set(0.42, 0.11 + i * 0.075, 0);
        c.rotation.y = i % 2 ? 0.05 : -0.03;
        c.updateMatrixWorld(true);
        absorb(b, c);
      }
      b.add(CYL(0.012, 0.012, 1.0, 8), m.chrome, 0.42, 0.55, -0.2);
      b.add(rbox(0.34, 0.09, 0.02, 0.01, 1), m.acc, 0.42, 1.07, -0.2);
      b.add(artePlane('head', 0.31, 0.058), m.arte, 0.42, 1.07, -0.189);
      return {};
    }
    case 'checkout':
    case 'checkout2': {
      const pro = kind === 'checkout2';
      const top = kit.surf('marbleTop', 'marble', { rough: 0.6, envK: 1.1 });
      // corpo: painel da frente arredondado com a marca inteira, rodapé de inox
      b.add(rbox(W, 0.8, D - 0.04, 0.05, 3), m.lac, 0, 0.5, 0);
      b.add(rbox(W - 0.14, 0.6, 0.03, 0.014, 2), m.acc, 0, 0.52, D / 2 - 0.012);
      b.add(artePlane('front', 1.24, 0.312), m.arte, 0, 0.5, D / 2 + 0.0045);
      b.add(rbox(W - 0.04, 0.09, D - 0.08, 0.01, 1), m.dark, 0, 0.055, 0);
      b.add(rbox(W + 0.004, 0.018, D - 0.032, 0.006, 1), pro ? m.gold : m.chrome, 0, 0.115, 0);
      b.add(rbox(W + 0.05, 0.045, D + 0.06, 0.018, 3), top, 0, 0.94, 0);
      // docinhos na frente do caixa (tentação da fila)
      b.add(rbox(W - 0.2, 0.1, 0.06, 0.012, 1), m.white, 0, 0.84, D / 2 + 0.025);
      for (const s of [-1, 1]) b.add(artePlane('candy', (W - 0.24) / 2, 0.078, 0, 1, s > 0 ? 0.5 : 0, s > 0 ? 1 : 0.5), m.arte, (s * (W - 0.24)) / 4, 0.843, D / 2 + 0.0558);
      // degrau do cliente: o Bloop é baixinho e precisa enxergar o balcão
      const sz = D / 2 + (STEP.z0 + STEP.z1) / 2;
      const sd = STEP.z1 - STEP.z0;
      b.add(rbox(STEP.w, STEP_H - 0.03, sd, 0.03, 3), m.white, 0, (STEP_H - 0.03) / 2, sz);
      b.add(rbox(STEP.w + 0.03, 0.03, sd + 0.03, 0.013, 2), m.acc, 0, STEP_H - 0.015, sz);
      for (let i = 0; i < 4; i++) b.add(rbox(STEP.w - 0.1, 0.006, 0.02, 0.003, 1), m.dark, 0, STEP_H + 0.001, sz + (i - 1.5) * 0.13);
      // esteira: borda de inox, rolinhos nas pontas e lona andando
      const bx = 0.33;
      const bl = pro ? 0.78 : 0.62;
      b.add(rbox(bl + 0.04, 0.022, 0.4, 0.008, 1), m.steel, bx, 0.968, 0.02);
      for (const s of [-1, 1]) b.add(CYL(0.012, 0.012, 0.35, 10).rotateX(Math.PI / 2), m.chrome, bx + s * (bl / 2 - 0.004), 0.977, 0.02);
      const bm = beltMat(kit);
      const pg = new THREE.PlaneGeometry(bl - 0.03, 0.35).rotateX(-Math.PI / 2);
      const uv = pg.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (bl / 0.16), uv.getY(i));
      const belt = new THREE.Mesh(pg, bm);
      belt.position.set(bx, 0.9855, 0.02);
      belt.receiveShadow = true;
      root.add(belt);
      // leitor com luz vermelha + balança embutida
      const sx0 = -0.17;
      b.add(rbox(0.19, 0.016, 0.3, 0.006, 1), m.steel, sx0, 0.968, 0.02);
      b.add(new THREE.PlaneGeometry(0.15, 0.24).rotateX(-Math.PI / 2), kit.plain('scanGl', '#2a1418', 0.08, 0.2, { emissive: '#ff3030', ei: 0.12 }), sx0, 0.977, 0.02);
      b.add(rbox(0.13, 0.002, 0.004, 0, 1), kit.plain('laser', '#ff2a2a', 0.5, 0, { emissive: '#ff2020', ei: 2 }), sx0, 0.9785, 0.02);
      if (pro) {
        b.add(rbox(0.17, 0.2, 0.05, 0.016, 2), m.dark, sx0, 1.07, -0.18, 0.12);
        b.add(new THREE.PlaneGeometry(0.12, 0.09), kit.plain('scanGl', '#2a1418', 0.08, 0.2, { emissive: '#ff3030', ei: 0.12 }), sx0, 1.075, -0.152, 0.12);
      }
      // registradora: base + tela + gaveta que abre para quem está no caixa (−z)
      const rx = -0.52;
      b.add(rbox(0.38, 0.03, 0.36, 0.01, 1), m.dark, rx, 0.975, -0.1);
      for (const s of [-1, 1]) b.add(rbox(0.018, 0.1, 0.36, 0.005, 1), m.dark, rx + s * 0.181, 1.03, -0.1);
      b.add(rbox(0.38, 0.018, 0.36, 0.007, 1), m.dark, rx, 1.085, -0.1);
      b.add(bar(0.35, 0.09, 0.012), m.dark, rx, 1.03, 0.07);
      b.add(rbox(0.24, 0.018, 0.13, 0.006, 1), m.steel, rx - 0.03, 1.1, -0.18);
      for (let i = 0; i < (hi ? 12 : 0); i++) b.add(rbox(0.032, 0.01, 0.026, 0.004, 1), i % 4 === 3 ? m.acc : m.white, rx - 0.105 + (i % 4) * 0.042 + 0.012, 1.113, -0.215 + Math.floor(i / 4) * 0.034);
      b.add(CYL(0.014, 0.018, 0.14, 8), m.chrome, rx, 1.16, -0.02);
      // tela do operador (para −z) e visor do cliente (para +z)
      b.add(rbox(0.32, 0.22, 0.026, 0.012, 2), m.dark, rx, 1.31, -0.03, 0.22);
      b.add(new THREE.PlaneGeometry(0.29, 0.186), kit.canvasMat('posScreen', kit.has('posScreen') ? (null as never) : posCanvas(), { emissive: 0.85 }), rx, 1.31 + 0.00317, -0.03 - 0.0142, 0.22, Math.PI, 0);
      b.add(rbox(0.17, 0.075, 0.02, 0.008, 1), m.dark, rx, 1.32, 0.0, -0.2 + 0.42);
      b.add(artePlane('scale', 0.145, 0.054), m.arte, rx, 1.32 - 0.0023, 0.0103, 0.22);
      const drawer = part(rx, 1.03, -0.1, (p) => {
        p.add(bar(0.34, 0.006, 0.32), m.steel, 0, -0.036, 0);
        p.add(rbox(0.356, 0.084, 0.018, 0.006, 1), m.dark, 0, 0, -0.172);
        p.add(rbox(0.1, 0.012, 0.012, 0.004, 1), m.chrome, 0, 0.018, -0.184);
        for (const s of [-1, 1]) p.add(bar(0.006, 0.05, 0.32), m.steel, s * 0.167, -0.012, 0);
        // divisórias com notas e moedas
        const cs = ['#7ac88a', '#8fb8f0', '#f0c86a', '#e88aa8'];
        for (let i = 0; i < 4; i++) {
          p.add(bar(0.004, 0.044, 0.31), m.steel, -0.083 + i * 0.0835 - 0.0835 / 2 + 0.04, -0.014, 0);
          p.add(rbox(0.066, 0.02, 0.14, 0.003, 1), kit.plain('mNote' + i, cs[i], 0.8, 0, { envK: 0.3 }), -0.125 + i * 0.0835, -0.022, 0.07);
          for (let k = 0; k < 4; k++) p.add(CYL(0.013, 0.013, 0.012, 10), k % 2 ? m.gold : m.chrome, -0.14 + i * 0.0835 + (k % 2) * 0.03, -0.026, -0.05 - Math.floor(k / 2) * 0.036);
        }
      });
      // maquininha de cartão no suporte
      b.add(CYL(0.012, 0.012, 0.08, 8), m.chrome, -0.02, 1.0, 0.27);
      b.add(rbox(0.085, 0.026, 0.155, 0.01, 2), m.dark, -0.02, 1.045, 0.27, 0.55);
      b.add(new THREE.PlaneGeometry(0.062, 0.045).rotateX(-Math.PI / 2), kit.plain('cardScr', '#9fe8ff', 0.3, 0, { emissive: '#7fd0ff', ei: 0.6 }), -0.02, 1.078, 0.241, 0.55);
      if (hi) for (let i = 0; i < 9; i++) b.add(rbox(0.014, 0.004, 0.011, 0.002, 1), i === 8 ? m.acc : m.white, -0.041 + (i % 3) * 0.021, 1.0495 - Math.floor(i / 3) * 0.0092, 0.282 + Math.floor(i / 3) * 0.0155, 0.55);
      // sacolas penduradas na ponta
      b.add(CYL(0.008, 0.008, 0.34, 8), m.chrome, 0.76, 1.12, -0.2);
      b.add(CYL(0.006, 0.006, 0.2, 6).rotateX(Math.PI / 2), m.chrome, 0.76, 1.29, -0.12);
      for (let i = 0; i < 3; i++) b.add(rbox(0.012, 0.22, 0.15, 0.005, 1), i ? m.white : m.acc, 0.752 + i * 0.012, 1.175, -0.12);
      return {
        open: (k) => (drawer.position.z = -0.1 - k * 0.24),
        belt: (mt) => {
          if (bm.map) bm.map.offset.x = (-mt / 0.16) % 1;
        },
      };
    }
    default:
      return null;
  }
}

/** despeja as malhas de um grupo já posicionado dentro de outro Builder (sem criar chamadas novas) */
function absorb(b: Builder, g: THREE.Group): void {
  g.traverse((o) => {
    const me = o as THREE.Mesh;
    if (!me.isMesh) return;
    me.geometry.applyMatrix4(me.matrixWorld);
    b.raw(me.geometry, me.material as THREE.Material);
  });
}

function posCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const x = c.getContext('2d')!;
  const gro = isGrocery();
  x.fillStyle = gro ? '#eef8e4' : '#fff0f6';
  x.fillRect(0, 0, 256, 160);
  x.fillStyle = gro ? '#57b052' : '#ff5fa2';
  x.fillRect(0, 0, 256, 24);
  const cs = ['#ffb52a', '#ff6a5a', '#6ac84a', '#4ab8e8', '#b06ae0', gro ? '#e8604a' : '#ff8cc0'];
  for (let i = 0; i < 6; i++) {
    x.fillStyle = cs[i];
    x.beginPath();
    x.roundRect(12 + (i % 3) * 50, 36 + Math.floor(i / 3) * 56, 42, 46, 8);
    x.fill();
    x.fillStyle = 'rgba(255,255,255,.8)';
    x.beginPath();
    x.arc(33 + (i % 3) * 50, 59 + Math.floor(i / 3) * 56, 11, 0, 7);
    x.fill();
  }
  x.fillStyle = '#ffffff';
  x.fillRect(168, 34, 78, 82);
  x.fillStyle = '#c8b8c2';
  for (let i = 0; i < 5; i++) x.fillRect(176, 44 + i * 14, 40 + ((i * 13) % 20), 5);
  x.fillStyle = '#2fa35a';
  x.beginPath();
  x.roundRect(168, 122, 78, 30, 8);
  x.fill();
  return c;
}

function beltMat(kit: Kit): THREE.MeshStandardMaterial {
  if (kit.has('belt')) return kit.canvasMat('belt', null as never) as THREE.MeshStandardMaterial;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const x = c.getContext('2d')!;
  x.fillStyle = '#34323a';
  x.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 64; i += 4) {
    x.fillStyle = 'rgba(255,255,255,.05)';
    x.fillRect(0, i, 64, 2);
  }
  // emendas (dá para ver a esteira andando)
  x.fillStyle = '#4a4852';
  x.fillRect(30, 0, 5, 64);
  x.fillStyle = '#26242b';
  x.fillRect(35, 0, 2, 64);
  const m = kit.canvasMat('belt', c, { rough: 0.8 }) as THREE.MeshStandardMaterial;
  m.map!.wrapS = THREE.RepeatWrapping;
  return m;
}

/** carrinho de mercado aramado (frente = −z, empurrador do lado +z) */
export function buildCart(kit: Kit): THREE.Group {
  const m = pal(kit);
  const b = new Builder();
  const ch = m.chrome;
  const hi = kit.tier >= 2;
  // cesto trapezoidal: mais estreito na frente e embaixo
  const yT = 0.92;
  const yB = 0.5;
  const P = (sx: number, t: number, v: number): [number, number, number] => {
    // t: 0 atrás … 1 frente · v: 0 fundo … 1 borda
    const w = (0.25 - 0.05 * t) * (0.86 + 0.14 * v);
    return [sx * w, yB + 0.05 * t + (yT - yB - 0.05 * t) * v, 0.36 - t * (0.62 + 0.12 * v)];
  };
  const seg = (a: [number, number, number], c: [number, number, number], r: number) => {
    const va = new THREE.Vector3(...a);
    const vc = new THREE.Vector3(...c);
    const d = vc.clone().sub(va);
    const g = r > 0.005 ? CYL(r, r, d.length(), 7) : bar(r * 2, d.length(), r * 2);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    b.add(g, ch, (a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2);
  };
  const nv = hi ? 5 : 3;
  const nt = hi ? 9 : 5;
  for (const sx of [-1, 1]) {
    for (let j = 0; j <= nv; j++) seg(P(sx, 0, j / nv), P(sx, 1, j / nv), j === nv ? 0.008 : 0.0025);
    for (let i = 0; i <= nt; i++) seg(P(sx, i / nt, 0), P(sx, i / nt, 1), i === 0 || i === nt ? 0.005 : 0.0022);
  }
  for (const t of [0, 1]) {
    for (let j = 0; j <= nv; j++) seg(P(-1, t, j / nv), P(1, t, j / nv), j === nv ? 0.008 : 0.0025);
    for (let i = 1; i < 6; i++) {
      const k = -1 + i / 3;
      seg(P(k, t, 0), P(k, t, 1), 0.0022);
    }
  }
  for (let i = 1; i < nt; i++) seg(P(-1, i / nt, 0), P(1, i / nt, 0), 0.0022);
  for (let i = 0; i < 5; i++) seg(P(-0.8 + i * 0.4, 0, 0), P(-0.8 + i * 0.4, 1, 0), 0.0022);
  // chassi, rodízios e empurrador colorido
  for (const sx of [-1, 1]) {
    b.add(pipe([[sx * 0.23, 0.98, 0.44], [sx * 0.23, 0.6, 0.38], [sx * 0.22, 0.24, 0.36], [sx * 0.21, 0.15, 0.3], [sx * 0.18, 0.13, -0.3]], 0.011, 8), ch);
    for (const z of [0.3, -0.27]) {
      b.add(rbox(0.03, 0.06, 0.03, 0.006, 1), m.steel, sx * 0.19, 0.105, z);
      b.add(CYL(0.05, 0.05, 0.026, 14).rotateZ(Math.PI / 2), m.rubber, sx * 0.19, 0.05, z);
      b.add(CYL(0.02, 0.02, 0.03, 10).rotateZ(Math.PI / 2), m.white, sx * 0.19, 0.05, z);
    }
  }
  for (let i = 0; i < 5; i++) b.add(bar(0.38, 0.006, 0.006), ch, 0, 0.145, 0.26 - i * 0.13);
  b.add(CYL(0.017, 0.017, 0.48, 12).rotateZ(Math.PI / 2), m.acc, 0, 0.985, 0.445);
  for (const s of [-1, 1]) b.add(CYL(0.021, 0.021, 0.03, 12).rotateZ(Math.PI / 2), m.dark, s * 0.235, 0.985, 0.445);
  b.add(rbox(0.16, 0.05, 0.012, 0.006, 1), m.accDk, 0, 0.955, 0.452);
  return b.build({ shadow: kit.tier >= 3 });
}

/** cestinha de mão vazada com alça */
export function buildBasket(kit: Kit, tone: 'a' | 'b' = 'a', handleUp = true): THREE.Group {
  const m = pal(kit);
  const b = new Builder();
  const c = tone === 'a' ? m.acc : m.accDk;
  const w = 0.4;
  const d = 0.27;
  const h = 0.2;
  const hi = kit.tier >= 2;
  b.add(rbox(w - 0.06, 0.012, d - 0.05, 0.005, 1), c, 0, 0.006, 0);
  // borda larga e paredes de ripas (vazadas)
  for (const s of [-1, 1]) {
    b.add(rbox(w + 0.02, 0.026, 0.02, 0.008, 1), c, 0, h, s * (d / 2));
    b.add(rbox(0.02, 0.026, d + 0.02, 0.008, 1), c, s * (w / 2), h, 0);
    b.add(rbox(w - 0.02, 0.016, 0.01, 0.003, 1), c, 0, h * 0.5, s * (d / 2 - 0.013));
    b.add(rbox(0.01, 0.016, d - 0.02, 0.003, 1), c, s * (w / 2 - 0.013), h * 0.5, 0);
    const nx = hi ? 9 : 5;
    const nz = hi ? 6 : 3;
    for (let i = 0; i <= nx; i++) b.add(bar(0.014, h - 0.01, 0.006), c, -w / 2 + 0.03 + (i * (w - 0.06)) / nx, h / 2, s * (d / 2 - 0.014), s * 0.11);
    for (let i = 0; i <= nz; i++) b.add(bar(0.006, h - 0.01, 0.014), c, s * (w / 2 - 0.014), h / 2, -d / 2 + 0.03 + (i * (d - 0.06)) / nz, 0, 0, -s * 0.11);
  }
  // alças
  for (const s of [-1, 1]) {
    const y = handleUp ? 0.15 : 0.0;
    const z = handleUp ? s * 0.02 : s * (d / 2 + 0.008);
    b.add(pipe([[-w / 2 + 0.02, h, s * 0.02], [-w / 2 + 0.05, h + y * 0.7, z], [-0.06, h + y, z], [0.06, h + y, z], [w / 2 - 0.05, h + y * 0.7, z], [w / 2 - 0.02, h, s * 0.02]], 0.006, 6), m.steel);
    if (handleUp) b.add(CYL(0.011, 0.011, 0.11, 8).rotateZ(Math.PI / 2), m.dark, 0, h + y, z);
  }
  return b.build({ shadow: kit.tier >= 3 });
}

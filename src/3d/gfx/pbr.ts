/* ============================================================
 *  GFX — BIBLIOTECA DE MATERIAIS PBR PROCEDURAIS (zero bytes no APK).
 *  Cada material gera UMA vez, por tamanho, e fica em cache:
 *    albedo (sRGB) + normal (da altura) + ORM (R = oclusão, G = rugosidade, B = metal)
 *  todos repetíveis sem emenda, com mipmaps.
 *
 *    const m = pbrMaterial('brick', gfxQ(tier), { repeat: 2 });
 *
 *  Nível Médio/Alto: MeshStandardMaterial com os 3 mapas (256/512 px).
 *  Nível Mínimo/Baixo: MeshLambertMaterial só com albedo de 128 px, mas com a
 *  oclusão e um "sol de cima" JÁ ASSADOS na cor (continua com relevo, custa
 *  1 leitura de textura).
 *
 *  Materiais: grass dirt sand rock wood planks metal rust concrete asphalt
 *  brick tile fabric snow — e lavaMaterial() (emissiva animada, shader próprio).
 *  Os mapas antigos de src/3d/common/pbr.ts (woodTex, stoneTex...) continuam valendo.
 * ============================================================ */
import * as THREE from 'three';
import { fbm2, hash2, vnoise2, worley2 } from './noise';
import type { GfxQ } from './quality';

export type PbrKind = 'grass' | 'dirt' | 'sand' | 'rock' | 'wood' | 'planks' | 'metal' | 'rust' | 'concrete' | 'asphalt' | 'brick' | 'tile' | 'fabric' | 'snow' | 'paint';
export const PBR_KINDS: PbrKind[] = ['grass', 'dirt', 'sand', 'rock', 'wood', 'planks', 'metal', 'rust', 'concrete', 'asphalt', 'brick', 'tile', 'fabric', 'snow', 'paint'];

export interface PbrMaps {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  /** R = oclusão, G = rugosidade, B = metal */
  ormMap: THREE.DataTexture;
  size: number;
}

/** saída por pixel: cor (sRGB 0..1), altura, rugosidade, metal */
interface Px {
  r: number;
  g: number;
  b: number;
  h: number;
  ro: number;
  me: number;
}
type Gen = (u: number, v: number, o: Px) => void;
const w3: [number, number, number] = [0, 0, 0];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const sat = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const sstep = (a: number, b: number, x: number) => {
  const t = sat((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
function rgb(o: Px, r: number, g: number, b: number): void {
  o.r = r;
  o.g = g;
  o.b = b;
}

/** veios de madeira ao longo de U (compartilhado por wood e planks) */
function grain(u: number, v: number, seed: number): number {
  const warp = fbm2(u * 3, v * 12, 3, 3, seed) * 0.9;
  const rings = Math.sin((v * 14 + warp * 2.2 + fbm2(u * 2, v * 2, 2, 2, seed + 5) * 3) * Math.PI * 2);
  const fine = vnoise2(u * 6, v * 160, 0, seed + 9);
  return rings * 0.5 + 0.5 + (fine - 0.5) * 0.5;
}

/**
 * Acabamento por tipo:
 *  f90   — reflexo em ângulo rasante dos não-metais (1 = físico). O Standard do three devolve a luz
 *          ambiente como reflexo branco em ângulo rasante; em grama/terra isso vira um véu leitoso
 *          que os níveis baixos (Lambert) não têm. Baixar o f90 mantém a cor base igual em todos os níveis.
 *  env   — força do mapa de ambiente no material (metais 1; foscos pouco, senão clareiam)
 *  refl  — reflexo do céu no caminho barato (Lambert + cubo pequeno): metal não fica preto
 */
const LOOK: Record<PbrKind, { f90: number; env: number; refl: number }> = {
  grass: { f90: 0.06, env: 0.12, refl: 0 },
  dirt: { f90: 0.06, env: 0.12, refl: 0 },
  sand: { f90: 0.1, env: 0.15, refl: 0 },
  rock: { f90: 0.2, env: 0.2, refl: 0 },
  wood: { f90: 0.3, env: 0.25, refl: 0 },
  planks: { f90: 0.3, env: 0.25, refl: 0 },
  metal: { f90: 1, env: 1, refl: 0.32 },
  rust: { f90: 0.5, env: 0.7, refl: 0.14 },
  concrete: { f90: 0.2, env: 0.2, refl: 0 },
  asphalt: { f90: 0.35, env: 0.3, refl: 0 },
  brick: { f90: 0.15, env: 0.15, refl: 0 },
  tile: { f90: 1, env: 0.8, refl: 0.2 },
  fabric: { f90: 0.05, env: 0.12, refl: 0 },
  snow: { f90: 0.25, env: 0.3, refl: 0 },
  paint: { f90: 1, env: 0.75, refl: 0.14 },
};

/* ---- mapa de ambiente dos materiais do gfx (o `env` entrega; ver createEnvironment) ---- */
type GfxMat = THREE.MeshStandardMaterial | THREE.MeshLambertMaterial;
const liveMats = new Set<GfxMat>();
let envStd: THREE.Texture | null = null;
let envLow: THREE.Texture | null = null;
function applyEnv(m: GfxMat): void {
  const want = (m as THREE.MeshStandardMaterial).isMeshStandardMaterial ? envStd : m.userData.gfxRefl > 0 ? envLow : null;
  if (m.envMap === want) return;
  // só recompila quando passa de "sem mapa" para "com mapa" (ou o contrário)
  if (!m.envMap !== !want) m.needsUpdate = true;
  m.envMap = want;
}
/**
 * Entrega o mapa de ambiente aos materiais criados por `pbrMaterial`: `std` (PMREM) para os Standard,
 * `low` (cubo pequeno) para o reflexo barato dos metais nos níveis baixos. O `env` chama sozinho.
 */
export function setGfxEnvMaps(std: THREE.Texture | null, low: THREE.Texture | null): void {
  envStd = std;
  envLow = low;
  for (const m of liveMats) applyEnv(m);
}
function track(m: GfxMat): void {
  liveMats.add(m);
  applyEnv(m);
  m.addEventListener('dispose', () => liveMats.delete(m));
}

/** normal strength por material (altura → normal) */
const SPEC: Record<PbrKind, { bump: number; gen: Gen }> = {
  grass: {
    bump: 2.6,
    gen: (u, v, o) => {
      // só detalhe fino e médio: a variação larga (manchas, terra) vem da cor por vértice do terreno,
      // senão a repetição do ladrilho aparece de longe
      const n = fbm2(u * 16, v * 16, 3, 16, 1);
      const blades = vnoise2(u * 64, v * 220, 64, 2) * 0.6 + vnoise2(u * 220, v * 64, 220, 3) * 0.4;
      const tuft = fbm2(u * 40, v * 40, 2, 40, 4);
      const t = sat(n * 0.45 + blades * 0.5 + tuft * 0.2 - 0.05);
      // verde de campo (não neon) com tufos amarelados/secos
      const dry = sstep(0.5, 0.78, tuft) * 0.55;
      rgb(o, mix(mix(0.19, 0.34, t), 0.4, dry), mix(mix(0.3, 0.46, t), 0.42, dry), mix(mix(0.12, 0.19, t), 0.17, dry));
      o.h = n * 0.4 + blades * 0.6;
      o.ro = 0.88 + blades * 0.1;
      o.me = 0;
    },
  },
  dirt: {
    bump: 3,
    gen: (u, v, o) => {
      const n = fbm2(u * 6, v * 6, 5, 6, 11);
      worley2(u * 22, v * 22, 22, 12, w3);
      const peb = sstep(0.34, 0.12, w3[0]) * sstep(0.55, 0.75, w3[2]);
      const fine = vnoise2(u * 90, v * 90, 90, 13);
      const t = sat(n * 0.9 + fine * 0.25 - 0.1);
      rgb(o, mix(0.3, 0.52, t) + peb * 0.16, mix(0.2, 0.37, t) + peb * 0.15, mix(0.12, 0.24, t) + peb * 0.14);
      o.h = n * 0.6 + peb * 0.5 + fine * 0.12;
      o.ro = 0.95 - peb * 0.2;
      o.me = 0;
    },
  },
  sand: {
    bump: 2.2,
    gen: (u, v, o) => {
      const warp = fbm2(u * 3, v * 3, 3, 3, 21);
      const rip = Math.sin((v * 22 + warp * 3.2 + Math.sin(u * Math.PI * 2 * 2) * 0.25) * Math.PI * 2) * 0.5 + 0.5;
      const fine = vnoise2(u * 140, v * 140, 140, 22);
      const big = fbm2(u * 4, v * 4, 3, 4, 23);
      const t = sat(rip * 0.35 + big * 0.5 + fine * 0.3);
      rgb(o, mix(0.74, 0.93, t), mix(0.62, 0.8, t), mix(0.4, 0.56, t));
      o.h = rip * 0.6 + big * 0.3 + fine * 0.1;
      o.ro = 0.88 + fine * 0.1;
      o.me = 0;
    },
  },
  rock: {
    bump: 4.2,
    gen: (u, v, o) => {
      const n = fbm2(u * 5, v * 5, 5, 5, 31);
      const rdg = 1 - Math.abs(fbm2(u * 4, v * 4, 4, 4, 32) * 2 - 1);
      worley2(u * 6, v * 6, 6, 33, w3);
      // rachadura: fio fino e interrompido (só em parte das emendas), mais relevo e sombra do que tinta
      const cm = sstep(0.42, 0.62, fbm2(u * 3, v * 3, 2, 3, 35));
      const crack = sstep(0.028 + 0.02 * n, 0.0, w3[1] - w3[0]) * cm;
      const strata = Math.sin((v * 9 + n * 2.5) * Math.PI * 2) * 0.5 + 0.5;
      const t = sat(n * 0.7 + rdg * 0.35 - crack * 0.16);
      const warm = fbm2(u * 3, v * 3, 2, 3, 34);
      rgb(o, mix(0.3, 0.62, t) + warm * 0.06, mix(0.29, 0.6, t) + warm * 0.03, mix(0.28, 0.58, t) - warm * 0.03 + strata * 0.02);
      o.h = n * 0.55 + rdg * 0.4 - crack * 0.45 + strata * 0.08 + w3[2] * 0.15;
      o.ro = 0.82 + (1 - t) * 0.12;
      o.me = 0;
    },
  },
  wood: {
    bump: 1.6,
    gen: (u, v, o) => {
      const g = grain(u, v, 41);
      const t = sat(g);
      rgb(o, mix(0.46, 0.7, t), mix(0.29, 0.48, t), mix(0.15, 0.27, t));
      o.h = g * 0.5;
      o.ro = 0.62 - t * 0.12;
      o.me = 0;
    },
  },
  planks: {
    bump: 2.6,
    gen: (u, v, o) => {
      const N = 4;
      const pv = v * N;
      const id = Math.floor(pv);
      const f = pv - id;
      const off = hash2(id, 7, 51);
      // emenda da tábua ao longo de U
      const uu = (u + off) % 1;
      const seamU = Math.min(uu, 1 - uu);
      const g = grain(u + off * 3.7, f / N + id * 0.31, 52 + id);
      const edge = Math.min(f, 1 - f);
      const gap = sstep(0.035, 0.012, edge) + sstep(0.006, 0.002, seamU);
      const tone = 0.86 + hash2(id, 3, 53) * 0.28;
      const t = sat(g);
      // pregos perto das emendas
      const nx = Math.abs(seamU - 0.03);
      const nail = sstep(0.012, 0.006, Math.hypot(nx, Math.abs(f - 0.25))) + sstep(0.012, 0.006, Math.hypot(nx, Math.abs(f - 0.75)));
      const k = (1 - sat(gap) * 0.8) * tone;
      rgb(o, mix(0.44, 0.68, t) * k * (1 - nail * 0.6), mix(0.28, 0.46, t) * k * (1 - nail * 0.55), mix(0.15, 0.26, t) * k * (1 - nail * 0.45));
      o.h = g * 0.25 + sstep(0, 0.06, edge) * 0.7 - sat(gap) * 0.6 + nail * 0.12 + hash2(id, 1, 54) * 0.12;
      o.ro = 0.7 - t * 0.12 - nail * 0.3;
      o.me = nail;
    },
  },
  metal: {
    bump: 1.3,
    gen: (u, v, o) => {
      const br = vnoise2(u * 3, v * 260, 3, 61) * 0.6 + vnoise2(u * 7, v * 120, 7, 62) * 0.4;
      const pu = u * 2;
      const pv = v * 2;
      const fu = pu - Math.floor(pu);
      const fv = pv - Math.floor(pv);
      const seam = Math.min(fu, 1 - fu, fv, 1 - fv);
      const groove = sstep(0.022, 0.008, seam);
      // rebites nos cantos das chapas
      const rx = Math.min(fu, 1 - fu) - 0.07;
      const ry = (fv * 4) % 1;
      const riv = sstep(0.03, 0.016, Math.hypot(rx, (Math.min(ry, 1 - ry) - 0.0) * 0.25)) * (seam < 0.12 ? 1 : 0);
      const smudge = fbm2(u * 4, v * 4, 3, 4, 63);
      const l = 0.74 + (br - 0.5) * 0.1 - groove * 0.35 + riv * 0.08 + (smudge - 0.5) * 0.06;
      rgb(o, l * 0.97, l * 0.99, l * 1.02);
      o.h = br * 0.08 - groove * 0.7 + riv * 0.5;
      o.ro = 0.34 + smudge * 0.22 + groove * 0.3;
      o.me = 1 - groove * 0.5;
    },
  },
  rust: {
    bump: 3.2,
    gen: (u, v, o) => {
      const br = vnoise2(u * 3, v * 200, 3, 71);
      const n = fbm2(u * 5, v * 5, 5, 5, 72);
      const drip = fbm2(u * 14, v * 2.5, 3, 14, 73);
      const r = sstep(0.42, 0.62, n * 0.75 + drip * 0.35);
      const pit = vnoise2(u * 70, v * 70, 70, 74);
      const flake = sstep(0.5, 0.56, n * 0.75 + drip * 0.35) - sstep(0.56, 0.6, n * 0.75 + drip * 0.35);
      const ml = 0.5 + (br - 0.5) * 0.1;
      const rr = mix(0.34, 0.62, pit);
      rgb(o, mix(ml * 0.96, rr, r), mix(ml * 1.0, rr * 0.5, r) + flake * 0.05, mix(ml * 1.03, rr * 0.2, r));
      o.h = mix(br * 0.06 + 0.3, 0.38 + pit * 0.5, r) + flake * 0.25;
      o.ro = mix(0.42, 0.95, r);
      o.me = mix(1, 0.1, r);
    },
  },
  concrete: {
    bump: 2.2,
    gen: (u, v, o) => {
      const n = fbm2(u * 5, v * 5, 5, 5, 81);
      const fine = vnoise2(u * 110, v * 110, 110, 82);
      worley2(u * 40, v * 40, 40, 83, w3);
      const pore = sstep(0.16, 0.05, w3[0]) * sstep(0.7, 0.9, w3[2]);
      const stain = fbm2(u * 2, v * 7, 4, 2, 84);
      const fu = (u * 2) % 1;
      const fv = (v * 2) % 1;
      const seam = Math.min(fu, 1 - fu, fv, 1 - fv);
      const groove = sstep(0.014, 0.004, seam);
      const tie = sstep(0.03, 0.02, Math.hypot(Math.abs(fu - 0.5) - 0.3, Math.abs(fv - 0.5) - 0.3));
      const l = 0.6 + (n - 0.5) * 0.2 + (fine - 0.5) * 0.07 - pore * 0.22 - groove * 0.25 - (stain - 0.5) * 0.12 - tie * 0.2;
      rgb(o, l * 1.0, l * 0.99, l * 0.96);
      o.h = n * 0.3 + fine * 0.12 - pore * 0.6 - groove * 0.8 - tie * 0.5;
      o.ro = 0.86 + fine * 0.08;
      o.me = 0;
    },
  },
  asphalt: {
    // asfalto de estrada: grão de poucos milímetros, quase liso a 2 m (nada de pedra grande nem rachadura
    // desenhada, que no ladrilho vira escama e padrão repetido). Ladrilho pensado para ~2 m.
    bump: 0.8,
    gen: (u, v, o) => {
      worley2(u * 180, v * 180, 180, 91, w3);
      const grit = sstep(0.55, 0.15, w3[0]);
      const tone = w3[2];
      worley2(u * 64, v * 64, 64, 94, w3);
      // pedrisco claro esparso (1 em cada 4 células)
      const peb = w3[2] > 0.74 ? sstep(0.28, 0.1, w3[0]) : 0;
      const n = fbm2(u * 4, v * 4, 4, 4, 92);
      const n2 = fbm2(u * 16, v * 16, 3, 16, 95);
      const l = 0.2 + grit * (0.025 + tone * 0.085) + peb * 0.1 + (n - 0.5) * 0.06 + (n2 - 0.5) * 0.045;
      rgb(o, l, l, l * 1.03);
      o.h = grit * 0.3 + peb * 0.35 + n2 * 0.12;
      o.ro = 0.93 - grit * 0.04 - peb * 0.08;
      o.me = 0;
    },
  },
  brick: {
    bump: 3.6,
    gen: (u, v, o) => {
      const NY = 8;
      const NX = 4;
      const by = v * NY;
      const row = Math.floor(by);
      const bx = u * NX + (row % 2) * 0.5;
      const col = Math.floor(bx);
      const fx = bx - col;
      const fy = by - row;
      const wob = (fbm2(u * 24, v * 24, 2, 24, 101) - 0.5) * 0.03;
      const ex = Math.min(fx, 1 - fx) * 2 + wob;
      const ey = Math.min(fy, 1 - fy) + wob;
      const e = Math.min(ex, ey);
      const mortar = sstep(0.075, 0.04, e);
      const id = hash2(((col % NX) + NX) % NX, row, 102);
      const id2 = hash2(((col % NX) + NX) % NX, row, 103);
      const n = fbm2(u * 30, v * 30, 3, 30, 104);
      const chip = sstep(0.6, 0.85, fbm2(u * 12, v * 12, 3, 12, 105)) * sstep(0.2, 0.05, e);
      const tone = 0.8 + id * 0.36;
      const br = mix(0.6, 0.72, id2) * tone;
      const bg = mix(0.25, 0.33, id2) * tone;
      const bb = mix(0.19, 0.24, id2) * tone;
      const k = 1 + (n - 0.5) * 0.25 - chip * 0.25;
      const m = sat(mortar + chip * 0.6);
      const ml = 0.66 + (n - 0.5) * 0.12;
      rgb(o, mix(br * k, ml, m), mix(bg * k, ml * 0.97, m), mix(bb * k, ml * 0.92, m));
      o.h = mix(0.75 + n * 0.14 + id * 0.1 + sstep(0, 0.12, e) * 0.1, 0.25 + n * 0.1, m);
      o.ro = mix(0.8, 0.95, m);
      o.me = 0;
    },
  },
  tile: {
    bump: 2.2,
    gen: (u, v, o) => {
      const N = 4;
      const tx = u * N;
      const ty = v * N;
      const cx = Math.floor(tx);
      const cy = Math.floor(ty);
      const fx = tx - cx;
      const fy = ty - cy;
      const e = Math.min(fx, 1 - fx, fy, 1 - fy);
      const grout = sstep(0.045, 0.028, e);
      const id = hash2(cx, cy, 111);
      const n = fbm2(u * 10, v * 10, 3, 10, 112);
      const l = 0.9 - id * 0.06 + (n - 0.5) * 0.04;
      const gl = 0.52 + (vnoise2(u * 80, v * 80, 80, 113) - 0.5) * 0.12;
      rgb(o, mix(l, gl, grout), mix(l * 0.99, gl * 0.98, grout), mix(l * 0.97, gl * 0.94, grout));
      o.h = mix(0.6 + sstep(0.028, 0.11, e) * 0.35 + n * 0.02, 0.2, grout);
      o.ro = mix(0.12 + n * 0.1, 0.92, grout);
      o.me = 0;
    },
  },
  fabric: {
    bump: 2.4,
    gen: (u, v, o) => {
      const N = 32;
      const wx = u * N;
      const wy = v * N;
      const cx = Math.floor(wx);
      const cy = Math.floor(wy);
      const over = (cx + cy) % 2 === 0;
      const fx = wx - cx - 0.5;
      const fy = wy - cy - 0.5;
      // fio por cima: lombada alongada no sentido do fio
      const th = over ? Math.cos(fy * Math.PI) * (0.6 + 0.4 * Math.cos(fx * Math.PI * 0.6)) : Math.cos(fx * Math.PI) * (0.6 + 0.4 * Math.cos(fy * Math.PI * 0.6));
      const fuzz = vnoise2(u * 200, v * 200, 200, 121);
      const big = fbm2(u * 4, v * 4, 3, 4, 122);
      const l = 0.74 + th * 0.14 + (fuzz - 0.5) * 0.08 + (big - 0.5) * 0.06;
      rgb(o, l, l, l);
      o.h = th * 0.7 + fuzz * 0.1;
      o.ro = 0.93;
      o.me = 0;
    },
  },
  snow: {
    bump: 1.5,
    gen: (u, v, o) => {
      const n = fbm2(u * 4, v * 4, 4, 4, 131);
      const drift = Math.sin((v * 5 + n * 2 + u * 1) * Math.PI * 2) * 0.5 + 0.5;
      const sp = vnoise2(u * 180, v * 180, 180, 132);
      const l = 0.9 + n * 0.07 + (sp > 0.82 ? 0.05 : 0);
      rgb(o, l * 0.97, l * 0.985, Math.min(1, l * 1.02));
      o.h = n * 0.6 + drift * 0.3 + sp * 0.06;
      o.ro = 0.62 - (sp > 0.82 ? 0.3 : 0);
      o.me = 0;
    },
  },
  // tinta/esmalte/louça: quase branco (a cor vem de `color` ou da cor por vértice), casca de laranja
  // bem fina, poeira nas partes baixas do relevo. Para veículo, brinquedo, vaso, placa.
  paint: {
    bump: 0.5,
    gen: (u, v, o) => {
      const peel = vnoise2(u * 90, v * 90, 90, 141);
      const dust = fbm2(u * 5, v * 5, 4, 5, 142);
      const scuff = sstep(0.72, 0.86, fbm2(u * 9, v * 3, 3, 3, 143));
      const l = 0.93 - dust * 0.07 - scuff * 0.06;
      rgb(o, l, l, l);
      o.h = peel * 0.35 + dust * 0.3;
      o.ro = 0.3 + dust * 0.16 + scuff * 0.25;
      o.me = 0;
    },
  },
};

function tex(d: Uint8Array<ArrayBuffer>, n: number, srgb: boolean, aniso: number): THREE.DataTexture {
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

const cache = new Map<string, PbrMaps>();
const lowCache = new Map<string, THREE.DataTexture>();
/** quanto tempo (ms) a geração de cada mapa levou (telemetria/QA) */
export const pbrBakeMs: Record<string, number> = {};

function bake(kind: PbrKind, n: number): { col: Uint8Array<ArrayBuffer>; nor: Uint8Array<ArrayBuffer>; orm: Uint8Array<ArrayBuffer>; low: Uint8Array<ArrayBuffer> } {
  const spec = SPEC[kind];
  const px: Px = { r: 0, g: 0, b: 0, h: 0, ro: 0.8, me: 0 };
  const H = new Float32Array(n * n);
  const col = new Uint8Array(n * n * 4);
  const orm = new Uint8Array(n * n * 4);
  const nor = new Uint8Array(n * n * 4);
  const low = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      spec.gen((x + 0.5) / n, (y + 0.5) / n, px);
      const i = y * n + x;
      H[i] = px.h;
      col[i * 4] = sat(px.r) * 255;
      col[i * 4 + 1] = sat(px.g) * 255;
      col[i * 4 + 2] = sat(px.b) * 255;
      col[i * 4 + 3] = 255;
      orm[i * 4 + 1] = sat(px.ro) * 255;
      orm[i * 4 + 2] = sat(px.me) * 255;
      orm[i * 4 + 3] = 255;
    }
  // oclusão: quanto o pixel está abaixo da média borrada da vizinhança (cavidade)
  const R = Math.max(2, Math.round(n / 40));
  const tmp = new Float32Array(n * n);
  const blur = new Float32Array(n * n);
  const wr = (i: number) => ((i % n) + n) % n;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let s = 0;
      for (let k = -R; k <= R; k++) s += H[y * n + wr(x + k)];
      tmp[y * n + x] = s / (2 * R + 1);
    }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let s = 0;
      for (let k = -R; k <= R; k++) s += tmp[wr(y + k) * n + x];
      blur[y * n + x] = s / (2 * R + 1);
    }
  const b = spec.bump * (n / 256);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const dx = (H[y * n + wr(x + 1)] - H[y * n + wr(x - 1)]) * b;
      const dy = (H[wr(y + 1) * n + x] - H[wr(y - 1) * n + x]) * b;
      const l = Math.hypot(dx, dy, 1);
      nor[i * 4] = (-dx / l) * 127.5 + 127.5;
      nor[i * 4 + 1] = (-dy / l) * 127.5 + 127.5;
      nor[i * 4 + 2] = (1 / l) * 127.5 + 127.5;
      nor[i * 4 + 3] = 255;
      const ao = sat(1 - Math.max(0, blur[i] - H[i]) * 2.6);
      orm[i * 4] = ao * 255;
      // versão barata: oclusão + luz de cima-esquerda assadas na cor
      const lit = sat(0.86 + (-dx * 0.45 - dy * 0.45) / l) * (0.55 + 0.45 * ao);
      const k = 0.62 + lit * 0.5;
      low[i * 4] = Math.min(255, col[i * 4] * k);
      low[i * 4 + 1] = Math.min(255, col[i * 4 + 1] * k);
      low[i * 4 + 2] = Math.min(255, col[i * 4 + 2] * k);
      low[i * 4 + 3] = 255;
    }
  return { col, nor, orm, low };
}

/** Mapas PBR do material no tamanho pedido (potência de 2). Gera na 1ª chamada, depois é cache. */
export function pbrTextures(kind: PbrKind, size = 256, anisotropy = 4): PbrMaps {
  const key = kind + size;
  let m = cache.get(key);
  if (m) return m;
  const t0 = performance.now();
  const b = bake(kind, size);
  m = { map: tex(b.col, size, true, anisotropy), normalMap: tex(b.nor, size, false, anisotropy), ormMap: tex(b.orm, size, false, anisotropy), size };
  cache.set(key, m);
  lowCache.set(key, tex(b.low, size, true, Math.min(2, anisotropy)));
  pbrBakeMs[key] = Math.round(performance.now() - t0);
  return m;
}
/** Albedo "pronto" (oclusão e relevo assados) para materiais sem normal map. */
export function pbrLowTexture(kind: PbrKind, size = 128): THREE.DataTexture {
  const key = kind + size;
  if (!lowCache.has(key)) pbrTextures(kind, size, 2);
  return lowCache.get(key)!;
}

export interface PbrOptions {
  /** multiplica a cor (tingir tecido, metal pintado...) */
  color?: THREE.ColorRepresentation;
  /** repetições da textura por unidade de UV (padrão 1) */
  repeat?: number | [number, number];
  roughness?: number;
  metalness?: number;
  normalScale?: number;
  envMapIntensity?: number;
  /** reflexo rasante dos não-metais, 0..1 (padrão: o do tipo; 1 = Standard puro do three) */
  sheen?: number;
  vertexColors?: boolean;
  side?: THREE.Side;
  /** força o tamanho da textura (padrão: o do nível) */
  size?: number;
  /** força o caminho barato (Lambert) mesmo em nível alto */
  cheap?: boolean;
}

/** clone com `repeat` próprio: compartilha a imagem (um upload só na GPU). Entra em `own` para morrer junto com o material. */
function rep<T extends THREE.Texture>(t: T, r: number | [number, number] | undefined, own: THREE.Texture[]): T {
  if (r === undefined || r === 1) return t;
  const c = t.clone() as T;
  if (typeof r === 'number') c.repeat.set(r, r);
  else c.repeat.set(r[0], r[1]);
  c.needsUpdate = true;
  own.push(c);
  return c;
}
function ownTextures(m: THREE.Material, own: THREE.Texture[]): void {
  if (!own.length) return;
  m.addEventListener('dispose', () => {
    for (const t of own) t.dispose();
    own.length = 0;
  });
}

/**
 * Material pronto para o nível: Standard com 3 mapas (Médio/Alto) ou Lambert com albedo assado (Mínimo/Baixo).
 * As texturas ficam no cache do módulo (`disposePbr()` solta); `material.dispose()` solta o que é só dele.
 */
export function pbrMaterial(kind: PbrKind, q: GfxQ, o: PbrOptions = {}): THREE.MeshStandardMaterial | THREE.MeshLambertMaterial {
  const size = o.size ?? q.texSize;
  const own: THREE.Texture[] = [];
  const look = LOOK[kind];
  if (!q.pbr || o.cheap) {
    const m = new THREE.MeshLambertMaterial({ map: rep(pbrLowTexture(kind, Math.min(size, 128)), o.repeat, own), color: o.color ?? 0xffffff, vertexColors: !!o.vertexColors, side: o.side ?? THREE.FrontSide });
    m.name = 'gfx-' + kind;
    m.userData.gfxRefl = look.refl * (o.metalness ?? 1);
    m.combine = THREE.MixOperation;
    m.reflectivity = m.userData.gfxRefl;
    ownTextures(m, own);
    track(m);
    return m;
  }
  const t = pbrTextures(kind, size, q.anisotropy);
  const orm = rep(t.ormMap, o.repeat, own);
  const m = new THREE.MeshStandardMaterial({
    map: rep(t.map, o.repeat, own),
    normalMap: rep(t.normalMap, o.repeat, own),
    roughnessMap: orm,
    metalnessMap: orm,
    aoMap: orm,
    roughness: o.roughness ?? 1,
    metalness: o.metalness ?? 1,
    color: o.color ?? 0xffffff,
    vertexColors: !!o.vertexColors,
    side: o.side ?? THREE.FrontSide,
    envMapIntensity: look.env * (o.envMapIntensity ?? 1),
  });
  m.normalScale.setScalar(o.normalScale ?? 1);
  m.name = 'gfx-' + kind;
  const f90 = o.sheen ?? look.f90;
  if (f90 < 0.999) {
    const k = f90.toFixed(3);
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', F90_CHUNK.split('F90K').join(k));
    };
    m.customProgramCacheKey = () => 'gfx-f90-' + k;
  }
  ownTextures(m, own);
  track(m);
  return m;
}
/** trecho do three com o reflexo rasante dos não-metais reduzido (metal segue físico) */
const F90_CHUNK = THREE.ShaderChunk.lights_physical_fragment
  .split('material.specularF90 = 1.0;')
  .join('material.specularF90 = mix( F90K, 1.0, metalnessFactor );')
  .split('mix( vec3( 0.04 ), diffuseColor.rgb, metalnessFactor )')
  .join('mix( vec3( 0.04 * ( 0.35 + 0.65 * F90K ) ), diffuseColor.rgb, metalnessFactor )');

/* ------------------------------ lava ------------------------------ */
let lavaT: THREE.DataTexture | null = null;
/**
 * textura da lava (ladrilhável): R = distância até a racha grande (0 na racha … 1 no meio da placa),
 * G = ruído de fluxo/deformação, B = distância até a racha fina, A = mapa largo de calor
 */
export function lavaTexture(): THREE.DataTexture {
  if (lavaT) return lavaT;
  const n = 256;
  const d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = x / n;
      const v = y / n;
      // placas irregulares: células deformadas em duas escalas
      const wx = (fbm2(u * 3, v * 3, 3, 3, 201) - 0.5) * 0.34 + (fbm2(u * 11, v * 11, 2, 11, 207) - 0.5) * 0.07;
      const wy = (fbm2(u * 3 + 7, v * 3, 3, 3, 202) - 0.5) * 0.34 + (fbm2(u * 11, v * 11, 2, 11, 208) - 0.5) * 0.07;
      worley2((u + wx) * 4, (v + wy) * 4, 4, 203, w3);
      const big = sat((w3[1] - w3[0]) / 0.42);
      worley2((u + wy * 0.7) * 11, (v + wx * 0.7) * 11, 11, 204, w3);
      const fine = sat((w3[1] - w3[0]) / 0.5);
      const i = (y * n + x) * 4;
      d[i] = big * 255;
      d[i + 1] = fbm2(u * 6, v * 6, 4, 6, 205) * 255;
      d[i + 2] = fine * 255;
      d[i + 3] = sat((fbm2(u * 2, v * 2, 3, 2, 206) - 0.5) * 1.7 + 0.5) * 255;
    }
  lavaT = tex(d, n, false, 4);
  return lavaT;
}
/** relógio compartilhado dos materiais animados do gfx (lava): o `env.update` avança; sem env, some `gfxTime.value += dt`. */
export const gfxTime = { value: 0 };

/**
 * trecho GLSL: cor emissiva da lava em função de (xz do mundo ou uv), usado também pelo fluido do tsunami de lava.
 * `gLavaCool` (0..1, global) esfria o ponto: use na borda da poça para a crosta fechar. 3 leituras de textura.
 */
export const LAVA_GLSL = /* glsl */ `
uniform sampler2D uLava; uniform float uLavaTime; uniform float uLavaScale; uniform float uLavaHeat; uniform vec2 uLavaFlow;
float gLavaCool = 0.0;
vec4 lavaColor(vec2 p, out float crust){
  vec2 q = p * uLavaScale;
  float t = uLavaTime;
  vec2 fl = uLavaFlow * t * 0.011;
  // escala larga: onde está quente (rios de lava) e onde a crosta fechou; anda devagar
  vec4 w = texture2D(uLava, q * 0.31 + fl * 0.35 + vec2(0.13, 0.57));
  vec2 wq = q + (w.gb - 0.5) * 0.2;
  // placas grandes escorrendo + placas pequenas contra a corrente (não "pula": só translação)
  vec4 a = texture2D(uLava, wq + fl);
  vec4 b = texture2D(uLava, wq * 2.63 + vec2(0.37, 0.11) - fl.yx * 1.3);
  float temp = w.a * 1.15 + (a.g - 0.5) * 0.45 + (uLavaHeat - 1.0) * 0.4 - gLavaCool * 0.85;
  // rachas: largas onde está quente, fios onde esfriou
  float cw = mix(0.035, 0.5, smoothstep(0.3, 0.8, temp));
  float c1 = 1.0 - smoothstep(0.0, cw, a.r);
  float c2 = (1.0 - smoothstep(0.0, cw * 0.5, b.b)) * mix(0.45, 0.85, smoothstep(0.3, 0.7, temp));
  // poça quente: laranja com veias mais claras (um amarelo liso vira mancha chapada de perto e em escala grande)
  float pool = smoothstep(0.8, 1.02, temp) * (0.4 + 0.3 * b.g + 0.22 * a.g);
  float pulse = 0.86 + 0.14 * sin(t * 1.25 + w.g * 9.0 + a.g * 5.0);
  float heat = clamp(max(max(c1, c2), pool) * pulse * (1.0 - gLavaCool * 0.5), 0.0, 1.0);
  crust = 1.0 - smoothstep(0.1, 0.5, heat);
  // corpo negro de desenho: vermelho fundo → laranja → amarelo-ouro (nunca branco)
  vec3 hot = mix(vec3(0.42, 0.02, 0.0), vec3(1.0, 0.17, 0.01), smoothstep(0.08, 0.5, heat));
  hot = mix(hot, vec3(1.0, 0.42, 0.03), smoothstep(0.45, 0.8, heat));
  hot = mix(hot, vec3(1.0, 0.54, 0.07), smoothstep(0.8, 1.0, heat));
  // teto baixo de propósito: acima disto o tom + bloom lavam a poça para amarelo-claro
  vec3 emis = hot * (0.22 + heat * heat * 1.3);
  // crosta: escura, irregular em três escalas, mais clara no meio da placa; a racha esquenta a beirada
  float plate = a.r * 0.55 + b.b * 0.25 + b.g * 0.35;
  vec3 rock = vec3(0.017, 0.013, 0.0125) * (0.35 + 1.5 * plate) + vec3(0.009, 0.0075, 0.0075) * w.g;
  float rim = 1.0 - smoothstep(0.0, cw * 2.6 + 0.08, min(a.r, b.b * 1.6 + 0.02));
  rock += vec3(0.55, 0.07, 0.0) * rim * rim * (0.25 + 0.75 * smoothstep(0.2, 0.7, temp)) * (1.0 - gLavaCool);
  return vec4(mix(emis, rock, crust), heat);
}`;
export function lavaUniforms(scale = 0.12): Record<string, THREE.IUniform> {
  return { uLava: { value: lavaTexture() }, uLavaTime: gfxTime, uLavaScale: { value: scale }, uLavaHeat: { value: 1 }, uLavaFlow: { value: new THREE.Vector2(1, 0.4) } };
}
/**
 * Lava emissiva animada (crosta escura em placas, rachas laranja que pulsam, rios quentes que andam devagar).
 * `world: true` projeta pela posição XZ do mundo (planos/terreno); senão usa o UV da malha.
 * `edge` (0..1): fração do raio, a partir da borda do UV, em que a lava esfria e a crosta fecha (poças).
 * Custo: 3 leituras de textura; não recebe luz (ela é a luz). A cor passa de 1 (HDR) para o bloom pegar.
 */
export function lavaMaterial(o: { scale?: number; world?: boolean; heat?: number; flow?: [number, number]; side?: THREE.Side; edge?: number } = {}): THREE.ShaderMaterial {
  const u = lavaUniforms(o.scale ?? (o.world === false ? 2 : 0.12));
  u.uLavaHeat.value = o.heat ?? 1;
  if (o.flow) (u.uLavaFlow.value as THREE.Vector2).set(o.flow[0], o.flow[1]);
  return new THREE.ShaderMaterial({
    name: 'gfx-lava',
    defines: { WORLD: o.world === false ? 0 : 1 },
    uniforms: { ...THREE.UniformsLib.fog, ...u, uLavaEdge: { value: o.edge ?? 0 } },
    vertexShader: /* glsl */ `
#include <common>
#include <fog_pars_vertex>
varying vec2 vP; varying vec2 vUv0;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  #if WORLD == 1
  vP = wp.xz;
  #else
  vP = uv;
  #endif
  vUv0 = uv;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: /* glsl */ `
#include <common>
#include <fog_pars_fragment>
${LAVA_GLSL}
uniform float uLavaEdge;
varying vec2 vP; varying vec2 vUv0;
void main(){
  if (uLavaEdge > 0.0) gLavaCool = smoothstep(1.0 - uLavaEdge, 1.0, length(vUv0 - 0.5) * 2.0);
  float crust;
  vec4 lv = lavaColor(vP, crust);
  gl_FragColor = vec4(lv.rgb, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
    side: o.side ?? THREE.FrontSide,
    fog: true,
  });
}

/** libera todas as texturas PBR em cache */
export function disposePbr(): void {
  for (const m of cache.values()) {
    m.map.dispose();
    m.normalMap.dispose();
    m.ormMap.dispose();
  }
  for (const t of lowCache.values()) t.dispose();
  cache.clear();
  lowCache.clear();
  lavaT?.dispose();
  lavaT = null;
}

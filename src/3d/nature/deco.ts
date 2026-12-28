/* ============================================================
 *  NATUREZA — vegetação baixa e miudezas do chão, no mesmo atlas das
 *  árvores (folha recortada, luz atravessando, vento): moita, moita com
 *  fruta, samambaia, bananeira, capim alto, flores, cipó, tronco caído,
 *  pedra lascada com musgo.
 *  Cores CINZA/BRANCO = recebem a cor da instância (ver tintGray);
 *  cores saturadas (caule, musgo, fruta) ficam como estão.
 *  Use sempre com natureMat()/natureWind(): sem o atlas a folha vira um quadrado.
 * ============================================================ */
import * as THREE from 'three';
import { cellUV, type CellName } from './atlas';
import { Mesher, unitIco } from './mesher';
import { hash3, rng, vnoise3 } from './noise';
import { PlantMesh, type RGB3, type V3 } from './plant';

const TAU = Math.PI * 2;
const _c = new THREE.Color();
const rgb = (h: string): RGB3 => {
  _c.set(h);
  return [_c.r, _c.g, _c.b];
};
const WHITE: RGB3 = [1, 1, 1];

/** miolo comum das moitas: ramos que saem do chão em cúpula, escuros embaixo, claros em cima */
function clump(m: PlantMesh, R: () => number, cell: CellName, n: number, rx: number, h: number, size: number, c: RGB3): void {
  for (let i = 0; i < n; i++) {
    const f = (i + 0.5) / n;
    // espiral na cúpula: os primeiros são os de cima
    const a = i * 2.4 + R() * 0.7;
    const el = Math.acos(1 - f * 0.96);
    const dx = Math.sin(el) * Math.cos(a);
    const dy = Math.cos(el);
    const dz = Math.sin(el) * Math.sin(a);
    const sz = size * (0.8 + R() * 0.45);
    const k0 = 0.32 + R() * 0.1;
    const p: V3 = [dx * rx * k0, Math.max(0.0, dy * h * k0 - 0.04 + 0.06 * R()), dz * rx * k0];
    const l = Math.hypot(dx * rx, dy * h + 0.18, dz * rx);
    const dir: V3 = [(dx * rx) / l, (dy * h + 0.18) / l, (dz * rx) / l];
    // o lado do ramo gira em volta da direção (nunca todos de chapa)
    const roll = (R() - 0.5) * 1.8;
    let s: V3 = [-Math.sin(a), 0, Math.cos(a)];
    const up: V3 = [dir[1] * s[2] - dir[2] * s[1], dir[2] * s[0] - dir[0] * s[2], dir[0] * s[1] - dir[1] * s[0]];
    s = [s[0] * Math.cos(roll) + up[0] * Math.sin(roll), s[1] * Math.cos(roll) + up[1] * Math.sin(roll), s[2] * Math.cos(roll) + up[2] * Math.sin(roll)];
    const ao = 0.6 + 0.4 * dy;
    m.card(cell, p, dir, s, sz, sz, [dx, dy + 0.45, dz], c, ao * 0.5, ao * (0.9 + R() * 0.16), R(), 0.25, 1, 0.12, R() < 0.5);
  }
}

/** arbusto (cinza → a cor vem da instância), ~1,2 m de largura; 18 ramos (lod 1: 9) */
export function natureBush(seed = 1, lod = 0): THREE.BufferGeometry {
  const m = new PlantMesh();
  const R = rng(seed * 31 + 7);
  const cell: CellName = (['oval', 'small', 'glossy'] as const)[seed % 3];
  clump(m, R, cell, lod ? 10 : 22, 0.72, 0.85, lod ? 0.86 : 0.7, WHITE);
  return m.build();
}

/** arbusto com frutinhas (cor própria, não tingida) */
export function natureBerryBush(berry: string, seed = 3): THREE.BufferGeometry {
  const m = new PlantMesh();
  const R = rng(seed * 17 + 1);
  clump(m, R, 'oval', 22, 0.82, 0.95, 0.76, rgb('#6a9a3e'));
  const c = rgb(berry);
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4 + R();
    const e = 0.25 + R() * 1.05;
    const r = 0.62 + R() * 0.14;
    m.ball(Math.cos(a) * Math.cos(e) * r, 0.12 + Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r, 0.045 + R() * 0.02, c, 5);
  }
  return m.build();
}

/** tufo de flores: folhinhas verdes e cachos de flor (pétala branca = cor da instância) */
export function natureFlowers(seed = 5): THREE.BufferGeometry {
  const m = new PlantMesh();
  const R = rng(seed);
  const g = rgb('#5a8a34');
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI + R() * 0.5;
    const l = (R() - 0.5) * 0.3;
    m.card('grass', [0, -0.02, 0], [l, 1, l * 0.5], [Math.cos(a), 0, Math.sin(a)], 0.3, 0.42, [0, 1, 0], g, 0.55, 1, R(), 0.1, 1, 0, R() < 0.5);
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + R();
    const t = 0.5 + R() * 0.35;
    // o cacho deita para fora: dá para ver as pétalas de cima e de lado
    const dir: V3 = [Math.cos(a) * Math.cos(t), Math.sin(t), Math.sin(a) * Math.cos(t)];
    m.card('flower', [-Math.cos(a) * 0.1, 0.2 + R() * 0.06, -Math.sin(a) * 0.1], dir, [-Math.sin(a), 0, Math.cos(a)], 0.36, 0.36, [0, 1, 0], WHITE, 0.92, 1, R(), 0.12, 1, 0, R() < 0.5);
  }
  return m.build();
}

/** samambaia: 9 folhas arqueadas em roseta (cinza → cor da instância) */
export function natureFern(seed = 9, lod = 0): THREE.BufferGeometry {
  const m = new PlantMesh();
  const R = rng(seed);
  const n = lod ? 6 : 10;
  for (let f = 0; f < n; f++) {
    const inner = f % 3 === 0;
    const a = f * 2.4 + R() * 0.4;
    m.blade('fern', [0, 0, 0], a, inner ? 1.2 : 0.85 + R() * 0.2, (inner ? 0.62 : 0.85) * (0.85 + R() * 0.3), 0.36, inner ? 1.2 : 1.7, 0.25, lod ? 3 : 4, WHITE, 0.5, 1, R(), 0.2, { flat: true, along: 'v' });
  }
  return m.build();
}

/** bananeira: touceira de folhas largas rasgadas, com pseudocaule; altura h (m) */
export function natureBanana(h = 2.6, seed = 3, lod = 0): THREE.BufferGeometry {
  const m = new PlantMesh();
  const R = rng(seed * 13 + 5);
  const st = rgb('#a8a468');
  const g = rgb('#6f9c3c');
  const old = rgb('#a08a48');
  const stems = lod ? 1 : 2;
  for (let q = 0; q < stems; q++) {
    const s = q ? 0.6 : 1;
    const x = q ? 0.42 : 0;
    const z = q ? 0.2 : 0;
    const top = h * 0.45 * s;
    const lx = (R() - 0.5) * 0.25;
    m.tube([new THREE.Vector3(x, -0.1, z), new THREE.Vector3(x + lx * 0.4, top * 0.5, z), new THREE.Vector3(x + lx, top, z)], [0.12 * s, 0.095 * s, 0.06 * s], lod ? 5 : 8, 'peel', 1, st, { ao: (j) => 0.6 + j * 0.2 });
    const n = lod ? 6 : q ? 5 : 9;
    for (let i = 0; i < n; i++) {
      const dry = !q && i === n - 1;
      const t = i / n;
      m.blade('banana', [x + lx, top - 0.04 + (1 - t) * 0.08, z], i * 2.4 + R() * 0.4, dry ? -0.5 : 1.35 - t * 0.85, h * 0.62 * s * (0.8 + R() * 0.25), h * 0.17 * s, dry ? 0.9 : 1.1 + t * 0.7, 0.3, lod ? 3 : 5, dry ? old : g, 0.6, 1, R(), 0.35, { along: 'v' });
    }
  }
  return m.build();
}

/** cipó: cortina de folhas pendurada, `w`×`h` m, topo em y = 0 */
export function natureVine(w = 0.8, h = 2.2, seed = 1, leaf = '#5f8a36'): THREE.BufferGeometry {
  const m = new PlantMesh();
  const R = rng(seed * 7 + 2);
  const c = rgb(leaf);
  const n = Math.max(1, Math.round(h / 0.75));
  for (let s = 0; s < 2; s++) {
    let y = 0;
    const off = (s - 0.5) * 0.12;
    for (let i = 0; i < n; i++) {
      const L = (h / n) * (0.95 + R() * 0.1);
      m.card('vine', [(R() - 0.5) * w * 0.15, y, off], [0, -1, off * 0.3], [1, 0, s ? 0.18 : -0.18], L, w * (1 - (i / n) * 0.35), [0, 0.35, s ? 1 : -1], c, 0.95 - (i / n) * 0.1, 0.9, 0.3, 0.15 + (i / n) * 0.4, 1, 0, R() < 0.5);
      y -= L * 0.96;
    }
  }
  return m.build();
}

/** tronco caído (deitado em X, comprimento L, raio r) com tocos de galho, musgo por cima e samambaia do lado */
export function natureLog(L = 3.2, r = 0.24, seed = 2, lod = 0): THREE.BufferGeometry {
  const m = new PlantMesh();
  const R = rng(seed * 11 + 3);
  const c = rgb('#9a8468');
  const pts: THREE.Vector3[] = [];
  const rr: number[] = [];
  const n = lod ? 3 : 6;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push(new THREE.Vector3((t - 0.5) * L, r * 0.72 + (R() - 0.5) * r * 0.25, Math.sin(t * 2.4 + seed) * r * 0.5));
    rr.push(r * (1.12 - t * 0.34) * (0.94 + R() * 0.12));
  }
  const v0 = m.nv;
  m.tube(pts, rr, lod ? 6 : 11, 'furrow', 2, c, { ao: () => 1, cap: true });
  // topo do corte da outra ponta: madeira clara
  const e = pts[0];
  const a = m.nv;
  m.v(e.x + 0.02, e.y, e.z, -1, 0, 0, rgb('#c8a878'), 0.9, 0, 0);
  for (let i = 0; i <= 10; i++) {
    const t = (i / 10) * TAU;
    m.v(e.x, e.y + Math.sin(t) * rr[0], e.z + Math.cos(t) * rr[0], -1, 0, 0, rgb('#8a6a48'), 0.8, 0, 0);
  }
  for (let i = 0; i < 10; i++) m.idx.push(a, a + 1 + i, a + 2 + i);
  const moss = rgb('#7c9a3e');
  for (let i = v0; i < a; i++) {
    const ny = m.nor[i * 3 + 1];
    const k = Math.min(1, Math.max(0, (ny - 0.25) * 2.2 + (hash3(i, seed, 4) - 0.5) * 0.7));
    const ao = 0.5 + 0.5 * Math.min(1, m.pos[i * 3 + 1] / (r * 1.2));
    for (let q = 0; q < 3; q++) m.col[i * 3 + q] = (c[q] + (moss[q] - c[q]) * k * 0.85) * ao;
  }
  for (let i = 0; i < (lod ? 1 : 3); i++) {
    const t = 0.35 + i * 0.22;
    const p = new THREE.Vector3((t - 0.5) * L, r * 0.8, 0);
    const q = R() * 2 - 1;
    m.tube([p, p.clone().add(new THREE.Vector3(r * 0.5, r * (1.3 + R()), r * q * 1.6))], [r * 0.24, r * 0.13], 5, 'furrow', 1, c, { ao: (j) => 0.6 + j * 0.2, cap: true });
  }
  if (!lod)
    for (let i = 0; i < 7; i++) m.blade('fern', [L * 0.28, 0, r * 0.9], i * 0.55 - 0.1, 0.8, 0.5 + R() * 0.2, 0.24, 1.5, 0.2, 3, rgb('#6f9438'), 0.5, 1, R(), 0.2, { flat: true });
  return m.build();
}

/**
 * Pedra grande de perto: lascada, com textura de pedra e musgo no topo e nas frestas. Raio ~1; assenta em y < 0.
 * Precisa do atlas (natureMat). `stone` branco = cor da instância.
 */
export function natureBoulder(seed = 2, o: { stone?: string; moss?: string; mossK?: number; lod?: number } = {}): THREE.BufferGeometry {
  const src = rockShape(seed, o.lod ? 1 : 2);
  const m = new PlantMesh();
  const st = rgb(o.stone ?? '#ffffff');
  const mo = rgb(o.moss ?? '#6f8f36');
  const mk = o.mossK ?? 0.8;
  const [u0, u1, v0, v1] = cellUV('rock');
  const { p, n, i } = src;
  // textura por face (plano que mais encara): sem esticar; vértice repetido só onde muda de plano
  const key = new Map<string, number>();
  const tri = (t: number) => {
    const q = (((t % 2) + 2) % 2);
    return q > 1 ? 2 - q : q;
  };
  for (let f = 0; f < i.length; f += 3) {
    const fx = Math.abs(n[i[f] * 3] + n[i[f + 1] * 3] + n[i[f + 2] * 3]);
    const fy = Math.abs(n[i[f] * 3 + 1] + n[i[f + 1] * 3 + 1] + n[i[f + 2] * 3 + 1]);
    const fz = Math.abs(n[i[f] * 3 + 2] + n[i[f + 1] * 3 + 2] + n[i[f + 2] * 3 + 2]);
    const ax = fy >= fx && fy >= fz ? 1 : fx >= fz ? 0 : 2;
    for (let c = 0; c < 3; c++) {
      const q = i[f + c];
      const k = q + '_' + ax;
      let id = key.get(k);
      if (id === undefined) {
        const x = p[q * 3];
        const y = p[q * 3 + 1];
        const z = p[q * 3 + 2];
        const a = ax === 0 ? z : x;
        const b = ax === 1 ? z : y;
        const ny = n[q * 3 + 1];
        const ao = 0.55 + 0.45 * Math.min(1, Math.max(0, (y + 0.15) / 0.7));
        const g = vnoise3(x * 3 + seed, y * 3, z * 3);
        const w = Math.min(1, Math.max(0, (ny - 0.45) * 2.2 + (g - 0.5) * 1.6)) * mk;
        const col: RGB3 = w > 0.12 ? [st[0] * 0.62 + (mo[0] - st[0] * 0.62) * w, st[1] * 0.62 + (mo[1] - st[1] * 0.62) * w, st[2] * 0.6 + (mo[2] - st[2] * 0.6) * w] : st;
        id = m.v(x, y, z, n[q * 3], ny, n[q * 3 + 2], col, ao * (0.92 + g * 0.16), u0 + (u1 - u0) * tri(a * 0.5 + 0.5), v0 + (v1 - v0) * tri(b * 0.5 + 0.5));
        key.set(k, id);
      }
      m.idx.push(id);
    }
  }
  return m.build();
}

function rockShape(seed: number, det: 1 | 2): { p: number[]; n: Float32Array; i: ArrayLike<number> } {
  const u = unitIco(det);
  const R = rng(seed);
  const sx = 1 + R() * 0.3;
  const sz = 0.85 + R() * 0.3;
  const sy = 0.78 + R() * 0.2;
  const tmp: number[] = [];
  for (let k = 0; k < u.p.length; k += 3) {
    const ux = u.p[k];
    const uy = u.p[k + 1];
    const uz = u.p[k + 2];
    const n = vnoise3(ux * 1.5 + seed, uy * 1.5, uz * 1.5 - seed);
    const n2 = vnoise3(ux * 3.1 - seed, uy * 3.1 + 2, uz * 3.1);
    const flat = uy > 0.6 ? 1 - (uy - 0.6) * 0.45 : 1; // topo levemente achatado
    const r = (0.72 + n * 0.5 + n2 * 0.12) * flat;
    tmp.push(ux * r * sx, uy * r * sy - 0.12, uz * r * sz);
  }
  // faces de quebra: planos que cortam a bola (pedra lascada, não batata)
  for (let c = 0; c < 6; c++) {
    const a = R() * TAU;
    const ny = R() * 1.3 - 0.35;
    const nl = Math.hypot(1, ny);
    const px = Math.cos(a) / nl;
    const py = ny / nl;
    const pz = Math.sin(a) / nl;
    const lim = 0.62 + R() * 0.16;
    for (let v = 0; v < tmp.length; v += 3) {
      const e = tmp[v] * px + tmp[v + 1] * py + tmp[v + 2] * pz - lim;
      if (e > 0) {
        tmp[v] -= px * e * 0.86;
        tmp[v + 1] -= py * e * 0.86;
        tmp[v + 2] -= pz * e * 0.86;
      }
    }
  }
  // normais: média das faces (suaves, mas com volume da deformação)
  const nrm = new Float32Array(tmp.length);
  for (let k = 0; k < u.i.length; k += 3) {
    const a = u.i[k] * 3;
    const b = u.i[k + 1] * 3;
    const c = u.i[k + 2] * 3;
    const e1x = tmp[b] - tmp[a];
    const e1y = tmp[b + 1] - tmp[a + 1];
    const e1z = tmp[b + 2] - tmp[a + 2];
    const e2x = tmp[c] - tmp[a];
    const e2y = tmp[c + 1] - tmp[a + 1];
    const e2z = tmp[c + 2] - tmp[a + 2];
    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;
    for (const v of [a, b, c]) {
      nrm[v] += nx;
      nrm[v + 1] += ny;
      nrm[v + 2] += nz;
    }
  }
  for (let v = 0; v < nrm.length; v += 3) {
    const l = Math.hypot(nrm[v], nrm[v + 1], nrm[v + 2]) || 1;
    nrm[v] /= l;
    nrm[v + 1] /= l;
    nrm[v + 2] /= l;
  }
  return { p: tmp, n: nrm, i: u.i };
}

/**
 * Pedra lascada (80 tri), só cor por vértice — pode ser fundida com outras peças: corpo BRANCO (tingido pela instância), musgo verde no topo.
 * Raio ~1, base afundada em y < 0 (assenta em encostas).
 */
export function natureRock(seed = 2, moss = '#6a9a3a', mossK = 0.55): THREE.BufferGeometry {
  const mc = new THREE.Color(moss);
  const m = new Mesher();
  const { p: tmp, n: nrm, i } = rockShape(seed, 1);
  for (let v = 0; v < tmp.length; v += 3) {
    const nx = nrm[v];
    const ny = nrm[v + 1];
    const nz = nrm[v + 2];
    const l = Math.hypot(nx, ny, nz) || 1;
    const up = ny / l;
    // musgo no topo; base mais escura (oclusão)
    const y = tmp[v + 1];
    const ao = 0.6 + 0.4 * Math.min(1, Math.max(0, (y + 0.15) / 0.6));
    const mk = mossK > 0 ? Math.min(1, Math.max(0, (up - 0.55) * 3.2)) * (0.6 + hash3(v, seed, 3) * 0.4) * mossK : 0;
    if (mk > 0.08) _c.setRGB(0.3, 0.3, 0.28).lerp(mc, Math.min(1, 0.35 + mk * 1.2)).multiplyScalar(ao);
    else {
      // cinza = recebe a cor da instância
      const j = 0.66 + hash3(v, seed, 5) * 0.2;
      _c.setRGB(ao * j, ao * j, ao * j);
    }
    m.vert(tmp[v], tmp[v + 1], tmp[v + 2], nx, ny, nz, _c.r, _c.g, _c.b);
  }
  for (let k = 0; k < i.length; k += 3) m.tri(i[k], i[k + 1], i[k + 2]);
  return m.build();
}

/** touceira de capim alto (cores próprias). `head` = espiga/pompom no topo (opcional) */
export function natureTuft(base = '#3f8a2e', tip = '#a8d85a', blades = 9, height = 0.85, head?: string, seed = 4): THREE.BufferGeometry {
  const m = new PlantMesh();
  const R = rng(seed);
  const cb = rgb(base);
  const ct = rgb(tip);
  const c: RGB3 = [(cb[0] + ct[0]) * 0.55, (cb[1] + ct[1]) * 0.55, (cb[2] + ct[2]) * 0.55];
  const n = Math.max(3, Math.round(blades * 0.65));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI + R() * 0.4;
    const l = 0.12 + R() * 0.3;
    const b = R() * TAU;
    const dir: V3 = [Math.cos(b) * l, 1, Math.sin(b) * l];
    const h = height * (0.75 + R() * 0.4);
    m.card('grass', [Math.cos(b) * 0.05, -0.03, Math.sin(b) * 0.05], dir, [Math.cos(a), 0, Math.sin(a)], h, height * (0.75 + R() * 0.3), [0, 1, 0], c, 0.5, 1.1, R(), 0.22, 2, 0.1, R() < 0.5);
  }
  if (head) {
    const hc = rgb(head);
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + R();
      const l = 0.12 + R() * 0.2;
      m.card('fern', [Math.cos(a) * l * 0.5, height * 0.72, Math.sin(a) * l * 0.5], [Math.cos(a) * l, 1, Math.sin(a) * l], [-Math.sin(a), 0, Math.cos(a)], height * 0.45, height * 0.13, [0, 1, 0], hc, 0.85, 1.05, R(), 0.5, 1, 0, R() < 0.5);
    }
  }
  return m.build();
}

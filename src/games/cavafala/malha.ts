/* ============================================================
 *  CAVA & FALA — malha enxuta dos objetos falados.
 *  Um InstancedMesh com um cubo por bloco é ótimo para a montagem
 *  (cada bloco voa sozinho), mas pesa em tablet antigo depois de
 *  pronto. Aqui só as faces visíveis viram retângulos grandes
 *  ("greedy meshing"); uma textura repetida de 8×8 blocos devolve o
 *  chanfro e o tom diferente de cada bloquinho.
 *  Típico: 4 000 cubos (48 000 triângulos) → 1 000–3 000 triângulos.
 * ============================================================ */
import * as THREE from 'three';
import type { VGroup } from './voxel';

const COL = new THREE.Color();
const T = 8;
const PX = 16;
let TEX: THREE.CanvasTexture | null = null;
/** 8×8 bloquinhos: tom de cada um muda um tico, borda chanfrada (luz em cima, sombra embaixo) */
function tex(): THREE.CanvasTexture | null {
  if (TEX || typeof document === 'undefined') return TEX;
  const c = document.createElement('canvas');
  c.width = c.height = T * PX;
  const g = c.getContext('2d')!;
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let j = 0; j < T; j++)
    for (let i = 0; i < T; i++) {
      const v = Math.round(226 + rnd() * 24);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(i * PX, j * PX, PX, PX);
      for (let n = 0; n < 5; n++) {
        const w = v + Math.round((rnd() - 0.5) * 16);
        g.fillStyle = `rgb(${w},${w},${w})`;
        g.fillRect(i * PX + 2 + Math.floor(rnd() * 11), j * PX + 2 + Math.floor(rnd() * 11), 2, 2);
      }
      g.fillStyle = 'rgba(255,255,255,.5)';
      g.fillRect(i * PX, j * PX, PX, 1);
      g.fillRect(i * PX, j * PX, 1, PX);
      g.fillStyle = 'rgba(0,0,0,.2)';
      g.fillRect(i * PX, j * PX + PX - 1, PX, 1);
      g.fillRect(i * PX + PX - 1, j * PX, 1, PX);
    }
  TEX = new THREE.CanvasTexture(c);
  TEX.wrapS = TEX.wrapT = THREE.RepeatWrapping;
  TEX.colorSpace = THREE.SRGBColorSpace;
  TEX.anisotropy = 4;
  return TEX;
}
type Cls = 'solid' | 'glow' | 'clear';
let MATS: Record<Cls, THREE.Material> | null = null;
function mats(): Record<Cls, THREE.Material> {
  return (MATS ??= {
    solid: new THREE.MeshStandardMaterial({ map: tex(), vertexColors: true, roughness: 0.72, metalness: 0 }),
    glow: new THREE.MeshBasicMaterial({ map: tex(), vertexColors: true }),
    clear: new THREE.MeshLambertMaterial({ map: tex(), vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false }),
  });
}
export function disposeMalha(): void {
  if (MATS) for (const m of Object.values(MATS)) m.dispose();
  TEX?.dispose();
  MATS = null;
  TEX = null;
}
const clsOf = (mat: string): Cls => (mat === 'glow' ? 'glow' : mat === 'glass' || mat === 'jelly' ? 'clear' : 'solid');

/** faces visíveis do grupo, juntas em retângulos. Coordenadas relativas ao pivô do grupo. */
export function meshGroup(g: VGroup, v: number): THREE.Mesh[] {
  const lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9];
  for (const c of g.occ) {
    lo[0] = Math.min(lo[0], c.i), (hi[0] = Math.max(hi[0], c.i));
    lo[1] = Math.min(lo[1], c.j), (hi[1] = Math.max(hi[1], c.j));
    lo[2] = Math.min(lo[2], c.k), (hi[2] = Math.max(hi[2], c.k));
  }
  const n = [hi[0] - lo[0] + 1, hi[1] - lo[1] + 1, hi[2] - lo[2] + 1];
  // 0 = vazio; senão índice na paleta (cor+classe) + 1
  const grid = new Uint16Array(n[0] * n[1] * n[2]);
  const pal: { col: number; cls: Cls; k: number }[] = [];
  const palIx = new Map<string, number>();
  for (const c of g.occ) {
    const cls = clsOf(c.mat);
    // madeira: camadas claras e escuras (veio); metal um pouco mais claro
    const k = c.mat === 'wood' ? (c.j & 1 ? 0.9 : 1.03) : c.mat === 'metal' ? 1.08 : 1;
    const key = c.col + '|' + cls + '|' + k;
    let ix = palIx.get(key);
    if (ix === undefined) {
      ix = pal.length;
      pal.push({ col: c.col, cls, k });
      palIx.set(key, ix);
    }
    grid[c.i - lo[0] + n[0] * (c.j - lo[1] + n[1] * (c.k - lo[2]))] = ix + 1;
  }
  const out: Record<Cls, { p: number[]; n: number[]; c: number[]; u: number[]; ix: number[] }> = { solid: { p: [], n: [], c: [], u: [], ix: [] }, glow: { p: [], n: [], c: [], u: [], ix: [] }, clear: { p: [], n: [], c: [], u: [], ix: [] } };
  const st = [1, n[0], n[0] * n[1]];
  for (let d = 0; d < 3; d++) {
    // eixos do plano: para as laterais, "v" é sempre o de cima (o chanfro da textura fica em pé)
    const a = d === 0 ? 2 : 0;
    const b = d === 1 ? 2 : 1;
    const mask = new Uint16Array(n[a] * n[b]);
    for (const s of [1, -1]) {
      for (let q = 0; q < n[d]; q++) {
        for (let y = 0; y < n[b]; y++)
          for (let x = 0; x < n[a]; x++) {
            const at = q * st[d] + x * st[a] + y * st[b];
            const me = grid[at];
            let vis = 0;
            if (me) {
              const nq = q + s;
              const o = nq < 0 || nq >= n[d] ? 0 : grid[at + s * st[d]];
              if (!o || (pal[o - 1].cls === 'clear' && pal[me - 1].cls !== 'clear')) vis = me;
            }
            mask[x + y * n[a]] = vis;
          }
        for (let y = 0; y < n[b]; y++)
          for (let x = 0; x < n[a]; ) {
            const id = mask[x + y * n[a]];
            if (!id) {
              x++;
              continue;
            }
            let w = 1;
            while (x + w < n[a] && mask[x + w + y * n[a]] === id) w++;
            let h = 1;
            outer: for (; y + h < n[b]; h++) for (let k = 0; k < w; k++) if (mask[x + k + (y + h) * n[a]] !== id) break outer;
            for (let yy = 0; yy < h; yy++) mask.fill(0, x + (y + yy) * n[a], x + w + (y + yy) * n[a]);
            const P = pal[id - 1];
            const O = out[P.cls];
            const base = O.p.length / 3;
            COL.setHex(P.col).multiplyScalar(P.k);
            for (const [ca, cb] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
              const c3 = [0, 0, 0];
              c3[d] = (lo[d] + q + (s > 0 ? 1 : 0)) * v - g.pivot[d];
              c3[a] = (lo[a] + x + ca * w) * v - g.pivot[a];
              c3[b] = (lo[b] + y + cb * h) * v - g.pivot[b];
              O.p.push(c3[0], c3[1], c3[2]);
              O.n.push(d === 0 ? s : 0, d === 1 ? s : 0, d === 2 ? s : 0);
              O.c.push(COL.r, COL.g, COL.b);
              O.u.push((x + ca * w + q * 3) / T, (y + cb * h + q * 5) / T);
            }
            // sentido (frente para fora)
            const flip = (d === 2) === s > 0;
            if (flip) O.ix.push(base, base + 1, base + 2, base, base + 2, base + 3);
            else O.ix.push(base, base + 2, base + 1, base, base + 3, base + 2);
            x += w;
          }
      }
    }
  }
  const M = mats();
  const res: THREE.Mesh[] = [];
  for (const k of ['solid', 'glow', 'clear'] as const) {
    const O = out[k];
    if (!O.ix.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(O.p, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(O.n, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(O.c, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(O.u, 2));
    geo.setIndex(O.ix);
    const m = new THREE.Mesh(geo, M[k]);
    m.castShadow = m.receiveShadow = k === 'solid';
    res.push(m);
  }
  return res;
}

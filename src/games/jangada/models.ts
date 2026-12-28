/* ============================================================
 *  JANGADA BLOOP — modelos low-poly próprios (geometria juntada com
 *  cores por vértice = poucas chamadas de desenho em tablet fraco).
 *  Peças da jangada, restos boiando, Mordelão, Capitão Bu, ferramentas.
 * ============================================================ */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { DK, ItemId, PK } from './data';

export const CELL = 1.5;
export const FLOOR_H = 2.4;
export const DECK = 0.32;

/* ------------------------------ texturas ------------------------------ */
let woodTex: THREE.CanvasTexture | null = null;
export function woodTexture(): THREE.CanvasTexture {
  if (woodTex) return woodTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = '#e8e0d4';
  x.fillRect(0, 0, 128, 128);
  // veios
  for (let i = 0; i < 70; i++) {
    const y = Math.random() * 128;
    x.strokeStyle = `rgba(90,60,30,${0.05 + Math.random() * 0.12})`;
    x.lineWidth = 0.6 + Math.random() * 1.6;
    x.beginPath();
    x.moveTo(0, y);
    for (let s = 0; s <= 8; s++) x.lineTo(s * 16, y + Math.sin(s * 0.9 + i) * 1.6);
    x.stroke();
  }
  // nós
  for (let i = 0; i < 3; i++) {
    const cx = Math.random() * 128,
      cy = Math.random() * 128;
    x.strokeStyle = 'rgba(80,50,20,0.35)';
    for (let r = 2; r < 7; r += 1.6) {
      x.beginPath();
      x.ellipse(cx, cy, r * 2, r, 0, 0, 7);
      x.stroke();
    }
  }
  // desgaste: pontas e bordas mais escuras (umidade), cabeças de prego, riscos claros e manchas de sal
  const edge = (x0: number, y0: number, x1: number, y1: number, a0: number) => {
    const g = x.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, `rgba(70,45,22,${a0})`);
    g.addColorStop(1, 'rgba(70,45,22,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
  };
  edge(0, 0, 14, 0, 0.3);
  edge(128, 0, 114, 0, 0.3);
  edge(0, 0, 0, 9, 0.22);
  edge(0, 128, 0, 119, 0.22);
  for (let i = 0; i < 26; i++) {
    x.strokeStyle = `rgba(255,250,235,${0.1 + Math.random() * 0.14})`;
    x.lineWidth = 0.7;
    const sx = Math.random() * 128;
    const sy = Math.random() * 128;
    x.beginPath();
    x.moveTo(sx, sy);
    x.lineTo(sx + 6 + Math.random() * 22, sy + (Math.random() - 0.5) * 3);
    x.stroke();
  }
  for (let i = 0; i < 6; i++) {
    const sx = Math.random() * 128;
    const sy = Math.random() * 128;
    const r = 8 + Math.random() * 14;
    const g = x.createRadialGradient(sx, sy, 1, sx, sy, r);
    g.addColorStop(0, i % 2 ? 'rgba(255,255,245,0.16)' : 'rgba(60,40,20,0.14)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(sx - r, sy - r, r * 2, r * 2);
  }
  for (const [nx, ny] of [[9, 22], [9, 106], [119, 22], [119, 106]]) {
    x.fillStyle = 'rgba(40,36,36,0.75)';
    x.beginPath();
    x.arc(nx, ny, 2.6, 0, 7);
    x.fill();
    x.fillStyle = 'rgba(235,235,240,0.55)';
    x.beginPath();
    x.arc(nx - 0.8, ny - 0.8, 1, 0, 7);
    x.fill();
    // ferrugem escorrendo do prego
    const g = x.createLinearGradient(nx, ny, nx, ny + 11);
    g.addColorStop(0, 'rgba(120,60,25,0.3)');
    g.addColorStop(1, 'rgba(120,60,25,0)');
    x.fillStyle = g;
    x.fillRect(nx - 1.6, ny, 3.2, 11);
  }
  woodTex = new THREE.CanvasTexture(c);
  woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping;
  woodTex.colorSpace = THREE.SRGBColorSpace;
  return woodTex;
}

let flameTex: THREE.CanvasTexture | null = null;
/** chama em gota (sprite aditivo) */
export function flameTexture(): THREE.CanvasTexture {
  if (flameTex) return flameTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(32, 92, 2, 32, 80, 40);
  g.addColorStop(0, 'rgba(255,250,210,1)');
  g.addColorStop(0.35, 'rgba(255,200,80,0.95)');
  g.addColorStop(0.7, 'rgba(255,110,30,0.6)');
  g.addColorStop(1, 'rgba(255,60,20,0)');
  x.fillStyle = g;
  x.beginPath();
  x.moveTo(32, 4);
  x.bezierCurveTo(46, 40, 62, 70, 58, 96);
  x.bezierCurveTo(54, 122, 10, 122, 6, 96);
  x.bezierCurveTo(2, 70, 18, 40, 32, 4);
  x.fill();
  flameTex = new THREE.CanvasTexture(c);
  flameTex.colorSpace = THREE.SRGBColorSpace;
  return flameTex;
}

/* ------------------------------ helpers ------------------------------ */
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _c = new THREE.Color();
export function paint(g: THREE.BufferGeometry, col: string, jitter = 0): THREE.BufferGeometry {
  const n = g.getAttribute('position').count;
  const a = new Float32Array(n * 3);
  _c.set(col);
  const k = 1 + (Math.random() - 0.5) * jitter;
  for (let i = 0; i < n; i++) {
    a[i * 3] = Math.min(1, _c.r * k);
    a[i * 3 + 1] = Math.min(1, _c.g * k);
    a[i * 3 + 2] = Math.min(1, _c.b * k);
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
export function place(g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s = 1): THREE.BufferGeometry {
  _q.setFromEuler(_e.set(rx, ry, rz));
  _m.compose(new THREE.Vector3(x, y, z), _q, new THREE.Vector3(s, s, s));
  g.applyMatrix4(_m);
  return g;
}
/** só posição/normal/uv/cor (para juntar sem erro de atributos) */
export function clean(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const ng = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(ng.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) ng.deleteAttribute(k);
  if (!ng.getAttribute('uv')) ng.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(ng.getAttribute('position').count * 2), 2));
  return ng;
}
export function box(w: number, h: number, d: number, col: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, jit = 0.12): THREE.BufferGeometry {
  return clean(place(paint(new THREE.BoxGeometry(w, h, d), col, jit), x, y, z, rx, ry, rz));
}
export function cyl(rt: number, rb: number, h: number, col: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 8): THREE.BufferGeometry {
  return clean(place(paint(new THREE.CylinderGeometry(rt, rb, h, seg), col, 0.08), x, y, z, rx, ry, rz));
}
export function sph(r: number, col: string, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, seg = 8): THREE.BufferGeometry {
  const g = paint(new THREE.SphereGeometry(r, seg, Math.max(4, Math.round(seg * 0.7))), col, 0.06);
  g.scale(sx, sy, sz);
  return clean(place(g, x, y, z));
}
export function cone(r: number, h: number, col: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 6): THREE.BufferGeometry {
  return clean(place(paint(new THREE.ConeGeometry(r, h, seg), col, 0.06), x, y, z, rx, ry, rz));
}
export function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(list, false)!;
  for (const x of list) x.dispose();
  g.computeBoundingSphere();
  return g;
}

/* ------------------------------ materiais ------------------------------ */
export const MAT = {
  wood: null as unknown as THREE.MeshLambertMaterial,
  vc: null as unknown as THREE.MeshLambertMaterial,
  glow: null as unknown as THREE.MeshBasicMaterial,
  ghost: null as unknown as THREE.MeshLambertMaterial,
  ghostRed: null as unknown as THREE.MeshLambertMaterial,
  cloth: null as unknown as THREE.MeshLambertMaterial,
  net: null as unknown as THREE.MeshLambertMaterial,
  flame: null as unknown as THREE.MeshBasicMaterial,
  water: null as unknown as THREE.MeshBasicMaterial,
};
let matsDone = false;
export function initMats(): void {
  if (matsDone) return;
  matsDone = true;
  MAT.wood = new THREE.MeshLambertMaterial({ vertexColors: true, map: woodTexture() });
  MAT.vc = new THREE.MeshLambertMaterial({ vertexColors: true });
  MAT.glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  MAT.ghost = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.78, emissive: new THREE.Color('#2a8a7a'), depthWrite: false });
  MAT.ghostRed = new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.4, depthWrite: false, emissive: new THREE.Color('#3aa890') });
  MAT.cloth = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  MAT.net = new THREE.MeshLambertMaterial({ map: netTexture(), transparent: true, side: THREE.DoubleSide, alphaTest: 0.3 });
  MAT.flame = new THREE.MeshBasicMaterial({ color: '#ffb040', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  MAT.water = new THREE.MeshBasicMaterial({ color: '#7fe8ff', transparent: true, opacity: 0.7 });
}
function netTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  x.strokeStyle = '#e8c27a';
  x.lineWidth = 3;
  for (let i = 0; i <= 64; i += 16) {
    x.beginPath();
    x.moveTo(i, 0);
    x.lineTo(i, 64);
    x.moveTo(0, i);
    x.lineTo(64, i);
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 3);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ------------------------------ peças ------------------------------ */
const WOOD = ['#d8a468', '#c8935a', '#e0b078', '#c08850', '#d49c60'];
const _pa = new THREE.Color();
const _pb = new THREE.Color();
const hash2 = (a: number, b: number) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
/** uma tábua do convés: veio no comprimento (z), sem ponta escura (a emenda é só a fresta), cor com variação leve */
function deckPlank(w: number, len: number, x: number, z: number, tone: number, u0: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, 0.09, len);
  const p = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.14 + u0 + ((p.getZ(i) + len / 2) / CELL) * 0.5, 0.07 + ((p.getX(i) + w / 2) / w) * 0.86);
  _pa.set('#d6a86e').lerp(_pb.set('#bd8c54'), tone);
  const n = p.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    // pontas um nada mais escuras (umidade na emenda), sem virar risca
    const e = 1 - 0.07 * Math.pow(Math.abs(p.getZ(i)) / (len / 2), 6);
    col[i * 3] = _pa.r * e;
    col[i * 3 + 1] = _pa.g * e;
    col[i * 3 + 2] = _pa.b * e;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return clean(place(g, x, DECK - 0.045, z));
}
/** tábua de borda (saia) num lado do piso que dá para o mar: desce do convés até dentro d'água, escurece e pega limo embaixo.
 *  É o que faz a jangada parecer ASSENTADA na água (e esconde o vão entre o convés e o mar). `side`: 0 +x, 1 −x, 2 +z, 3 −z */
export function fasciaGeo(side: number, seed: number): THREE.BufferGeometry {
  const top = DECK - 0.012;
  const bot = -0.26;
  const L: THREE.BufferGeometry[] = [];
  // duas tábuas deitadas, com fresta, e a de baixo molhada
  const rows: [number, number, string, string][] = [
    [top, top - 0.27, '#b98a55', '#a87a48'],
    [top - 0.285, bot, '#8a6238', '#4f5a36'],
  ];
  for (const [y1, y0, c1, c0] of rows) {
    const g = new THREE.BoxGeometry(CELL + 0.05, y1 - y0, 0.05, 1, 1, 1);
    const p = g.getAttribute('position');
    const uv = g.getAttribute('uv');
    const col = new Float32Array(p.count * 3);
    const k = 0.9 + 0.2 * hash2(seed, y1 * 7);
    for (let i = 0; i < p.count; i++) {
      _pa.set(p.getY(i) > 0 ? c1 : c0).multiplyScalar(k);
      col[i * 3] = _pa.r;
      col[i * 3 + 1] = _pa.g;
      col[i * 3 + 2] = _pa.b;
      uv.setXY(i, 0.14 + ((p.getX(i) + CELL / 2) / CELL) * 0.6, 0.1 + (p.getY(i) > 0 ? 0.8 : 0));
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    L.push(clean(place(g, 0, (y0 + y1) / 2, CELL / 2 + 0.012)));
  }
  // pregos
  for (const x of [-CELL / 2 + 0.12, CELL / 2 - 0.12]) L.push(box(0.03, 0.03, 0.012, '#4a4038', x, top - 0.13, CELL / 2 + 0.04, 0, 0, 0, 0));
  const m = merge(L);
  if (side === 0) m.rotateY(Math.PI / 2);
  else if (side === 1) m.rotateY(-Math.PI / 2);
  else if (side === 3) m.rotateY(Math.PI);
  return m;
}
/** tambor de boia (eixo z): frisos, tampa com bujão, desbotado em cima, limo/algas e cracas embaixo, ferrugem, duas voltas de corda */
function drumGeo(seed: number, lod: number): THREE.BufferGeometry {
  const NS = lod ? 12 : 8;
  const R = 0.215;
  const LEN = 1.16;
  const base = new THREE.Color(['#4f86b8', '#b5583c', '#c7a43c', '#5c8f6a', '#8b9097'][Math.abs(seed) % 5]);
  // desbotado diferente em cada um
  base.lerp(_pb.set('#d9d4c4'), 0.12 + hash2(seed, 1.3) * 0.28);
  const rust = _pa.set('#8a4a26').clone();
  const algae = new THREE.Color('#3d6a3a');
  const prof: [number, number][] = [
    [-LEN / 2, R * 0.97],
    [-LEN / 2 + 0.03, R],
    [-LEN / 6 - 0.03, R],
    [-LEN / 6, R + 0.014],
    [-LEN / 6 + 0.03, R],
    [LEN / 6 - 0.03, R],
    [LEN / 6, R + 0.014],
    [LEN / 6 + 0.03, R],
    [LEN / 2 - 0.03, R],
    [LEN / 2, R * 0.97],
  ];
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  const tone = (a: number, z: number) => {
    const y = Math.sin(a);
    c.copy(base).multiplyScalar(0.82 + 0.2 * Math.max(0, y));
    // ferrugem em manchas, limo da linha d'água para baixo
    const ru = hash2(Math.floor(a * 2.4) + seed, Math.floor(z * 5)) > 0.74 ? 0.55 : 0;
    if (ru) c.lerp(rust, ru);
    if (y < 0.15) c.lerp(algae, Math.min(0.6, (0.15 - y) * 0.75) * (0.6 + 0.4 * hash2(Math.floor(a * 5), seed)));
    col.push(c.r, c.g, c.b);
  };
  for (const [z, r] of prof)
    for (let s = 0; s <= NS; s++) {
      const a = (s / NS) * Math.PI * 2;
      pos.push(Math.cos(a) * r, Math.sin(a) * r, z);
      tone(a, z);
    }
  for (let i = 0; i < prof.length - 1; i++)
    for (let s = 0; s < NS; s++) {
      const a = i * (NS + 1) + s;
      idx.push(a, a + 1, a + NS + 1, a + 1, a + NS + 2, a + NS + 1);
    }
  // tampas rebaixadas
  for (const e of [-1, 1]) {
    const c0 = pos.length / 3;
    pos.push(0, 0, e * (LEN / 2 - 0.025));
    c.copy(base).multiplyScalar(0.7);
    col.push(c.r, c.g, c.b);
    const ring = e < 0 ? 0 : (prof.length - 1) * (NS + 1);
    for (let s = 0; s < NS; s++) {
      if (e < 0) idx.push(c0, ring + s + 1, ring + s);
      else idx.push(c0, ring + s, ring + s + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const L: THREE.BufferGeometry[] = [clean(g)];
  // bujão na tampa
  L.push(cyl(0.035, 0.035, 0.03, '#2c2c32', 0.09, 0.1, LEN / 2 - 0.012, Math.PI / 2, 0, 0, 6));
  // corda: duas voltas (fios claros e escuros) que sobem para abraçar a viga
  for (const s of [-1, 1]) {
    const zc = s * (CELL / 2 - 0.25);
    const rp: number[] = [];
    const rc: number[] = [];
    const ri: number[] = [];
    const rr = R + 0.02;
    for (const dz of [-0.03, 0.03])
      for (let k = 0; k <= NS; k++) {
        const a = (k / NS) * Math.PI * 2;
        rp.push(Math.cos(a) * rr, Math.sin(a) * rr, zc + dz);
        const t2 = k % 2 ? 0.74 : 1;
        rc.push(0.86 * t2, 0.74 * t2, 0.5 * t2);
      }
    for (let k = 0; k < NS; k++) ri.push(k, k + 1, k + NS + 1, k + 1, k + NS + 2, k + NS + 1);
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3));
    rg.setAttribute('color', new THREE.Float32BufferAttribute(rc, 3));
    rg.setIndex(ri);
    rg.computeVertexNormals();
    L.push(clean(rg));
    // as pontas sobem pelos lados da viga
    for (const sx of [-1, 1]) L.push(box(0.035, 0.34, 0.05, '#cdb078', sx * 0.11, R + 0.13, zc, 0, 0, sx * 0.28, 0.05));
  }
  // cracas (cones claros) na barriga
  if (lod)
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (hash2(seed, i) - 0.5) * 1.9;
      const z = (hash2(seed + 7, i) - 0.5) * LEN * 0.85;
      L.push(cone(0.022 + hash2(i, seed) * 0.016, 0.035, '#d8d4c4', Math.cos(a) * (R + 0.012), Math.sin(a) * (R + 0.012), z, 0, 0, a - Math.PI / 2, 5));
    }
  return merge(L);
}
/**
 * Piso: tábuas CONTÍNUAS de um piso para o outro (mesma fileira = mesma tábua), com as emendas
 * desencontradas como num convés de verdade — nada de xadrez. Vigas embaixo e boias de plástico.
 * `gx, gz` = célula na jangada (decide a fileira e onde cai a emenda).
 */
/** nível de detalhe das peças geradas (0 = aparelho fraco) — o mundo acerta ao abrir */
let GEO_LOD = 1;
export function setGeoLod(l: number): void {
  GEO_LOD = l;
}
export function foundationGeo(seed: number, gx = 0, gz = 0, lod = GEO_LOD): THREE.BufferGeometry {
  const L: THREE.BufferGeometry[] = [];
  const h = CELL / 2;
  const n = 4;
  const pw = CELL / n;
  for (let i = 0; i < n; i++) {
    const G = gx * n + i;
    const x = -h + pw * (i + 0.5);
    const w = pw - 0.014;
    if (hash2(G, 3.7) < 0.5) {
      // emenda na divisa dos pisos
      L.push(deckPlank(w, CELL - 0.008, x, 0, hash2(G, gz * 2), hash2(G, gz) * 0.2));
    } else {
      // emenda no meio do piso: cada metade é a ponta de uma tábua que continua no vizinho
      L.push(deckPlank(w, h - 0.004, x, -h / 2, hash2(G, gz * 2 - 1), 0.25 + hash2(G, gz - 0.5) * 0.2));
      L.push(deckPlank(w, h - 0.004, x, h / 2, hash2(G, gz * 2 + 1), hash2(G, gz + 0.5) * 0.2));
    }
  }
  // base escura: as frestas mostram madeira, não o mar
  L.push(box(CELL, 0.04, CELL, '#5a3a20', 0, DECK - 0.1, 0, 0, 0, 0, 0));
  // vigas (madeira molhada, contínuas de um piso para o outro) e, amarrado embaixo delas, o tambor que faz boiar
  for (const s of [-1, 1]) L.push(box(CELL, 0.16, 0.16, s > 0 ? '#74502e' : '#6a4828', 0, DECK - 0.2, s * (h - 0.25), 0, 0, 0, 0.04));
  L.push(drumGeo(seed + gx * 3 + gz * 5, lod).translate(0, DECK - 0.5, 0));
  return merge(L);
}
/** dano: tábuas "mordidas" (escurece e entorta) — feito por tinta na malha da jangada */

/** cerca/parede: poste no centro + braços até os vizinhos (máscara N=1 L=2 S=4 O=8) */
/** parede/cerca: um painel em cada BORDA do piso marcada na máscara (1 −z, 2 +x, 4 +z, 8 −x), com poste nas duas pontas.
 *  Painéis vizinhos se encostam ponta com ponta e dividem o poste: nada sobreposto, nada piscando. */
export function linkGeo(k: 'rail' | 'wall', mask: number): THREE.BufferGeometry {
  const L: THREE.BufferGeometry[] = [];
  const h = CELL / 2;
  const dirs: [number, number, number][] = [
    [1, 0, -1],
    [2, 1, 0],
    [4, 0, 1],
    [8, -1, 0],
  ];
  const posts = new Set<string>();
  const post = (x: number, z: number) => {
    const key = x + ',' + z;
    if (posts.has(key)) return;
    posts.add(key);
    if (k === 'rail') {
      L.push(box(0.13, 1.05, 0.13, '#b07840', x, DECK + 0.52, z, 0, 0, 0, 0));
      L.push(cone(0.1, 0.12, '#ffd34a', x, DECK + 1.1, z, 0, Math.PI / 4, 0, 4));
    } else L.push(box(0.2, FLOOR_H, 0.2, '#8f6236', x, DECK + FLOOR_H / 2, z, 0, 0, 0, 0));
  };
  for (const [bit, dx, dz] of dirs) {
    if (!(mask & bit)) continue;
    const cx = dx * h;
    const cz = dz * h;
    // o painel corre ao longo da borda (perpendicular à direção dela)
    const rot = dx ? Math.PI / 2 : 0;
    post(cx + (dx ? 0 : -h), cz + (dz ? 0 : -h));
    post(cx + (dx ? 0 : h), cz + (dz ? 0 : h));
    const len = CELL - 0.2;
    if (k === 'rail') {
      L.push(box(len, 0.09, 0.07, '#d8a060', cx, DECK + 0.95, cz, 0, rot, 0));
      L.push(box(len, 0.07, 0.06, '#c8904e', cx, DECK + 0.55, cz, 0, rot, 0));
      for (const s of [-0.33, 0, 0.33]) L.push(box(0.07, 0.5, 0.05, '#c08850', cx + (dx ? 0 : s * CELL), DECK + 0.72, cz + (dz ? 0 : s * CELL), 0, rot, 0));
    } else {
      // tábuas deitadas com fresta fina e duas travessas por dentro
      // cinco tábuas que fecham o andar inteiro (a parede de cima encosta na de baixo, sem fresta)
      for (let r = 0; r < 5; r++) L.push(box(len, FLOOR_H / 5 - 0.012, 0.11, WOOD[(r + bit) % WOOD.length], cx, DECK + (r + 0.5) * (FLOOR_H / 5), cz, 0, rot, 0));
      for (const s of [-0.25, 0.25]) L.push(box(0.1, 2.2, 0.05, '#9a6a3a', cx + (dx ? -dx * 0.075 : s * CELL), DECK + 1.12, cz + (dz ? -dz * 0.075 : s * CELL), 0, rot, 0, 0.04));
    }
  }
  return merge(L);
}
export function floorGeo(): THREE.BufferGeometry {
  const L: THREE.BufferGeometry[] = [];
  const h = CELL / 2;
  for (let i = 0; i < 4; i++) L.push(box(CELL / 4 - 0.03, 0.08, CELL - 0.02, WOOD[i], -h + (CELL / 4) * (i + 0.5), DECK + FLOOR_H - 0.04, 0));
  L.push(box(CELL, 0.12, 0.12, '#8a5a2a', 0, DECK + FLOOR_H - 0.14, -h + 0.08));
  L.push(box(CELL, 0.12, 0.12, '#8a5a2a', 0, DECK + FLOOR_H - 0.14, h - 0.08));
  return merge(L);
}
/** telhado de palha (uma água-furtada por célula; cumeeira ao longo de Z local — gire com ro). Feito na altura do andar, como o piso */
export function roofGeo(): THREE.BufferGeometry {
  const L: THREE.BufferGeometry[] = [];
  const h = CELL / 2;
  const y = DECK + FLOOR_H;
  L.push(box(CELL, 0.08, CELL, '#b88a48', 0, y - 0.04, 0));
  const run = h + 0.16;
  const rise = 0.66;
  const len = Math.hypot(run, rise);
  const ang = Math.atan2(rise, run);
  for (const s of [-1, 1]) {
    L.push(box(len, 0.1, CELL + 0.06, s > 0 ? '#e6c866' : '#d8b856', (s * run) / 2, y + rise / 2 + 0.02, 0, 0, 0, -s * ang));
    // franja de palha na beirada
    L.push(box(0.1, 0.16, CELL + 0.06, '#c8a040', s * (run + 0.01), y - 0.02, 0, 0, 0, -s * 0.3));
  }
  L.push(cyl(0.07, 0.07, CELL + 0.1, '#a8783a', 0, y + rise + 0.05, 0, Math.PI / 2, 0, 0, 5));
  return merge(L);
}
/** reforço do piso: cinta de chapa em volta + tiras por cima */
export function armorGeo(): THREE.BufferGeometry {
  const L: THREE.BufferGeometry[] = [];
  const h = CELL / 2;
  for (const s of [-1, 1]) {
    L.push(box(CELL + 0.05, 0.3, 0.05, '#8a94a8', 0, DECK - 0.17, s * (h + 0.005), 0, 0, 0, 0.05));
    L.push(box(0.05, 0.3, CELL + 0.05, '#7f8aa0', s * (h + 0.005), DECK - 0.17, 0, 0, 0, 0, 0.05));
    L.push(box(CELL - 0.08, 0.025, 0.14, '#aab4c8', 0, DECK + 0.014, s * 0.5, 0, 0, 0, 0.04));
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) L.push(cyl(0.05, 0.05, 0.05, '#ffd34a', x * (h - 0.12), DECK + 0.035, z * 0.5, 0, 0, 0, 6));
  return merge(L);
}
/** escada: sobe para +Z local (gire com ro) */
export function stairsGeo(): THREE.BufferGeometry {
  const L: THREE.BufferGeometry[] = [];
  const n = 7;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    L.push(box(CELL * 0.8, 0.07, CELL / n + 0.02, WOOD[i % 5], 0, DECK + t * FLOOR_H, -CELL / 2 + t * CELL));
  }
  const len = Math.hypot(CELL, FLOOR_H);
  const ang = Math.atan2(FLOOR_H, CELL);
  for (const s of [-1, 1]) L.push(box(0.08, 0.16, len, '#9a6a3a', s * CELL * 0.42, DECK + FLOOR_H / 2, 0, -ang, 0, 0));
  return merge(L);
}
/* ------------------------------ baú (todas as versões) ------------------------------
 * Caixa aberta de verdade: fundo + 4 paredes com espessura (sem "outro baú dentro"),
 * interior escuro, cintas e cantoneiras saltadas ≥ 2,5 cm (sem faces coplanares → sem z-fighting),
 * tampa arredondada com a parte de baixo fechada e dobradiça na borda de trás.
 * A tampa vem no espaço da dobradiça: origem = dobradiça, estende-se para +z (frente); abrir = rotation.x < 0. */
export const CHEST = { W: 0.9, D: 0.6, H: 0.46, T: 0.055 };
export interface ChestLook {
  wood: string;
  band: string;
  inner?: string;
  lock?: string;
  gems?: [string, string] | null;
}
export function chestGeos(o: ChestLook): { body: THREE.BufferGeometry; lid: THREE.BufferGeometry } {
  const { W, D, H, T } = CHEST;
  const inner = o.inner ?? '#4a2c16';
  const lock = o.lock ?? '#ffd34a';
  const B: THREE.BufferGeometry[] = [
    // paredes (frente/trás inteiras; laterais entre elas)
    box(W, H, T, o.wood, 0, H / 2, D / 2 - T / 2, 0, 0, 0, 0.08),
    box(W, H, T, o.wood, 0, H / 2, -D / 2 + T / 2, 0, 0, 0, 0.08),
    box(T, H, D - 2 * T, o.wood, W / 2 - T / 2, H / 2, 0, 0, 0, 0, 0.08),
    box(T, H, D - 2 * T, o.wood, -W / 2 + T / 2, H / 2, 0, 0, 0, 0, 0.08),
    // fundo (entre as paredes) com o piso escuro
    box(W - 2 * T, 0.07, D - 2 * T, inner, 0, 0.035, 0, 0, 0, 0, 0.05),
    // pezinhos (levantam o baú do chão: nada encostado plano no convés)
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => box(0.1, 0.04, 0.1, o.band, sx * (W / 2 - 0.07), -0.015, sz * (D / 2 - 0.07), 0, 0, 0, 0))),
  ];
  // cintas verticais (frente, trás e laterais) e faixa de baixo — saltadas 2,5 cm
  const P = 0.025;
  for (const sx of [-1, 1]) {
    const x = sx * (W / 2 - 0.16);
    B.push(box(0.08, H + 0.01, P, o.band, x, H / 2, D / 2 + P / 2, 0, 0, 0, 0));
    B.push(box(0.08, H + 0.01, P, o.band, x, H / 2, -D / 2 - P / 2, 0, 0, 0, 0));
    B.push(box(P, H + 0.01, 0.08, o.band, sx * (W / 2 + P / 2), H / 2, 0, 0, 0, 0, 0));
  }
  // cantoneiras (quinas de metal)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.push(box(0.06, H + 0.012, 0.06, o.band, sx * (W / 2 - 0.015), H / 2, sz * (D / 2 - 0.015), 0, 0, 0, 0));
  // fechadura (no corpo, logo abaixo da tampa)
  B.push(box(0.15, 0.13, 0.03, lock, 0, H - 0.09, D / 2 + 0.015, 0, 0, 0, 0));
  B.push(box(0.04, 0.06, 0.02, '#3a2a1a', 0, H - 0.1, D / 2 + 0.035, 0, 0, 0, 0));
  if (o.gems) B.push(sph(0.06, o.gems[0], -W / 2 + 0.16, H * 0.45, D / 2 + 0.04, 1, 1, 0.6), sph(0.06, o.gems[1], W / 2 - 0.16, H * 0.45, D / 2 + 0.04, 1, 1, 0.6));
  // tampa: base plana (fecha por baixo) + abóbada achatada + cintas
  const R = D / 2;
  const L: THREE.BufferGeometry[] = [box(W, 0.05, D, inner, 0, 0.025, R, 0, 0, 0, 0.05)];
  const dome = new THREE.CylinderGeometry(R, R, W, 14, 1, false, 0, Math.PI);
  dome.rotateZ(Math.PI / 2);
  dome.scale(1, 0.62, 1);
  dome.translate(0, 0.05, R);
  L.push(clean(paint(dome, o.wood, 0.08)));
  for (const x of [-(W / 2 - 0.16), W / 2 - 0.16]) {
    const b = new THREE.CylinderGeometry(R + 0.022, R + 0.022, 0.08, 14, 1, false, 0, Math.PI);
    b.rotateZ(Math.PI / 2);
    b.scale(1, 0.62, 1);
    b.translate(x, 0.05, R);
    L.push(clean(paint(b, o.band, 0)));
    for (const z of [-0.011, D + 0.011]) L.push(box(0.08, 0.05, 0.022, o.band, x, 0.025, z, 0, 0, 0, 0));
  }
  // aba da fechadura (pendurada na frente da tampa)
  L.push(box(0.12, 0.1, 0.025, lock, 0, 0.0, D + 0.04, 0, 0, 0, 0));
  return { body: merge(B), lid: merge(L) };
}
/** baú inteiro fechado (prévia de construção, ícones) */
export function chestClosedGeo(o: ChestLook, y = 0): THREE.BufferGeometry {
  const { body, lid } = chestGeos(o);
  lid.translate(0, CHEST.H, -CHEST.D / 2);
  return merge([body, lid]).translate(0, y, 0);
}

export const RAFT_CHEST: ChestLook = { wood: '#b0703a', band: '#6a4a2a', inner: '#4a2c16' };
export function pieceGeo(k: PK, data = 0): THREE.BufferGeometry {
  const L: THREE.BufferGeometry[] = [];
  const y = DECK;
  switch (k) {
    case 'pillar':
      L.push(box(0.24, FLOOR_H, 0.24, '#9a6a3a', 0, y + FLOOR_H / 2, 0));
      L.push(box(0.4, 0.12, 0.4, '#8a5a2a', 0, y + 0.06, 0));
      break;
    case 'chest':
      // frente para −z (como antes): gira o baú inteiro
      L.push(chestClosedGeo(RAFT_CHEST, 0).rotateY(Math.PI).translate(0, y + 0.03, 0));
      break;
    case 'bed':
      L.push(box(0.95, 0.3, 1.4, '#9a6a3a', 0, y + 0.15, 0));
      L.push(box(0.88, 0.16, 1.3, '#7ac8ff', 0, y + 0.37, 0.02));
      L.push(box(0.6, 0.12, 0.3, '#ffffff', 0, y + 0.5, -0.45));
      L.push(box(0.9, 0.06, 0.7, '#ff8ab8', 0, y + 0.47, 0.3));
      L.push(box(0.95, 0.6, 0.1, '#b07840', 0, y + 0.3, -0.72));
      break;
    case 'fire': {
      // grelha de pedras + toras; nível muda o tamanho (data = nível)
      const lv = Math.max(1, data);
      const r = 0.38 + lv * 0.06;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        L.push(sph(0.11 + lv * 0.01, lv >= 3 ? '#d88a6a' : '#9a98a8', Math.cos(a) * r, y + 0.08, Math.sin(a) * r, 1.2, 0.8, 1));
      }
      for (let i = 0; i < 3; i++) L.push(cyl(0.05, 0.05, 0.6, '#6a4220', 0, y + 0.1, 0, Math.PI / 2, (i * Math.PI) / 3, 0, 5));
      // espeto/grelha
      for (const s of [-1, 1]) L.push(box(0.05, 0.6, 0.05, '#5a5a6a', s * (r + 0.05), y + 0.3, 0));
      L.push(box(r * 2 + 0.2, 0.04, 0.04, '#8a8a9a', 0, y + 0.58, 0));
      if (lv >= 2) {
        L.push(box(0.5, 0.03, 0.5, '#7a7a8a', 0, y + 0.42, 0));
        for (let i = -2; i <= 2; i++) L.push(box(0.03, 0.035, 0.5, '#a8a8b8', i * 0.1, y + 0.44, 0));
      }
      if (lv >= 3) {
        L.push(cyl(0.22, 0.26, 0.5, '#c87a5a', 0.5 + r * 0.5, y + 0.25, 0, 0, 0, 0, 8));
        L.push(cyl(0.07, 0.07, 0.6, '#8a5a4a', 0.5 + r * 0.5, y + 0.75, 0, 0, 0, 0, 6));
      }
      break;
    }
    case 'purifier':
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        L.push(box(0.05, 0.5, 0.05, '#6a6a7a', Math.cos(a) * 0.25, y + 0.25, Math.sin(a) * 0.25));
      }
      L.push(cyl(0.3, 0.24, 0.32, '#b8c4d8', 0, y + 0.62, 0, 0, 0, 0, 10));
      L.push(cyl(0.31, 0.31, 0.04, '#8a94a8', 0, y + 0.8, 0, 0, 0, 0, 10));
      L.push(cyl(0.12, 0.12, 0.06, '#3a9ad8', 0, y + 0.84, 0, 0, 0, 0, 8));
      L.push(cone(0.12, 0.18, '#ff8a3a', 0, y + 0.12, 0, 0, 0, 0, 5));
      L.push(cyl(0.06, 0.06, 0.4, '#5a3a20', 0, y + 0.05, 0, Math.PI / 2, 0.6, 0, 5));
      break;
    case 'planter':
      L.push(box(1.1, 0.4, 1.1, '#a8703a', 0, y + 0.2, 0));
      L.push(box(1.0, 0.06, 1.0, '#5a3a20', 0, y + 0.38, 0));
      break;
    case 'sail':
      L.push(cyl(0.08, 0.1, 4.4, '#8a5a2a', 0, y + 2.2, 0, 0, 0, 0, 6));
      L.push(cyl(0.05, 0.05, 2.6, '#8a5a2a', 0, y + 1.0, 0.2, 0, 0, Math.PI / 2, 5));
      L.push(box(0.5, 0.3, 0.5, '#8a5a2a', 0, y + 0.15, 0));
      break;
    case 'anchor':
      L.push(box(0.8, 0.5, 0.5, '#8a5a2a', 0, y + 0.25, 0));
      L.push(cyl(0.18, 0.18, 0.7, '#6a6a7a', 0, y + 0.62, 0, 0, 0, Math.PI / 2, 8));
      for (const s of [-1, 1]) L.push(box(0.06, 0.6, 0.1, '#6a4a2a', s * 0.4, y + 0.5, 0));
      L.push(box(0.4, 0.06, 0.06, '#6a4a2a', 0.55, y + 0.85, 0, 0, 0, 0.5));
      break;
    case 'lamp':
      L.push(box(0.1, 1.5, 0.1, '#6a4a2a', 0, y + 0.75, 0));
      L.push(box(0.4, 0.06, 0.06, '#6a4a2a', 0.15, y + 1.5, 0));
      break;
    case 'flag':
      L.push(cyl(0.04, 0.05, 2.6, '#8a5a2a', 0, y + 1.3, 0, 0, 0, 0, 5));
      L.push(sph(0.07, '#ffd34a', 0, y + 2.62, 0));
      break;
    case 'spikes': {
      // estacas na água: duas toras boiando amarradas + pontas afiadas para fora e para cima
      for (const z of [-0.38, 0.38]) L.push(cyl(0.12, 0.12, CELL * 0.95, '#9a6a3a', 0, 0.03, z, 0, 0, Math.PI / 2, 6));
      for (const x of [-0.5, 0.5]) L.push(box(0.07, 0.07, 0.9, '#e8c27a', x, 0.12, 0));
      for (let i = 0; i < 5; i++) {
        const x = -0.56 + i * 0.28;
        const s = i % 2 ? 1 : -1;
        L.push(cyl(0.01, 0.075, 1.0, '#e0c090', x, 0.42, s * 0.2, s * 0.55, 0, 0, 5));
      }
      break;
    }
    case 'bench': {
      // bancada de oficina: tampo grosso, prateleira, morsa, serrote, martelo e painel de ferramentas
      L.push(box(1.25, 0.09, 0.72, '#c89860', 0, y + 0.82, 0));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) L.push(box(0.09, 0.8, 0.09, '#8a5a2a', sx * 0.55, y + 0.4, sz * 0.29));
      L.push(box(1.1, 0.05, 0.56, '#a8703a', 0, y + 0.26, 0));
      L.push(box(1.25, 0.62, 0.05, '#9a6a3a', 0, y + 1.2, 0.34));
      L.push(box(0.2, 0.16, 0.16, '#6a7080', -0.42, y + 0.94, -0.18), box(0.06, 0.22, 0.06, '#8a94a8', -0.42, y + 0.98, -0.3));
      L.push(box(0.5, 0.03, 0.13, '#c8d0e0', 0.2, y + 0.89, -0.12, 0, 0.3, 0), box(0.16, 0.05, 0.08, '#8a5a2a', 0.46, y + 0.9, -0.04, 0, 0.3, 0));
      L.push(box(0.05, 0.36, 0.05, '#8a5a2a', -0.3, y + 1.22, 0.3), box(0.2, 0.1, 0.08, '#6a7080', -0.3, y + 1.4, 0.3));
      L.push(box(0.04, 0.34, 0.04, '#6a7080', 0.05, y + 1.22, 0.3), cyl(0.09, 0.09, 0.04, '#ffd34a', 0.38, y + 1.25, 0.3, Math.PI / 2, 0, 0, 8));
      L.push(box(0.26, 0.2, 0.26, '#c84a3a', 0.3, y + 0.39, 0.05), cyl(0.12, 0.12, 0.2, '#8a94a8', -0.25, y + 0.38, 0, 0, 0, 0, 8));
      break;
    }
    case 'solar': {
      // placa inclinada para o céu em cavalete
      const tilt = -0.55;
      L.push(box(1.2, 0.06, 0.82, '#2a3a5a', 0, y + 0.62, 0, tilt, 0, 0));
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) L.push(box(0.34, 0.025, 0.33, (i + j) % 2 ? '#3a6ad8' : '#4a80f0', -0.38 + i * 0.38, y + 0.665 + (j - 0.5) * 0.2, (j - 0.5) * -0.33, tilt, 0, 0, 0.03));
      L.push(box(1.26, 0.04, 0.05, '#c8d0e0', 0, y + 0.42, 0.37), box(1.26, 0.04, 0.05, '#c8d0e0', 0, y + 0.84, -0.35));
      for (const sx of [-1, 1]) {
        L.push(box(0.06, 0.86, 0.06, '#8a94a8', sx * 0.5, y + 0.43, -0.3));
        L.push(box(0.06, 0.4, 0.06, '#8a94a8', sx * 0.5, y + 0.2, 0.32));
        L.push(box(0.05, 0.05, 0.7, '#6a7080', sx * 0.5, y + 0.05, 0));
      }
      L.push(cyl(0.03, 0.03, 0.5, '#ffd34a', 0.58, y + 0.25, -0.3, 0, 0, 0, 5));
      break;
    }
    case 'battery':
      L.push(box(0.78, 0.56, 0.6, '#4a5a6a', 0, y + 0.3, 0));
      L.push(box(0.8, 0.12, 0.62, '#5ad86a', 0, y + 0.42, 0), box(0.8, 0.06, 0.62, '#ffd34a', 0, y + 0.16, 0));
      L.push(box(0.82, 0.05, 0.64, '#2a3440', 0, y + 0.6, 0));
      for (const sx of [-1, 1]) L.push(cyl(0.07, 0.07, 0.14, sx < 0 ? '#ff5c6a' : '#3a6ad8', sx * 0.22, y + 0.68, 0, 0, 0, 0, 8));
      // raio na frente
      L.push(box(0.1, 0.2, 0.02, '#fff3a0', 0.03, y + 0.38, -0.31, 0, 0, 0.5), box(0.1, 0.2, 0.02, '#fff3a0', -0.03, y + 0.24, -0.31, 0, 0, 0.5));
      L.push(cyl(0.025, 0.025, 0.5, '#2a3440', 0.22, y + 0.7, 0.2, Math.PI / 2.6, 0, 0, 5));
      break;
    case 'desal':
      // tanque com cúpula, filtros, cano para o mar, torneira e balde
      L.push(cyl(0.36, 0.4, 0.2, '#6a7080', 0, y + 0.1, 0, 0, 0, 0, 10));
      L.push(cyl(0.33, 0.33, 0.62, '#d8e8f4', 0, y + 0.5, 0, 0, 0, 0, 12));
      L.push(cyl(0.345, 0.345, 0.07, '#4fb8ff', 0, y + 0.36, 0, 0, 0, 0, 12), cyl(0.345, 0.345, 0.07, '#4fb8ff', 0, y + 0.66, 0, 0, 0, 0, 12));
      L.push(sph(0.33, '#8ad8ff', 0, y + 0.81, 0, 1, 0.55, 1, 10));
      L.push(cyl(0.06, 0.06, 0.16, '#8a94a8', 0, y + 1.02, 0, 0, 0, 0, 6));
      L.push(cyl(0.05, 0.05, 0.7, '#8a94a8', 0.46, y + 0.45, 0.2, 0, 0, 0, 6), cyl(0.05, 0.05, 0.3, '#8a94a8', 0.36, y + 0.8, 0.14, 0, 0, Math.PI / 2, 6));
      L.push(cyl(0.035, 0.035, 0.22, '#ffd34a', -0.42, y + 0.4, 0, 0, 0, Math.PI / 2, 6), box(0.05, 0.1, 0.05, '#ffd34a', -0.5, y + 0.36, 0));
      L.push(cyl(0.15, 0.11, 0.2, '#c8935a', -0.52, y + 0.1, 0, 0, 0, 0, 8));
      L.push(cyl(0.09, 0.09, 0.03, '#ffffff', 0, y + 0.52, -0.335, Math.PI / 2, 0, 0, 8), box(0.015, 0.07, 0.01, '#ff5c6a', 0.02, y + 0.54, -0.355, 0, 0, -0.6));
      break;
    case 'greenhouse': {
      // canteiro + arcos da cúpula (o vidro e as plantas são malhas à parte)
      L.push(box(1.3, 0.3, 1.3, '#a8703a', 0, y + 0.15, 0), box(1.18, 0.05, 1.18, '#5a3a20', 0, y + 0.3, 0));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) L.push(box(0.1, 0.36, 0.1, '#8a5a2a', sx * 0.62, y + 0.18, sz * 0.62));
      for (let pl = 0; pl < 4; pl++) {
        const ry = (pl * Math.PI) / 4;
        for (let i = 0; i < 7; i++) {
          const a = ((i + 0.5) / 7) * Math.PI;
          L.push(box(0.3, 0.035, 0.035, '#e8f0f8', Math.cos(a) * 0.62 * Math.cos(ry), y + 0.32 + Math.sin(a) * 1.02, -Math.cos(a) * 0.62 * Math.sin(ry), 0, ry, a + Math.PI / 2, 0.02));
        }
      }
      L.push(cyl(0.64, 0.64, 0.04, '#e8f0f8', 0, y + 0.34, 0, 0, 0, 0, 16));
      L.push(sph(0.06, '#ffd34a', 0, y + 1.37, 0));
      break;
    }
    case 'tower': {
      // torre de vigia: pés abertos, travas em X, plataforma com guarda-corpo, telhadinho, escada e luneta
      const H = 3.0;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) L.push(box(0.11, H + 0.1, 0.11, '#9a6a3a', sx * 0.4, y + H / 2, sz * 0.4, sz * 0.07, 0, -sx * 0.07));
      for (const hy of [0.9, 1.9]) {
        L.push(box(0.95, 0.07, 0.07, '#8a5a2a', 0, y + hy, -0.44), box(0.95, 0.07, 0.07, '#8a5a2a', 0, y + hy, 0.44));
        L.push(box(0.07, 0.07, 0.95, '#8a5a2a', -0.44, y + hy, 0), box(0.07, 0.07, 0.95, '#8a5a2a', 0.44, y + hy, 0));
      }
      for (const sz of [-1, 1]) L.push(box(1.25, 0.06, 0.06, '#a8703a', 0, y + 1.4, sz * 0.43, 0, 0, 0.75), box(1.25, 0.06, 0.06, '#a8703a', 0, y + 1.4, sz * 0.43, 0, 0, -0.75));
      L.push(box(1.3, 0.1, 1.3, '#c89860', 0, y + H, 0));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) L.push(box(0.07, 0.95, 0.07, '#9a6a3a', sx * 0.6, y + H + 0.5, sz * 0.6));
      for (const s of [-1, 1]) L.push(box(1.26, 0.07, 0.06, '#d8a060', 0, y + H + 0.55, s * 0.6), box(0.06, 0.07, 1.26, '#d8a060', s * 0.6, y + H + 0.55, 0));
      L.push(cone(1.05, 0.6, '#d8b45a', 0, y + H + 1.28, 0, 0, Math.PI / 4, 0, 4));
      L.push(cone(1.12, 0.14, '#b8943a', 0, y + H + 1.02, 0, 0, Math.PI / 4, 0, 4));
      for (let i = 0; i < 8; i++) L.push(box(0.34, 0.05, 0.05, '#e8c27a', 0, y + 0.3 + i * 0.36, -0.52 + i * 0.012));
      for (const sx of [-1, 1]) L.push(box(0.05, H, 0.05, '#8a5a2a', sx * 0.19, y + H / 2, -0.5, -0.03, 0, 0));
      L.push(cyl(0.05, 0.07, 0.5, '#ffd34a', 0.3, y + H + 0.72, 0.5, Math.PI / 2.4, 0, 0, 6), box(0.05, 0.2, 0.05, '#6a7080', 0.3, y + H + 0.62, 0.42));
      L.push(box(0.03, 0.5, 0.03, '#8a5a2a', 0, y + H + 1.8, 0), box(0.3, 0.18, 0.02, '#ff4fa3', 0.16, y + H + 1.92, 0));
      break;
    }
    case 'bulwark': {
      // muralha: bloco de pedra com cinta de metal, ameias e escoras de madeira
      L.push(box(1.48, 0.95, 1.1, '#9aa0ac', 0, y + 0.475, 0));
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) L.push(box(0.44, 0.26, 1.14, (r + c) % 2 ? '#a8aeb8' : '#8a909c', -0.49 + c * 0.49 + (r % 2 ? 0.08 : -0.08), y + 0.17 + r * 0.3, 0, 0, 0, 0, 0.1));
      L.push(box(1.5, 0.09, 1.16, '#6a7080', 0, y + 0.52, 0));
      for (const sx of [-1, 0, 1]) L.push(box(0.36, 0.3, 1.1, '#a8aeb8', sx * 0.56, y + 1.1, 0));
      for (const sz of [-1, 1]) for (const sx of [-1, 1]) L.push(box(0.1, 0.9, 0.1, '#8a5a2a', sx * 0.6, y + 0.4, sz * 0.62, sz * 0.35, 0, 0));
      for (const sx of [-0.4, 0, 0.4]) L.push(cyl(0.035, 0.035, 0.04, '#ffd34a', sx, y + 0.52, -0.59, Math.PI / 2, 0, 0, 6));
      break;
    }
    case 'cannon':
      // base: tanque de água + pedestal (a cabeça gira à parte)
      L.push(cyl(0.4, 0.44, 0.14, '#6a7080', 0, y + 0.07, 0, 0, 0, 0, 10));
      L.push(cyl(0.3, 0.3, 0.36, '#4fb8ff', 0, y + 0.32, 0, 0, 0, 0, 10), cyl(0.31, 0.31, 0.05, '#c8d0e0', 0, y + 0.2, 0, 0, 0, 0, 10), cyl(0.31, 0.31, 0.05, '#c8d0e0', 0, y + 0.44, 0, 0, 0, 0, 10));
      L.push(cyl(0.12, 0.16, 0.24, '#8a94a8', 0, y + 0.62, 0, 0, 0, 0, 8));
      L.push(cyl(0.04, 0.04, 0.5, '#8a94a8', 0.38, y + 0.25, 0.1, 0, 0, 0, 5));
      break;
    case 'trap':
      // lança-rede: cavalete, calha inclinada, mola e a rede enrolada com boias na ponta
      L.push(box(0.78, 0.1, 0.62, '#8a5a2a', 0, y + 0.05, 0));
      for (const sx of [-1, 1]) L.push(box(0.08, 0.5, 0.08, '#9a6a3a', sx * 0.28, y + 0.33, -0.16, 0.2), box(0.08, 0.3, 0.08, '#9a6a3a', sx * 0.28, y + 0.22, 0.2, -0.15));
      L.push(box(0.5, 0.06, 0.74, '#b07a44', 0, y + 0.5, 0.02, -0.42));
      for (const sx of [-1, 1]) L.push(box(0.05, 0.1, 0.74, '#7a4a22', sx * 0.25, y + 0.55, 0.02, -0.42));
      L.push(cyl(0.07, 0.07, 0.26, '#8a94a8', 0, y + 0.34, -0.22, -0.42, 0, 0, 6));
      L.push(sph(0.2, '#f4ecd2', 0, y + 0.66, 0.1, 1.05, 0.7, 1.2, 8), cyl(0.21, 0.21, 0.04, '#c8b890', 0, y + 0.66, 0.1, 1.15, 0, 0, 8));
      for (const sx of [-1, 1]) L.push(sph(0.07, '#ff7a4a', sx * 0.17, y + 0.78, 0.26, 1, 1, 1, 6));
      L.push(cyl(0.1, 0.1, 0.07, '#d8c8a0', 0.3, y + 0.14, 0.18, 0, 0, 0, 8));
      break;
    case 'turret':
      L.push(box(0.7, 0.12, 0.7, '#8a5a2a', 0, y + 0.06, 0));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) L.push(box(0.08, 0.66, 0.08, '#9a6a3a', sx * 0.2, y + 0.36, sz * 0.2, sz * 0.25, 0, -sx * 0.25));
      L.push(cyl(0.13, 0.13, 0.12, '#6a7080', 0, y + 0.7, 0, 0, 0, 0, 8));
      break;
    case 'roof':
      return roofGeo();
    case 'armor':
      return armorGeo();
  }
  return merge(L);
}
/** cabeça giratória do canhão de água / arpão de torre (aponta para +z, origem no pino) */
export function headGeo(k: 'cannon' | 'turret'): THREE.BufferGeometry {
  const L: THREE.BufferGeometry[] = [];
  if (k === 'cannon') {
    L.push(sph(0.2, '#ffd34a', 0, 0.12, 0, 1, 0.9, 1, 8));
    L.push(cyl(0.1, 0.13, 0.8, '#3a8ad8', 0, 0.16, 0.4, Math.PI / 2, 0, 0, 8));
    L.push(cyl(0.14, 0.1, 0.14, '#ffffff', 0, 0.16, 0.84, Math.PI / 2, 0, 0, 8));
    L.push(cyl(0.11, 0.11, 0.06, '#c8d0e0', 0, 0.16, 0.3, Math.PI / 2, 0, 0, 8));
    L.push(box(0.05, 0.2, 0.3, '#6a7080', 0, 0.3, -0.12, 0.4, 0, 0));
    L.push(sph(0.13, '#8ad8ff', 0, 0.32, -0.2, 1, 1, 1, 6));
  } else {
    L.push(box(0.14, 0.12, 1.2, '#9a6a3a', 0, 0.1, 0.12));
    for (const sx of [-1, 1]) L.push(box(0.62, 0.07, 0.09, '#c8935a', sx * 0.28, 0.14, 0.52, 0, sx * 0.45, 0));
    L.push(cyl(0.012, 0.012, 1.1, '#f0f0f0', 0, 0.15, 0.3, 0, 0, Math.PI / 2, 4));
    L.push(cyl(0.035, 0.035, 1.1, '#c8d0e0', 0, 0.19, 0.35, Math.PI / 2, 0, 0, 6));
    L.push(cone(0.08, 0.24, '#e8f0f8', 0, 0.19, 1.0, Math.PI / 2, 0, 0, 6));
    L.push(box(0.05, 0.2, 0.05, '#8a5a2a', 0, 0.0, -0.4, 0.3, 0, 0), box(0.3, 0.05, 0.05, '#8a5a2a', 0, 0.16, -0.46));
    L.push(cyl(0.09, 0.09, 0.1, '#e8c27a', 0.13, 0.12, -0.2, 0, 0, Math.PI / 2, 8));
  }
  return merge(L);
}

/* ------------------------------ restos boiando ------------------------------ */
export function debrisGeo(k: DK): THREE.BufferGeometry {
  const L: THREE.BufferGeometry[] = [];
  switch (k) {
    case 'plank':
      L.push(box(0.9, 0.07, 0.22, '#d8a060', 0, 0.03, 0, 0, 0.2, 0));
      L.push(box(0.7, 0.07, 0.2, '#c08850', 0.05, 0.08, 0.08, 0, -0.3, 0.05));
      break;
    case 'plastic':
      L.push(cyl(0.12, 0.12, 0.42, '#7fd8ff', 0, 0.06, 0, 0, 0.4, Math.PI / 2, 8));
      L.push(cyl(0.06, 0.06, 0.1, '#ff5c8a', -0.23 * Math.cos(0.4), 0.06, 0.23 * Math.sin(0.4), 0, 0.4, Math.PI / 2, 6));
      L.push(box(0.3, 0.04, 0.3, '#ffd34a', 0.25, 0.02, 0.15, 0, 0.7, 0));
      break;
    case 'leaf':
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.3;
        L.push(box(0.7, 0.025, 0.2, i % 2 ? '#5cc85a' : '#3aa84a', Math.cos(a) * 0.2, 0.03 + i * 0.012, Math.sin(a) * 0.2, 0, -a, 0));
      }
      break;
    case 'barrel':
      L.push(cyl(0.32, 0.32, 0.8, '#c87a3a', 0, 0.12, 0, 0, 0, Math.PI / 2, 10));
      for (const s of [-0.28, 0, 0.28]) L.push(cyl(0.335, 0.335, 0.06, '#6a6a7a', s, 0.12, 0, 0, 0, Math.PI / 2, 10));
      break;
    case 'coco':
      L.push(sph(0.17, '#8a5a32', 0, 0.06, 0));
      L.push(sph(0.15, '#7a4a28', 0.25, 0.05, 0.08));
      break;
    case 'rope':
      L.push(clean(paint(new THREE.TorusGeometry(0.22, 0.06, 5, 12), '#e8c27a', 0.05).rotateX(Math.PI / 2).translate(0, 0.05, 0)));
      L.push(clean(paint(new THREE.TorusGeometry(0.15, 0.05, 5, 10), '#d8b06a', 0.05).rotateX(Math.PI / 2).translate(0.05, 0.11, 0)));
      break;
  }
  return merge(L);
}

/* ------------------------------ ilha: árvores, pedras, arbustos ------------------------------ */
/** folha de coqueiro: nervura no meio, folíolos caindo dos lados (dobra em V), ponta que pende; duas faces (vê por baixo) */
function frond(len: number, wid: number, droop: number, col: string, under: string, sx: number): THREE.BufferGeometry[] {
  const g = new THREE.PlaneGeometry(len, wid, sx, 2);
  const p = g.getAttribute('position');
  for (let v = 0; v < p.count; v++) {
    const lx = p.getX(v) + len / 2;
    const t = lx / len;
    // folíolos: a borda entra e sai a cada gomo (dentes), a nervura do meio fica inteira
    const tooth = Math.round(t * sx) % 2 ? 0.58 : 1;
    const ly = p.getY(v) * Math.pow(Math.max(0, Math.sin(Math.PI * (0.1 + 0.9 * t))), 0.7) * tooth;
    p.setXYZ(v, lx, ly, t * len * 0.22 - t * t * len * droop - Math.abs(ly) * 0.5);
  }
  g.rotateX(-Math.PI / 2);
  g.computeVertexNormals();
  // verso: mesmos vértices e MESMAS normais (folha fina deixa a luz passar: não fica preta por baixo), triângulos ao contrário
  const back = g.clone();
  const ix = back.getIndex()!;
  for (let i = 0; i < ix.count; i += 3) {
    const q = ix.getX(i + 1);
    ix.setX(i + 1, ix.getX(i + 2));
    ix.setX(i + 2, q);
  }
  return [paint(g, col, 0.12), paint(back, under, 0.08)];
}
/** coqueiro de copa cheia. `lod` 0 = aparelho fraco (menos folhas e gomos) */
export function palmGeo(h: number, lean: number, lod = 1): THREE.BufferGeometry {
  const L: THREE.BufferGeometry[] = [];
  // tronco: UM tubo curvo que afina (nada de gomos empilhados de duas cores, que de longe viravam "picote");
  // as cicatrizes das folhas são anéis de tom quase igual
  {
    const NR = lod ? 12 : 7;
    const NS = lod ? 7 : 5;
    const pos: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    const ca = new THREE.Color('#9a6e42');
    for (let i = 0; i <= NR; i++) {
      const t = i / NR;
      const cx = Math.sin(t * 1.2) * lean;
      const r = 0.2 - t * 0.075 + (i === 0 ? 0.07 : i === 1 && lod ? 0.025 : 0);
      const k = (i % 2 ? 1.06 : 0.94) * (0.9 + 0.14 * t);
      for (let s = 0; s <= NS; s++) {
        const a = (s / NS) * Math.PI * 2;
        pos.push(cx + Math.cos(a) * r, t * (h + 0.06) - 0.04, Math.sin(a) * r);
        col.push(ca.r * k, ca.g * k, ca.b * k);
      }
    }
    for (let i = 0; i < NR; i++)
      for (let s = 0; s < NS; s++) {
        const a = i * (NS + 1) + s;
        idx.push(a, a + NS + 1, a + 1, a + 1, a + NS + 1, a + NS + 2);
      }
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    tg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    tg.setIndex(idx);
    tg.computeVertexNormals();
    L.push(clean(tg));
  }
  const tx = Math.sin(1.2) * lean;
  const n = lod ? 11 : 7;
  for (let i = 0; i < n; i++) {
    const a = i * 2.399 + lean;
    // as de cima sobem, as de baixo pendem: copa redonda de qualquer lado
    const tilt = 0.6 - (i / (n - 1)) * 0.85;
    const len = 2.15 + ((i * 5) % 3) * 0.22;
    for (const f of frond(len, 1.0, 0.42 + (i / n) * 0.2, i % 3 === 0 ? '#57c862' : i % 3 === 1 ? '#3aa84e' : '#2f9646', '#3a9448', lod ? 8 : 4)) {
      f.rotateZ(tilt);
      f.rotateY(a);
      L.push(clean(f.translate(tx, h + 0.05, 0)));
    }
  }
  // raízes na areia (o tronco não nasce "colado" no chão)
  if (lod) for (let i = 0; i < 5; i++) L.push(cone(0.09, 0.5, '#7a5430', Math.cos(i * 1.257) * 0.2, 0.1, Math.sin(i * 1.257) * 0.2, Math.sin(i * 1.257) * 0.9, 0, -Math.cos(i * 1.257) * 0.9, 5));
  // miolo da copa e cocos
  L.push(sph(0.3, '#3a9a4a', tx, h + 0.08, 0, 1, 0.85, 1, 6));
  L.push(sph(0.15, '#7a4a28', tx + 0.16, h - 0.16, 0.1), sph(0.15, '#7a4a28', tx - 0.12, h - 0.2, -0.1), sph(0.14, '#8a5a32', tx + 0.02, h - 0.22, 0.17));
  return merge(L);
}
export function rockGeo(s: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(s, 0);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * 0.7);
  return merge([clean(paint(g, '#a8a6b8', 0.15))]);
}
export function bushGeo(): THREE.BufferGeometry {
  const L = [sph(0.45, '#3aa84e', 0, 0.35, 0, 1.2, 0.8, 1.1), sph(0.35, '#4cc05a', 0.35, 0.3, 0.1, 1, 0.8, 1)];
  for (let i = 0; i < 6; i++) {
    const a = i * 1.7;
    L.push(sph(0.07, '#ff4f8a', Math.cos(a) * 0.45, 0.45 + (i % 3) * 0.08, Math.sin(a) * 0.4, 1, 1, 1, 6));
  }
  return merge(L);
}
export function seabedGeo(k: 'seaweed' | 'clay' | 'scrap' | 'shell' | 'stone'): THREE.BufferGeometry {
  const L: THREE.BufferGeometry[] = [];
  if (k === 'seaweed') for (let i = 0; i < 5; i++) L.push(box(0.08, 1 + Math.random() * 0.8, 0.02, i % 2 ? '#2f9a5e' : '#3aba6a', (i - 2) * 0.12, 0.6, Math.random() * 0.2, 0, i, (i - 2) * 0.1));
  else if (k === 'clay') L.push(sph(0.35, '#d8865a', 0, 0.15, 0, 1.3, 0.6, 1));
  else if (k === 'scrap') {
    L.push(box(0.5, 0.2, 0.3, '#8a94a8', 0, 0.1, 0, 0.2, 0.5, 0.1));
    L.push(cyl(0.1, 0.1, 0.5, '#aab4c8', 0.2, 0.2, 0.1, 0.5, 0, 1));
  } else if (k === 'shell') L.push(cone(0.18, 0.2, '#ffb8d0', 0, 0.08, 0, Math.PI / 2, 0, 0, 7));
  else L.push(...[rockGeo(0.35)]);
  return merge(L);
}

/* ------------------------------ Mordelão (tubarão fofo) ------------------------------ */

/* ------------------------------ Capitão Bu (fantasminha pirata) ------------------------------ */
export function ghostModel(): { root: THREE.Group; body: THREE.Mesh; bag: THREE.Mesh } {
  initMats();
  const root = new THREE.Group();
  // corpo: gota com saia ondulada
  const g = new THREE.LatheGeometry(
    Array.from({ length: 12 }, (_, i) => {
      const t = i / 11;
      const r = t < 0.85 ? Math.sin(Math.min(1, t / 0.6) * Math.PI * 0.5) * 0.48 : 0.48 - (t - 0.85) * 0.4;
      return new THREE.Vector2(Math.max(0.001, r), 1.05 - t * 1.05);
    }).reverse(),
    16,
  );
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y < 0.12) {
      const a = Math.atan2(p.getZ(i), p.getX(i));
      p.setY(i, y - Math.max(0, Math.sin(a * 6) * 0.1));
    }
  }
  g.computeVertexNormals();
  const body = new THREE.Mesh(merge([clean(paint(g, '#d8fff4', 0))]), MAT.ghost);
  root.add(body);
  const face = merge([
    sph(0.1, '#1a2a3a', 0.15, 0.68, 0.38, 1, 1.3, 0.5),
    sph(0.1, '#1a2a3a', -0.15, 0.68, 0.38, 1, 1.3, 0.5),
    sph(0.03, '#ffffff', 0.17, 0.73, 0.43),
    sph(0.03, '#ffffff', -0.13, 0.73, 0.43),
    sph(0.07, '#ff8ab8', 0.27, 0.55, 0.36, 1, 0.6, 0.5),
    sph(0.07, '#ff8ab8', -0.27, 0.55, 0.36, 1, 0.6, 0.5),
    sph(0.06, '#2a1a3a', 0, 0.52, 0.43, 1.4, 0.7, 0.5),
    // chapéu de pirata (tricórnio) com caveirinha-bolha
    cyl(0.5, 0.5, 0.08, '#2a2a4a', 0, 1.0, 0, 0, 0, 0, 3),
    cyl(0.3, 0.36, 0.28, '#2a2a4a', 0, 1.14, 0, 0, 0, 0, 10),
    sph(0.07, '#ffffff', 0, 1.17, 0.31),
    box(0.14, 0.02, 0.02, '#ffd34a', 0, 1.06, 0.36),
  ]);
  root.add(new THREE.Mesh(face, MAT.vc));
  const bag = new THREE.Mesh(merge([sph(0.22, '#c8a060', 0, 0, 0, 1, 1.1, 1), box(0.1, 0.12, 0.1, '#8a6a3a', 0, 0.24, 0)]), MAT.vc);
  bag.position.set(0.5, 0.35, 0.1);
  bag.visible = false;
  root.add(bag);
  return { root, body, bag };
}
let ghostShipMat: THREE.MeshLambertMaterial | null = null;
export function ghostShipModel(): THREE.Group {
  initMats();
  const root = new THREE.Group();
  const hull = merge([box(1.6, 0.5, 4, '#bff8ea', 0, 0.25, 0), cone(0.8, 1.2, '#bff8ea', 0, 0.25, 2.5, Math.PI / 2, 0, 0, 4), cyl(0.07, 0.07, 3.2, '#bff8ea', 0, 1.9, 0)]);
  // translúcido, mas grava profundidade e tem ordem fixa: as faces de dentro/de trás não "piscam" quando o barco gira
  ghostShipMat ??= Object.assign(MAT.ghostRed.clone(), { depthWrite: true });
  const hm = new THREE.Mesh(hull, ghostShipMat);
  hm.renderOrder = 2;
  root.add(hm);
  const sail = new THREE.Mesh(merge([box(1.6, 1.5, 0.08, '#e8fff8', 0, 2.2, 0.16)]), ghostShipMat);
  sail.renderOrder = 3;
  root.add(sail);
  return root;
}

/* ------------------------------ ferramentas (na mão) ------------------------------ */
/* ---------- itens de mão: cabo com veio, amarração de corda, metal com fio ---------- */
/** cabo de madeira: facetado, levemente curvo, com veios claros e escuros correndo no comprimento */
function haft(len: number, r0: number, r1: number, col: string, y = 0, bow = 0, seg = 7): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 5).toNonIndexed();
  const p = g.getAttribute('position');
  _c.set(col);
  const a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i += 3) {
    const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3;
    const cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    const cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    const ang = Math.atan2(cz, cx);
    // veio: faixas pelo ângulo, que "andam" um pouco com a altura (nó da madeira)
    const k = 0.9 + (Math.sin(ang * 3 + 1.3 + cy * 4) * 0.6 + Math.sin(ang * 7 + cy * 23) * 0.4) * 0.14;
    for (let q = 0; q < 3; q++) {
      a[(i + q) * 3] = Math.min(1, _c.r * k);
      a[(i + q) * 3 + 1] = Math.min(1, _c.g * k);
      a[(i + q) * 3 + 2] = Math.min(1, _c.b * k);
    }
  }
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) / len;
    p.setX(i, p.getX(i) + bow * (0.25 - t * t));
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.translate(0, y, 0);
  g.computeVertexNormals();
  return clean(g);
}
/** amarração: voltas de corda empilhadas (dois tons) e um nó de lado */
function lash(y: number, r: number, turns: number, col = '#ecdcae', col2 = '#c4ae76'): THREE.BufferGeometry[] {
  const L: THREE.BufferGeometry[] = [];
  for (let i = 0; i < turns; i++) L.push(clean(place(paint(new THREE.TorusGeometry(r, 0.011, 4, 8), i % 2 ? col2 : col, 0.04), 0, y + i * 0.019, 0, Math.PI / 2 + (i % 2 ? 0.14 : -0.14), 0, 0)));
  L.push(sph(0.02, col, r + 0.008, y + turns * 0.0095, 0.004, 1, 1, 1, 5), cyl(0.006, 0.008, 0.05, col2, r + 0.016, y + turns * 0.0095 - 0.03, 0.006, 0, 0, 0.35, 4));
  return L;
}
/** metal por seções retangulares ao longo de Z (largura y0..y1, meia espessura t): a lâmina afina até o fio */
function loftZ(sec: { z: number; y0: number; y1: number; t: number; col: string }[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const quad = (p0: number[], p1: number[], p2: number[], p3: number[], c: string) => {
    _c.set(c);
    for (const v of [p0, p1, p2, p0, p2, p3]) {
      pos.push(v[0], v[1], v[2]);
      col.push(_c.r, _c.g, _c.b);
    }
  };
  const ring = (s: { z: number; y0: number; y1: number; t: number }) => [
    [-s.t, s.y0, s.z],
    [s.t, s.y0, s.z],
    [s.t, s.y1, s.z],
    [-s.t, s.y1, s.z],
  ];
  for (let i = 0; i < sec.length - 1; i++) {
    const A = ring(sec[i]);
    const B = ring(sec[i + 1]);
    for (let k = 0; k < 4; k++) quad(A[k], A[(k + 1) % 4], B[(k + 1) % 4], B[k], sec[i + 1].col);
  }
  const F = ring(sec[0]);
  const E = ring(sec[sec.length - 1]);
  quad(F[0], F[3], F[2], F[1], sec[0].col);
  quad(E[0], E[1], E[2], E[3], sec[sec.length - 1].col);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return clean(g);
}
export function toolGeo(id: ItemId): THREE.BufferGeometry | null {
  const L: THREE.BufferGeometry[] = [];
  switch (id) {
    case 'hook':
    case 'hook2': {
      // gancho de três pontas: cabo com veio, luva de metal, haste, garras curvas com ponta e argola com a corda
      const two = id === 'hook2';
      const m = two ? '#7fe0ff' : '#c8d0e0';
      const md = two ? '#4aa8d8' : '#8a94a8';
      L.push(haft(0.5, 0.031, 0.025, two ? '#5a6a8a' : '#a8703a', -0.03, 0.018));
      L.push(cyl(0.034, 0.031, 0.05, md, 0, 0.225, 0, 0, 0, 0, 7), cyl(0.036, 0.036, 0.012, m, 0, 0.252, 0, 0, 0, 0, 7));
      L.push(cyl(0.014, 0.017, 0.11, m, 0, 0.3, 0, 0, 0, 0, 6));
      const R = 0.068;
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.5;
        const arc = paint(new THREE.TorusGeometry(R, 0.015, 5, 10, Math.PI + 0.4), m, 0.05).rotateZ(-0.4).translate(R, 0.35, 0);
        L.push(clean(place(arc, 0, 0, 0, 0, a, 0)));
        // ponta afiada (farpa) no fim da garra
        const tx = R * Math.cos(-0.4) + R - 0.39 * 0.03;
        const ty = 0.35 + R * Math.sin(-0.4) - 0.92 * 0.03;
        const tip = paint(new THREE.ConeGeometry(0.02, 0.075, 5), '#f2f6fb', 0).rotateZ(Math.PI - 0.4).translate(tx, ty, 0);
        L.push(clean(place(tip, 0, 0, 0, 0, a, 0)));
      }
      L.push(sph(0.026, md, 0, 0.352, 0, 1, 0.8, 1, 6));
      L.push(...lash(0.15, 0.031, 3));
      // punho: corda enrolada, pomo e a argola onde a corda do gancho é presa
      L.push(...lash(-0.25, 0.033, 5, '#e8c27a', '#c89a4a'));
      L.push(cyl(0.036, 0.03, 0.03, two ? '#4a5a7a' : '#8a5a2a', 0, -0.292, 0, 0, 0, 0, 7));
      L.push(clean(place(paint(new THREE.TorusGeometry(0.026, 0.008, 4, 8), m, 0), 0, -0.33, 0)));
      break;
    }
    case 'hammer':
      // marreta de obra: cabo com veio e punho de couro, cabeça de aço com faces de bater chanfradas, cunha e amarração
      L.push(haft(0.5, 0.03, 0.024, '#b07a44', -0.02, 0.012));
      L.push(cyl(0.034, 0.034, 0.13, '#6a4426', 0, -0.2, 0, 0, 0, 0, 7), cyl(0.038, 0.032, 0.03, '#4a2e1a', 0, -0.275, 0, 0, 0, 0, 7));
      L.push(cyl(0.06, 0.06, 0.15, '#6c7686', 0, 0.24, 0, 0, 0, Math.PI / 2, 8));
      L.push(cyl(0.064, 0.064, 0.05, '#ffb03a', 0, 0.24, 0, 0, 0, Math.PI / 2, 8));
      for (const sx of [-1, 1]) {
        L.push(cyl(0.07, 0.07, 0.04, '#8a94a4', sx * 0.095, 0.24, 0, 0, 0, Math.PI / 2, 8));
        L.push(cyl(sx > 0 ? 0.07 : 0.056, sx > 0 ? 0.056 : 0.07, 0.018, '#dfe5ee', sx * 0.124, 0.24, 0, 0, 0, Math.PI / 2, 8));
      }
      L.push(box(0.03, 0.02, 0.04, '#ecd6a4', 0, 0.305, 0, 0, 0, 0, 0));
      L.push(...lash(0.13, 0.03, 3));
      break;
    case 'spearf':
      // lança de dente: cabo escuro, dentão branco e dois dentinhos de lado
      L.push(haft(1.2, 0.025, 0.02, '#8a5a32', 0.2, 0.01));
      L.push(cone(0.06, 0.26, '#fff6e0', 0, 0.93, 0, 0, 0, 0, 4));
      L.push(cone(0.03, 0.12, '#fff6e0', 0.05, 0.8, 0, 0, 0, -0.6, 4));
      L.push(cone(0.03, 0.12, '#fff6e0', -0.05, 0.8, 0, 0, 0, 0.6, 4));
      L.push(...lash(0.7, 0.026, 4, '#ff4fa3', '#d83a86'));
      break;
    case 'spear':
    case 'spear2': {
      // lança: ponta em folha com fio dos dois lados, amarrada com cordão vermelho
      const two = id === 'spear2';
      L.push(haft(1.2, 0.025, 0.02, two ? '#5a6a8a' : '#c8a070', 0.2, 0.01));
      const st = two ? '#9ae0ff' : '#c4ccd8';
      const blade = loftZ([
        { z: 0, y0: -0.018, y1: 0.018, t: 0.014, col: two ? '#5aa8d0' : '#8a94a8' },
        { z: 0.05, y0: -0.05, y1: 0.05, t: 0.011, col: st },
        { z: 0.13, y0: -0.036, y1: 0.036, t: 0.008, col: st },
        { z: 0.23, y0: -0.003, y1: 0.003, t: 0.002, col: '#f4f8fc' },
      ]);
      L.push(place(blade, 0, 0.79, 0, -Math.PI / 2, 0, 0));
      L.push(...lash(0.71, 0.026, 5, '#ff5c5c', '#d83a3a'));
      break;
    }
    case 'axe':
      // machado: cabo curvo com veio, olho de aço, face pintada, lâmina que abre em leque e afina até o fio claro
      L.push(haft(0.56, 0.03, 0.024, '#b07a44', -0.03, 0.03));
      L.push(cyl(0.036, 0.03, 0.035, '#7a4a22', 0, -0.3, 0, 0, 0, 0, 7));
      L.push(
        loftZ([
          { z: -0.075, y0: 0.168, y1: 0.232, t: 0.03, col: '#5c6676' },
          { z: -0.03, y0: 0.158, y1: 0.242, t: 0.035, col: '#5c6676' },
          { z: 0.035, y0: 0.162, y1: 0.238, t: 0.031, col: '#6c7686' },
          { z: 0.1, y0: 0.132, y1: 0.262, t: 0.021, col: '#e0503a' },
          { z: 0.165, y0: 0.092, y1: 0.298, t: 0.009, col: '#aeb8c6' },
          { z: 0.195, y0: 0.104, y1: 0.286, t: 0.0015, col: '#f4f8fc' },
        ]),
      );
      L.push(box(0.03, 0.018, 0.045, '#ecd6a4', 0, 0.25, -0.02, 0, 0, 0, 0));
      L.push(...lash(0.1, 0.03, 3));
      break;
    case 'rod':
      L.push(cyl(0.012, 0.025, 1.1, '#7ad86a', 0, 0.3, 0));
      L.push(cyl(0.05, 0.05, 0.05, '#ffd34a', 0.05, -0.05, 0, 0, 0, Math.PI / 2, 8));
      break;
    case 'lantern':
      L.push(box(0.16, 0.2, 0.16, '#ffe45c', 0, 0, 0));
      L.push(box(0.18, 0.04, 0.18, '#8a94a8', 0, 0.12, 0));
      L.push(box(0.18, 0.04, 0.18, '#8a94a8', 0, -0.12, 0));
      break;
    default:
      return null;
  }
  return merge(L);
}

/* ------------------------------ ícones como sprite (comida na mão, itens no baú) ------------------------------ */
const iconTexCache = new Map<string, THREE.Texture>();
export function iconTexture(img: HTMLImageElement, key: string): THREE.Texture {
  let t = iconTexCache.get(key);
  if (!t) {
    const c = document.createElement('canvas');
    c.width = c.height = 96;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const draw = () => {
      const x = c.getContext('2d')!;
      x.clearRect(0, 0, 96, 96);
      x.drawImage(img, 0, 0, 96, 96);
      tex.needsUpdate = true;
    };
    if (img.complete && img.naturalWidth) draw();
    else img.addEventListener('load', draw, { once: true });
    t = tex;
    iconTexCache.set(key, t);
  }
  return t;
}

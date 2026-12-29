/* ============================================================
 *  JANGADA BLOOP — flora do fundo do mar (3D, balança na corrente).
 *  Tudo vira UMA malha por ilha: algas altas em fita (kelp), capim-marinho,
 *  leque-do-mar, anêmona, esponja de tubo e estrela. O balanço é no shader
 *  (atributo `sway` = quanto o vértice mexe, 0 na raiz) — zero custo de CPU.
 *  Também os itens de pegar no fundo (alga, barro, sucata, concha, pedra).
 * ============================================================ */
import * as THREE from 'three';
import { clean, merge } from './models';

const C = new THREE.Color();
type Rnd = () => number;
interface Buf {
  pos: number[];
  col: number[];
  sw: number[];
  idx: number[];
}
const buf = (): Buf => ({ pos: [], col: [], sw: [], idx: [] });
function done(b: Buf): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
  g.setAttribute('sway', new THREE.Float32BufferAttribute(b.sw, 1));
  g.setIndex(b.idx);
  g.computeVertexNormals();
  return g;
}
const v = (b: Buf, x: number, y: number, z: number, col: string, shade: number, sway: number) => {
  b.pos.push(x, y, z);
  C.set(col).multiplyScalar(shade);
  b.col.push(C.r, C.g, C.b);
  b.sw.push(sway);
  return b.pos.length / 3 - 1;
};
/** fita curva (lâmina de alga/capim): largura w, altura h, torcida e curvada; `wave` = ondulado da borda */
function ribbon(b: Buf, x: number, y: number, z: number, yaw: number, h: number, w: number, lean: number, col: string, tip: string, seg: number, wave = 0, sway = 1): void {
  const cx = Math.cos(yaw);
  const sz = Math.sin(yaw);
  let prev = -1;
  for (let i = 0; i <= seg; i++) {
    const u = i / seg;
    const ww = w * (0.35 + 0.65 * Math.sin(Math.min(1, u * 1.15 + 0.12) * Math.PI)) * (1 + Math.sin(u * 9 + yaw * 3) * wave);
    // curva para a frente (lean) + torção leve
    const fwd = lean * u * u * h;
    const tw = u * 0.9 + yaw;
    const px = x + cx * fwd;
    const pz = z + sz * fwd;
    const ox = Math.cos(tw + Math.PI / 2) * ww * 0.5;
    const oz = Math.sin(tw + Math.PI / 2) * ww * 0.5;
    const py = y + h * u * (1 - 0.18 * lean * u);
    C.set(col).lerp(_t.set(tip), u);
    const hex = '#' + C.getHexString();
    const s = sway * u * u;
    const a = v(b, px - ox, py, pz - oz, hex, 0.82 + u * 0.2, s);
    const c = v(b, px + ox, py, pz + oz, hex, 0.95 + u * 0.2, s);
    if (prev >= 0) b.idx.push(prev, prev + 1, a, prev + 1, c, a);
    prev = a;
  }
}
const _t = new THREE.Color();
/** tubo fino afilado (haste, tentáculo, braço de esponja) */
function stalk(b: Buf, pts: [number, number, number][], r0: number, r1: number, col: string, tip: string, sides = 5, sway = 1, cap = true): void {
  const base = b.pos.length / 3;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const r = r0 + (r1 - r0) * u;
    C.set(col).lerp(_t.set(tip), u);
    const hex = '#' + C.getHexString();
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      v(b, pts[i][0] + Math.cos(a) * r, pts[i][1], pts[i][2] + Math.sin(a) * r, hex, 0.8 + (s % 2) * 0.15 + u * 0.15, sway * u * u);
    }
  }
  for (let i = 0; i < n - 1; i++)
    for (let s = 0; s < sides; s++) {
      const p = base + i * sides + s;
      const q = base + i * sides + ((s + 1) % sides);
      b.idx.push(p, p + sides, q, q, p + sides, q + sides);
    }
  if (cap) {
    const t = pts[n - 1];
    const c = v(b, t[0], t[1] + r1 * 0.8, t[2], tip, 1.15, sway);
    for (let s = 0; s < sides; s++) b.idx.push(c, base + (n - 1) * sides + ((s + 1) % sides), base + (n - 1) * sides + s);
  }
}
/** bolinha baixa (boia da alga, miolo da anêmona, calombo) */
function blob(b: Buf, x: number, y: number, z: number, rx: number, ry: number, col: string, sway = 0, sides = 7): void {
  const rings = 3;
  const base = b.pos.length / 3;
  const top = v(b, x, y + ry, z, col, 1.12, sway);
  for (let i = 1; i <= rings; i++) {
    const ph = (i / rings) * Math.PI * 0.5;
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      v(b, x + Math.cos(a) * Math.sin(ph) * rx, y + Math.cos(ph) * ry, z + Math.sin(a) * Math.sin(ph) * rx, col, 1.05 - i * 0.1, sway);
    }
  }
  for (let s = 0; s < sides; s++) b.idx.push(top, base + 1 + ((s + 1) % sides), base + 1 + s);
  for (let i = 0; i < rings - 1; i++)
    for (let s = 0; s < sides; s++) {
      const p = base + 1 + i * sides + s;
      const q = base + 1 + i * sides + ((s + 1) % sides);
      b.idx.push(p, q, p + sides, q, q + sides, p + sides);
    }
}

const KELP = [['#2f6a3a', '#9ab83a'], ['#3a7a44', '#c8c040'], ['#2a5e4a', '#7ab85a']];
/** alga alta: haste com boias e fitas largas onduladas dos dois lados */
function kelp(b: Buf, r: Rnd, x: number, y: number, z: number, h: number): void {
  const n = 2 + Math.floor(r() * 3);
  for (let k = 0; k < n; k++) {
    const [c0, c1] = KELP[Math.floor(r() * KELP.length)];
    const bx = x + (r() - 0.5) * 0.7;
    const bz = z + (r() - 0.5) * 0.7;
    const hh = h * (0.6 + r() * 0.4);
    const ph = r() * 6.28;
    const pts: [number, number, number][] = [];
    const seg = Math.max(4, Math.round(hh * 1.6));
    for (let i = 0; i <= seg; i++) {
      const u = i / seg;
      pts.push([bx + Math.sin(u * 3 + ph) * 0.22 * u, y + hh * u, bz + Math.cos(u * 2.4 + ph) * 0.22 * u]);
    }
    stalk(b, pts, 0.035, 0.015, '#5a5a2a', c1, 4, 1, false);
    for (let i = 1; i < seg; i++) {
      const p = pts[i];
      const side = i % 2 ? 1 : -1;
      const yaw = ph + i * 1.9;
      // a fita nasce na haste e cai para o lado; herda o balanço da altura onde nasce
      const u = i / seg;
      const len = 0.55 + r() * 0.5;
      const before = b.sw.length;
      ribbon(b, p[0], p[1], p[2], yaw + (side > 0 ? 0 : Math.PI), len, 0.2 + r() * 0.1, 0.9, c0, c1, 4, 0.18, 0.35);
      for (let q = before; q < b.sw.length; q++) b.sw[q] += u * u;
      if (i % 2) blob(b, p[0], p[1], p[2], 0.05, 0.07, c1, u * u, 5);
    }
  }
}
/** capim-marinho: tufo de lâminas finas arqueadas */
function seagrass(b: Buf, r: Rnd, x: number, y: number, z: number, h: number): void {
  const n = 7 + Math.floor(r() * 5);
  for (let i = 0; i < n; i++) {
    const a = r() * 6.28;
    const d = r() * 0.3;
    ribbon(b, x + Math.cos(a) * d, y, z + Math.sin(a) * d, a, h * (0.55 + r() * 0.45), 0.07 + r() * 0.03, 0.35 + r() * 0.4, i % 3 ? '#2f8a54' : '#3a9a4a', i % 2 ? '#8ad06a' : '#b8d860', 4, 0, 0.6);
  }
}
const FAN = ['#e8507a', '#ff8a3a', '#b05ad8', '#ffd04a'];
/** leque-do-mar: galhos em leque num plano só */
function seaFan(b: Buf, r: Rnd, x: number, y: number, z: number, s: number): void {
  const col = FAN[Math.floor(r() * FAN.length)];
  const yaw = r() * 3.14;
  const cx = Math.cos(yaw);
  const sz = Math.sin(yaw);
  const grow = (px: number, py: number, ang: number, len: number, rad: number, depth: number): void => {
    const ex = px + Math.sin(ang) * len;
    const ey = py + Math.cos(ang) * len;
    stalk(b, [[x + cx * px, y + py, z + sz * px], [x + cx * ((px + ex) / 2 + 0.02), y + (py + ey) / 2, z + sz * ((px + ex) / 2)], [x + cx * ex, y + ey, z + sz * ex]], rad, rad * 0.62, col, '#fff0d8', 4, 0, depth === 0);
    // balanço pela altura
    const k = b.sw.length;
    for (let q = k - (depth === 0 ? 13 : 12); q < k; q++) b.sw[q] = Math.min(0.5, (b.pos[q * 3 + 1] - y) / (s * 2) * 0.5);
    if (depth > 0) {
      grow(ex, ey, ang - 0.38 - r() * 0.25, len * 0.74, rad * 0.62, depth - 1);
      grow(ex, ey, ang + 0.38 + r() * 0.25, len * 0.74, rad * 0.62, depth - 1);
    }
  };
  grow(0, 0, 0, s * 0.5, s * 0.05, 3);
}
const ANEM = [['#ff7aa8', '#fff0f6'], ['#7ad8ff', '#f0fcff'], ['#ffb84a', '#fff6d8'], ['#b88aff', '#f6f0ff']];
/** anêmona: pé grosso e coroa de tentáculos que balançam */
function anemone(b: Buf, r: Rnd, x: number, y: number, z: number, s: number): void {
  const [c0, c1] = ANEM[Math.floor(r() * ANEM.length)];
  stalk(b, [[x, y - 0.05, z], [x, y + s * 0.3, z]], s * 0.3, s * 0.34, '#8a4a6a', c0, 8, 0, false);
  blob(b, x, y + s * 0.3, z, s * 0.34, s * 0.1, c0, 0, 8);
  const n = 11;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.28 + r() * 0.2;
    const rr = s * (i % 2 ? 0.26 : 0.14);
    const out = i % 2 ? 0.34 : 0.16;
    const h = s * (0.5 + r() * 0.25);
    stalk(b, [[x + Math.cos(a) * rr, y + s * 0.32, z + Math.sin(a) * rr], [x + Math.cos(a) * (rr + out * s * 0.5), y + s * 0.32 + h * 0.6, z + Math.sin(a) * (rr + out * s * 0.5)], [x + Math.cos(a) * (rr + out * s), y + s * 0.32 + h, z + Math.sin(a) * (rr + out * s)]], s * 0.05, s * 0.028, c0, c1, 3, 0.45);
  }
}
/** esponja de tubo: 2–4 tubos abertos em cima */
function sponge(b: Buf, r: Rnd, x: number, y: number, z: number, s: number): void {
  const col = ['#ffb03a', '#c86ad8', '#ff6a5a', '#f0d84a'][Math.floor(r() * 4)];
  const n = 2 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const a = r() * 6.28;
    const d = i ? s * 0.22 : 0;
    const h = s * (0.5 + r() * 0.6);
    const px = x + Math.cos(a) * d;
    const pz = z + Math.sin(a) * d;
    stalk(b, [[px, y - 0.05, pz], [px + Math.cos(a) * 0.04, y + h * 0.5, pz + Math.sin(a) * 0.04], [px + Math.cos(a) * 0.1, y + h, pz + Math.sin(a) * 0.1]], s * 0.13, s * 0.17, col, '#fff2c8', 7, 0, false);
    // boca escura
    const base = b.pos.length / 3 - 7;
    const c = v(b, px + Math.cos(a) * 0.1, y + h - s * 0.1, pz + Math.sin(a) * 0.1, '#3a1a2a', 1, 0);
    for (let k = 0; k < 7; k++) b.idx.push(c, base + ((k + 1) % 7), base + k);
  }
}
/** estrela-do-mar deitada no fundo */
function star(b: Buf, r: Rnd, x: number, y: number, z: number, s: number): void {
  const col = ['#ff6a3a', '#ff9ac0', '#ffd04a', '#8a6ae8'][Math.floor(r() * 4)];
  const rot = r() * 6.28;
  const c = v(b, x, y + s * 0.2, z, col, 1.15, 0);
  const first = b.pos.length / 3;
  for (let i = 0; i < 10; i++) {
    const a = rot + (i / 10) * 6.28;
    const rr = i % 2 ? s * 0.36 : s;
    v(b, x + Math.cos(a) * rr, y + (i % 2 ? s * 0.08 : 0.015), z + Math.sin(a) * rr, col, i % 2 ? 0.95 : 0.75, 0);
  }
  for (let i = 0; i < 10; i++) b.idx.push(c, first + ((i + 1) % 10), first + i);
}

/** espalha a flora em volta de uma ilha. `hAt` = altura do fundo (local), `free` = não há item de pegar ali */
export function seaFlora(r: Rnd, R: number, tier: number, hAt: (x: number, z: number) => number, free: (x: number, z: number) => boolean, marks: [number, number][] = []): THREE.BufferGeometry | null {
  const b = buf();
  const groves = [6, 10, 14, 18][tier] ?? 10;
  const small = [30, 55, 85, 110][tier] ?? 55;
  // bosques de alga alta: do raso ao fundo, sempre 0,7 m abaixo da superfície
  for (let i = 0, tries = 0; i < groves && tries < groves * 8; tries++) {
    const a = r() * 6.28;
    const d = R * (1.08 + r() * 0.3) + 6 + r() * 20;
    const gx = Math.cos(a) * d;
    const gz = Math.sin(a) * d;
    const gh = hAt(gx, gz);
    if (gh > -2.6 || gh < -13) continue;
    i++;
    const n = 4 + Math.floor(r() * (tier >= 2 ? 4 : 2));
    for (let k = 0; k < n; k++) {
      const x = gx + (r() - 0.5) * 6;
      const z = gz + (r() - 0.5) * 6;
      const h = hAt(x, z);
      if (h > -2.2 || !free(x, z)) continue;
      kelp(b, r, x, h - 0.05, z, Math.min(-h - 0.7, 2.2 + r() * 3.6));
    }
  }
  for (let i = 0, tries = 0; i < small && tries < small * 6; tries++) {
    const a = r() * 6.28;
    const d = R * (0.98 + r() * 0.4) + 1 + r() * 24;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    const h = hAt(x, z);
    if (h > -0.8 || h < -13 || !free(x, z)) continue;
    i++;
    // canteiro: 3 a 5 coisas juntas (um jardim, não um item perdido na areia)
    const n = 3 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) {
      const px = x + (r() - 0.5) * 3.2;
      const pz = z + (r() - 0.5) * 3.2;
      const ph = hAt(px, pz);
      if (ph > -0.7 || !free(px, pz)) continue;
      const q = r();
      if (q < 0.42) seagrass(b, r, px, ph - 0.03, pz, Math.min(-ph * 0.6, 0.5 + r() * 0.7));
      else if (q < 0.6) {
        if (ph < -1.6) seaFan(b, r, px, ph - 0.05, pz, Math.min(-ph * 0.45, 0.8 + r() * 0.8));
      } else if (q < 0.76) anemone(b, r, px, ph, pz, Math.min(-ph * 0.4, 0.4 + r() * 0.35));
      else if (q < 0.9) {
        if (ph < -1.4) sponge(b, r, px, ph, pz, Math.min(-ph * 0.4, 0.7 + r() * 0.6));
      } else star(b, r, px, ph + 0.02, pz, 0.24 + r() * 0.16);
    }
  }
  // em volta do que for marcado (naufrágio): sempre um bosque de algas e um canteiro
  for (const [mx, mz] of marks) {
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * 6.28 + r();
      const d = 3.5 + r() * 3;
      const px = mx + Math.cos(a) * d;
      const pz = mz + Math.sin(a) * d;
      const ph = hAt(px, pz);
      if (ph > -2 || !free(px, pz)) continue;
      if (k % 2) kelp(b, r, px, ph - 0.05, pz, Math.min(-ph - 0.7, 2.5 + r() * 3));
      else if (k % 4) seaFan(b, r, px, ph - 0.05, pz, 1 + r() * 0.6);
      else anemone(b, r, px, ph, pz, 0.5 + r() * 0.3);
    }
  }
  return b.pos.length ? done(b) : null;
}

let floraMat: THREE.MeshLambertMaterial | null = null;
const floraTime = { value: 0 };
/** material da flora: cores vivas, dois lados, balanço da corrente no vértice */
export function seaFloraMat(): THREE.MeshLambertMaterial {
  if (floraMat) return floraMat;
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#101a16' });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFloraT = floraTime;
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', 'attribute float sway;\nuniform float uFloraT;\nvoid main() {')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
  {
    float fp = position.x * 0.35 + position.z * 0.27;
    transformed.x += sway * (sin(uFloraT * 1.1 + fp) * 0.34 + sin(uFloraT * 2.3 + fp * 2.1) * 0.08);
    transformed.z += sway * (cos(uFloraT * 0.9 + fp * 1.3) * 0.26);
  }`,
      );
  };
  m.customProgramCacheKey = () => 'jgflora';
  floraMat = m;
  return m;
}
export function seaFloraTick(time: number): void {
  floraTime.value = time;
}

/* ------------------------------ itens de pegar no fundo ------------------------------ */
function plain(g: THREE.BufferGeometry): THREE.BufferGeometry {
  g.deleteAttribute('sway');
  return clean(g);
}
/** os itens do fundo, modelados (antes eram caixas): alga de colher, barro, sucata, concha, pedra */
export function seabedItemGeo(k: 'seaweed' | 'clay' | 'scrap' | 'shell' | 'stone'): THREE.BufferGeometry {
  let s = 12345 + k.length * 977 + k.charCodeAt(1) * 31;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const b = buf();
  if (k === 'seaweed') {
    // moita de alga de comer: fitas largas e claras, bem diferente do cenário
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.28 + r() * 0.4;
      ribbon(b, Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12, a, 0.9 + r() * 0.7, 0.2, 0.3 + r() * 0.3, '#2aa86a', i % 2 ? '#b8f08a' : '#7ae0a0', 5, 0.22, 0);
    }
    blob(b, 0, -0.02, 0, 0.26, 0.1, '#6a7a5a');
  } else if (k === 'clay') {
    // barro: três torrões úmidos alaranjados com rachaduras claras
    blob(b, 0, -0.04, 0, 0.42, 0.26, '#c8703f', 0, 9);
    blob(b, 0.3, -0.04, 0.16, 0.24, 0.17, '#d88a52', 0, 8);
    blob(b, -0.22, -0.04, -0.24, 0.2, 0.14, '#b8623a', 0, 8);
    blob(b, 0.02, 0.2, 0.02, 0.16, 0.06, '#e8a06a', 0, 7);
  } else if (k === 'scrap') {
    // sucata: engrenagem enferrujada meio enterrada, cano torto e chapa rebitada
    const teeth = 10;
    const c = v(b, 0, 0.16, 0, '#8a94a8', 1, 0);
    const first = b.pos.length / 3;
    for (let i = 0; i < teeth * 2; i++) {
      const a = (i / (teeth * 2)) * 6.28;
      const rr = i % 2 ? 0.36 : 0.27;
      v(b, Math.cos(a) * rr, 0.16 + Math.cos(a) * 0.1, Math.sin(a) * rr, i % 4 < 2 ? '#a8b2c4' : '#b0703a', 0.95, 0);
      v(b, Math.cos(a) * rr, 0.06 + Math.cos(a) * 0.1, Math.sin(a) * rr, '#6a5040', 0.8, 0);
    }
    for (let i = 0; i < teeth * 2; i++) {
      const p = first + i * 2;
      const q = first + ((i + 1) % (teeth * 2)) * 2;
      b.idx.push(c, q, p, p, q, p + 1, q, q + 1, p + 1);
    }
    blob(b, 0, 0.16, 0, 0.09, 0.08, '#4a505c', 0, 6);
    stalk(b, [[-0.5, 0.05, 0.25], [-0.2, 0.14, 0.35], [0.15, 0.1, 0.42], [0.42, 0.22, 0.36]], 0.07, 0.07, '#b0703a', '#9aa4b0', 6, 0);
    const p0 = v(b, -0.45, 0.03, -0.3, '#7a8498', 1, 0);
    v(b, 0.1, 0.03, -0.5, '#8a94a8', 1, 0);
    v(b, 0.2, 0.2, -0.22, '#a8b2c4', 1.05, 0);
    v(b, -0.35, 0.14, -0.05, '#b0703a', 0.95, 0);
    b.idx.push(p0, p0 + 2, p0 + 1, p0, p0 + 3, p0 + 2, p0, p0 + 1, p0 + 2, p0, p0 + 2, p0 + 3);
  } else if (k === 'shell') {
    // concha de vieira: leque de gomos, metade aberta
    for (const [tilt, col] of [[0.25, '#ffc8dc'], [1.05, '#ffe6ee']] as const) {
      const c = v(b, 0, 0.03, -0.14, '#e88aa8', 1, 0);
      const first = b.pos.length / 3;
      const n = 11;
      for (let i = 0; i <= n; i++) {
        const a = -1.15 + (i / n) * 2.3;
        const rr = 0.3 * (i % 2 ? 0.94 : 1);
        const y0 = (i % 2 ? 0.03 : 0.065) + Math.cos(a) * 0.05;
        const z0 = -0.14 + Math.cos(a) * rr;
        v(b, Math.sin(a) * rr, 0.03 + (y0 - 0.03) * Math.cos(tilt) + (z0 + 0.14) * Math.sin(tilt), -0.14 + (z0 + 0.14) * Math.cos(tilt), i % 2 ? '#ff9ab8' : col, 1, 0);
      }
      for (let i = 0; i < n; i++) b.idx.push(c, first + i, first + i + 1, c, first + i + 1, first + i);
    }
    blob(b, 0, 0.05, -0.02, 0.07, 0.07, '#fffaf0', 0, 6);
  } else {
    // pedra lisa de rio com musgo
    blob(b, 0, -0.05, 0, 0.4, 0.3, '#8a8f9a', 0, 9);
    blob(b, 0.26, -0.05, 0.2, 0.22, 0.16, '#767b88', 0, 7);
    blob(b, -0.05, 0.2, 0.02, 0.2, 0.06, '#5a8a5a', 0, 7);
  }
  return plain(done(b));
}
void merge;

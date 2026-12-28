/* ============================================================
 *  JANGADA BLOOP — modelos da v2 (low-poly próprios, cor por vértice):
 *  árvores de cada bioma, minérios, baús por raridade, caverna,
 *  barcos (canoa, veleiro, lancha), donos das ilhas (caranguejo,
 *  macaco, pinguim, lagarto de fogo, pirata fantasma), baú boiando
 *  (morte), arpão e os chefes com esqueleto (SkinnedMesh):
 *  Megalodonte (coluna ondulando, mandíbula, nadadeiras) e Polvo
 *  Gigante (8 tentáculos com 10 ossos cada).
 * ============================================================ */
import * as THREE from 'three';
import { natureRock, vnoise3 } from '../../3d/nature';
import { CHEST, MAT, box, chestGeos, clean, cone, cyl, initMats, merge, paint, place, sph } from './models';
import { RARITY_COL, type Biome, type Faction, type Rarity, type TreeK } from './biomes';

const _c = new THREE.Color();
const jitCol = (col: string, j: number) => {
  _c.set(col);
  const k = 1 + (Math.random() - 0.5) * j;
  return [Math.min(1, _c.r * k), Math.min(1, _c.g * k), Math.min(1, _c.b * k)];
};

/* ------------------------------ árvores ------------------------------ */
export function treeGeo(k: TreeK, s = 1): THREE.BufferGeometry {
  const L: THREE.BufferGeometry[] = [];
  switch (k) {
    case 'jungle': {
      const h = 6.5 * s;
      for (let i = 0; i < 5; i++) L.push(cyl(0.32 - i * 0.04, 0.38 - i * 0.04, h / 5 + 0.05, i % 2 ? '#6a4a2a' : '#7a5632', Math.sin(i) * 0.1, (i + 0.5) * (h / 5), 0, 0, 0, 0, 7));
      // raízes
      for (let i = 0; i < 4; i++) L.push(box(0.16, 0.7, 0.9, '#6a4a2a', Math.cos(i * 1.6) * 0.4, 0.25, Math.sin(i * 1.6) * 0.4, 0.5, i * 1.6, 0));
      // copa larga em camadas
      L.push(sph(2.2 * s, '#2a9a40', 0, h + 0.4, 0, 1.3, 0.55, 1.2, 9));
      L.push(sph(1.6 * s, '#3ab04a', 1.2, h + 0.9, 0.6, 1.1, 0.6, 1, 8));
      L.push(sph(1.5 * s, '#249040', -1.1, h + 0.7, -0.7, 1.1, 0.6, 1, 8));
      L.push(sph(1.2 * s, '#46c056', 0.2, h + 1.5, -0.2, 1.1, 0.6, 1, 8));
      // cipós
      for (let i = 0; i < 5; i++) L.push(box(0.05, 2.2, 0.05, '#3a8a3a', Math.cos(i * 1.3) * 1.6, h - 0.9, Math.sin(i * 1.3) * 1.5));
      // cacho de bananas
      L.push(sph(0.25, '#ffe04a', 0.45, h - 0.6, 0.2, 0.8, 1.3, 0.8, 6));
      break;
    }
    case 'mangrove': {
      const h = 4 * s;
      // raízes em arco (aéreas)
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const g = new THREE.TorusGeometry(0.9, 0.08, 4, 8, Math.PI);
        L.push(clean(place(paint(g, '#5a3e2a', 0.15), Math.cos(a) * 0.55, 0.1, Math.sin(a) * 0.55, 0, -a, 0)));
      }
      L.push(cyl(0.18, 0.26, h, '#6a4a32', 0, 0.8 + h / 2, 0, 0, 0, 0, 7));
      L.push(sph(1.8 * s, '#3a8a4a', 0, h + 1.2, 0, 1.4, 0.6, 1.3, 9));
      L.push(sph(1.2 * s, '#4a9a52', 0.9, h + 1.6, 0.4, 1.1, 0.6, 1, 8));
      L.push(sph(0.14, '#ff6a4a', 0.8, h + 0.6, 0.7));
      L.push(sph(0.14, '#ffd04a', -0.7, h + 0.7, 0.4));
      break;
    }
    case 'pine': {
      const h = 5.2 * s;
      L.push(cyl(0.16, 0.24, h * 0.4, '#6a4a32', 0, h * 0.2, 0, 0, 0, 0, 6));
      for (let i = 0; i < 4; i++) {
        const y = h * 0.3 + i * h * 0.17;
        const r = (1.7 - i * 0.36) * s;
        L.push(cone(r, h * 0.3, i % 2 ? '#2a7a5a' : '#226a4e', 0, y + h * 0.15, 0, 0, i * 0.4, 0, 7));
        // neve por cima
        L.push(cone(r * 0.72, h * 0.12, '#f4faff', 0, y + h * 0.25, 0, 0, i * 0.4, 0, 7));
      }
      break;
    }
    case 'dead': {
      const h = 4.2 * s;
      L.push(cyl(0.14, 0.26, h, '#2a2228', 0, h / 2, 0, 0, 0, 0.06, 6));
      for (let i = 0; i < 5; i++) {
        const y = h * 0.45 + i * 0.45;
        const a = i * 2.1;
        L.push(cyl(0.04, 0.08, 1.3, '#3a2a2a', Math.cos(a) * 0.45, y + 0.3, Math.sin(a) * 0.45, Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9, 5));
      }
      // brasas
      L.push(sph(0.08, '#ff6a2a', 0.1, h * 0.7, 0.14));
      L.push(sph(0.06, '#ffaa3a', -0.12, h * 0.4, 0.12));
      break;
    }
    case 'crystal': {
      const h = 4.6 * s;
      L.push(cyl(0.14, 0.22, h, '#e8f4ff', 0, h / 2, 0, 0, 0, 0, 6));
      const cols = ['#7af0ff', '#c89aff', '#ff9ad8', '#9affc8'];
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const y = h * 0.55 + (i % 3) * 0.55;
        L.push(cone(0.28, 1.4, cols[i % 4], Math.cos(a) * 0.9, y + 0.4, Math.sin(a) * 0.9, Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8, 5));
      }
      L.push(cone(0.4, 1.8, '#ffffff', 0, h + 0.6, 0, 0, 0, 0, 5));
      L.push(sph(0.22, '#ffe86a', 0.5, h * 0.75, 0.3, 1, 1, 1, 6));
      break;
    }
    default:
      return merge([box(0.1, 0.1, 0.1, '#fff')]);
  }
  return merge(L);
}
/** arbusto com a fruta do bioma */
export function fruitBushGeo(fruit: string, leaf = '#3aa84e'): THREE.BufferGeometry {
  const L = [sph(0.5, leaf, 0, 0.38, 0, 1.2, 0.8, 1.1, 8), sph(0.38, '#4cc05a', 0.38, 0.32, 0.1, 1, 0.8, 1, 7)];
  for (let i = 0; i < 7; i++) {
    const a = i * 1.7;
    L.push(sph(0.085, fruit, Math.cos(a) * 0.48, 0.42 + (i % 3) * 0.09, Math.sin(a) * 0.42, 1, 1.15, 1, 6));
  }
  return merge(L);
}
/** pedra com veios do minério (brilham) */
export function oreGeo(col: string, rock: string): THREE.BufferGeometry {
  const g = natureRock(6, '#64802f', 0.35).toNonIndexed().scale(0.92, 0.85, 0.92);
  const rc = new THREE.Color(rock).multiplyScalar(1.35);
  const c = g.getAttribute('color');
  for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * rc.r, c.getY(i) * rc.g, c.getZ(i) * rc.b);
  const L: THREE.BufferGeometry[] = [clean(g)];
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05;
    L.push(cone(0.14, 0.42, col, Math.cos(a) * 0.55, 0.35 + (i % 2) * 0.25, Math.sin(a) * 0.55, Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9, 4));
  }
  return merge(L);
}
/** pedra grande do bioma (sem minério) */
export function boulderGeo(rock: string, s = 1): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(0.9 * s, 1);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const k = 0.85 + Math.sin(p.getX(i) * 3.1 + p.getZ(i) * 2.3) * 0.12;
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * 0.7 * k, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return merge([clean(paint(g, rock, 0.18))]);
}
/** plantinha/flor decorativa */
export function plantGeo(col: string, flower: string): THREE.BufferGeometry {
  const L: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) L.push(box(0.06, 0.5, 0.02, col, Math.cos(i * 1.3) * 0.08, 0.25, Math.sin(i * 1.3) * 0.08, Math.cos(i) * 0.3, i, Math.sin(i) * 0.3));
  L.push(sph(0.08, flower, 0, 0.55, 0));
  return merge(L);
}

/* ------------------------------ baús por raridade ------------------------------ */
export function chestModel(r: Rarity): { root: THREE.Group; lid: THREE.Object3D; glow: THREE.Object3D | null } {
  initMats();
  const root = new THREE.Group();
  const wood = ['#a8682e', '#5a6a8a', '#5a2a8a', '#c8902a'][r];
  const band = ['#6a4a2a', '#5ab0ff', '#d88aff', '#fff0a0'][r];
  const inner = ['#4a2c16', '#2a3048', '#2a1446', '#5a3a12'][r];
  const gems: [string, string] | null = r >= 2 ? [r === 3 ? '#ff4f8a' : '#7af0ff', r === 3 ? '#4fd8ff' : '#ff9ad8'] : null;
  const g = chestGeos({ wood, band, inner, gems });
  const body = new THREE.Mesh(g.body, MAT.vc);
  body.position.y = 0.035;
  root.add(body);
  // dobradiça na borda de trás em cima; a tampa gira em x (abrir = rotation.x negativo)
  const lid = new THREE.Group();
  lid.position.set(0, 0.035 + CHEST.H, -CHEST.D / 2);
  lid.add(new THREE.Mesh(g.lid, MAT.vc));
  root.add(lid);
  let glow: THREE.Object3D | null = null;
  if (r >= 1) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 8), new THREE.MeshBasicMaterial({ color: RARITY_COL[r], transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.y = 0.35;
    root.add(m);
    glow = m;
  }
  return { root, lid, glow };
}

/* ------------------------------ caverna ------------------------------ */
/** monte de pedra oco com entrada (a porta aponta para +x local) */
export function caveGeo(R: number, H: number, rock: string, gap: number, ground: (x: number, z: number) => number): THREE.BufferGeometry {
  // rochedo oco: casca de fora e de dentro costuradas na boca em arco; chão em y = 0. Material: natureMat({ rock }) (grão, musgo, pé na terra)
  const seg = 64;
  const rings = 14;
  const thick = 1.05;
  const pos: number[] = [];
  const col: number[] = [];
  const wnd: number[] = [];
  const idx: number[] = [];
  const cr = new THREE.Color(rock).multiplyScalar(0.95);
  /** onde a casca começa nesta direção: 0 no chão; na boca, um arco irregular */
  const foot = (a: number) => {
    const d = Math.atan2(Math.sin(a), Math.cos(a)) / (gap * 0.5);
    return Math.abs(d) < 1 ? 0.5 * Math.pow(1 - d * d, 0.42) * (0.93 + vnoise3(a * 5 + 9, 1, 4) * 0.14) : 0;
  };
  const vtx = (a: number, t: number, outer: boolean) => {
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const cu = Math.pow(Math.cos(t * Math.PI * 0.5), 0.8);
    const su = Math.sin(t * Math.PI * 0.5);
    const n = vnoise3(ca * 1.7 + 3, su * 1.7, sa * 1.7) - 0.5;
    const n2 = vnoise3(ca * 5, su * 5 + 7, sa * 5) - 0.5;
    const k = outer ? 1 + n * 0.3 + n2 * 0.09 : 1 + n2 * 0.09;
    const rr = (R + (outer ? thick + 0.7 * (1 - t) * (1 - t) : 0)) * cu * k;
    const y = (H + (outer ? thick * 0.9 : 0)) * su * (outer ? 1 + n * 0.34 + n2 * 0.1 : 1) - 0.35;
    // o pé acompanha o terreno: a casca desce até o chão de verdade de cada lado
    const gh = Math.max(-3.9, Math.min(3.9, ground(ca * rr, sa * rr)));
    pos.push(ca * rr, y + gh * Math.pow(1 - t, 1.5), sa * rr);
    const v = outer ? 0.72 + 0.28 * Math.min(1, Math.max(0, y)) : 0.34 + 0.2 * (1 - t);
    col.push(cr.r * v, cr.g * v, cr.b * v);
    wnd.push(outer ? 0.85 : 0.1, (gh + 4) / 8, 1, 0.5);
  };
  for (const outer of [false, true])
    for (let i = 0; i <= rings; i++)
      for (let s = 0; s <= seg; s++) {
        const a = (s / seg) * Math.PI * 2;
        const t0 = foot(a);
        vtx(a, t0 + (1 - t0) * (i / rings), outer);
      }
  const N = (rings + 1) * (seg + 1);
  for (let i = 0; i < rings; i++)
    for (let s = 0; s < seg; s++) {
      const a = i * (seg + 1) + s;
      const b = a + seg + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1, N + a, N + a + 1, N + b, N + a + 1, N + b + 1, N + b);
    }
  // beiço da boca: liga dentro e fora
  for (let s = 0; s < seg; s++) idx.push(s, s + 1, N + s, s + 1, N + s + 1, N + s);
  // estalactites
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4;
    const r = Math.sqrt((i + 0.5) / 12) * R * 0.62;
    const top = H * Math.sqrt(1 - (r / R) * (r / R)) - 0.2;
    const L = 0.5 + vnoise3(i * 3.1, 2, 5) * 0.9;
    const b0 = pos.length / 3;
    for (let j = 0; j <= 3; j++)
      for (let q = 0; q < 7; q++) {
        const w = 0.24 * Math.pow(1 - j / 3, 1.5) + 0.012;
        pos.push(Math.cos(a) * r + Math.cos((q / 7) * 6.283) * w, top - (j / 3) * L, Math.sin(a) * r + Math.sin((q / 7) * 6.283) * w);
        col.push(cr.r * 0.45, cr.g * 0.45, cr.b * 0.45);
        wnd.push(0, 0, 1, 0.5);
      }
    for (let j = 0; j < 3; j++) for (let q = 0; q < 7; q++) idx.push(b0 + j * 7 + q, b0 + j * 7 + ((q + 1) % 7), b0 + (j + 1) * 7 + q, b0 + j * 7 + ((q + 1) % 7), b0 + (j + 1) * 7 + ((q + 1) % 7), b0 + (j + 1) * 7 + q);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setAttribute('aWind', new THREE.Float32BufferAttribute(wnd, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** cristais que brilham dentro da caverna */
export function caveCrystalsGeo(R: number, col: string): THREE.BufferGeometry {
  const L: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 12; i++) {
    const a = 0.6 + (i / 12) * (Math.PI * 2 - 1.2);
    const r = R - 0.45;
    L.push(cone(0.12, 0.6 + Math.random() * 0.5, col, Math.cos(a) * r, -0.3 + Math.random() * 0.4, Math.sin(a) * r, Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5, 5));
  }
  return merge(L);
}

/* ------------------------------ silhueta de ilha distante ------------------------------ */
export function isleFarGeo(r: number, top: number, biome: Biome, grass: string, sand: string, rock: string, h: (lx: number, lz: number) => number, trees = true): THREE.BufferGeometry {
  // silhueta de longe feita com a MESMA conta de altura do chão de perto: praia de areia, planalto, morro
  const S = 20;
  const rings = [0.18, 0.36, 0.52, 0.66, 0.78, 0.88, 0.97, 1.06, 1.22];
  const pos: number[] = [0, h(0, 0), 0];
  const col: number[] = [];
  const cs = new THREE.Color(sand);
  const cg = new THREE.Color(grass);
  const cr = new THREE.Color(rock);
  const c = new THREE.Color();
  const tint = (y: number) => {
    if (y < 0.45) c.copy(cs).multiplyScalar(y < -0.2 ? 0.72 : 1);
    else if (y < 0.8) c.copy(cs).lerp(cg, (y - 0.45) / 0.35);
    else c.copy(cg).lerp(cr, biome === 'rocky' || biome === 'snowy' || biome === 'volcanic' ? Math.min(1, Math.max(0, (y - top * 0.55) / (top * 0.3))) : Math.min(0.75, Math.max(0, (y - top * 0.72) / (top * 0.2))));
    col.push(c.r, c.g, c.b);
  };
  tint(pos[1]);
  for (const f of rings)
    for (let s = 0; s < S; s++) {
      const a = (s / S) * Math.PI * 2;
      const y = Math.max(-3, h(Math.cos(a) * r * f, Math.sin(a) * r * f));
      pos.push(Math.cos(a) * r * f, y, Math.sin(a) * r * f);
      tint(y);
    }
  const idx: number[] = [];
  for (let s = 0; s < S; s++) idx.push(0, 1 + ((s + 1) % S), 1 + s);
  for (let i = 1; i < rings.length; i++) {
    const a0 = 1 + (i - 1) * S;
    const b0 = 1 + i * S;
    for (let s = 0; s < S; s++) {
      const s1 = (s + 1) % S;
      idx.push(a0 + s, a0 + s1, b0 + s, a0 + s1, b0 + s1, b0 + s);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const L: THREE.BufferGeometry[] = [clean(g)];
  // mata: copas e coqueiros espalhados (espiral), só onde é terra firme
  const leaf = biome === 'snowy' ? '#eef6ff' : biome === 'volcanic' ? '#5a4a3a' : biome === 'jungle' ? '#1f8a3e' : '#3aa84e';
  const leaf2 = biome === 'snowy' ? '#cfe2f4' : biome === 'volcanic' ? '#4a3c30' : biome === 'jungle' ? '#17742f' : '#2f9646';
  const palmy = biome !== 'snowy' && biome !== 'jungle' && biome !== 'volcanic';
  const n = trees ? Math.round(Math.min(26, 8 + r * 0.5)) : 0;
  for (let i = 0; i < n; i++) {
    const a = i * 2.399;
    const d = r * 0.9 * Math.sqrt((i + 0.5) / n);
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    const y = h(x, z);
    if (y < 0.4) continue;
    const tall = 4.2 + ((i * 7) % 5) * 0.5;
    L.push(cyl(0.2, 0.3, tall, '#8a6038', x, y + tall / 2, z, 0, 0, 0, 4));
    const cr = 1.7 + (i % 3) * 0.3;
    if (palmy) {
      // coqueiro de longe: guarda-chuva de folhas (cone baixo) + miolo redondo — copa cheia de qualquer ângulo
      L.push(cone(cr * 1.35, cr * 0.75, i % 2 ? leaf : leaf2, x, y + tall + 0.2, z, 0, i, 0, 7));
      L.push(sph(cr * 0.5, leaf2, x, y + tall + 0.1, z, 1, 0.8, 1, 5));
    } else {
      // árvore de longe: duas bolas de copa
      L.push(sph(cr, leaf, x, y + tall + 0.3, z, 1.15, 0.85, 1.15, 6));
      L.push(sph(cr * 0.7, leaf2, x + cr * 0.5, y + tall + 0.9, z + cr * 0.3, 1, 0.8, 1, 5));
    }
  }
  if (biome === 'volcanic') L.push(clean(paint(new THREE.ConeGeometry(Math.max(4.4, r * 0.2), Math.max(4.4, r * 0.2) * 1.7, 10), '#3a3036', 0.15).translate(0, h(0, 0) + Math.max(4.4, r * 0.2) * 0.85 - 1.2, 0)));
  return merge(L);
}
/** naufrágio: casco quebrado deitado no fundo, costelas à mostra, mastro caído, limo */
export function wreckGeo(): THREE.BufferGeometry {
  const L: THREE.BufferGeometry[] = [];
  const wood = '#6a4a34';
  const dark = '#4a3426';
  const moss = '#3a7a5a';
  L.push(box(0.5, 0.45, 11, dark, 0, 0.2, 0));
  // costelas (pares) e tábuas só de um lado (o outro apodreceu)
  for (let i = -5; i <= 5; i++) {
    const k = 1 - Math.pow(Math.abs(i) / 5.6, 2);
    const w = 0.5 + 1.9 * k;
    const z = i * 0.95;
    for (const sd of [-1, 1]) {
      if (sd > 0 && (i === -2 || i === 3)) continue;
      L.push(box(0.16, 0.16, w * 0.9, i % 2 ? wood : moss, sd * w * 0.42, 0.45, z, 0, Math.PI / 2, sd * 0.5));
      L.push(box(0.16, 1.7 * (0.55 + k * 0.45), 0.16, wood, sd * w * 0.86, 1.05 * (0.55 + k * 0.45) + 0.35, z, 0, 0, -sd * 0.22));
    }
  }
  for (let j = 0; j < 4; j++) {
    for (let seg = -2; seg <= 1; seg++) {
      if ((j + seg) % 3 === 0 && j > 1) continue;
      const z = seg * 2.4 + 1.2;
      const k = 1 - Math.pow(Math.abs(z) / 5.6, 2);
      L.push(box(0.08, 0.34, 2.3, j % 2 ? wood : dark, -(0.5 + 1.9 * k) * (0.88 + j * 0.04), 0.5 + j * 0.4, z, 0, 0, 0.22));
    }
  }
  // convés que sobrou + mastro caído + vela rasgada
  L.push(box(2.6, 0.1, 3.2, wood, 0, 0.72, -2.2));
  L.push(box(2.2, 0.1, 1.6, dark, -0.2, 0.74, 3.4, 0, 0.1, 0.05));
  L.push(cyl(0.16, 0.2, 7.5, dark, 1.4, 1.5, 1.2, 0.5, 0, 1.15, 6));
  L.push(box(0.05, 1.6, 2.4, '#c8c0a8', 2.7, 1.5, 1.9, 0.5, 0.2, 1.15));
  L.push(cyl(0.2, 0.22, 1.1, dark, 0, 1.2, 0.6, 0, 0, 0, 6));
  // barris e limo
  L.push(cyl(0.34, 0.34, 0.7, '#8a5a32', 0.9, 0.35, -3.6, 0, 0, Math.PI / 2, 8));
  L.push(cyl(0.34, 0.34, 0.7, '#7a4a2a', -1.6, 0.36, 4.6, 0.3, 0, 0, 8));
  for (let i = 0; i < 7; i++) L.push(sph(0.3 + (i % 3) * 0.1, i % 2 ? moss : '#4a9a6a', Math.sin(i * 2.1) * 1.4, 0.55 + (i % 2) * 0.5, -4.6 + i * 1.5, 1.4, 0.45, 1.4, 5));
  return merge(L);
}
/** vulcão: cone com cratera e lava */
export function volcanoGeo(r: number, h: number, rock: string): THREE.BufferGeometry {
  // cone de lava velha: sulcos que descem, boca quebrada e fios de lava viva nos sulcos mais fundos. Material: natureMat({ rock })
  const seg = 56;
  const rings = 18;
  const pos: number[] = [];
  const col: number[] = [];
  const wnd: number[] = [];
  const idx: number[] = [];
  const cr = new THREE.Color(rock).multiplyScalar(0.8);
  const hot = new THREE.Color('#ff5a14');
  const c = new THREE.Color();
  for (let i = 0; i <= rings; i++)
    for (let s = 0; s <= seg; s++) {
      const t = i / rings;
      const a = (s / seg) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      // sulcos: quase retos morro abaixo, tortos por ruído
      const gu = vnoise3(ca * 3.2 + 5, t * 1.1, sa * 3.2);
      const n = vnoise3(ca * 2 + 1, t * 3.5, sa * 2) - 0.5;
      const rr = r * (0.2 + 0.86 * Math.pow(1 - t, 1.35)) * (1 + (gu - 0.5) * 0.34 + n * 0.16);
      const y = h * t * (1 + (t > 0.8 ? (vnoise3(ca * 2.4, 8, sa * 2.4) - 0.5) * 0.34 * (t - 0.8) * 5 : 0));
      pos.push(ca * rr, y, sa * rr);
      const lava = Math.max(0, 0.3 - gu) * 9 * Math.min(1, t * 2.4);
      c.copy(cr).multiplyScalar(0.7 + gu * 0.5).lerp(hot, Math.min(1, lava));
      col.push(c.r, c.g, c.b);
      wnd.push(0, 0, 0, lava > 0.5 ? 1 : 0.5);
    }
  for (let i = 0; i < rings; i++)
    for (let s = 0; s < seg; s++) {
      const a = i * (seg + 1) + s;
      const b = a + seg + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  // lago de lava na boca
  const b0 = pos.length / 3;
  pos.push(0, h * 0.92, 0);
  col.push(1, 0.42, 0.1);
  wnd.push(0, 0, 0, 1);
  for (let s = 0; s <= 16; s++) {
    const a = (s / 16) * Math.PI * 2;
    pos.push(Math.cos(a) * r * 0.26, h * 0.92, Math.sin(a) * r * 0.26);
    col.push(1, 0.3, 0.05);
    wnd.push(0, 0, 0, 1);
    if (s) idx.push(b0, b0 + s + 1, b0 + s);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setAttribute('aWind', new THREE.Float32BufferAttribute(wnd, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* ------------------------------ barcos ------------------------------ */
/** casco: meia casca com pontas finas (frente +z) */
function hullGeo(len: number, w: number, d: number, out: string, inn: string, rim: string): THREE.BufferGeometry {
  const rings = 14;
  const seg = 10;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const prof = (t: number) => Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, t))), 0.55);
  for (const inner of [false, true]) {
    const base = pos.length / 3;
    for (let i = 0; i <= rings; i++) {
      const t = i / rings;
      const z = (t - 0.5) * len;
      const k = prof(t) * (inner ? 0.88 : 1);
      const lift = Math.pow(Math.abs(t - 0.5) * 2, 3) * d * 0.6;
      for (let s = 0; s <= seg; s++) {
        const a = Math.PI + (s / seg) * Math.PI;
        const x = Math.cos(a) * (w / 2) * k;
        const y = Math.sin(a) * d * Math.max(0.15, k) * (inner ? 0.85 : 1) + lift + (inner ? 0.04 : 0);
        pos.push(x, y, z);
        col.push(...jitCol(inner ? inn : s === 0 || s === seg ? rim : out, 0.1));
      }
    }
    for (let i = 0; i < rings; i++)
      for (let s = 0; s < seg; s++) {
        const a = base + i * (seg + 1) + s;
        const b = a + seg + 1;
        if (!inner) idx.push(a, a + 1, b, a + 1, b + 1, b);
        else idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return clean(g);
}
export interface BoatModel {
  root: THREE.Group;
  sail: THREE.Object3D | null;
  prop: THREE.Object3D | null;
  paddle: THREE.Object3D | null;
  rotor?: THREE.Object3D | null;
}
export function boatModel(k: number, parts = 0): BoatModel {
  if (k === 3) return customBoatModel(parts);
  initMats();
  const root = new THREE.Group();
  let sail: THREE.Object3D | null = null;
  let prop: THREE.Object3D | null = null;
  let paddle: THREE.Object3D | null = null;
  if (k === 0) {
    root.add(new THREE.Mesh(merge([hullGeo(3.6, 1.0, 0.45, '#b8783a', '#d8a868', '#8a5a2a'), box(0.8, 0.06, 0.25, '#8a5a2a', 0, 0.02, 0.6), box(0.8, 0.06, 0.25, '#8a5a2a', 0, 0.02, -0.7)]), MAT.vc));
    const p = new THREE.Group();
    p.add(new THREE.Mesh(merge([cyl(0.03, 0.03, 1.6, '#c8935a', 0, 0, 0), box(0.18, 0.4, 0.03, '#a8703a', 0, -0.85, 0)]), MAT.vc));
    p.position.set(0.55, 0.45, 0);
    root.add(p);
    paddle = p;
  } else if (k === 1) {
    root.add(
      new THREE.Mesh(
        merge([
          hullGeo(5.2, 1.7, 0.7, '#f4f0e8', '#b8885a', '#3a6ad8'),
          box(1.2, 0.06, 1.8, '#c8935a', 0, 0.02, -0.4),
          cyl(0.06, 0.07, 4.2, '#a8d860', 0, 2.1, 0.5),
          cyl(0.04, 0.04, 2.2, '#a8d860', 0, 0.9, -0.5, Math.PI / 2, 0, 0),
          box(0.05, 0.6, 0.4, '#3a6ad8', 0, -0.35, -2.4),
        ]),
        MAT.vc,
      ),
    );
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.1, 0, 0, 4.0, 0, 0, 0.1, -2.1, 0, 0.1, 0, 0, 0.1, -2.1, 0, 4.0, 0], 3));
    sg.computeVertexNormals();
    const s = new THREE.Mesh(clean(paint(sg, '#fff6e0', 0)), MAT.cloth);
    s.position.set(0, 0.95, 0.45);
    root.add(s);
    sail = s;
  } else {
    root.add(
      new THREE.Mesh(
        merge([
          hullGeo(5.6, 2.1, 0.75, '#ff5c6a', '#f0f0f4', '#ffffff'),
          box(1.6, 0.5, 1.2, '#f4f4f8', 0, 0.25, 0.6),
          box(1.5, 0.5, 0.05, '#9ae0ff', 0, 0.7, 1.15, -0.4, 0, 0),
          box(1.3, 0.06, 1.4, '#c8c8d0', 0, 0.02, -1.1),
          box(0.45, 0.7, 0.5, '#3a3a4a', 0, 0.25, -2.9),
          box(0.3, 0.3, 0.3, '#ffd34a', 0, 0.7, -2.9),
        ]),
        MAT.vc,
      ),
    );
    const p = new THREE.Group();
    p.add(new THREE.Mesh(merge([box(0.5, 0.08, 0.06, '#c8d0e0', 0, 0, 0), box(0.06, 0.5, 0.06, '#c8d0e0', 0, 0, 0)]), MAT.vc));
    p.position.set(0, -0.35, -3.2);
    root.add(p);
    prop = p;
  }
  return { root, sail, prop, paddle };
}

/** barco de montar: casco + o que já foi montado (flutuadores 1, vela 2, leme 4, motor 8, hélice 16). Frente = +z */
export function customBoatModel(parts: number): BoatModel {
  initMats();
  const root = new THREE.Group();
  const L: THREE.BufferGeometry[] = [hullGeo(4.4, 1.35, 0.55, '#c8935a', '#e0b078', '#8a5a2a'), box(0.95, 0.06, 0.28, '#8a5a2a', 0, 0.03, -0.55), box(0.8, 0.06, 0.26, '#8a5a2a', 0, 0.03, 0.75)];
  let sail: THREE.Object3D | null = null;
  let prop: THREE.Object3D | null = null;
  let paddle: THREE.Object3D | null = null;
  let rotor: THREE.Object3D | null = null;
  if (parts & 1) {
    // flutuadores: dois galões compridos presos por travessas
    for (const s of [-1, 1]) {
      L.push(cyl(0.2, 0.2, 2.8, s > 0 ? '#5ec8ff' : '#ff8ab8', s * 1.25, -0.12, 0, Math.PI / 2, 0, 0, 8));
      L.push(sph(0.2, '#ffd34a', s * 1.25, -0.12, 1.4, 1, 1, 1.3, 7), sph(0.2, '#ffd34a', s * 1.25, -0.12, -1.4, 1, 1, 1.3, 7));
    }
    for (const z of [-0.8, 0.8]) L.push(box(2.6, 0.07, 0.1, '#a8703a', 0, 0.1, z));
  }
  if (parts & 4) {
    // leme: pá na popa + cana
    L.push(box(0.06, 0.75, 0.45, '#3a6ad8', 0, -0.25, -2.25), box(0.05, 0.05, 0.9, '#8a5a2a', 0, 0.3, -1.85));
  }
  if (parts & 8) {
    // motor de popa
    L.push(box(0.42, 0.5, 0.42, '#4a4a5a', 0, 0.32, -2.05), box(0.3, 0.12, 0.3, '#ff5c6a', 0, 0.63, -2.05), box(0.1, 0.7, 0.1, '#6a6a7a', 0.3, -0.1, -2.15));
    const p = new THREE.Group();
    p.add(new THREE.Mesh(merge([box(0.42, 0.07, 0.05, '#c8d0e0', 0, 0, 0), box(0.05, 0.42, 0.05, '#c8d0e0', 0, 0, 0)]), MAT.vc));
    p.position.set(0.3, -0.45, -2.25);
    root.add(p);
    prop = p;
  }
  if (parts & 2) {
    L.push(cyl(0.05, 0.065, 3.6, '#a8783a', 0, 1.8, 0.55), cyl(0.035, 0.035, 1.9, '#a8783a', 0, 0.85, -0.35, Math.PI / 2, 0, 0));
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.1, 0, 0, 3.3, 0, 0, 0.1, -1.8, 0, 0.1, 0, 0, 0.1, -1.8, 0, 3.3, 0], 3));
    sg.computeVertexNormals();
    const s = new THREE.Mesh(clean(paint(sg, '#ffe9a8', 0)), MAT.cloth);
    s.position.set(0, 0.85, 0.5);
    root.add(s);
    sail = s;
  }
  if (parts & 16) {
    // hélice de girocóptero: torre atrás do banco + duas pás grandes em cima
    const h = parts & 2 ? 4.0 : 2.5;
    L.push(cyl(0.06, 0.08, h, '#6a6a7a', 0, h / 2, -1.1), box(0.05, 0.05, 1.0, '#6a6a7a', 0, h * 0.45, -0.7, 0.9, 0, 0));
    const r = new THREE.Group();
    r.add(new THREE.Mesh(merge([box(4.6, 0.04, 0.3, '#ffd34a', 0, 0, 0), box(0.3, 0.04, 4.6, '#ff8a3a', 0, 0, 0), cyl(0.12, 0.12, 0.16, '#4a4a5a', 0, 0, 0)]), MAT.vc));
    r.position.set(0, h + 0.06, -1.1);
    root.add(r);
    rotor = r;
  }
  if (!(parts & 8) && !(parts & 2)) {
    // só casco: remo (como a canoa)
    const p = new THREE.Group();
    p.add(new THREE.Mesh(merge([cyl(0.03, 0.03, 1.6, '#c8935a', 0, 0, 0), box(0.18, 0.4, 0.03, '#a8703a', 0, -0.85, 0)]), MAT.vc));
    p.position.set(0.6, 0.5, -0.4);
    root.add(p);
    paddle = p;
  }
  root.add(new THREE.Mesh(merge(L), MAT.vc));
  return { root, sail, prop, paddle, rotor };
}

/* ------------------------------ donos das ilhas ------------------------------ */
export interface NpcModel {
  root: THREE.Group;
  body: THREE.Object3D;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  legs: THREE.Object3D[];
  head: THREE.Object3D | null;
  mats: THREE.Material[];
}
const grp = (g: THREE.BufferGeometry, x = 0, y = 0, z = 0, mat: THREE.Material = MAT.vc) => {
  const o = new THREE.Group();
  o.add(new THREE.Mesh(g, mat));
  o.position.set(x, y, z);
  return o;
};
export function npcModel(f: Faction, chief: boolean): NpcModel {
  initMats();
  const root = new THREE.Group();
  const mats: THREE.Material[] = [];
  let body: THREE.Object3D;
  let armL: THREE.Object3D;
  let armR: THREE.Object3D;
  const legs: THREE.Object3D[] = [];
  let head: THREE.Object3D | null = null;
  const eyes = (x: number, y: number, z: number, s = 0.08) => [sph(s, '#ffffff', x, y, z), sph(s, '#ffffff', -x, y, z), sph(s * 0.5, '#1a1440', x, y, z + s * 0.6), sph(s * 0.5, '#1a1440', -x, y, z + s * 0.6)];
  switch (f) {
    case 'crab': {
      const c = chief ? '#ff4a3a' : '#ff6a3a';
      body = grp(merge([sph(0.42, c, 0, 0.42, 0, 1.25, 0.6, 1, 10), sph(0.3, '#ffb08a', 0, 0.33, 0.06, 1.1, 0.4, 0.9, 8), cyl(0.025, 0.025, 0.28, c, 0.12, 0.68, 0.22), cyl(0.025, 0.025, 0.28, c, -0.12, 0.68, 0.22), ...eyes(0.12, 0.84, 0.24, 0.07), sph(0.04, '#ff8ab8', 0.25, 0.48, 0.32), sph(0.04, '#ff8ab8', -0.25, 0.48, 0.32)]));
      if (chief) (body.children[0] as THREE.Mesh).geometry = merge([(body.children[0] as THREE.Mesh).geometry, cyl(0.2, 0.22, 0.16, '#ffd34a', 0, 0.84, -0.05, 0, 0, 0, 8), cone(0.05, 0.14, '#ffd34a', 0.15, 0.98, -0.05), cone(0.05, 0.14, '#ffd34a', -0.15, 0.98, -0.05), cone(0.05, 0.16, '#ffd34a', 0, 0.99, 0.12), sph(0.04, '#4fd8ff', 0, 0.86, 0.15)]);
      const claw = (s: number) => grp(merge([cyl(0.05, 0.06, 0.4, c, 0, 0, 0.18, Math.PI / 2, 0, 0), sph(0.17, c, 0, 0.02, 0.42, 1, 0.8, 1.2), cone(0.08, 0.22, c, s * 0.04, 0.1, 0.58, -Math.PI / 2.4, 0, 0, 5)]), s * 0.45, 0.42, 0.2);
      armL = claw(1);
      armR = claw(-1);
      for (let i = 0; i < 6; i++) {
        const s = i < 3 ? 1 : -1;
        const z = ((i % 3) - 1) * 0.2;
        const l = grp(box(0.38, 0.05, 0.05, c, s * 0.18, 0, 0, 0, 0, -s * 0.6), s * 0.38, 0.35, z);
        legs.push(l);
      }
      root.scale.setScalar(chief ? 1.5 : 1.05);
      break;
    }
    case 'monkey': {
      body = grp(merge([sph(0.36, '#8a5a32', 0, 0.75, 0, 1, 1.15, 0.9, 9), sph(0.24, '#e8c8a0', 0, 0.72, 0.18, 1, 1.1, 0.6, 8)]));
      head = grp(merge([sph(0.3, '#8a5a32', 0, 0, 0, 1, 0.95, 0.95, 9), sph(0.2, '#e8c8a0', 0, -0.05, 0.18, 1.2, 0.85, 0.7, 8), sph(0.11, '#e8c8a0', 0.3, 0.04, 0), sph(0.11, '#e8c8a0', -0.3, 0.04, 0), ...eyes(0.09, 0.07, 0.24, 0.06), box(0.16, 0.03, 0.03, '#3a2210', 0.09, 0.17, 0.26, 0, 0, -0.3), box(0.16, 0.03, 0.03, '#3a2210', -0.09, 0.17, 0.26, 0, 0, 0.3), box(0.12, 0.03, 0.03, '#5a2a1a', 0, -0.13, 0.32)]), 0, 1.25, 0);
      root.add(head);
      armL = grp(merge([cyl(0.07, 0.06, 0.55, '#8a5a32', 0, -0.26, 0), sph(0.08, '#e8c8a0', 0, -0.55, 0)]), 0.36, 0.95, 0);
      armR = grp(merge([cyl(0.07, 0.06, 0.55, '#8a5a32', 0, -0.26, 0), sph(0.08, '#e8c8a0', 0, -0.55, 0), cyl(0.05, 0.07, 0.8, '#a8703a', 0, -0.55, 0.3, Math.PI / 2.2, 0, 0)]), -0.36, 0.95, 0);
      for (const s of [1, -1]) legs.push(grp(merge([cyl(0.08, 0.07, 0.45, '#7a4a2a', 0, -0.2, 0), box(0.14, 0.06, 0.2, '#e8c8a0', 0, -0.43, 0.04)]), s * 0.16, 0.45, 0));
      // rabo
      const tail = new THREE.Mesh(clean(paint(new THREE.TorusGeometry(0.28, 0.04, 5, 10, Math.PI * 1.4), '#8a5a32', 0.1)).translate(0, 0.28, 0).rotateY(Math.PI / 2), MAT.vc);
      tail.position.set(0, 0.55, -0.32);
      root.add(tail);
      root.scale.setScalar(chief ? 1.3 : 1.05);
      break;
    }
    case 'penguin': {
      body = grp(merge([sph(0.4, '#1a2030', 0, 0.62, 0, 1, 1.45, 0.95, 10), sph(0.32, '#ffffff', 0, 0.58, 0.12, 0.95, 1.3, 0.8, 9), ...eyes(0.11, 1.05, 0.28, 0.065), cone(0.09, 0.22, '#ffa83a', 0, 0.94, 0.38, Math.PI / 2, 0, 0, 6), sph(0.05, '#ff8ab8', 0.2, 0.9, 0.3), sph(0.05, '#ff8ab8', -0.2, 0.9, 0.3), ...(chief ? [cyl(0.2, 0.26, 0.2, '#ff4a5a', 0, 1.25, 0, 0, 0, 0, 10), sph(0.08, '#ffffff', 0, 1.4, 0)] : [])]));
      armL = grp(box(0.06, 0.45, 0.2, '#1a2030', 0, -0.2, 0), 0.38, 0.8, 0);
      armR = grp(box(0.06, 0.45, 0.2, '#1a2030', 0, -0.2, 0), -0.38, 0.8, 0);
      for (const s of [1, -1]) legs.push(grp(box(0.16, 0.05, 0.24, '#ffa83a', 0, 0, 0.06), s * 0.15, 0.04, 0));
      root.scale.setScalar(chief ? 1.25 : 0.95);
      break;
    }
    case 'lizard': {
      body = grp(merge([sph(0.32, '#3aa84a', 0, 0.45, 0, 0.9, 0.7, 1.6, 9), sph(0.22, '#ffd04a', 0, 0.36, 0.05, 0.8, 0.5, 1.4, 8), ...[0, 1, 2, 3].map((i) => cone(0.08, 0.26, i % 2 ? '#ffaa2a' : '#ff5a2a', 0, 0.72 - i * 0.02, 0.3 - i * 0.22, -0.2, 0, 0, 5)), cyl(0.12, 0.03, 1.0, '#3aa84a', 0, 0.4, -0.85, -Math.PI / 2.2, 0, 0, 6), cone(0.08, 0.22, '#ff5a2a', 0, 0.52, -1.32, -Math.PI / 2.2, 0, 0, 5)]));
      head = grp(merge([sph(0.22, '#3aa84a', 0, 0, 0.12, 0.95, 0.75, 1.3, 9), ...eyes(0.11, 0.1, 0.22, 0.065), box(0.2, 0.025, 0.025, '#1a3a1a', 0, -0.06, 0.38)]), 0, 0.55, 0.45);
      root.add(head);
      armL = grp(cyl(0.05, 0.05, 0.32, '#2a9a3a', 0, -0.14, 0), 0.27, 0.42, 0.28);
      armR = grp(cyl(0.05, 0.05, 0.32, '#2a9a3a', 0, -0.14, 0), -0.27, 0.42, 0.28);
      for (const s of [1, -1]) legs.push(grp(cyl(0.06, 0.05, 0.34, '#2a9a3a', 0, -0.15, 0), s * 0.28, 0.36, -0.3));
      root.scale.setScalar(chief ? 1.4 : 1.15);
      break;
    }
    default: {
      // pirata fantasma (luzinha verde, chapéu e lenço)
      const m = (MAT.ghost as THREE.MeshLambertMaterial).clone();
      m.emissive = new THREE.Color('#3a9a7a');
      mats.push(m);
      const g = new THREE.LatheGeometry(
        Array.from({ length: 10 }, (_, i) => {
          const t = i / 9;
          const r = t < 0.85 ? Math.sin(Math.min(1, t / 0.6) * Math.PI * 0.5) * 0.42 : 0.42 - (t - 0.85) * 0.4;
          return new THREE.Vector2(Math.max(0.001, r), 1.0 - t * 1.0);
        }).reverse(),
        12,
      );
      body = grp(clean(paint(g, '#d8fff0', 0)), 0, 0.25, 0, m);
      head = grp(merge([sph(0.08, '#1a2a3a', 0.13, 0.66, 0.34, 1, 1.3, 0.5), sph(0.08, '#1a2a3a', -0.13, 0.66, 0.34, 1, 1.3, 0.5), cyl(0.44, 0.44, 0.07, '#2a2a4a', 0, 0.96, 0, 0, 0, 0, 3), cyl(0.26, 0.32, 0.24, '#2a2a4a', 0, 1.08, 0, 0, 0, 0, 10), box(0.5, 0.08, 0.08, '#ff4a5a', 0, 0.82, 0.3), box(0.06, 0.06, 0.06, '#ffd34a', 0.3, 0.7, 0.28)]), 0, 0.25, 0);
      root.add(head);
      armL = grp(sph(0.1, '#d8fff0', 0, 0, 0), 0.42, 0.75, 0.05, m);
      armR = grp(merge([cyl(0.025, 0.025, 0.9, '#c8d0e0', 0, 0, 0.3, Math.PI / 2.4, 0, 0), box(0.12, 0.04, 0.12, '#ffd34a', 0, -0.1, -0.05)]), -0.42, 0.75, 0.05);
      root.scale.setScalar(chief ? 1.35 : 1.1);
    }
  }
  root.add(body, armL, armR, ...legs);
  return { root, body, armL, armR, legs, head, mats };
}
/** estrelinhas girando (tonto/derrotado) */
export function dizzyStars(): THREE.Group {
  const g = new THREE.Group();
  const geo = merge([cone(0.09, 0.05, '#ffd34a', 0, 0, 0, Math.PI / 2, 0, 0, 5), cone(0.09, 0.05, '#ffd34a', 0, 0, 0, -Math.PI / 2, 0, 0, 5)]);
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(geo, MAT.glow);
    const a = (i / 4) * Math.PI * 2;
    m.position.set(Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4);
    g.add(m);
  }
  return g;
}
/** placa "!" (alerta) ou "?" sobre a cabeça */
export function alertMark(): THREE.Mesh {
  return new THREE.Mesh(merge([box(0.1, 0.34, 0.1, '#ff3a3a', 0, 0.25, 0), box(0.1, 0.1, 0.1, '#ff3a3a', 0, 0, 0)]), MAT.glow);
}

/* ------------------------------ baú da morte (boiando) ------------------------------ */
let beamTex: THREE.CanvasTexture | null = null;
function beamTexture(): THREE.CanvasTexture {
  if (beamTex) return beamTex;
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 128;
  const x = c.getContext('2d')!;
  const g = x.createLinearGradient(0, 128, 0, 0);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 16, 128);
  beamTex = new THREE.CanvasTexture(c);
  return beamTex;
}
export function deathChestModel(): { root: THREE.Group; beam: THREE.Mesh } {
  initMats();
  const root = new THREE.Group();
  const c = chestModel(0);
  c.root.scale.setScalar(0.75);
  c.root.position.y = 0.22;
  root.add(c.root);
  // boia (salva-vidas) em volta
  const ring = new THREE.Mesh(merge([clean(paint(new THREE.TorusGeometry(0.58, 0.11, 6, 18), '#ff7a4a', 0.05)).rotateX(Math.PI / 2).translate(0, 0.12, 0), ...[0, 1, 2, 3].map((i) => box(0.1, 0.24, 0.26, '#ffffff', Math.cos(i * 1.57 + 0.78) * 0.58, 0.12, Math.sin(i * 1.57 + 0.78) * 0.58, 0, -i * 1.57 - 0.78, 0))]), MAT.vc);
  root.add(ring);
  // bandeirinha
  root.add(new THREE.Mesh(merge([cyl(0.02, 0.02, 1.1, '#ffffff', 0.3, 0.9, 0), box(0.04, 0.26, 0.4, '#ffd34a', 0.3, 1.3, 0.2)]), MAT.vc));
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 40, 8, 1, true).translate(0, 20, 0), new THREE.MeshBasicMaterial({ map: beamTexture(), color: '#ffc83a', transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  beam.renderOrder = 7;
  root.add(beam);
  return { root, beam };
}

/* ------------------------------ arpão ------------------------------ */
export function harpoonGeo(gold: boolean): THREE.BufferGeometry {
  return merge([cyl(0.025, 0.03, 1.3, gold ? '#c8902a' : '#a8d860', 0, 0, 0), cone(0.07, 0.26, gold ? '#fffbe8' : '#c8d0e0', 0, 0.76, 0, 0, 0, 0, 4), cone(0.05, 0.14, gold ? '#ffcf2e' : '#9aa8c8', 0.06, 0.6, 0, 0, 0, -2.6, 3), cone(0.05, 0.14, gold ? '#ffcf2e' : '#9aa8c8', -0.06, 0.6, 0, 0, 0, 2.6, 3), box(0.08, 0.08, 0.08, '#e8c27a', 0, -0.55, 0)]);
}
export function spear3Geo(): THREE.BufferGeometry {
  return merge([cyl(0.022, 0.027, 1.2, '#8a4a2a', 0, 0.2, 0), cone(0.07, 0.3, '#5a3a8a', 0, 0.95, 0, 0, 0, 0, 4), box(0.07, 0.07, 0.07, '#ff8ad8', 0, 0.76, 0, 0, 0.7, 0)]);
}

/* ------------------------------ esqueleto (SkinnedMesh) ------------------------------ */
interface TubeOpts {
  len: number;
  bones: number;
  rings: number;
  radial: number;
  /** raio em t (0 raiz → 1 ponta) */
  r: (t: number) => number;
  /** achatamento (x, y) da seção */
  sx?: number;
  sy?: number;
  /** cor por (t, ângulo) */
  col: (t: number, a: number) => string;
  /** eixo do tubo: 'z-' (cabeça→cauda) ou 'y' (para cima) */
  axis: 'z-' | 'y';
}
export function skinnedTube(o: TubeOpts, mat: THREE.Material): { mesh: THREE.SkinnedMesh; bones: THREE.Bone[] } {
  const pos: number[] = [];
  const col: number[] = [];
  const si: number[] = [];
  const sw: number[] = [];
  const idx: number[] = [];
  const B = o.bones;
  const seg = o.len / (B - 1);
  const at = (along: number, x: number, y: number) => (o.axis === 'y' ? [x, along, y] : [x, y, -along]);
  const skin = (along: number) => {
    const f = Math.min(B - 1.0001, Math.max(0, along / seg));
    const i0 = Math.floor(f);
    const w = f - i0;
    si.push(i0, i0 + 1, 0, 0);
    sw.push(1 - w, w, 0, 0);
  };
  for (let i = 0; i <= o.rings; i++) {
    const t = i / o.rings;
    const along = t * o.len;
    const r = Math.max(0.01, o.r(t));
    for (let s = 0; s <= o.radial; s++) {
      const a = (s / o.radial) * Math.PI * 2;
      pos.push(...at(along, Math.cos(a) * r * (o.sx ?? 1), Math.sin(a) * r * (o.sy ?? 1)));
      col.push(...jitCol(o.col(t, a), 0.05));
      skin(along);
    }
  }
  for (let i = 0; i < o.rings; i++)
    for (let s = 0; s < o.radial; s++) {
      const a = i * (o.radial + 1) + s;
      const b = a + o.radial + 1;
      if (o.axis === 'y') idx.push(a, a + 1, b, a + 1, b + 1, b);
      else idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  // tampas
  for (const end of [0, 1]) {
    const c = pos.length / 3;
    const along = end * o.len;
    pos.push(...at(along, 0, 0));
    col.push(...jitCol(o.col(end, 0), 0));
    skin(along);
    const ring = end * o.rings * (o.radial + 1);
    for (let s = 0; s < o.radial; s++) {
      if ((end === 0) === (o.axis === 'y')) idx.push(c, ring + s + 1, ring + s);
      else idx.push(c, ring + s, ring + s + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  const bones: THREE.Bone[] = [];
  for (let i = 0; i < B; i++) {
    const b = new THREE.Bone();
    if (i > 0) {
      const p = at(seg, 0, 0);
      b.position.set(p[0], p[1], p[2]);
      bones[i - 1].add(b);
    }
    bones.push(b);
  }
  const mesh = new THREE.SkinnedMesh(g, mat);
  mesh.add(bones[0]);
  mesh.bind(new THREE.Skeleton(bones));
  mesh.frustumCulled = false;
  return { mesh, bones };
}

/* ------------------------------ Megalodonte ------------------------------ */
export interface MegaModel {
  root: THREE.Group;
  bones: THREE.Bone[];
  jaw: THREE.Object3D;
  gills: THREE.Mesh[];
  eye: THREE.Mesh;
  mat: THREE.MeshLambertMaterial;
}
export function megaModel(): MegaModel {
  initMats();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const L = 11;
  const prof = (t: number) => {
    // t: 0 focinho → 1 cauda
    if (t < 0.12) return 0.3 + Math.sin((t / 0.12) * Math.PI * 0.5) * 1.05;
    if (t < 0.45) return 1.35 + Math.sin(((t - 0.12) / 0.33) * Math.PI * 0.5) * 0.25;
    return 1.6 * Math.pow(1 - (t - 0.45) / 0.55, 1.25) + 0.12;
  };
  const { mesh, bones } = skinnedTube(
    {
      len: L,
      bones: 9,
      rings: 30,
      radial: 14,
      r: prof,
      sx: 0.82,
      sy: 0.95,
      axis: 'z-',
      col: (t, a) => {
        const s = Math.sin(a);
        if (s < -0.25) return '#eef0f4';
        if (s < 0.05) return t > 0.1 && t < 0.3 && Math.cos(a * 7) > 0.5 ? '#5a6878' : '#7a8898';
        return t < 0.08 ? '#5a6878' : '#4a5a6c';
      },
    },
    mat,
  );
  const root = new THREE.Group();
  root.add(mesh);
  // cabeça: mandíbula (osso 1), dentes de cima, olhos
  const head = new THREE.Group();
  head.position.set(0, 0, -1.6);
  bones[0].add(head);
  const jaw = new THREE.Group();
  const jg: THREE.BufferGeometry[] = [sph(1.0, '#e8ecf2', 0, 0, 0.55, 0.95, 0.32, 1.1, 10)];
  for (let i = 0; i < 9; i++) {
    const a = (i / 8 - 0.5) * 2.2;
    jg.push(cone(0.09, 0.32, '#ffffff', Math.sin(a) * 0.82, 0.22, 0.55 + Math.cos(a) * 0.95, 0, 0, 0, 4));
  }
  jaw.add(new THREE.Mesh(merge(jg), mat));
  jaw.position.set(0, -0.5, 0);
  head.add(jaw);
  const tg: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 8 - 0.5) * 2.2;
    tg.push(cone(0.09, 0.34, '#ffffff', Math.sin(a) * 0.9, -0.62, 0.5 + Math.cos(a) * 1.0, Math.PI, 0, 0, 4));
  }
  head.add(new THREE.Mesh(merge(tg), mat));
  const eyeG = merge([sph(0.2, '#ffffff', 0.92, 0.3, 0.55, 0.6, 1, 1), sph(0.2, '#ffffff', -0.92, 0.3, 0.55, 0.6, 1, 1), sph(0.12, '#141820', 1.02, 0.3, 0.6, 0.6, 1, 1), sph(0.12, '#141820', -1.02, 0.3, 0.6, 0.6, 1, 1), box(0.5, 0.08, 0.1, '#2a3440', 0.85, 0.58, 0.55, 0, 0.2, -0.3), box(0.5, 0.08, 0.1, '#2a3440', -0.85, 0.58, 0.55, 0, -0.2, 0.3)]);
  const eye = new THREE.Mesh(eyeG, mat);
  head.add(eye);
  // guelras (ponto fraco: brilham quando expostas)
  const gills: THREE.Mesh[] = [];
  const gm = new THREE.MeshBasicMaterial({ color: '#ff5a8a', transparent: true, opacity: 0.0, depthWrite: false });
  for (const s of [1, -1]) {
    const g = new THREE.Mesh(merge([0, 1, 2].map((i) => box(0.06, 0.8, 0.12, '#ffffff', s * 1.24, 0, -0.2 - i * 0.28, 0, 0, s * 0.1))), gm);
    bones[2].add(g);
    gills.push(g);
  }
  // nadadeiras
  const dorsal = new THREE.Mesh(merge([clean(paint(new THREE.ConeGeometry(0.75, 2.4, 4), '#4a5a6c', 0.05)).scale(0.25, 1, 1).rotateX(-0.45).translate(0, 2.2, 0)]), mat);
  bones[3].add(dorsal);
  for (const s of [1, -1]) {
    const pec = new THREE.Mesh(merge([box(2.2, 0.1, 0.9, '#4a5a6c', s * 1.6, -0.6, 0.1, 0, s * 0.35, -s * 0.45)]), mat);
    bones[2].add(pec);
  }
  const tail = new THREE.Mesh(merge([box(0.16, 3.4, 1.1, '#4a5a6c', 0, 0.9, -0.35, 0.55, 0, 0), box(0.16, 2.0, 0.9, '#4a5a6c', 0, -0.7, -0.3, -0.7, 0, 0)]), mat);
  bones[8].add(tail);
  return { root, bones, jaw, gills, eye, mat };
}

/* ------------------------------ Polvo Gigante ------------------------------ */
export interface KrakenModel {
  root: THREE.Group;
  head: THREE.Group;
  eyes: THREE.Mesh;
  tentacles: { mesh: THREE.SkinnedMesh; bones: THREE.Bone[]; base: THREE.Group; glow: THREE.Mesh }[];
  mat: THREE.MeshLambertMaterial;
}
export function krakenModel(): KrakenModel {
  initMats();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const root = new THREE.Group();
  const head = new THREE.Group();
  const hg: THREE.BufferGeometry[] = [sph(2.4, '#8a4ad8', 0, 2.6, -0.4, 1, 1.25, 1.05, 16), sph(2.0, '#a86ae8', 0, 1.0, 0.2, 1.15, 0.7, 1.05, 14)];
  for (let i = 0; i < 9; i++) {
    const a = i * 0.9;
    hg.push(sph(0.28 + (i % 3) * 0.08, '#c89aff', Math.cos(a) * 1.9, 3.0 + Math.sin(i * 1.7) * 1.0, Math.sin(a) * 1.4 - 0.6, 1, 1, 0.4, 7));
  }
  head.add(new THREE.Mesh(merge(hg), mat));
  const eyes = new THREE.Mesh(merge([sph(0.62, '#fffbe0', 0.95, 1.6, 1.55, 1, 1.1, 0.6, 12), sph(0.62, '#fffbe0', -0.95, 1.6, 1.55, 1, 1.1, 0.6, 12), sph(0.32, '#1a1030', 1.0, 1.55, 1.85, 1, 1.4, 0.5, 10), sph(0.32, '#1a1030', -1.0, 1.55, 1.85, 1, 1.4, 0.5, 10), sph(0.09, '#ffffff', 1.1, 1.75, 2.0), sph(0.09, '#ffffff', -0.9, 1.75, 2.0), box(1.0, 0.16, 0.2, '#4a1a8a', 0.95, 2.35, 1.6, 0, 0, -0.3), box(1.0, 0.16, 0.2, '#4a1a8a', -0.95, 2.35, 1.6, 0, 0, 0.3)]), mat);
  head.add(eyes);
  root.add(head);
  const tentacles: KrakenModel['tentacles'] = [];
  const gm = new THREE.MeshBasicMaterial({ color: '#ffe85a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  for (let i = 0; i < 8; i++) {
    const { mesh, bones } = skinnedTube(
      {
        len: 10,
        bones: 10,
        rings: 34,
        radial: 9,
        r: (t) => 0.62 * Math.pow(1 - t, 0.9) + 0.06,
        axis: 'y',
        col: (t, a) => (Math.cos(a) > 0.55 ? (Math.sin(t * 60) > 0.2 ? '#ffd8f0' : '#f0b0e0') : t > 0.85 ? '#b07ae8' : '#9a5ae0'),
      },
      mat,
    );
    const base = new THREE.Group();
    const a = (i / 8) * Math.PI * 2;
    base.position.set(Math.cos(a) * 3.4, -0.6, Math.sin(a) * 3.4);
    base.rotation.y = -a + Math.PI / 2;
    base.add(mesh);
    // ventosas brilhantes (ponto fraco depois do tapa)
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6), gm.clone());
    bones[5].add(glow);
    root.add(base);
    tentacles.push({ mesh, bones, base, glow });
  }
  return { root, head, eyes, tentacles, mat };
}

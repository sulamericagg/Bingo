/* ============================================================
 *  AMBIENTE 3D DO "SOBREVIVA AOS DESASTRES" (docs/DISASTER-DESIGN.md §10):
 *  céu com nuvens/sol/lua/estrelas e mar com ondas de Gerstner, Fresnel e espuma
 *  (src/games/jangada/ocean.ts), terreno com as texturas da natureza (src/3d/nature),
 *  árvores/arbustos/flores/grama de lâminas instanciadas, fachadas texturizadas,
 *  adereços (carros, bancos, postes, guarda-sóis, pirulitos...), horizonte por mapa
 *  (prédios, montanhas, dunas, floresta, estação espacial), chuva/neve/brasas e um
 *  material de fluido estilizado (água, lava, gosma, neve, gelatina, chocolate, espuma, lama).
 *  Orçamento por nível: Mínimo sem grama/sombras/normal map; Alto com tudo.
 * ============================================================ */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BlobShadows, GrassField, natureBoulder, setNatureSoil, natureLeafCards, leafCardMat, natureBush, natureFlowers, natureMat, natureQ, natureRock, natureTree, natureTexture, splatAttributes, setSplat, terrainMaterial, TL, NL, windTime, natureAnisotropy, type GrassSource, type TreeKind } from '../../../3d/nature';
import { createEnvironment, fluidMaterial, nearFade, setFluidLook, syncWater, Underwater, Water, FLUIDS, type Environment, type FluidLook as GfxFluidLook } from '../../../3d/gfx';
import type { Tier } from '../../../core/quality';
import type { MapId, Scenario } from '../scenarios';
import { flameSprite } from './extra3d';
import { segDist, type TownPlan } from './town';
import { Areia } from './areia';
import { fbm2 } from '../../../3d/nature/noise';

const TAU = Math.PI * 2;

/* ------------------------------ biomas ------------------------------ */

type Ring = 'hills' | 'mountains' | 'dunes' | 'city' | 'forest' | 'candy' | 'space' | 'sea';
type Facade = 'plaster' | 'brick' | 'wood' | 'candy' | 'metal' | 'adobe';
interface Biome {
  sea: boolean;
  /** camada do chão de jogo e tom (cor do vértice) */
  top: keyof typeof TL;
  tint: string;
  /** camada da borda/praia */
  edge: keyof typeof TL;
  edgeTint: string;
  ring: Ring;
  ringTint: string;
  trees: { kind: TreeKind; h: number; trunk: string; leaf: string; leaf2: string; n: number }[];
  bushes: string[];
  flowers: boolean;
  grass: boolean;
  /** caminhos (terra) ou ruas (asfalto) entre as casas */
  paths: 'dirt' | 'road' | 'none' | 'candy' | 'metal';
  props: string[];
  facade: Facade;
  /** hora do dia (jangada skyAt: 0 amanhecer, 0,4 meio-dia, 0,7 tarde, 0,88 noite) */
  tod: number;
  /** cor do mar (raso/fundo) quando diferente */
  seaTint?: [string, string];
  fence: 'wood' | 'rock' | 'rail' | 'hedge' | 'candy' | 'none';
}

const OAK = (n: number): Biome['trees'][number] => ({ kind: 'oak', h: 6.5, trunk: '#6e4a2c', leaf: '#5cb84a', leaf2: '#2f7a3a', n });
const B: Record<MapId, Biome> = {
  vila: { sea: true, top: 'grass', tint: '#8fd35a', edge: 'sand', edgeTint: '#f0dca0', ring: 'hills', ringTint: '#6aa84a', trees: [OAK(10), { kind: 'blossom', h: 5.5, trunk: '#6a4a32', leaf: '#ffb8d8', leaf2: '#e87ab0', n: 5 }], bushes: ['#4a9a3a', '#6ab84a'], flowers: true, grass: true, paths: 'dirt', props: ['bench', 'lamp', 'mailbox', 'car', 'fence'], facade: 'plaster', tod: 0.36, fence: 'wood' },
  praia: { sea: true, top: 'sand', tint: '#f2dca2', edge: 'sand', edgeTint: '#f6e4b0', ring: 'sea', ringTint: '#5aa848', trees: [{ kind: 'palm', h: 8, trunk: '#9a7a52', leaf: '#5ab83a', leaf2: '#2f7a24', n: 14 }], bushes: ['#5aa848'], flowers: false, grass: false, paths: 'none', props: ['umbrella', 'chair', 'surf', 'lamp'], facade: 'plaster', tod: 0.64, fence: 'rail' },
  cidade: { sea: true, top: 'grass', tint: '#7fbf5a', edge: 'gravel', edgeTint: '#a8a8b0', ring: 'city', ringTint: '#8a92a8', trees: [{ kind: 'broad', h: 6, trunk: '#5a4a3a', leaf: '#5aaa48', leaf2: '#2f6a32', n: 6 }], bushes: ['#4a8a3a'], flowers: false, grass: false, paths: 'road', props: ['car', 'car', 'lamp', 'bench', 'hydrant', 'trash', 'cone'], facade: 'brick', tod: 0.42, fence: 'rail' },
  floresta: { sea: false, top: 'forestFloor', tint: '#7ab84a', edge: 'grass', edgeTint: '#6aa83a', ring: 'forest', ringTint: '#3f7a3a', trees: [{ kind: 'pine', h: 9, trunk: '#5a3a26', leaf: '#3f8a4a', leaf2: '#1f5a32', n: 12 }, OAK(6), { kind: 'birch', h: 8, trunk: '#e8e0d0', leaf: '#8ac85a', leaf2: '#4a8a3a', n: 5 }], bushes: ['#3f8a3a', '#5aa848', '#2f6a32'], flowers: true, grass: true, paths: 'dirt', props: ['log', 'rock', 'mushroom', 'fence'], facade: 'wood', tod: 0.34, fence: 'wood' },
  ilha: { sea: true, top: 'grass', tint: '#7fd35a', edge: 'sand', edgeTint: '#f6e2a8', ring: 'sea', ringTint: '#5ab848', trees: [{ kind: 'palm', h: 8.5, trunk: '#9a7a52', leaf: '#5ab83a', leaf2: '#2f7a24', n: 10 }, { kind: 'broad', h: 6, trunk: '#6e4a2c', leaf: '#4fa83a', leaf2: '#2a6a24', n: 4 }], bushes: ['#4a9a3a', '#ff7a8a'], flowers: true, grass: true, paths: 'dirt', props: ['umbrella', 'surf', 'rock'], facade: 'plaster', tod: 0.4, fence: 'rock' },
  montanha: { sea: false, top: 'grass', tint: '#8ac85a', edge: 'stone', edgeTint: '#a0a0a8', ring: 'mountains', ringTint: '#8a8a98', trees: [{ kind: 'pine', h: 9, trunk: '#5a3a26', leaf: '#3f7a4a', leaf2: '#1f4a32', n: 12 }, { kind: 'snowpine', h: 8, trunk: '#5a3a26', leaf: '#3f7a4a', leaf2: '#1f4a32', n: 4 }], bushes: ['#4a8a3a'], flowers: true, grass: true, paths: 'dirt', props: ['fence', 'log', 'rock', 'lamp'], facade: 'wood', tod: 0.3, fence: 'wood' },
  parque: { sea: false, top: 'grass', tint: '#86d35a', edge: 'gravel', edgeTint: '#d8c8a8', ring: 'hills', ringTint: '#7ab84a', trees: [OAK(6), { kind: 'cloud', h: 6, trunk: '#6a4a32', leaf: '#7ac85a', leaf2: '#3a8a3a', n: 4 }], bushes: ['#5aa848', '#ff7ac8'], flowers: true, grass: true, paths: 'candy', props: ['balloon', 'bench', 'lamp', 'cone'], facade: 'plaster', tod: 0.4, fence: 'rail' },
  porto: { sea: true, top: 'gravel', tint: '#b8b0a0', edge: 'stone', edgeTint: '#8a8a90', ring: 'city', ringTint: '#7a8aa0', trees: [{ kind: 'broad', h: 5.5, trunk: '#5a4a3a', leaf: '#5aaa48', leaf2: '#2f6a32', n: 3 }], bushes: ['#4a8a3a'], flowers: false, grass: false, paths: 'road', props: ['crates', 'crates', 'barrel', 'lamp', 'car'], facade: 'brick', tod: 0.62, fence: 'rail' },
  deserto: { sea: false, top: 'sand', tint: '#dcbd8c', edge: 'sand', edgeTint: '#d3b07c', ring: 'dunes', ringTint: '#dcb888', trees: [{ kind: 'palm', h: 7.5, trunk: '#8a6c4a', leaf: '#6d9a44', leaf2: '#41682c', n: 6 }, { kind: 'acacia', h: 5, trunk: '#6d523a', leaf: '#8c9a55', leaf2: '#5c6e34', n: 4 }], bushes: ['#a59a62', '#8d8a52', '#b3a26c'], flowers: false, grass: false, paths: 'dirt', props: ['cactus', 'cactus', 'rock', 'cactus', 'rock'], facade: 'adobe', tod: 0.36, fence: 'rock' },
  estacao: { sea: false, top: 'gravel', tint: '#9aa6c8', edge: 'stone', edgeTint: '#7a86a8', ring: 'space', ringTint: '#5a6a98', trees: [], bushes: [], flowers: false, grass: false, paths: 'metal', props: ['antenna', 'crates', 'dish', 'light'], facade: 'metal', tod: 0.9, fence: 'rail' },
  polo: { sea: true, top: 'snow', tint: '#f4f8ff', edge: 'snow', edgeTint: '#e8f0ff', ring: 'mountains', ringTint: '#dfe8f8', trees: [{ kind: 'snowpine', h: 8, trunk: '#5a3a26', leaf: '#3f6a5a', leaf2: '#1f4a3a', n: 10 }], bushes: [], flowers: false, grass: false, paths: 'none', props: ['snowman', 'igloo', 'fence', 'lamp'], facade: 'wood', tod: 0.32, seaTint: ['#2a6a98', '#0a2a58'], fence: 'wood' },
  fazenda: { sea: false, top: 'grass', tint: '#9ad35a', edge: 'dirt', edgeTint: '#a07848', ring: 'hills', ringTint: '#8ac85a', trees: [OAK(8), { kind: 'broad', h: 6, trunk: '#6e4a2c', leaf: '#6ab84a', leaf2: '#3a7a2a', n: 4 }], bushes: ['#5aa848', '#ffd23f'], flowers: true, grass: true, paths: 'dirt', props: ['hay', 'hay', 'fence', 'barrel', 'scarecrow'], facade: 'wood', tod: 0.38, fence: 'wood' },
  doces: { sea: true, top: 'sand', tint: '#ffb4dc', edge: 'sand', edgeTint: '#ffe0f0', ring: 'candy', ringTint: '#ffb8e0', trees: [{ kind: 'cloud', h: 6, trunk: '#fff3fb', leaf: '#ff9ad5', leaf2: '#ff5aa5', n: 6 }, { kind: 'blossom', h: 5.5, trunk: '#fff3fb', leaf: '#9fe8ff', leaf2: '#5ac8ff', n: 4 }], bushes: ['#ff7ac8', '#7ad8ff', '#ffe14d'], flowers: false, grass: false, paths: 'candy', props: ['lollipop', 'lollipop', 'cane', 'gumdrop', 'gumdrop'], facade: 'candy', tod: 0.4, seaTint: ['#ff9ad5', '#c84a9a'], fence: 'candy' },
};
export function biomeOf(id: MapId): Biome {
  return B[id] ?? B.vila;
}

/* ------------------------------ texturas de fachada ------------------------------ */

function canvasTex(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void, srgb = true): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t2 = new THREE.CanvasTexture(c);
  if (srgb) t2.colorSpace = THREE.SRGBColorSpace;
  t2.wrapS = t2.wrapT = THREE.RepeatWrapping;
  t2.anisotropy = 4;
  return t2;
}
function noiseFill(x: CanvasRenderingContext2D, w: number, h: number, base: number, amp: number, n: number, sz: number): void {
  for (let i = 0; i < n; i++) {
    const v = Math.round(base + (Math.random() - 0.5) * amp);
    x.fillStyle = `rgba(${v},${v},${v},${0.15 + Math.random() * 0.25})`;
    x.fillRect(Math.random() * w, Math.random() * h, sz * (0.5 + Math.random()), sz * (0.5 + Math.random()));
  }
}
const facadeCache = new Map<Facade, THREE.CanvasTexture>();
/** azulejo de parede (≈ 2 m × 2 m), claro: multiplica a cor da casa */
export function facadeTex(f: Facade): THREE.CanvasTexture {
  const c = facadeCache.get(f);
  if (c) return c;
  const t2 = canvasTex(256, 256, (x) => {
    const W = 256;
    if (f === 'brick') {
      x.fillStyle = '#d8d0c8';
      x.fillRect(0, 0, W, W);
      const bh = 16;
      for (let r = 0; r < W / bh; r++) {
        const off = r % 2 ? 24 : 0;
        for (let cc = -1; cc < W / 48 + 1; cc++) {
          const v = 220 + Math.round((Math.random() - 0.5) * 40);
          x.fillStyle = `rgb(${v},${v - 6},${v - 10})`;
          x.fillRect(cc * 48 + off + 2, r * bh + 2, 44, bh - 3);
        }
      }
      noiseFill(x, W, W, 200, 80, 900, 2);
    } else if (f === 'wood') {
      x.fillStyle = '#ece4d8';
      x.fillRect(0, 0, W, W);
      for (let r = 0; r < 8; r++) {
        const v = 236 + Math.round((Math.random() - 0.5) * 22);
        x.fillStyle = `rgb(${v},${v - 4},${v - 10})`;
        x.fillRect(0, r * 32 + 2, W, 28);
        x.fillStyle = 'rgba(80,50,30,.35)';
        x.fillRect(0, r * 32 + 29, W, 3);
        for (let k = 0; k < 6; k++) {
          x.strokeStyle = 'rgba(120,80,50,.12)';
          x.beginPath();
          const yy = r * 32 + 6 + Math.random() * 20;
          x.moveTo(0, yy);
          x.bezierCurveTo(80, yy + 3, 160, yy - 3, W, yy);
          x.stroke();
        }
      }
    } else if (f === 'candy') {
      x.fillStyle = '#ffffff';
      x.fillRect(0, 0, W, W);
      x.fillStyle = 'rgba(255,255,255,1)';
      for (let i = 0; i < 26; i++) {
        x.fillStyle = ['rgba(255,140,200,.28)', 'rgba(120,210,255,.28)', 'rgba(255,225,80,.3)'][i % 3];
        x.beginPath();
        x.arc(Math.random() * W, Math.random() * W, 6 + Math.random() * 8, 0, TAU);
        x.fill();
      }
      // cobertura de glacê no alto (escorrendo)
      x.fillStyle = 'rgba(255,255,255,.9)';
      x.beginPath();
      x.moveTo(0, 0);
      for (let i = 0; i <= 8; i++) x.quadraticCurveTo(i * 32 - 16, 30 + Math.random() * 20, i * 32, 12);
      x.lineTo(W, 0);
      x.fill();
    } else if (f === 'metal') {
      x.fillStyle = '#dfe6f2';
      x.fillRect(0, 0, W, W);
      for (let r = 0; r < 2; r++)
        for (let cc = 0; cc < 2; cc++) {
          const g = x.createLinearGradient(cc * 128, r * 128, cc * 128 + 128, r * 128 + 128);
          g.addColorStop(0, '#f2f6fc');
          g.addColorStop(1, '#c8d2e4');
          x.fillStyle = g;
          x.fillRect(cc * 128 + 3, r * 128 + 3, 122, 122);
          x.fillStyle = '#8a96b0';
          for (const [a, b] of [
            [10, 10],
            [116, 10],
            [10, 116],
            [116, 116],
          ]) {
            x.beginPath();
            x.arc(cc * 128 + a, r * 128 + b, 3, 0, TAU);
            x.fill();
          }
        }
    } else {
      // reboco (plaster) / adobe: manchas suaves + respingos
      x.fillStyle = f === 'adobe' ? '#f2e2c8' : '#f4f0ea';
      x.fillRect(0, 0, W, W);
      noiseFill(x, W, W, f === 'adobe' ? 210 : 225, 60, 1800, 3);
      x.fillStyle = 'rgba(0,0,0,.04)';
      for (let i = 0; i < 14; i++) {
        x.beginPath();
        x.arc(Math.random() * W, Math.random() * W, 14 + Math.random() * 30, 0, TAU);
        x.fill();
      }
    }
  });
  facadeCache.set(f, t2);
  return t2;
}
let winTexC: THREE.CanvasTexture | null = null;
/** janelas de prédio (horizonte da cidade): 4×8 janelas, algumas acesas */
function windowTex(): THREE.CanvasTexture {
  if (winTexC) return winTexC;
  winTexC = canvasTex(128, 256, (x) => {
    x.fillStyle = '#c8cedc';
    x.fillRect(0, 0, 128, 256);
    for (let r = 0; r < 8; r++)
      for (let cc = 0; cc < 4; cc++) {
        const lit = Math.random() < 0.25;
        x.fillStyle = lit ? '#ffe2a0' : Math.random() < 0.5 ? '#5a7aa8' : '#4a6a98';
        x.fillRect(cc * 32 + 6, r * 32 + 7, 20, 20);
        x.fillStyle = 'rgba(255,255,255,.35)';
        x.fillRect(cc * 32 + 6, r * 32 + 7, 20, 4);
      }
  });
  return winTexC;
}

/* ------------------------------ geometria com UV no mundo ------------------------------ */

/** caixa com UV em metros (u ao longo da face, v na altura) + cor por vértice */
export function boxUV(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, col: THREE.Color, tile = 2): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(sx, sy, sz).toNonIndexed();
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const nor = g.getAttribute('normal') as THREE.BufferAttribute;
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + cx;
    const y = pos.getY(i) + cy;
    const z = pos.getZ(i) + cz;
    const nx = Math.abs(nor.getX(i));
    const ny = Math.abs(nor.getY(i));
    if (ny > 0.5) uv.setXY(i, x / tile, z / tile);
    else if (nx > 0.5) uv.setXY(i, z / tile, y / tile);
    else uv.setXY(i, x / tile, y / tile);
  }
  g.translate(cx, cy, cz);
  const arr = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    // oclusão barata: base um pouco mais escura
    const ao = 0.82 + 0.18 * Math.min(1, Math.max(0, (pos.getY(i) + 0.05) / 1.4));
    arr[i * 3] = col.r * ao;
    arr[i * 3 + 1] = col.g * ao;
    arr[i * 3 + 2] = col.b * ao;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}
/** geometria qualquer com cor (para os adereços) */
function colored(src: THREE.BufferGeometry, col: string | THREE.Color, m?: THREE.Matrix4): THREE.BufferGeometry {
  const g = (src.index ? src.toNonIndexed() : src.clone()) as THREE.BufferGeometry;
  if (m) g.applyMatrix4(m);
  const c = new THREE.Color(col);
  const n = g.getAttribute('position').count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  if (g.getAttribute('uv')) g.deleteAttribute('uv');
  return g;
}
const M4 = new THREE.Matrix4();
const TM = new THREE.Matrix4();
const TM2 = new THREE.Matrix4();
const TQ = new THREE.Quaternion();
const TV = new THREE.Vector3();
const TC = new THREE.Color();
const Q = new THREE.Quaternion();
const V1 = new THREE.Vector3();
const V2 = new THREE.Vector3();
function mtx(x: number, y: number, z: number, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0): THREE.Matrix4 {
  return M4.compose(V1.set(x, y, z), Q.setFromEuler(new THREE.Euler(rx, ry, rz)), V2.set(sx, sy, sz)).clone();
}

/* ------------------------------ adereços ------------------------------ */

const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 10),
  cyl6: new THREE.CylinderGeometry(0.5, 0.5, 1, 6),
  sph: new THREE.SphereGeometry(0.5, 12, 8),
  cone: new THREE.ConeGeometry(0.5, 1, 10),
  tor: new THREE.TorusGeometry(0.4, 0.12, 6, 14),
};
/** monta um adereço (geometria em coordenadas locais, base no chão) */
/** placa de rua (poste + 2 lâminas) ou placa de boas-vindas (2 postes + tábua com faixas) */
function signGeo(kind: 'street' | 'welcome', b: Biome): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const P = (g: THREE.BufferGeometry, col: string, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, ry = 0) => parts.push(colored(g, col, mtx(x, y, z, ry, sx, sy, sz)));
  if (kind === 'street') {
    P(G.cyl6, '#5a5e6e', 0, 1.25, 0, 0.09, 2.5, 0.09);
    P(G.box, '#2f7a4a', 0.45, 2.3, 0, 1.0, 0.24, 0.04);
    P(G.box, '#ffffff', 0.45, 2.3, 0.025, 0.8, 0.05, 0.01);
    P(G.box, '#2f7a4a', 0, 2.02, 0.45, 0.04, 0.24, 1.0);
    P(G.box, '#ffffff', 0.025, 2.02, 0.45, 0.01, 0.05, 0.8);
  } else {
    const wood = b.fence === 'rail' ? '#8a92a8' : '#8a5a33';
    P(G.box, wood, -1.1, 0.9, 0, 0.16, 1.8, 0.16);
    P(G.box, wood, 1.1, 0.9, 0, 0.16, 1.8, 0.16);
    P(G.box, '#f6eedc', 0, 1.45, 0, 2.6, 0.9, 0.1);
    P(G.box, wood, 0, 1.92, 0, 2.8, 0.12, 0.16);
    P(G.box, '#e2574c', -0.75, 1.5, 0.06, 0.5, 0.42, 0.02);
    P(G.box, '#e2574c', -0.75, 1.78, 0.06, 0.62, 0.16, 0.02);
    for (let i = 0; i < 3; i++) P(G.box, '#3a3a5a', 0.35, 1.68 - i * 0.2, 0.06, 1.2 - i * 0.25, 0.08, 0.02);
    for (let i = 0; i < 5; i++) P(G.sph, ['#ff7ac8', '#ffe14d', '#ffffff'][i % 3], -1 + i * 0.5, 0.15, 0.3, 0.3, 0.24, 0.3);
  }
  const m = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  return m;
}
/** cacto de braços: tubo com nervuras fundas, ponta redonda, espinhos claros na crista */
function cacto(r: () => number): THREE.BufferGeometry {
  const partes: THREE.BufferGeometry[] = [];
  const verde1 = new THREE.Color('#6f8f5a');
  const verde0 = new THREE.Color('#33502f');
  const tubo = (pts: THREE.Vector3[], raio: number, n: number) => {
    const cv = new THREE.CatmullRomCurve3(pts);
    const N = 22;
    const g = new THREE.TubeGeometry(cv, N, 1, n * 4, false);
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    const cor = new Float32Array(p.count * 3);
    const S1 = n * 4 + 1;
    for (let i = 0; i <= N; i++) {
      const c = cv.getPointAt(i / N);
      const u = i / N;
      // ponta em cúpula
      const cap = u > 0.88 ? Math.sqrt(Math.max(0, 1 - ((u - 0.88) / 0.12) ** 2)) : 1;
      for (let j = 0; j < S1; j++) {
        const k = i * S1 + j;
        const ne = 0.5 + 0.5 * Math.cos((j / (n * 4)) * TAU * n);
        const R2 = raio * cap * (0.8 + 0.2 * ne) * (0.88 + 0.12 * Math.sin(u * 3.1));
        V1.set(p.getX(k) - c.x, p.getY(k) - c.y, p.getZ(k) - c.z).multiplyScalar(R2);
        p.setXYZ(k, c.x + V1.x, c.y + V1.y, c.z + V1.z);
        TC.copy(verde0).lerp(verde1, ne * (0.75 + 0.25 * Math.sin(u * 60)));
        cor.set([TC.r, TC.g, TC.b], k * 3);
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(cor, 3));
    g.deleteAttribute('uv');
    g.computeVertexNormals();
    partes.push(g.toNonIndexed());
  };
  const H = 2.4 + r() * 1.2;
  tubo([new THREE.Vector3(0, -0.2, 0), new THREE.Vector3(0.03, H * 0.5, 0.02), new THREE.Vector3(0, H, 0)], 0.27, 9);
  const nb = r() < 0.3 ? 1 : 2;
  for (let i = 0; i < nb; i++) {
    const s = i ? -1 : 1;
    const y = H * (0.32 + r() * 0.2);
    const l = 0.6 + r() * 0.2;
    const a = (r() - 0.5) * 0.9;
    const q = (d: number, yy: number) => new THREE.Vector3(Math.cos(a) * d * s, yy, Math.sin(a) * d * s);
    tubo([q(0.1, y), q(l * 0.75, y + 0.04), q(l, y + 0.3), q(l + 0.02, y + 0.8 + r() * 0.6)], 0.17, 7);
  }
  return mergeGeometries(partes, false)!;
}
/** caixote de ripas (cubo de lado 1): miolo escuro, tábuas separadas e travessas nos cantos */
export function caixoteGeo(k = 1): THREE.BufferGeometry {
  const pt: THREE.BufferGeometry[] = [];
  const B = (c: string, x: number, y: number, z: number, sx: number, sy: number, sz: number, t = 1) => pt.push(colored(G.box, new THREE.Color(c).multiplyScalar(k * t), mtx(x, y, z, 0, sx, sy, sz)));
  B('#4a3523', 0, 0, 0, 0.92, 0.95, 0.92);
  for (let i = 0; i < 4; i++) {
    const y = -0.366 + i * 0.244;
    const t = 0.88 + 0.08 * ((i * 7) % 4);
    for (const q of [-1, 1]) {
      B('#a77b4c', 0, y, q * 0.467, 0.955, 0.21, 0.034, t);
      B('#a77b4c', q * 0.467, y, 0, 0.034, 0.21, 0.9, 1.9 - t);
      B('#a77b4c', y, q * 0.483, 0, 0.21, 0.034, 0.97, t);
    }
  }
  for (const a of [-1, 1]) for (const q of [-1, 1]) B('#8a6138', a * 0.435, 0, q * 0.489, 0.11, 0.93, 0.022), B('#8a6138', a * 0.489, 0, q * 0.42, 0.022, 0.93, 0.11);
  return mergeGeometries(pt, false)!;
}
function propGeo(kind: string, r: () => number, accent: string): THREE.BufferGeometry | null {
  const parts: THREE.BufferGeometry[] = [];
  const P = (g: THREE.BufferGeometry, col: string, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, ry = 0, rx = 0, rz = 0) => parts.push(colored(g, col, mtx(x, y, z, ry, sx, sy, sz, rx, rz)));
  switch (kind) {
    case 'car': {
      const c = accent;
      P(G.box, c, 0, 0.55, 0, 1.7, 0.6, 3.6);
      P(G.box, c, 0, 1.05, -0.2, 1.5, 0.55, 1.9);
      P(G.box, '#bfe6ff', 0, 1.05, -0.2, 1.52, 0.4, 1.6);
      P(G.box, '#2a2a38', 0, 0.42, 1.82, 1.6, 0.25, 0.08);
      P(G.box, '#ffe9a0', -0.55, 0.62, 1.81, 0.3, 0.16, 0.06);
      P(G.box, '#ffe9a0', 0.55, 0.62, 1.81, 0.3, 0.16, 0.06);
      P(G.box, '#ff5050', -0.6, 0.62, -1.81, 0.3, 0.14, 0.06);
      P(G.box, '#ff5050', 0.6, 0.62, -1.81, 0.3, 0.14, 0.06);
      for (const [x, z] of [
        [-0.85, 1.15],
        [0.85, 1.15],
        [-0.85, -1.15],
        [0.85, -1.15],
      ])
        P(G.cyl, '#1e1e26', x, 0.34, z, 0.68, 0.3, 0.68, 0, 0, Math.PI / 2);
      break;
    }
    case 'bench':
      // ripas finas com vão, encosto inclinado e pés de ferro
      for (let i = 0; i < 4; i++) P(G.box, i % 2 ? '#9a6b41' : '#a87549', 0, 0.45, -0.17 + i * 0.125, 1.7, 0.035, 0.1);
      for (let i = 0; i < 3; i++) P(G.box, i % 2 ? '#9a6b41' : '#a87549', 0, 0.6 + i * 0.13, -0.25 - i * 0.03, 1.7, 0.1, 0.03, 0, -0.2);
      for (const x of [-0.68, 0.68]) {
        P(G.box, '#2c2f36', x, 0.21, 0.16, 0.05, 0.42, 0.05);
        P(G.box, '#2c2f36', x, 0.42, -0.02, 0.05, 0.04, 0.44);
        P(G.box, '#2c2f36', x, 0.46, -0.27, 0.05, 0.92, 0.05, 0, -0.2);
      }
      break;
    case 'lamp':
    case 'light':
      P(G.cyl6, '#3a3a52', 0, 1.6, 0, 0.12, 3.2, 0.12);
      P(G.box, '#3a3a52', 0.25, 3.2, 0, 0.6, 0.08, 0.1);
      P(G.sph, '#fff2c0', 0.5, 3.05, 0, 0.36, 0.3, 0.36);
      break;
    case 'mailbox':
      // caixa de correio de tampa curva, com bandeirinha
      P(G.box, '#6a4a2a', 0, 0.5, 0, 0.08, 1, 0.08);
      P(G.box, '#7d8791', 0, 1.09, 0, 0.2, 0.14, 0.44);
      P(G.cyl, '#7d8791', 0, 1.16, 0, 0.2, 0.44, 0.2, 0, Math.PI / 2);
      P(G.box, '#5c656e', 0, 1.12, 0.222, 0.15, 0.15, 0.01);
      P(G.box, '#c0392b', 0.115, 1.2, -0.06, 0.012, 0.16, 0.03);
      P(G.box, '#c0392b', 0.115, 1.27, -0.02, 0.012, 0.06, 0.1);
      break;
    case 'hydrant':
      P(G.cyl, '#ff4a3a', 0, 0.35, 0, 0.34, 0.7, 0.34);
      P(G.sph, '#ff4a3a', 0, 0.72, 0, 0.36, 0.3, 0.36);
      P(G.cyl, '#ff4a3a', 0, 0.45, 0, 0.6, 0.12, 0.12, 0, 0, Math.PI / 2);
      break;
    case 'trash':
      P(G.cyl, '#3f8a5a', 0, 0.45, 0, 0.6, 0.9, 0.6);
      P(G.cyl, '#2f6a44', 0, 0.92, 0, 0.66, 0.06, 0.66);
      break;
    case 'cone':
      P(G.cone, '#ff8a2a', 0, 0.35, 0, 0.5, 0.7, 0.5);
      P(G.box, '#ffffff', 0, 0.42, 0, 0.36, 0.08, 0.36);
      P(G.box, '#ff8a2a', 0, 0.02, 0, 0.6, 0.04, 0.6);
      break;
    case 'umbrella': {
      P(G.cyl6, '#f4f4f4', 0, 1.2, 0, 0.06, 2.4, 0.06);
      const cols = [accent, '#ffffff'];
      for (let i = 0; i < 8; i++) {
        const g = new THREE.ConeGeometry(1.4, 0.55, 2, 1, true, (i / 8) * TAU, TAU / 8);
        parts.push(colored(g, cols[i % 2], mtx(0, 2.45, 0)));
        g.dispose();
      }
      break;
    }
    case 'chair':
      P(G.box, accent, 0, 0.3, 0, 0.6, 0.06, 1.2, 0, -0.15);
      P(G.box, accent, 0, 0.6, -0.55, 0.6, 0.06, 0.6, 0, 1.0);
      P(G.box, '#ffffff', 0, 0.15, 0, 0.62, 0.3, 0.04);
      break;
    case 'surf':
      P(G.sph, accent, 0, 1.0, 0, 0.55, 2.2, 0.12, 0, 0, 0.12);
      P(G.box, '#ffffff', 0, 1.0, 0.05, 0.08, 1.8, 0.02, 0, 0, 0.12);
      break;
    case 'crates':
      for (const [cx, cy, cz, ry, k] of [[0, 0.45, 0, 0, 1], [0.95, 0.45, 0.1, 0.2, 0.88], [0.4, 1.35, 0.05, -0.3, 1.06]] as [number, number, number, number, number][]) parts.push(caixoteGeo(k).applyMatrix4(mtx(cx, cy, cz, ry, 0.9, 0.9, 0.9)));
      break;
    case 'barrel':
      P(G.cyl, accent, 0, 0.55, 0, 0.8, 1.1, 0.8);
      P(G.cyl, '#3a3a48', 0, 0.25, 0, 0.82, 0.06, 0.82);
      P(G.cyl, '#3a3a48', 0, 0.85, 0, 0.82, 0.06, 0.82);
      break;
    case 'log':
      P(G.cyl, '#7a5233', 0, 0.35, 0, 0.7, 2.6, 0.7, r() * 3, 0, Math.PI / 2);
      break;
    case 'mushroom':
      P(G.cyl, '#fff3e8', 0, 0.35, 0, 0.3, 0.7, 0.3);
      P(G.sph, '#ff4a4a', 0, 0.75, 0, 1.0, 0.55, 1.0);
      P(G.sph, '#ffffff', 0.2, 0.92, 0.15, 0.16, 0.08, 0.16);
      P(G.sph, '#ffffff', -0.2, 0.9, -0.1, 0.13, 0.07, 0.13);
      break;
    case 'balloon':
      P(G.cyl6, '#ffffff', 0, 1.2, 0, 0.02, 2.4, 0.02);
      P(G.sph, accent, 0, 2.7, 0, 0.8, 0.95, 0.8);
      break;
    case 'cactus':
      parts.push(cacto(r));
      break;
    case 'antenna':
      P(G.cyl6, '#a8b0c8', 0, 2, 0, 0.12, 4, 0.12);
      P(G.sph, '#ff3355', 0, 4.1, 0, 0.25, 0.25, 0.25);
      P(G.box, '#a8b0c8', 0, 3, 0, 1.2, 0.06, 0.06);
      break;
    case 'dish':
      P(G.cyl6, '#a8b0c8', 0, 0.7, 0, 0.2, 1.4, 0.2);
      P(G.sph, '#e8eef8', 0, 1.6, 0, 1.8, 0.5, 1.8, 0, 0.6);
      break;
    case 'snowman':
      P(G.sph, '#ffffff', 0, 0.5, 0, 1.0, 1.0, 1.0);
      P(G.sph, '#ffffff', 0, 1.25, 0, 0.72, 0.72, 0.72);
      P(G.sph, '#ffffff', 0, 1.8, 0, 0.5, 0.5, 0.5);
      P(G.cone, '#ff8a2a', 0, 1.82, 0.28, 0.08, 0.3, 0.08, 0, Math.PI / 2);
      P(G.cyl, '#2a2a38', 0, 2.1, 0, 0.36, 0.3, 0.36);
      P(G.box, '#ff3355', 0, 1.55, 0, 0.62, 0.1, 0.62);
      break;
    case 'igloo': {
      const g = new THREE.SphereGeometry(1.4, 14, 8, 0, TAU, 0, Math.PI / 2);
      parts.push(colored(g, '#eef6ff', mtx(0, 0, 0)));
      g.dispose();
      P(G.box, '#dde8f8', 0, 0.45, 1.3, 0.8, 0.9, 0.7);
      break;
    }
    case 'hay':
      P(G.cyl, '#e8c25a', 0, 0.55, 0, 1.3, 1.1, 1.3, 0, 0, Math.PI / 2);
      P(G.cyl, '#c89a3a', 0, 0.55, 0, 1.32, 0.08, 1.32, 0, 0, Math.PI / 2);
      break;
    case 'scarecrow':
      P(G.box, '#7a5233', 0, 1.1, 0, 0.12, 2.2, 0.12);
      P(G.box, '#7a5233', 0, 1.6, 0, 1.6, 0.1, 0.1);
      P(G.box, '#3f7acf', 0, 1.4, 0, 0.6, 0.7, 0.3);
      P(G.sph, '#f4d48a', 0, 2.05, 0, 0.45, 0.45, 0.45);
      P(G.cone, '#c89a3a', 0, 2.35, 0, 0.7, 0.4, 0.7);
      break;
    case 'lollipop':
      P(G.cyl6, '#ffffff', 0, 1.3, 0, 0.12, 2.6, 0.12);
      P(G.cyl, accent, 0, 3.0, 0, 1.6, 0.25, 1.6, 0, Math.PI / 2);
      P(G.tor, '#ffffff', 0, 3.0, 0.14, 1.4, 1.4, 0.6);
      break;
    case 'cane': {
      for (let i = 0; i < 6; i++) P(G.cyl6, i % 2 ? '#ffffff' : '#ff3d5a', 0, 0.25 + i * 0.5, 0, 0.2, 0.5, 0.2);
      const g = new THREE.TorusGeometry(0.4, 0.1, 6, 12, Math.PI);
      parts.push(colored(g, '#ff3d5a', mtx(0.4, 3.0, 0)));
      g.dispose();
      break;
    }
    case 'gumdrop':
      P(G.sph, accent, 0, 0.35, 0, 1.2, 1.0, 1.2);
      P(G.cyl, accent, 0, 0.12, 0, 1.2, 0.25, 1.2);
      break;
    case 'rock': {
      const g = natureRock(Math.floor(r() * 9) + 1, '#7a8a5a', 0.3);
      parts.push(colored(g, '#a08c72', mtx(0, 0, 0, r() * 3, 1 + r(), 0.7 + r() * 0.6, 1 + r())));
      break;
    }
    case 'fence':
      for (let i = 0; i < 3; i++) P(G.box, '#c8a070', -1 + i, 0.5, 0, 0.12, 1, 0.12);
      P(G.box, '#d8b080', 0, 0.75, 0, 2.3, 0.1, 0.06);
      P(G.box, '#d8b080', 0, 0.4, 0, 2.3, 0.1, 0.06);
      break;
    default:
      return null;
  }
  const m = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return m;
}

/* ------------------------------ céu, mar e fluidos: src/3d/gfx ------------------------------ */

/** hora do dia antiga (0 amanhecer · 0,4 meio-dia · 0,7 tarde · 0,88 noite) → hora do relógio do gfx */
const MUD_SHALLOW = new THREE.Color('#9a8a5c');
const MUD_DEEP = new THREE.Color('#4c5642');
function hourOf(tod: number): number {
  const K: [number, number][] = [[0, 6.4], [0.4, 12.2], [0.7, 16.9], [0.88, 21.8], [1, 23.5]];
  for (let i = 1; i < K.length; i++) if (tod <= K[i][0]) return K[i - 1][1] + ((tod - K[i - 1][0]) / (K[i][0] - K[i - 1][0])) * (K[i][1] - K[i - 1][1]);
  return 23.5;
}
/** peles de fluido que só o Desastres tem (as outras vêm de FLUIDS do gfx) */
const SKINS: Record<string, GfxFluidLook> = {
  water: { deep: '#0c4a86', shallow: '#2fb0dc', opacity: 0.78, emissive: 0, spec: 1, flow: 1.25, kind: 0 },
};

/* ------------------------------ ambiente ------------------------------ */

/** grama de verdade é menos acesa que a tinta do mapa */
const verde = (b: { tint: string; top: string; ring: string }) => {
  const c = new THREE.Color(b.tint);
  if ((b.top !== 'grass' && b.top !== 'forestFloor') || b.ring === 'candy') return c;
  const h = { h: 0, s: 0, l: 0 };
  c.getHSL(h);
  return c.setHSL(h.h - 0.012, h.s * 0.72, h.l * 0.8);
};
export interface Caixa {
  y0: number;
  y1: number;
}
/** árvore de dentro da ilha: pega fogo e tomba na lava */
export interface Arvore {
  x: number;
  y: number;
  z: number;
  h: number;
  s: number;
  im: [THREE.InstancedMesh, number][];
  rest: THREE.Matrix4;
  box: Caixa | null;
  st: 0 | 1 | 2 | 3;
  t: number;
  ang: number;
  om: number;
}
export interface EnvHost {
  /** mapas com estruturas do kit já trazem os carros */
  kit?: { mats: { cut<T extends THREE.Material>(m: T): T } } | null;
  scene: THREE.Scene;
  level: THREE.Group;
  statics: { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; oneWay?: boolean; ground?: boolean }[];
  solid(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: string | number, oneWay?: boolean, visible?: boolean): Caixa;
  houses: { x: number; z: number; w: number; d: number }[];
  /** planta da vila (ruas, árvores, postes, placas...) */
  town?: TownPlan | null;
}

const BOUNCE = new THREE.Color(0xf6e6cf);
export class Env3D {
  /** céu, nuvens, luz, névoa, pós e partículas (src/3d/gfx) */
  gfx!: Environment;
  ocean: Water | null = null;
  biome: Biome = B.vila;
  tod = 0.4;
  private tier: Tier;
  private scene: THREE.Scene;
  private grass: GrassField | null = null;
  private blobs: BlobShadows | null = null;
  private group = new THREE.Group();
  private renderer: THREE.WebGLRenderer;
  private wxKey = -1;
  private flashWas = 0;
  /** pele atual do fluido (água, lava, lama...) */
  skin = 'water';
  /** fluido para malhas com forma própria (frente da onda, lâmina que fica) */
  fluidMat!: THREE.ShaderMaterial;
  /** fluido da superfície grande: as ondas são feitas no shader (a malha é larga demais para ondas na CPU) */
  fluidTopMat!: THREE.ShaderMaterial;
  wallMat: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshStandardMaterial;
  lampMat: THREE.MeshBasicMaterial;
  private seaY = -0.55;
  /** maré visual do mar (o tsunami recua o mar antes da onda) */
  seaLift = 0;
  private planet: THREE.Mesh | null = null;
  /** materiais que acendem de noite (postes, janelas do horizonte) */
  private litMats: THREE.MeshStandardMaterial[] = [];
  night = 0;

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer, tier: Tier) {
    this.scene = scene;
    this.tier = tier;
    natureAnisotropy(renderer);
    this.renderer = renderer;
    scene.add(this.group);
    this.wallMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, map: facadeTex('plaster') });
    this.glassMat = new THREE.MeshStandardMaterial({ color: 0x8ac8f0, roughness: 0.08, metalness: 0.35, emissive: 0xffd88a, emissiveIntensity: 0 });
    this.lampMat = new THREE.MeshBasicMaterial({ color: 0xfff2c0 });
    // morro: material de terreno (topo de grama, paredes de pedra pela normal)
    this.stoneMat = terrainMaterial({ tier, noSplat: true, topLayer: 'grass' }) as unknown as THREE.MeshStandardMaterial;
    const gr = natureTexture('grass').clone();
    gr.wrapS = gr.wrapT = THREE.RepeatWrapping;
    this.grassMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, map: gr });
  }
  stoneMat: THREE.MeshStandardMaterial;
  grassMat: THREE.MeshStandardMaterial;
  /** altura do chão (terreno) em (x,z) — o mesmo relevo do build */
  hAt: (x: number, z: number) => number = () => 0;
  /** vento forte (árvores inclinam): x,z inclinação, y ganho do balanço */
  gust = { value: new THREE.Vector3() };
  /** nível da enchente (o mar sobe junto nos mapas de ilha) */
  floodY = -99;
  /** 0..1 lodo na água do jogo (onda, enchente) e correnteza (x, y = sentido no plano; z = força) */
  turbid = 0;
  readonly drift = new THREE.Vector3(1, 0, 0);
  /** vista de dentro d'água (volume turvo em volta da câmera) */
  under: Underwater | null = null;
  private seaCol: [THREE.Color, THREE.Color] | null = null;

  /**
   * Liga o ambiente do gfx às luzes e à câmera do jogo (uma vez, depois de criá-las).
   * Trocar de nível gráfico no meio da partida chama de novo: o ambiente é refeito e o
   * material de fluido e o mar passam a ler o céu novo.
   */
  initGfx(camera: THREE.PerspectiveCamera, sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight, tier: Tier = this.tier): void {
    const old = this.gfx as Environment | undefined;
    const hour = old ? old.sky.hour : hourOf(this.tod);
    old?.dispose();
    this.tier = tier;
    this.gfx = createEnvironment(this.renderer, this.scene, camera, { quality: tier, hour, weather: 'fair', sun, hemi, fogBase: 0.0055, sunDistance: 60 });
    // debaixo de tempestade ainda sobra luz direta: casas e árvores não viram cor chapada
    this.gfx.sky.minSun = 0.42;
    this.wxKey = -1;
    // os materiais de fluido são do nível (detalhe do shader): refeitos na troca; quem usa reatribui (game3d.applyQuality)
    this.fluidMat?.dispose();
    this.fluidTopMat?.dispose();
    this.fluidMat = fluidMaterial(this.gfx.quality, this.gfx.sky, { look: SKINS.water, waves: 0, shore: 0, decks: 2 });
    this.fluidTopMat = fluidMaterial(this.gfx.quality, this.gfx.sky, { look: SKINS.water, waves: tier <= 0 ? 2 : 4, shore: 0, decks: 2 });
    if (old) this.setFluid(this.skin);
    this.under?.dispose();
    this.under = new Underwater(this.scene, this.gfx.quality);
    this.ocean?.setSky(this.gfx.sky);
    this.applyBiomeSky();
  }

  /** visual do fluido (água, lava...) para o material da superfície */
  setFluid(skin: string): void {
    this.skin = skin;
    const look = SKINS[skin] ?? FLUIDS[skin] ?? SKINS.water;
    setFluidLook(this.fluidMat, look, this.tier <= 0 ? 0.85 : 0);
    setFluidLook(this.fluidTopMat, look, this.tier <= 0 ? 0.85 : 0);
    // altura das ondas do shader: água agitada, gosma mole, lava quase parada, neve/lama lisas
    this.fluidTopMat.uniforms.uAmp.value = look.kind === 2 ? 0.1 : look.kind === 1 ? 0.06 : skin === 'goo' || skin === 'jelly' ? 0.3 : 0.55;
  }

  /** cor do chão (luz rebatida) e hora do mapa atual */
  private applyBiomeSky(): void {
    const b = this.biome;
    this.gfx.sky.setGround(b.top === 'snow' ? '#c8d2e6' : b.top === 'sand' ? '#c8ac78' : b.ring === 'space' ? '#4a5270' : '#5a6a40');
    this.gfx.setTime(hourOf(this.tod), 0);
  }

  private city = false;
  /** entre prédios ensolarados a sombra recebe luz rebatida das fachadas: menos azul que em campo aberto */
  bounce(q = this.city ? 1 : 0.75): void {
    const h = this.gfx.hemi;
    const day = 1 - this.gfx.sky.light.night;
    h.color.lerp(BOUNCE, 0.55 * day * q);
    h.groundColor.lerp(BOUNCE, 0.3 * day * q);
    h.intensity *= 1 + 0.12 * day * q;
  }
  private clear(): void {
    this.city = false;
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      const mt = m.material as THREE.Material;
      if (mt !== this.wallMat && mt !== this.glassMat && mt !== this.lampMat && mt !== this.stoneMat && mt !== this.grassMat) mt.dispose();
    });
    this.group.clear();
    (this.grass as unknown as { dispose?: () => void } | null)?.dispose?.();
    this.grass = null;
    this.blobs?.dispose();
    this.blobs = null;
    if (this.ocean) {
      this.ocean.dispose();
      this.ocean = null;
    }
    this.planet = null;
    this.litMats = [];
    this.arvores = [];
    this.areia = null;
    this.oasis?.dispose();
    this.oasis = null;
    this.secoAgua?.dispose();
    this.secoAgua = null;
    this.secoPlanta = null;
    this.secoChave = '';
    for (const m of [this.fluidMat, this.fluidTopMat]) if (m) m.uniforms.uDeckN = { value: 0 };
  }

  /**
   * Monta o ambiente do mapa em volta do que o jogo já construiu (casas, torres, morro):
   * terreno, mar, horizonte, vegetação, adereços e a cerca da borda (com colisão invisível).
   */
  build(sc: Scenario, r: () => number, host: EnvHost, R: number): void {
    this.clear();
    const b = (this.biome = biomeOf(sc.map.id));
    const tn = sc.tune;
    this.tod = tn?.night || tn?.fog ? 0.89 : b.tod;
    this.applyBiomeSky();
    this.wxKey = -1;
    this.wallMat.map = facadeTex(b.facade);
    this.wallMat.needsUpdate = true;
    // ---- mar (Jangada) ----
    if (b.sea) {
      this.ocean = Water.ocean(this.gfx.quality, this.gfx.sky, { look: b.seaTint ? { ...FLUIDS.sea, shallow: b.seaTint[0], deep: b.seaTint[1] } : 'sea', depth: 9, shore: 0.8 });
      this.scene.add(this.ocean.mesh);
      // mar manso na praia: as ondas não sobem acima do chão da ilha
      this.ocean.setCalm(0, 0, R + 3, R + 26);
    }
    const blocked = (x: number, z: number, m = 0.6) =>
      host.houses.some((h) => Math.abs(x - h.x) < h.w / 2 + m + 0.3 && Math.abs(z - h.z) < h.d / 2 + m + 0.3) || host.statics.some((s) => s.y1 > 0.05 && !s.ground && x > s.x0 - m && x < s.x1 + m && z > s.z0 - m && z < s.z1 + m);
    // ---- ruas da planta (town.ts); sem planta: do centro até cada casa ----
    const town = host.town ?? null;
    const paths: { x0: number; z0: number; x1: number; z1: number; hw: number }[] = [];
    if (b.paths !== 'none') {
      if (town) paths.push(...town.streets);
      else for (const h of host.houses) paths.push({ x0: 0, z0: 0, x1: h.x, z1: h.z - h.d / 2 - 1.2, hw: 1.1 });
    }
    const pathW0 = b.paths === 'road' ? 2.2 : 1.1;
    /** distância "normalizada": < pathW = em cima da rua */
    const pathD = (x: number, z: number) => {
      let best = 99;
      for (const sg of paths) best = Math.min(best, segDist(x, z, sg) - sg.hw + pathW0);
      return best;
    };
    const pathW = b.paths === 'road' ? 2.2 : 1.1;
    // ---- terreno (anéis polares: denso perto, ralo longe) ----
    const rings: number[] = [];
    const span = b.sea ? R + 30 : 170;
    for (let rr = 0; rr <= span; ) {
      rings.push(rr);
      rr += rr < R - 4 ? 1.4 : rr < R + 8 ? 0.8 : rr < 70 ? 3 : b.ring === 'dunes' && this.tier > 0 ? 4 : 8;
    }
    const segs = this.tier <= 0 ? 72 : b.ring === 'dunes' ? 168 : 112;
    const nV = rings.length * segs;
    const pos = new Float32Array(nV * 3);
    const col = new Float32Array(nV * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const SP = splatAttributes(geo, nV);
    const w = new Float32Array(NL);
    const cTop = verde(b);
    const cEdge = new THREE.Color(b.edgeTint);
    const cRing = new THREE.Color(b.ringTint);
    const cPath = new THREE.Color(b.paths === 'road' ? '#5a5e6a' : b.paths === 'candy' ? '#ffe0a0' : b.paths === 'metal' ? '#7a86a8' : '#b08a5a');
    const cc = new THREE.Color();
    const ph = r() * 6;
    const hAt = (x: number, z: number, rr: number) => {
      const a = Math.atan2(z, x);
      if (rr <= R + 0.4) return 0;
      if (b.sea) {
        // praia: desce até o mar (largura varia em volta da ilha)
        const re = R + 3 + 4 * (0.5 + 0.5 * Math.sin(3 * a + ph)) + 2 * Math.sin(5 * a + ph * 1.7);
        if (rr < re) return -((rr - R) / (re - R)) * 0.8;
        return -0.8 - Math.min(7, (rr - re) * 0.45);
      }
      // terra: barranco suave na borda e relevo para fora
      const bank = Math.min(1, (rr - R) / 3) * 1.4;
      const far = Math.max(0, rr - R - 6);
      const n = Math.sin(a * 5 + ph) * 0.5 + Math.sin(a * 11 + ph * 2) * 0.25 + Math.sin(a * 2.3 + rr * 0.05) * 0.5;
      const amp = b.ring === 'mountains' ? 0.32 : b.ring === 'dunes' ? 0.1 : b.ring === 'forest' ? 0.08 : b.ring === 'space' ? 0 : 0.12;
      if (b.ring === 'dunes') {
        // dunas de verdade: encosta longa do lado do vento, crista fina e queda curta do outro
        const du = (ux: number, uz: number, l: number, q: number) => {
          const v = (ux + 9 * fbm2(uz * 0.02 + q, ux * 0.012, 4)) / l;
          const p = v - Math.floor(v);
          const s1 = p < 0.72 ? p / 0.72 : (1 - p) / 0.28;
          return s1 * s1 * (3 - 2 * s1) * (0.45 + 0.75 * fbm2(uz * 0.018, ux * 0.02 + q, 7));
        };
        const f = Math.min(1, far / 26);
        return bank + far * 0.035 + f * (9 * du(x, z, 46, 1.7) + 3.2 * du(x * 0.8 + z * 0.6, z * 0.8 - x * 0.6, 21, 5.1));
      }
      return bank + far * (0.05 + amp * (0.9 + n));
    };
    this.hAt = (x: number, z: number) => hAt(x, z, Math.hypot(x, z));
    // praia: profundidade assada (cor do raso + espuma na beira)
    if (this.ocean) {
      const E = R + 60;
      // guarda também a terra acima do mar (até 6 m) e as casas: quando a água sobe (tsunami, enchente),
      // o raso, a transparência e a espuma acompanham a nova beira e contornam cada parede
      const boxes = host.statics.filter((s) => !s.oneWay && s.y1 - s.y0 > 1.2 && s.x1 - s.x0 < 30 && s.z1 - s.z0 < 30);
      const top = (x: number, z: number): number => {
        let h = this.hAt(x, z);
        for (const s of boxes) if (x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1 && s.y1 > h) h = s.y1;
        return h;
      };
      this.ocean.setDepth((x, z) => this.seaY - top(x, z), { x0: -E, z0: -E, x1: E, z1: E }, this.tier <= 1 ? 128 : 256, 6);
      this.seaCol = [(this.ocean.material.uniforms.uShallow.value as THREE.Color).clone(), (this.ocean.material.uniforms.uDeep.value as THREE.Color).clone()];
    }
    for (let i = 0; i < rings.length; i++) {
      const rr = rings[i];
      for (let s = 0; s < segs; s++) {
        const a = (s / segs) * TAU + (i % 2 ? Math.PI / segs : 0);
        const x = Math.cos(a) * rr;
        const z = Math.sin(a) * rr;
        const y = hAt(x, z, rr);
        const v = i * segs + s;
        pos[v * 3] = x;
        pos[v * 3 + 1] = y;
        pos[v * 3 + 2] = z;
        w.fill(0);
        const inPlay = rr <= R + 0.4;
        const pd = inPlay ? pathD(x, z) : 99;
        const n = Math.sin(x * 0.31 + z * 0.17) * Math.sin(z * 0.23 - x * 0.11);
        if (inPlay) {
          w[TL[b.top]] = 1;
          cc.copy(cTop).multiplyScalar(0.92 + 0.12 * n);
          if ((b.top === 'grass' || b.top === 'forestFloor') && b.ring !== 'candy') {
            if (n > 0.35) w[TL.dryGrass] = (n - 0.35) * 1.4;
            if (n < -0.6) w[TL.dirt] = (-n - 0.6) * 2;
          }
          if (pd < pathW) {
            const k = 1 - pd / pathW;
            w.fill(0);
            const pl = b.paths === 'road' || b.paths === 'metal' ? TL.stone : b.paths === 'candy' ? TL.sand : TL.dirt;
            w[pl] = 1;
            cc.lerp(cPath, Math.min(1, k * 1.6));
          }
          // borda do chão de jogo: mistura com a da praia/barranco
          if (rr > R - 2.5) {
            const k = (rr - (R - 2.5)) / 2.9;
            w[TL[b.edge]] += k * 2;
            cc.lerp(cEdge, k);
          }
        } else if (b.sea) {
          w[TL[b.edge]] = 1;
          cc.copy(cEdge);
          if (y < -0.9) {
            w[TL.sand] = 1;
            cc.multiplyScalar(0.8);
          }
        } else {
          const k = Math.min(1, (rr - R) / 18);
          w[TL[b.edge]] = 1 - k;
          const far = b.ring === 'mountains' ? (y > 22 ? 'snow' : y > 9 ? 'stone' : 'grass') : b.ring === 'dunes' ? 'sand' : b.ring === 'space' ? 'gravel' : b.ring === 'forest' ? 'forestFloor' : b.top === 'snow' ? 'snow' : 'grass';
          w[TL[far as keyof typeof TL]] += k + 0.01;
          cc.copy(cEdge).lerp(far === 'snow' ? cc.set('#f4f8ff') : far === 'stone' ? cc.set('#9a98a5') : cRing, k);
          if (b.ring === 'mountains' && y > 22) cc.set('#f6f9ff');
        }
        setSplat(SP, v, w);
        col[v * 3] = cc.r;
        col[v * 3 + 1] = cc.g;
        col[v * 3 + 2] = cc.b;
      }
    }
    const idx: number[] = [];
    for (let i = 0; i < rings.length - 1; i++)
      for (let s = 0; s < segs; s++) {
        const a0 = i * segs + s;
        const a1 = i * segs + ((s + 1) % segs);
        const b0 = (i + 1) * segs + s;
        const b1 = (i + 1) * segs + ((s + 1) % segs);
        idx.push(a0, a1, b0, a1, b1, b0);
      }
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const furo = <T extends THREE.Material>(m: T): T => (host.kit ? host.kit.mats.cut(m) : m);
    const tm = furo(terrainMaterial({ tier: this.tier }));
    const terr = new THREE.Mesh(geo, tm);
    terr.receiveShadow = true;
    this.group.add(terr);

    // ---- areia que acumula na tempestade ----
    if (b.top === 'sand' || sc.disasters.includes('areia'))
      this.group.add(
        (this.areia = new Areia(furo(terrainMaterial({ tier: this.tier })), host.houses, R, r() * TAU, (g, n) => {
          const cor = new Float32Array(n * 3);
          const sp = splatAttributes(g, n);
          const ws = new Float32Array(NL);
          ws[TL.sand] = 1;
          const c2 = new THREE.Color(b.top === 'sand' ? b.tint : '#d9b888');
          for (let i = 0; i < n; i++) {
            setSplat(sp, i, ws);
            cor.set([c2.r, c2.g, c2.b], i * 3);
          }
          g.setAttribute('color', new THREE.BufferAttribute(cor, 3));
        })).mesh,
      );

    // ---- piso de metal da estação espacial (placas com luzes azuis) ----
    if (b.paths === 'metal') {
      const deck = canvasTex(256, 256, (x) => {
        x.fillStyle = '#5a6488';
        x.fillRect(0, 0, 256, 256);
        for (let r2 = 0; r2 < 4; r2++)
          for (let c2 = 0; c2 < 4; c2++) {
            const v = 120 + Math.round(Math.random() * 30);
            x.fillStyle = `rgb(${v - 20},${v - 10},${v + 30})`;
            x.fillRect(c2 * 64 + 2, r2 * 64 + 2, 60, 60);
            x.fillStyle = 'rgba(255,255,255,.12)';
            x.fillRect(c2 * 64 + 2, r2 * 64 + 2, 60, 6);
            x.fillStyle = '#3a4466';
            for (const [a2, b2] of [
              [8, 8],
              [56, 8],
              [8, 56],
              [56, 56],
            ]) {
              x.beginPath();
              x.arc(c2 * 64 + a2, r2 * 64 + b2, 2.5, 0, TAU);
              x.fill();
            }
          }
        x.fillStyle = '#7ae0ff';
        x.fillRect(0, 126, 256, 4);
        x.fillRect(126, 0, 4, 256);
      });
      deck.repeat.set(R / 4, R / 4);
      const dm = new THREE.Mesh(new THREE.CircleGeometry(R + 0.3, 64), furo(new THREE.MeshStandardMaterial({ map: deck, roughness: 0.45, metalness: 0.55, emissive: 0x2a6aa8, emissiveMap: deck, emissiveIntensity: 0.35 })));
      dm.rotation.x = -Math.PI / 2;
      dm.position.y = 0.012;
      dm.receiveShadow = true;
      this.group.add(dm);
    }
    // ---- cerca da borda (+ colisão invisível: ninguém sai da ilha) ----
    const nPost = Math.round((TAU * R) / 2.4);
    const fenceParts: THREE.BufferGeometry[] = [];
    const fenceCol = b.fence === 'candy' ? '#ff7ac8' : b.fence === 'rail' ? '#d8dce8' : b.fence === 'rock' ? (b.top === 'sand' ? '#b3966e' : '#98938a') : '#c8a070';
    for (let i = 0; i < nPost; i++) {
      const a = (i / nPost) * TAU;
      const x = Math.cos(a) * (R + 0.2);
      const z = Math.sin(a) * (R + 0.2);
      if (blocked(x, z, 0.3)) continue;
      if (b.fence === 'rock') fenceParts.push(colored(natureRock(1 + (i % 7), b.top === 'sand' ? '#b3966e' : '#7a8a5a', 0.4), b.top === 'sand' ? '#bfa078' : '#a09a90', mtx(x, 0, z, a, 1.1, 0.8, 1.1)));
      else if (b.fence !== 'none') {
        fenceParts.push(colored(G.box, fenceCol, mtx(x, 0.55, z, -a, 0.14, 1.1, 0.14)));
        const a2 = ((i + 0.5) / nPost) * TAU;
        fenceParts.push(colored(G.box, b.fence === 'candy' ? (i % 2 ? '#ffffff' : '#ff3d8b') : fenceCol, mtx(Math.cos(a2) * (R + 0.2), 0.8, Math.sin(a2) * (R + 0.2), -a2 + Math.PI / 2, 2.5, 0.09, 0.06)));
        fenceParts.push(colored(G.box, fenceCol, mtx(Math.cos(a2) * (R + 0.2), 0.45, Math.sin(a2) * (R + 0.2), -a2 + Math.PI / 2, 2.5, 0.09, 0.06)));
      }
    }
    if (fenceParts.length) this.addMerged(fenceParts, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), true);
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * TAU;
      const x = Math.cos(a) * (R + 0.6);
      const z = Math.sin(a) * (R + 0.6);
      const half = (TAU * (R + 0.6)) / 28 / 2 + 0.2;
      const ca = Math.abs(Math.cos(a));
      const sa = Math.abs(Math.sin(a));
      host.solid(x - half * sa - 0.4 * ca, -1, z - half * ca - 0.4 * sa, x + half * sa + 0.4 * ca, 2.6, z + half * ca + 0.4 * sa, 0, false, false);
    }

    // ---- horizonte ----
    this.ring(b, r, R);

    // ---- vegetação (fora das casas/caminhos) ----
    const nq = natureQ(this.tier);
    this.blobs = new BlobShadows(this.group, 128, nq.blobAlpha);
    this.blobs.begin();
    // copa colada na câmera (3ª pessoa debaixo de palmeira) some em pontilhado em vez de tapar a tela
    const tmat = nearFade(natureMat({ amp: 0.003, y0: 1.2, rustle: 0.02, wrap: 0.45, gust: this.gust }), 1.6, 4.2);
    const cmat = this.tier >= 2 ? nearFade(leafCardMat({ amp: 0.003, y0: 1.2, rustle: 0.03, gust: this.gust }), 1.6, 4.2) : null;
    const treeK = this.tier <= 0 ? 0.55 : this.tier === 1 ? 0.75 : 1;
    // árvores da vila (planta): espécies em rodízio; o resto aleatório no parque
    const spots: [number, number, number][] = [];
    if (town) for (const t2 of town.trees) if (!blocked(t2.x, t2.z, 1.6) && pathD(t2.x, t2.z) > pathW + 0.4 && Math.hypot(t2.x, t2.z) < R - 3) spots.push([t2.x, t2.z, t2.s]);
    const nb = Math.max(1, b.trees.length);
    b.trees.forEach((sp, si) => {
      // perto: malha completa (lod 0) + tufos de folhas (Médio/Alto); longe: lod 1
      const seed = Math.floor(r() * 99);
      const gN = natureTree({ kind: sp.kind, h: sp.h, trunk: sp.trunk, leaf: sp.leaf, leaf2: sp.leaf2, seed, lod: this.tier <= 0 ? 1 : 0 });
      const gF = natureTree({ kind: sp.kind, h: sp.h, trunk: sp.trunk, leaf: sp.leaf, leaf2: sp.leaf2, seed, lod: 1 });
      const near: [number, number, number, number][] = [];
      const far: [number, number, number, number][] = [];
      if (town) {
        for (let k = si; k < spots.length; k += nb) near.push([spots[k][0], spots[k][1], spots[k][2] * (0.95 + r() * 0.15), r() * TAU]);
      } else {
        const nIn = Math.round(sp.n * 0.35 * treeK);
        for (let k = 0, guard = 0; k < nIn && guard < 300; guard++) {
          const a = r() * TAU;
          const rr = 6 + Math.sqrt(r()) * (R - 9);
          const x = Math.cos(a) * rr;
          const z = Math.sin(a) * rr;
          if (blocked(x, z, 2.2) || pathD(x, z) < pathW + 1 || Math.hypot(x, z) < 5) continue;
          near.push([x, z, 0.8 + r() * 0.4, r() * TAU]);
          k++;
        }
      }
      // tronco que colide
      const dentro = near.length;
      const caixas = near.map(([x, z, sc2]) => host.solid(x - 0.28 * sc2, 0, z - 0.28 * sc2, x + 0.28 * sc2, sp.h * 0.45, z + 0.28 * sc2, 0, false, false));
      // fora da cerca: praia (ilha) ou mata (terra) — sempre sobre o chão
      const nOut = Math.round(sp.n * (b.sea ? 0.5 : 2.2) * treeK);
      for (let k = 0; k < nOut; k++) {
        const a = r() * TAU;
        const rr = b.sea ? R + 1.5 + r() * 3 : R + 3 + r() * (b.ring === 'forest' ? 50 : 30);
        const x = Math.cos(a) * rr;
        const z = Math.sin(a) * rr;
        (rr < R + 7 ? near : far).push([x, z, 0.9 + r() * 0.5, r() * TAU]);
      }
      const put = (g: THREE.BufferGeometry, xf: [number, number, number, number][], mat: THREE.Material, shadow: boolean) => {
        if (!xf.length) return;
        const im = new THREE.InstancedMesh(g, mat, xf.length);
        xf.forEach(([x, z, s2, ry], i) => {
          const rr = Math.hypot(x, z);
          // pé enterrado um pouco (encosta/praia): nunca flutua
          const y = Math.min(hAt(x, z, rr), hAt(x + 0.5, z, Math.hypot(x + 0.5, z)), hAt(x, z + 0.5, Math.hypot(x, z + 0.5))) - 0.08;
          const f = rr < R ? this.copa(g, x, z, s2, host.statics) : s2;
          im.setMatrixAt(i, mtx(x, y, z, ry, f, s2, f));
          if (rr < R + 6) this.blobs!.push(x, y, z, 1.6 * s2);
        });
        im.computeBoundingSphere();
        im.castShadow = shadow && this.tier >= 2;
        im.receiveShadow = true;
        this.group.add(im);
        return im;
      };
      const imN = put(gN, near, tmat, true);
      const novas = imN ? near.slice(0, dentro).map(([x, z, s2], i) => this.registra(imN, i, x, z, s2, sp.h, caixas[i])) : [];
      put(gF, far, tmat, false);
      if (cmat && imN) {
        const cards = natureLeafCards(gN, 5, seed);
        if (cards) {
          const ic = new THREE.InstancedMesh(cards, cmat, near.length);
          for (let i = 0; i < near.length; i++) {
            imN.getMatrixAt(i, M4);
            ic.setMatrixAt(i, M4);
          }
          ic.computeBoundingSphere();
          this.group.add(ic);
          novas.forEach((a, i) => a.im.push([ic, i]));
        }
      }
    });
    // arbustos, flores e pedras (instanciados, tingidos)
    const dmat = natureMat({ amp: 0.004, y0: 0.05, rustle: 0.01, wrap: 0.5, tintGray: true, gust: this.gust });
    const deco = (g: THREE.BufferGeometry, n: number, cols: string[], sc2: number, inside: boolean, mat = dmat) => {
      const items: [number, number, number, number, string][] = [];
      for (let k = 0, guard = 0; k < n && guard < n * 8; guard++) {
        const a = r() * TAU;
        const rr = inside ? 3 + Math.sqrt(r()) * (R - 3.5) : R + 0.8 + r() * (b.sea ? 2.5 : 10);
        const x = Math.cos(a) * rr;
        const z = Math.sin(a) * rr;
        if (inside && (blocked(x, z, 0.8) || pathD(x, z) < pathW)) continue;
        items.push([x, z, sc2 * (0.7 + r() * 0.6), r() * TAU, cols[Math.floor(r() * cols.length)]]);
        k++;
      }
      if (!items.length) return;
      const im = new THREE.InstancedMesh(g, mat, items.length);
      const c = new THREE.Color();
      items.forEach(([x, z, s, ry, cl], i) => {
        im.setMatrixAt(i, mtx(x, hAt(x, z, Math.hypot(x, z)), z, ry, s, s, s));
        im.setColorAt(i, c.set(cl));
      });
      im.computeBoundingSphere();
      im.receiveShadow = true;
      this.group.add(im);
    };
    const dk = this.tier <= 0 ? 0.5 : this.tier === 1 ? 0.75 : 1;
    if (b.bushes.length) {
      deco(natureBush(3, this.tier <= 1 ? 1 : 0), Math.round(16 * dk), b.bushes, 1.1, true);
      deco(natureBush(7, 1), Math.round(26 * dk), b.bushes, 1.4, false);
    }
    if (b.flowers) deco(natureFlowers(5), Math.round(30 * dk), ['#ffffff', '#ffe14d', '#ff7ac8', '#9b5de5'], 1, true);
    // pedras: grão, musgo e pé misturado ao chão do bioma
    const rmat = natureMat({ tintGray: true, rock: true });
    setNatureSoil(b.tint, 0.85);
    const wetB = b.top === 'grass' || b.top === 'forestFloor';
    for (const [sd, n] of [[4, 6], [9, 5]] as const) deco(natureBoulder(sd, { mossK: wetB ? 0.75 : 0, lod: this.tier <= 1 ? 1 : 0 }), Math.round(n * dk), ['#a39d92', '#8f897f'], 0.7, true, rmat);
    this.blobs.end();
    // ---- grama de lâminas (Médio/Alto) ----
    if (b.grass && nq.grass) {
      const base = verde(b);
      const src: GrassSource = {
        height: (x, z) => hAt(x, z, Math.hypot(x, z)),
        cell: (x, z, out) => {
          const rr = Math.hypot(x, z);
          if (rr > R - 0.5) return 0;
          if (blocked(x, z, 0.4) || pathD(x, z) < pathW + 0.3) return 0;
          out[0] = base.r * 0.55;
          out[1] = base.g * 0.62;
          out[2] = base.b * 0.4;
          out[3] = 0.85;
          return 0.9;
        },
      };
      this.grass = new GrassField(this.group, src, nq.grass, { width: 1.3, height: 0.8 });
      furo(this.grass.mat);
    }
    // ---- adereços ----
    this.props(b, r, host, R, blocked, pathD, pathW);
  }

  /** copa que não entra em parede: quanto a copa (raio da malha) cabe entre o tronco e a construção mais perto */
  private copa(g: THREE.BufferGeometry, x: number, z: number, k: number, boxes: readonly { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number; ground?: boolean }[]): number {
    if (!g.boundingBox) g.computeBoundingBox();
    const b = g.boundingBox!;
    const raio = Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z) + 0.25;
    let d = 99;
    for (const s of boxes) {
      if (s.ground || s.y1 < 2.4 || s.y1 - s.y0 > 12) continue;
      const q = Math.hypot(Math.max(s.x0 - x, 0, x - s.x1), Math.max(s.z0 - z, 0, z - s.z1));
      if (q > 0.5) d = Math.min(d, q);
    }
    return Math.min(k, Math.max(0.42, (d - 0.1) / raio));
  }
  areia: Areia | null = null;
  private poeira = '';
  /** véu no céu: na tempestade de areia (ou cinza) o céu fica da cor da poeira, não azul com nuvem */
  private veu: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial> | null = null;
  private veuK(k: number, cam: THREE.PerspectiveCamera): void {
    if (k < 0.02) {
      if (this.veu) this.veu.visible = false;
      return;
    }
    if (!this.veu) {
      const g = new THREE.SphereGeometry(1, 24, 14, 0, TAU, 0, 1.75);
      const P = g.getAttribute('position');
      const c = new Float32Array(P.count * 4);
      for (let i = 0; i < P.count; i++) c.set([1, 1, 1, 1 - 0.45 * Math.max(0, P.getY(i)) ** 1.3], i * 4);
      g.setAttribute('color', new THREE.BufferAttribute(c, 4));
      const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.BackSide, depthWrite: false, fog: false });
      this.veu = new THREE.Mesh(g, m);
      this.veu.frustumCulled = false;
      this.veu.renderOrder = -20;
      this.scene.add(this.veu);
    }
    this.veu.visible = true;
    this.veu.position.copy(cam.position);
    this.veu.scale.setScalar(cam.far * 0.92);
    this.veu.material.opacity = Math.min(1, k * 1.5);
    const f = this.scene.fog as THREE.FogExp2 | null;
    if (f) this.veu.material.color.copy(f.color);
  }
  private oasis: Water | null = null;
  /** poço de oásis: água rasa parada, beira de pedra e areia molhada, juncos em volta */
  private fazOasis(x: number, z: number, R0: number, r: () => number): void {
    const w = (this.oasis = Water.lake(this.gfx.quality, this.gfx.sky, { radius: R0, segments: this.tier <= 0 ? 12 : 26, amplitude: 0.03, rough: 0.3, depth: 1.1, shore: 0.3, look: { ...FLUIDS.water, shallow: '#4f9c94', deep: '#1d5a5c' } }));
    w.mesh.position.set(x, 0.035, z);
    this.scene.add(w.mesh);
    const areia = new THREE.Mesh(new THREE.RingGeometry(R0 - 0.3, R0 + 1.3, 48, 3), new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    const ps = areia.geometry.getAttribute('position') as THREE.BufferAttribute;
    const cor = new Float32Array(ps.count * 4);
    for (let i = 0; i < ps.count; i++) {
      const d = Math.hypot(ps.getX(i), ps.getY(i));
      cor.set([0.26, 0.18, 0.1, Math.max(0, 0.75 * (1 - (d - R0) / 1.25))], i * 4);
    }
    areia.geometry.setAttribute('color', new THREE.BufferAttribute(cor, 4));
    areia.geometry.rotateX(-Math.PI / 2);
    areia.position.set(x, 0.014, z);
    areia.receiveShadow = true;
    this.group.add(areia);
    const put = (g: THREE.BufferGeometry, m: THREE.Material, n: number, rr: number, s: number, cs: string[], y = 0) => {
      const im = new THREE.InstancedMesh(g, m, n);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + r() * 0.35;
        const d = rr + (r() - 0.5) * 0.5;
        const k = s * (0.6 + r() * 0.8);
        im.setMatrixAt(i, mtx(x + Math.cos(a) * d, y, z + Math.sin(a) * d, r() * TAU, k, k, k));
        im.setColorAt(i, TC.set(cs[i % cs.length]));
      }
      im.computeBoundingSphere();
      im.castShadow = this.tier >= 2;
      im.receiveShadow = true;
      this.group.add(im);
    };
    put(natureBoulder(6, { mossK: 0.25, lod: 1 }), natureMat({ tintGray: true, rock: true }), 20, R0 + 0.12, 0.3, ['#b09a7c', '#9a8468', '#c0ab8c'], -0.04);
    put(natureBush(4, 1), natureMat({ amp: 0.006, y0: 0.05, rustle: 0.012, wrap: 0.5, tintGray: true, gust: this.gust }), 13, R0 + 0.75, 0.55, ['#7f9a4a', '#93a458', '#6d8a42']);
  }
  arvores: Arvore[] = [];
  private registra(im: THREE.InstancedMesh, i: number, x: number, z: number, s: number, h: number, box: Caixa | null): Arvore {
    const rest = new THREE.Matrix4();
    im.getMatrixAt(i, rest);
    const a: Arvore = { x, y: rest.elements[13], z, h: h * s, s, im: [[im, i]], rest, box, st: 0, t: 0, ang: 0, om: 0 };
    this.arvores.push(a);
    return a;
  }
  /** fogo sobe pela árvore, a copa escurece e seca, o tronco cede e tomba para (dx, dz) */
  queima(a: Arvore): void {
    if (a.st === 0) {
      a.st = 1;
      a.t = 0;
    }
  }
  stepArvores(dt: number): void {
    for (const a of this.arvores) {
      if (a.st === 0 || a.st === 3) continue;
      a.t += dt;
      const k = Math.min(1, a.t / 3.2);
      if (a.st === 1 && a.t > 3.4) {
        a.st = 2;
        a.om = 0.12;
        if (a.box) a.box.y0 = (a.box.y1 = -59) - 1;
      }
      if (a.st === 2) {
        a.om += 2.1 * Math.sin(a.ang + 0.06) * dt;
        a.ang += a.om * dt;
        if (a.ang > 1.48) {
          a.ang = 1.48;
          if (a.om > 0.3) a.om *= -0.18;
          if (a.t > 9) a.st = 3;
        }
      }
      const d = Math.atan2(a.z, a.x) + 1.1;
      TQ.setFromAxisAngle(TV.set(Math.sin(d), 0, -Math.cos(d)), a.ang);
      TM.makeTranslation(a.x, a.y, a.z).multiply(TM2.makeRotationFromQuaternion(TQ)).multiply(TM2.makeTranslation(-a.x, -a.y, -a.z)).multiply(a.rest);
      a.im.forEach(([im, i], q) => {
        // os tufos de folha queimam e somem; a malha fica preta
        M4.copy(TM);
        if (q > 0) M4.scale(TV.setScalar(Math.max(0.001, 1 - k * 1.15)));
        im.setMatrixAt(i, M4);
        im.instanceMatrix.needsUpdate = true;
        const novo = !im.instanceColor;
        if (novo) for (let j = 0; j < im.count; j++) im.setColorAt(j, TC.setHex(0xffffff));
        im.setColorAt(i, TC.setRGB(1 - 0.9 * k, 1 - 0.94 * k, 1 - 0.95 * k));
        im.instanceColor!.needsUpdate = true;
        if (novo) (im.material as THREE.Material).needsUpdate = true;
        im.frustumCulled = false;
      });
    }
  }

  /** casas fechadas: a mesma planta seca (gfx) recorta o mar, a lâmina e a frente da onda */
  private secoAgua: Water | null = null;
  private secoPlanta: ReturnType<Water['addDeckMask']> | null = null;
  private secoChave = '';
  casasSecas(l: { x0: number; z0: number; x1: number; z1: number }[]): void {
    const k = l.map((q) => q.x0.toFixed(1) + q.z0.toFixed(1)).join();
    if (k === this.secoChave) return;
    this.secoChave = k;
    if (!this.secoPlanta) {
      if (!l.length) return;
      const w = this.ocean ?? (this.secoAgua = Water.lake(this.gfx.quality, this.gfx.sky, { radius: 1, segments: 4 }));
      this.secoPlanta = w.addDeckMask({ cols: 136, rows: 136, cell: 0.5, bottom: -3, top: 7.2, sink: null, foam: 0.9 });
      for (const m of [this.fluidMat, this.fluidTopMat]) for (const u of ['uDeckN', 'uDeckM', 'uDeckR', 'uDeckY', 'uDeckS', 'uDeck0', 'uDeck1']) m.uniforms[u] = w.material.uniforms[u];
    }
    const planta = this.secoPlanta!;
    planta.enabled = l.length > 0;
    planta.setCells((c, r) => {
      const x = -34 + (c + 0.5) * 0.5;
      const z = -34 + (r + 0.5) * 0.5;
      return l.some((q) => x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1);
    });
  }

  /** cidade: o mapa traz chão, prédios e horizonte prontos; aqui entram céu, árvores e canteiros */
  buildCity(sc: Scenario, r: () => number, host: Pick<EnvHost, 'solid' | 'statics'>, c: { trees: [number, number, number, number][]; beds: [number, number, number][] }): void {
    this.clear();
    this.biome = { ...biomeOf(sc.map.id), sea: false };
    const tn = sc.tune;
    this.tod = tn?.night || tn?.fog ? 0.89 : this.biome.tod;
    this.applyBiomeSky();
    this.gfx.sky.setGround('#8b8478');
    this.city = true;
    this.wxKey = -1;
    this.hAt = () => 0;
    const tmat = nearFade(natureMat({ amp: 0.003, y0: 1.2, rustle: 0.02, wrap: 0.45, gust: this.gust }), 1.9, 2.7);
    const cmat = this.tier >= 2 ? nearFade(leafCardMat({ amp: 0.003, y0: 1.2, rustle: 0.03, gust: this.gust }), 1.9, 2.7) : null;
    const nq = natureQ(this.tier);
    this.blobs = new BlobShadows(this.group, 64, nq.blobAlpha);
    this.blobs.begin();
    const KS2 = this.biome.trees.length ? this.biome.trees : [{ kind: 'oak', h: 6, trunk: '#6b4a30', leaf: '#4c8238', leaf2: '#7fae4c', n: 1 } as Biome['trees'][number]];
    const by = KS2.map(() => [] as [number, number, number, number][]);
    c.trees.forEach((t2, i) => by[i % KS2.length].push(t2));
    KS2.forEach((sp, si) => {
      const xs = by[si];
      if (!xs.length) return;
      const seed = Math.floor(r() * 99);
      const g = natureTree({ kind: sp.kind, h: sp.h, trunk: sp.trunk, leaf: sp.leaf, leaf2: sp.leaf2, seed, lod: this.tier <= 0 ? 1 : 0 });
      const im = new THREE.InstancedMesh(g, tmat, xs.length);
      const novas = xs.map(([x, y, z, k], i) => {
        const f = this.copa(g, x, z, k, host.statics);
        im.setMatrixAt(i, mtx(x, y - 0.03, z, r() * TAU, f, k, f));
        const cx = host.solid(x - 0.24 * k, y, z - 0.24 * k, x + 0.24 * k, y + sp.h * k * 0.42, z + 0.24 * k, 0, false, false);
        this.blobs!.push(x, y, z, 1.7 * k);
        return this.registra(im, i, x, z, k, sp.h, cx);
      });
      im.computeBoundingSphere();
      im.castShadow = this.tier >= 2;
      im.receiveShadow = true;
      this.group.add(im);
      const cards = cmat ? natureLeafCards(g, 5, seed) : null;
      if (cards) {
        const ic = new THREE.InstancedMesh(cards, cmat!, xs.length);
        for (let i = 0; i < xs.length; i++) {
          im.getMatrixAt(i, M4);
          ic.setMatrixAt(i, M4);
        }
        ic.computeBoundingSphere();
        this.group.add(ic);
        novas.forEach((a, i) => a.im.push([ic, i]));
      }
    });
    this.blobs.end();
    // canteiros: capim baixo, arbustos e flores
    const dmat = natureMat({ amp: 0.004, y0: 0.05, rustle: 0.01, wrap: 0.5, tintGray: true, gust: this.gust });
    const deco = (g: THREE.BufferGeometry, n: number, cols: string[], sc2: number, rim: boolean) => {
      const im = new THREE.InstancedMesh(g, dmat, n * c.beds.length);
      const cc = new THREE.Color();
      let k = 0;
      for (const [x, z, h] of c.beds)
        for (let i = 0; i < n; i++, k++) {
          const u = rim ? (i / n) * TAU : r() * TAU;
          const q = rim ? h * 0.86 : h * (0.25 + 0.6 * r());
          const px = rim ? Math.max(-q, Math.min(q, Math.cos(u) * q * 1.4)) : Math.cos(u) * q;
          const pz = rim ? Math.max(-q, Math.min(q, Math.sin(u) * q * 1.4)) : Math.sin(u) * q;
          const s = sc2 * (0.75 + r() * 0.5);
          im.setMatrixAt(k, mtx(x + px, 0.44, z + pz, r() * TAU, s, s, s));
          im.setColorAt(k, cc.set(cols[Math.floor(r() * cols.length)]));
        }
      im.computeBoundingSphere();
      im.receiveShadow = true;
      this.group.add(im);
    };
    const lo = this.tier <= 0;
    deco(natureBush(3, this.tier <= 1 ? 1 : 0), lo ? 6 : 11, ['#5f8f3e', '#4f7f38', '#7aa348'], 0.42, true);
    deco(natureBush(8, 1), lo ? 7 : 16, ['#7fa04a', '#6b9440', '#8fae58'], 0.3, false);
    deco(natureFlowers(5), lo ? 5 : 12, ['#ffffff', '#ffd84a', '#ff7ac8', '#c65a4a'], 0.85, true);
  }

  private addMerged(parts: THREE.BufferGeometry[], mat: THREE.Material, shadow: boolean): THREE.Mesh | null {
    if (!parts.length) return null;
    const m = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    if (!m) return null;
    m.computeVertexNormals();
    const mesh = new THREE.Mesh(m, mat);
    mesh.castShadow = shadow && this.tier >= 2;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    return mesh;
  }

  /** adereços da vila (planta): ruas asfaltadas, postes, carros estacionados, placas, caixas de correio, cercas */
  private townProps(b: Biome, r: () => number, host: EnvHost, town: TownPlan, R: number, blocked: (x: number, z: number, m?: number) => boolean, pathD: (x: number, z: number) => number, pathW: number): void {
    const parts: THREE.BufferGeometry[] = [];
    const lamps: THREE.BufferGeometry[] = [];
    const accents = ['#ff5a5a', '#3f8cff', '#ffd23f', '#4fc36f', '#9b5de5', '#ff9a3a'];
    const put = (kind: string, x: number, z: number, ry: number, into = parts) => {
      const g = propGeo(kind, r, accents[Math.floor(r() * accents.length)]);
      if (!g) return false;
      g.applyMatrix4(mtx(x, this.hAt(x, z), z, ry));
      into.push(g);
      return true;
    };
    // ---- ruas: faixa de asfalto com meio-fio e faixa central tracejada (sem brigar no cruzamento) ----
    if (b.paths === 'road' || b.paths === 'candy') {
      const road = b.paths === 'road';
      const tex = canvasTex(64, 256, (x) => {
        x.fillStyle = road ? '#4a4d57' : '#ffd0e6';
        x.fillRect(0, 0, 64, 256);
        for (let i = 0; i < 700; i++) {
          const v = road ? 60 + Math.random() * 40 : 220 + Math.random() * 30;
          x.fillStyle = road ? `rgba(${v},${v},${v + 6},.35)` : `rgba(255,${v},${v},.3)`;
          x.fillRect(Math.random() * 64, Math.random() * 256, 2, 2);
        }
        x.fillStyle = road ? '#f2d24a' : '#ffffff';
        x.fillRect(29, 20, 6, 96);
        x.fillRect(29, 148, 6, 96);
      });
      const rm = new THREE.MeshStandardMaterial({ map: tex, roughness: road ? 0.88 : 0.6 });
      const curb: THREE.BufferGeometry[] = [];
      const hor = town.streets.filter((s) => s.z0 === s.z1);
      for (const s of town.streets) {
        const alongX = s.z0 === s.z1;
        const a0 = alongX ? Math.min(s.x0, s.x1) : Math.min(s.z0, s.z1);
        const a1 = alongX ? Math.max(s.x0, s.x1) : Math.max(s.z0, s.z1);
        // trechos: a avenida (norte–sul) para nas ruas leste–oeste
        let cuts: [number, number][] = [[a0, a1]];
        if (!alongX)
          for (const h of hor) {
            if (s.x0 < Math.min(h.x0, h.x1) || s.x0 > Math.max(h.x0, h.x1)) continue;
            const c0 = h.z0 - h.hw;
            const c1 = h.z0 + h.hw;
            cuts = cuts.flatMap(([u0, u1]): [number, number][] => (c1 <= u0 || c0 >= u1 ? [[u0, u1]] : ([[u0, c0], [c1, u1]] as [number, number][]).filter(([p, q]) => q - p > 0.2)));
          }
        for (const [u0, u1] of cuts) {
          // corta onde sai da ilha
          const L = u1 - u0;
          const g = new THREE.PlaneGeometry(s.hw * 2, L);
          g.rotateX(-Math.PI / 2);
          const uv = g.getAttribute('uv') as THREE.BufferAttribute;
          for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * (L / 6));
          if (alongX) g.rotateY(Math.PI / 2);
          const cx = alongX ? (u0 + u1) / 2 : s.x0;
          const cz = alongX ? s.z0 : (u0 + u1) / 2;
          g.translate(cx, 0.015, cz);
          const mesh = new THREE.Mesh(g, rm);
          mesh.receiveShadow = true;
          this.group.add(mesh);
          if (road)
            for (const sd of [-1, 1]) {
              const ox = alongX ? 0 : sd * (s.hw + 0.09);
              const oz = alongX ? sd * (s.hw + 0.09) : 0;
              curb.push(colored(G.box, '#c9c6c0', mtx(cx + ox, 0.05, cz + oz, 0, alongX ? L : 0.18, 0.1, alongX ? 0.18 : L)));
            }
        }
      }
      // tira o meio-fio que passa dentro da outra rua / fora da ilha
      if (curb.length) this.addMerged(curb, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), false);
    }
    // ---- postes ----
    for (const L of town.lamps) if (Math.hypot(L.x, L.z) < R - 2 && !blocked(L.x, L.z, 0.4)) {
      // braço do poste aponta para a rua
      const ry = L.ry === 0 ? -Math.PI / 2 : Math.PI;
      if (put('lamp', L.x, L.z, ry, lamps)) host.solid(L.x - 0.1, 0, L.z - 0.1, L.x + 0.1, 3.2, L.z + 0.1, 0, false, false);
    }
    // ---- carros estacionados (cidade/vila/porto) ----
    if (b.props.includes('car') && !host.kit)
      for (const P of town.parking) {
        if (r() < 0.25 || blocked(P.x, P.z, 1.2)) continue;
        if (put('car', P.x, P.z, P.ry + (r() < 0.5 ? 0 : Math.PI))) host.solid(P.x - 1.8, 0, P.z - 0.85, P.x + 1.8, 1.3, P.z + 0.85, 0, false, false);
      }
    // ---- caixas de correio e placas ----
    if (b.paths !== 'metal') for (const M of town.mail) if (!blocked(M.x, M.z, 0.2)) put('mailbox', M.x, M.z, M.ry);
    for (const S of town.signs) {
      if (blocked(S.x, S.z, 0.3) || Math.hypot(S.x, S.z) > R - 2) continue;
      const g = signGeo(S.kind, b);
      g.applyMatrix4(mtx(S.x, this.hAt(S.x, S.z), S.z, S.ry));
      parts.push(g);
      host.solid(S.x - 0.12, 0, S.z - 0.12, S.x + 0.12, 2.4, S.z + 0.12, 0, false, false);
    }
    // ---- praça: bancos + canteiro redondo de flores no meio ----
    for (const B of town.benches) if (b.ring !== 'dunes' && !blocked(B.x, B.z, 0.5)) put('bench', B.x, B.z, B.ry);
    if (b.ring === 'dunes') this.fazOasis(town.plaza.x, town.plaza.z, town.plaza.r * 0.72, r);
    else {
      const pz = town.plaza;
      parts.push(colored(G.cyl, '#c9c2b4', mtx(pz.x, 0.12, pz.z, 0, 3.2, 0.24, 3.2)));
      parts.push(colored(G.cyl, '#5a3a26', mtx(pz.x, 0.25, pz.z, 0, 2.8, 0.06, 2.8)));
      // canteiro: flores de verdade, com folhagem por baixo (eram bolas coloridas)
      const bed = (g: THREE.BufferGeometry, n: number, rr: number, s: number, cols: string[]) => {
        const im = new THREE.InstancedMesh(g, natureMat({ amp: 0.004, y0: 0.05, rustle: 0.01, wrap: 0.5, tintGray: true }), n);
        const c = new THREE.Color();
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + (i % 2) * 0.12;
          const q = rr * (0.82 + ((i * 7) % 5) * 0.08);
          im.setMatrixAt(i, mtx(pz.x + Math.cos(a) * q, 0.27, pz.z + Math.sin(a) * q, a * 3, s * (0.85 + ((i * 3) % 4) * 0.1), s, s));
          im.setColorAt(i, c.set(cols[i % cols.length]));
        }
        im.computeBoundingSphere();
        this.group.add(im);
      };
      bed(natureBush(4, 1), 9, 0.8, 0.42, ['#6f9440', '#7fa24a']);
      bed(natureFlowers(5), 18, 1.1, 1, ['#ff7ac8', '#ffe14d', '#ffffff', '#ff5a5a']);
      parts.push(colored(G.cyl6, '#f4f0ea', mtx(pz.x, 0.9, pz.z, 0, 0.26, 1.5, 0.26)));
      parts.push(colored(G.sph, '#ffd23f', mtx(pz.x, 1.75, pz.z, 0, 0.55, 0.55, 0.55)));
      host.solid(pz.x - 1.5, 0, pz.z - 1.5, pz.x + 1.5, 0.24, pz.z + 1.5, 0, false, false);
    }
    // ---- cercas dos quintais (com colisão baixa: dá para pular) ----
    if (b.fence !== 'none') {
      const fc = b.fence === 'candy' ? '#ff7ac8' : b.fence === 'rail' ? '#d8dce8' : b.fence === 'rock' ? '#a8a49a' : b.facade === 'plaster' ? '#f6f2ea' : '#c8a070';
      const fparts: THREE.BufferGeometry[] = [];
      const pedras: [number, number, number, number, number][] = [];
      for (const F of town.fences) {
        const L = Math.hypot(F.x1 - F.x0, F.z1 - F.z0);
        if (L < 0.5) continue;
        const ux = (F.x1 - F.x0) / L;
        const uz = (F.z1 - F.z0) / L;
        const ry = Math.atan2(-uz, ux);
        const mx = (F.x0 + F.x1) / 2;
        const mz = (F.z0 + F.z1) / 2;
        if (b.fence === 'rock') {
          // muro seco: pedras empilhadas em duas fiadas
          const np = Math.max(2, Math.round(L / 0.5));
          for (let y = 0; y < 2; y++) for (let k = 0; k < np; k++) pedras.push([F.x0 + ux * (k + 0.5 + y * 0.5 * (k < np - 1 ? 1 : 0)) * (L / np), y * 0.34 - 0.03, F.z0 + uz * (k + 0.5 + y * 0.5 * (k < np - 1 ? 1 : 0)) * (L / np), r() * TAU, 0.36 + r() * 0.1 - y * 0.06]);
        } else if (b.fence === 'hedge') {
          fparts.push(colored(G.box, '#4a8a3a', mtx(mx, 0.35, mz, ry, L, 0.7, 0.4)));
        } else {
          // tábuas verticais (pontudas pela altura alternada) + 2 travessas + mourões
          // Mínimo: só mourões e travessas (bem menos triângulos)
          const n = Math.max(2, Math.round(L / (this.tier <= 0 ? 1.2 : 0.24)));
          for (let k = 0; k <= n; k++) {
            const t2 = k / n;
            const post = this.tier <= 0 || k % 5 === 0;
            fparts.push(colored(G.box, b.fence === 'candy' && k % 2 ? '#ffffff' : fc, mtx(F.x0 + ux * L * t2, post ? 0.5 : 0.42 + (k % 2) * 0.04, F.z0 + uz * L * t2, ry, post ? 0.11 : 0.09, post ? 1.0 : 0.84 + (k % 2) * 0.08, post ? 0.11 : 0.035)));
          }
          for (const y of [0.3, 0.68]) fparts.push(colored(G.box, fc, mtx(mx, y, mz, ry, L, 0.07, 0.05)));
        }
        const hx = Math.abs(ux) * L * 0.5 + 0.08;
        const hz = Math.abs(uz) * L * 0.5 + 0.08;
        host.solid(mx - hx, 0, mz - hz, mx + hx, 0.9, mz + hz, 0, false, false);
      }
      const fmat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
      this.addMerged(fparts, fmat, true);
      if (pedras.length) {
        const im = new THREE.InstancedMesh(natureBoulder(6, { mossK: 0, lod: 1 }), natureMat({ tintGray: true, rock: true }), pedras.length);
        const cs = b.top === 'sand' ? ['#c4a780', '#b0926c', '#d0b790'] : ['#a39d92', '#8f897f', '#b0aa9e'];
        pedras.forEach(([x, y, z, ry, s], i) => {
          im.setMatrixAt(i, mtx(x, y, z, ry, s, s * 0.8, s));
          im.setColorAt(i, TC.set(cs[(i * 5) % 3]));
        });
        im.computeBoundingSphere();
        im.castShadow = this.tier >= 2;
        im.receiveShadow = true;
        this.group.add(im);
      }
    }
    // ---- adereços do bioma (feno, caixotes, guarda-sol...) no parque e nos cantos ----
    const extra = b.props.filter((k) => k !== 'car' && k !== 'lamp' && k !== 'bench' && k !== 'mailbox' && k !== 'fence');
    const n = extra.length ? (this.tier <= 0 ? 6 : 10) : 0;
    for (let i = 0, guard = 0; i < n && guard < 300; guard++) {
      const kind = extra[Math.floor(r() * extra.length)];
      const a = r() * TAU;
      const rr = 6 + Math.sqrt(r()) * (R - 9);
      const x = Math.cos(a) * rr;
      const z = Math.sin(a) * rr;
      const big = kind === 'igloo' || kind === 'crates';
      if (blocked(x, z, big ? 2.2 : 1.1) || pathD(x, z) < pathW + 0.8) continue;
      if (Math.hypot(x - town.plaza.x, z - town.plaza.z) < town.plaza.r + 1) continue;
      if (!put(kind, x, z, r() * TAU, kind === 'light' ? lamps : parts)) continue;
      if (kind === 'crates' || kind === 'hay' || kind === 'igloo' || kind === 'gumdrop') host.solid(x - 0.6, 0, z - 0.6, x + 0.6, kind === 'gumdrop' ? 0.7 : 0.9, z + 0.6, 0, false, false);
      i++;
    }
    this.addMerged(parts, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.05 }), true);
    if (lamps.length) {
      const lm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, emissive: 0xffd88a, emissiveIntensity: 0 });
      this.litMats.push(lm);
      this.addMerged(lamps, lm, true);
    }
  }

  private props(b: Biome, r: () => number, host: EnvHost, R: number, blocked: (x: number, z: number, m?: number) => boolean, pathD: (x: number, z: number) => number, pathW: number): void {
    if (host.town) return this.townProps(b, r, host, host.town, R, blocked, pathD, pathW);
    const parts: THREE.BufferGeometry[] = [];
    const lamps: THREE.BufferGeometry[] = [];
    const accents = ['#ff5a5a', '#3f8cff', '#ffd23f', '#4fc36f', '#9b5de5', '#ff9a3a'];
    const n = Math.round((this.tier <= 0 ? 10 : 16) * (b.props.length ? 1 : 0));
    for (let i = 0, guard = 0; i < n && guard < 400; guard++) {
      const kind = b.props[Math.floor(r() * b.props.length)];
      const a = r() * TAU;
      const big = kind === 'car' || kind === 'igloo' || kind === 'crates';
      const rr = 4 + Math.sqrt(r()) * (R - 6);
      let x = Math.cos(a) * rr;
      let z = Math.sin(a) * rr;
      // carros e postes na beira das ruas/caminhos
      if ((kind === 'car' || kind === 'lamp') && host.houses.length) {
        const h = host.houses[Math.floor(r() * host.houses.length)];
        const t2 = 0.3 + r() * 0.5;
        const px = h.x * t2;
        const pz = (h.z - h.d / 2 - 1.2) * t2;
        const l = Math.hypot(h.x, h.z - h.d / 2 - 1.2) || 1;
        const off = (pathW + (kind === 'car' ? 1.4 : 0.6)) * (r() < 0.5 ? -1 : 1);
        x = px + (-(h.z - h.d / 2 - 1.2) / l) * off;
        z = pz + (h.x / l) * off;
      }
      if (blocked(x, z, big ? 2.2 : 1) || (kind !== 'car' && kind !== 'lamp' && pathD(x, z) < pathW + 0.5) || Math.hypot(x, z) > R - 2 || Math.hypot(x, z) < 3) continue;
      const g = propGeo(kind, r, accents[Math.floor(r() * accents.length)]);
      if (!g) continue;
      const ry = kind === 'car' ? Math.atan2(x, z) + Math.PI / 2 + (r() < 0.5 ? 0 : Math.PI) : r() * TAU;
      g.applyMatrix4(mtx(x, 0, z, ry));
      (kind === 'lamp' || kind === 'light' ? lamps : parts).push(g);
      // colisão: os grandes viram obstáculo/plataforma
      if (kind === 'car') {
        const c = Math.abs(Math.cos(ry));
        const s = Math.abs(Math.sin(ry));
        const hx = 0.85 * c + 1.8 * s;
        const hz = 0.85 * s + 1.8 * c;
        host.solid(x - hx, 0, z - hz, x + hx, 1.3, z + hz, 0, false, false);
      } else if (kind === 'crates' || kind === 'hay' || kind === 'igloo' || kind === 'gumdrop') host.solid(x - 0.6, 0, z - 0.6, x + 0.6, kind === 'gumdrop' ? 0.7 : 0.9, z + 0.6, 0, false, false);
      i++;
    }
    this.addMerged(parts, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.05 }), true);
    // postes: haste + lâmpada que acende de noite
    if (lamps.length) {
      const lm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, emissive: 0xffd88a, emissiveIntensity: 0 });
      this.litMats.push(lm);
      this.addMerged(lamps, lm, true);
    }
  }

  /** horizonte: prédios, montanhas, dunas, floresta, doces, estação espacial ou só mar */
  private ring(b: Biome, r: () => number, R: number): void {
    if (b.ring === 'city') {
      // prédios com janelas (instanciados em 1 desenho)
      const n = this.tier <= 0 ? 40 : 70;
      const mat = new THREE.MeshStandardMaterial({ map: windowTex(), roughness: 0.7, emissive: 0xffe2a0, emissiveIntensity: 0, emissiveMap: windowTex() });
      this.litMats.push(mat);
      const g = new THREE.BoxGeometry(1, 1, 1);
      g.translate(0, 0.5, 0);
      const im = new THREE.InstancedMesh(g, mat, n);
      const c = new THREE.Color();
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + r() * 0.05;
        const rr = (b.sea ? R + 30 : R + 14) + r() * 40;
        const w = 6 + r() * 8;
        const h = 12 + r() * 36;
        im.setMatrixAt(i, mtx(Math.cos(a) * rr, b.sea ? -2 : 0, Math.sin(a) * rr, -a, w, h, w));
        im.setColorAt(i, c.set(['#e8ecf4', '#f4e8d8', '#d8e4f8', '#f0d8d8', '#d8f0e4'][i % 5]));
      }
      im.computeBoundingSphere();
      this.group.add(im);
      // prédios em escala de UV: textura repete por andares
      mat.map!.repeat.set(1, 1);
    } else if (b.ring === 'mountains') {
      const n = 14;
      const parts: THREE.BufferGeometry[] = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + r() * 0.2;
        const rr = 150 + r() * 60;
        const h = 45 + r() * 50;
        const g = new THREE.ConeGeometry(30 + r() * 25, h, 7, 3);
        const pos = g.getAttribute('position') as THREE.BufferAttribute;
        const cl = new Float32Array(pos.count * 3);
        const cr = new THREE.Color();
        for (let k = 0; k < pos.count; k++) {
          const yy = pos.getY(k) / h + 0.5;
          pos.setX(k, pos.getX(k) * (0.85 + 0.3 * Math.sin(k * 7.1)));
          cr.set(yy > 0.62 ? '#f6f9ff' : yy > 0.3 ? '#8a8aa0' : '#5a7a5a');
          cl[k * 3] = cr.r;
          cl[k * 3 + 1] = cr.g;
          cl[k * 3 + 2] = cr.b;
        }
        g.setAttribute('color', new THREE.BufferAttribute(cl, 3));
        g.translate(Math.cos(a) * rr, h / 2 - 4, Math.sin(a) * rr);
        g.deleteAttribute('uv');
        parts.push(g.toNonIndexed());
        g.dispose();
      }
      this.addMerged(parts, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }), false);
    } else if (b.ring === 'candy') {
      const parts: THREE.BufferGeometry[] = [];
      const cols = ['#ffb8e0', '#9fe8ff', '#ffe680', '#c8a8ff', '#a8f0c0'];
      for (let i = 0; i < 26; i++) {
        const a = r() * TAU;
        const rr = R + 22 + r() * 60;
        const s = 6 + r() * 12;
        parts.push(colored(G.sph, cols[i % cols.length], mtx(Math.cos(a) * rr, -2, Math.sin(a) * rr, 0, s * 2, s * 1.6, s * 2)));
        if (i % 3 === 0) {
          parts.push(colored(G.cyl6, '#ffffff', mtx(Math.cos(a) * rr, s, Math.sin(a) * rr, 0, 0.6, s * 3, 0.6)));
          parts.push(colored(G.cyl, cols[(i + 2) % cols.length], mtx(Math.cos(a) * rr, s * 2.5, Math.sin(a) * rr, a, s * 1.4, 1.2, s * 1.4, Math.PI / 2)));
        }
      }
      this.addMerged(parts, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }), false);
    } else if (b.ring === 'space') {
      // módulos da estação, domos e um planeta no céu
      const parts: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU;
        const rr = R + 10 + r() * 20;
        const x = Math.cos(a) * rr;
        const z = Math.sin(a) * rr;
        if (i % 2) parts.push(colored(G.sph, '#c8d2e8', mtx(x, 0, z, 0, 10 + r() * 6, 8 + r() * 6, 10 + r() * 6)));
        else parts.push(colored(G.cyl, '#dfe6f2', mtx(x, 3, z, a, 5, 10 + r() * 10, 5)));
        parts.push(colored(G.box, '#5ac8ff', mtx(x, 1.2, z, a, 4, 0.3, 0.3)));
      }
      this.addMerged(parts, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.5, emissive: 0x2a3a6a, emissiveIntensity: 0.25 }), false);
      const pt = new THREE.Mesh(
        new THREE.SphereGeometry(60, 32, 20),
        new THREE.MeshBasicMaterial({
          fog: false,
          map: canvasTex(256, 128, (x) => {
            const g = x.createLinearGradient(0, 0, 0, 128);
            g.addColorStop(0, '#5ac8ff');
            g.addColorStop(0.5, '#3a7acf');
            g.addColorStop(1, '#2a4a9a');
            x.fillStyle = g;
            x.fillRect(0, 0, 256, 128);
            x.fillStyle = 'rgba(90,200,120,.8)';
            for (let i = 0; i < 9; i++) {
              x.beginPath();
              x.ellipse(Math.random() * 256, 30 + Math.random() * 70, 20 + Math.random() * 30, 8 + Math.random() * 14, Math.random(), 0, TAU);
              x.fill();
            }
            x.fillStyle = 'rgba(255,255,255,.6)';
            for (let i = 0; i < 14; i++) x.fillRect(Math.random() * 256, Math.random() * 128, 30 + Math.random() * 40, 3);
          }),
        }),
      );
      pt.position.set(-260, 170, -330);
      this.group.add(pt);
      this.planet = pt;
    } else if (b.ring === 'dunes') {
      // mesas de arenito ao longe: paredão em camadas, topo plano e saia de pedra solta
      const ps: THREE.BufferGeometry[] = [];
      const faixa = ['#b98a63', '#a87450', '#c79a72', '#9c6a4a', '#bd8c66'].map((c) => new THREE.Color(c));
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * TAU + r() * 0.6;
        const rr = 118 + r() * 34;
        const [w0, h0, q] = [13 + r() * 16, 15 + r() * 14, r() * 50];
        const NS = this.tier <= 0 ? 30 : 64;
        const NY = 15;
        const g = new THREE.CylinderGeometry(1, 1, 1, NS, NY, false);
        const p = g.getAttribute('position') as THREE.BufferAttribute;
        const cor = new Float32Array(p.count * 3);
        for (let i = 0; i < p.count; i++) {
          const y = p.getY(i) + 0.5;
          const an = Math.atan2(p.getZ(i), p.getX(i));
          const d = Math.hypot(p.getX(i), p.getZ(i));
          const saia = y < 0.34 ? (0.34 - y) * 2.6 : 0;
          const cam = Math.round(y * 9);
          const rec = 0.8 + 0.34 * fbm2(Math.cos(an) * 2.4 + q, Math.sin(an) * 2.4 + 9, 3) + 0.05 * ((cam * 7) % 3) + saia + (y < 0.34 ? 0 : 0.1 * fbm2(an * 9 + q, y * 3, 5));
          p.setXYZ(i, Math.cos(an) * d * w0 * rec, y * h0, Math.sin(an) * d * w0 * rec * 0.7);
          TC.copy(faixa[(cam + k) % 5]).multiplyScalar(0.86 + 0.24 * fbm2(an * 14, y * 2, 2));
          if (y < 0.3) TC.lerp(faixa[2], 0.6);
          cor.set([TC.r, TC.g, TC.b], i * 3);
        }
        g.setAttribute('color', new THREE.BufferAttribute(cor, 3));
        g.deleteAttribute('uv');
        g.applyMatrix4(mtx(Math.cos(a) * rr, this.hAt(Math.cos(a) * rr, Math.sin(a) * rr) - 5, Math.sin(a) * rr, r() * TAU));
        g.computeVertexNormals();
        ps.push(g.toNonIndexed());
        g.dispose();
      }
      this.addMerged(ps, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96 }), false);
    } else if (b.ring === 'forest' || b.ring === 'hills') {
      // horizonte de colinas/árvores baixas (silhueta suave na névoa)
      if (b.sea) {
        // ilha cercada de mar: ilhotas no horizonte, cada árvore em cima do morrinho (nada flutua no mar)
        const parts: THREE.BufferGeometry[] = [];
        const isl: [number, number, number, number][] = [];
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU + r() * 0.6;
          const rr = 105 + r() * 70;
          const rad = 12 + r() * 14;
          const hh = 3 + r() * 5;
          isl.push([Math.cos(a) * rr, Math.sin(a) * rr, rad, hh]);
          const g = new THREE.SphereGeometry(1, 18, 8, 0, TAU, 0, Math.PI / 2);
          parts.push(colored(g, b.ringTint, mtx(Math.cos(a) * rr, -1.2, Math.sin(a) * rr, r() * 6, rad, hh, rad * (0.7 + r() * 0.3))));
          g.dispose();
          const sg = new THREE.CylinderGeometry(1, 1, 1, 18);
          parts.push(colored(sg, b.edgeTint, mtx(Math.cos(a) * rr, -1.4, Math.sin(a) * rr, 0, rad * 1.08, 1, rad * 0.78)));
          sg.dispose();
        }
        this.addMerged(parts, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }), false);
        const g = natureTree({ kind: b.trees[0]?.kind ?? 'oak', h: 9, trunk: '#5a3a26', leaf: '#3f7a4a', leaf2: '#1f4a32', seed: 9, lod: 1 });
        const xf: THREE.Matrix4[] = [];
        for (const [ix, iz, rad, hh] of isl)
          for (let k = 0; k < 9; k++) {
            const u = Math.sqrt(r()) * 0.62;
            const a = r() * TAU;
            const x = ix + Math.cos(a) * u * rad;
            const z = iz + Math.sin(a) * u * rad * 0.75;
            const y = -1.2 + hh * Math.sqrt(Math.max(0, 1 - u * u)) - 0.4;
            const s = 1 + r() * 0.7;
            xf.push(mtx(x, y, z, r() * 6, s, s, s));
          }
        const im = new THREE.InstancedMesh(g, natureMat({ amp: 0.002, y0: 2, wrap: 0.4 }), xf.length);
        xf.forEach((m2, i) => im.setMatrixAt(i, m2));
        im.computeBoundingSphere();
        this.group.add(im);
      } else if (b.ring === 'forest' || b.ring === 'hills') {
        const g = natureTree({ kind: b.ring === 'forest' ? 'pine' : 'oak', h: 10, trunk: '#5a3a26', leaf: '#3f7a4a', leaf2: '#1f4a32', seed: 9, lod: 1 });
        const n = this.tier <= 0 ? 60 : 140;
        const im = new THREE.InstancedMesh(g, natureMat({ amp: 0.002, y0: 2, wrap: 0.4 }), n);
        for (let i = 0; i < n; i++) {
          const a = r() * TAU;
          const rr = R + 30 + r() * 90;
          const s = 1 + r() * 0.8;
          // em cima do relevo de fora (a mesma conta do terreno), pé enterrado
          im.setMatrixAt(i, mtx(Math.cos(a) * rr, this.hAt(Math.cos(a) * rr, Math.sin(a) * rr) - 0.3, Math.sin(a) * rr, r() * 6, s, s, s));
        }
        im.computeBoundingSphere();
        this.group.add(im);
      }
    }
  }

  /** por quadro: céu, mar, luzes, grama, clima */
  update(dt: number, time: number, cam: THREE.PerspectiveCamera, o: { storm: number; flash: number; wind: number; rain: number; snow: number; embers: number; heat: number; fog: number; sand: number; pushX: number; pushZ: number }, sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight, fogObj: THREE.FogExp2): void {
    windTime.value = time;
    void sun;
    void hemi;
    const g = this.gfx;
    const sp = this.biome.ring === 'space';
    // clima do jogo → clima do céu. Os valores já chegam amaciados pelo jogo; aqui só viram
    // cobertura de nuvens, névoa, chuva e neve (a transição do céu é contínua, sem troca seca)
    const cover0 = sp ? 0 : this.biome.top === 'snow' ? 0.5 : this.biome.top === 'sand' ? 0.22 : 0.38;
    const closed = Math.max(o.storm, o.snow * 0.85, o.fog * 0.55, o.rain * 0.9, o.embers * 0.75, o.sand * 0.6);
    const wx = {
      cover: sp ? 0 : cover0 + (0.98 - cover0) * closed,
      density: 0.9 + 0.7 * Math.max(o.storm, o.embers * 0.7),
      // (céu fechado, mas o chão continua colorido: é jogo de criança, não filme de desastre)
      storm: sp ? 0 : Math.max(o.storm * 0.7, o.embers * 0.45),
      haze: 1.2 + o.storm * 2.2 + o.heat * 3.5 + o.embers * 2 + o.sand * 7,
      fog: o.fog * 1.5 + o.snow * 0.5 + o.sand * 0.5,
      rain: o.rain,
      snow: o.snow,
      dust: o.embers * 0.35 + o.sand,
      wind: 3 + Math.min(14, Math.abs(o.wind) * 5),
    };
    const key = wx.cover * 3 + wx.density + wx.storm * 5 + wx.haze + wx.fog * 7 + wx.rain * 11 + wx.snow * 13 + wx.dust * 17 + wx.wind * 0.1;
    if (this.wxKey < 0) {
      g.sky.weather.tint.set('#5a4a44');
      g.setWeather({ ...wx, tint: new THREE.Color('#5a4a44') }, 0);
      this.wxKey = key;
      this.poeira = '';
    } else if (Math.abs(key - this.wxKey) > 0.01) {
      g.setWeather(wx, 0.35);
      this.wxKey = key;
    }
    const po2 = o.embers > o.sand ? '#5a4a44' : '#d9a968';
    if (o.sand > 0.02 || o.embers > 0.02) if (po2 !== this.poeira) {
      this.poeira = po2;
      g.setWeather({ tint: new THREE.Color(po2) }, 0.35);
    }
    if (o.flash > this.flashWas + 0.2) g.sky.flash(Math.min(1, o.flash));
    this.flashWas = o.flash;
    g.particles.setWeather({ embers: o.embers });
    // a poeira do ar: areia no deserto, cinza escura (nunca branca) no vulcão e no incêndio
    const po = (g.particles as unknown as { fields: { dust?: { mat: THREE.ShaderMaterial } } }).fields.dust;
    if (po) (po.mat.uniforms.uColor.value as THREE.Vector4).set(...((o.embers > o.sand ? [0.09, 0.08, 0.075, 0.8] : [0.62, 0.43, 0.23, 0.55]) as [number, number, number, number]));
    if (po) (po.mat.uniforms.uShape.value as THREE.Vector4).set(o.sand > 0.05 ? 0.035 : 0.07, o.sand > 0.05 ? 0.035 : 0.012, 0.25, 0);
    g.particles.floorY = Math.max(-0.5, this.floodY);
    g.update(dt);
    this.veuK(Math.max(o.sand, o.embers * 0.5), cam);
    if (!sp) this.bounce();
    if (sp) fogObj.density *= 0.4;
    const L = g.sky.light;
    this.night = L.night;
    // lodo e correnteza: só na água (lava, neve e gosma têm o próprio visual)
    {
      const tu = this.fluidTopMat.uniforms;
      const wat = this.skin === 'water' || this.skin === 'mud';
      tu.uSilt.value = wat ? this.turbid * 0.85 : 0;
      (tu.uDrift.value as THREE.Vector3).set(this.drift.x, this.drift.y, wat ? this.drift.z * Math.min(1, this.turbid * 1.4) : 0);
    }
    if (this.ocean) {
      this.ocean.amplitude = 0.8 + o.storm * 0.9;
      // enchente nos mapas de ilha: o mar sobe junto (a água da ilha emenda no mar, sem borda)
      this.ocean.mesh.position.y = Math.max(this.seaY + this.seaLift, this.floodY);
      this.ocean.depthOffset = this.ocean.mesh.position.y - this.seaY;
      // água que invadiu a terra fica barrenta (lodo levantado); volta ao azul quando o mar desce
      if (this.seaCol) {
        const k = Math.min(1, Math.max(0, (this.floodY - this.seaY - 0.15) / 0.9));
        (this.ocean.material.uniforms.uShallow.value as THREE.Color).copy(this.seaCol[0]).lerp(MUD_SHALLOW, k * 0.75);
        (this.ocean.material.uniforms.uDeep.value as THREE.Color).copy(this.seaCol[1]).lerp(MUD_DEEP, k * 0.6);
        // o mar que invadiu a ilha continua barrento e correndo enquanto está alto
        this.ocean.material.uniforms.uSilt.value = k * 0.55;
        (this.ocean.material.uniforms.uDrift.value as THREE.Vector3).set(this.drift.x, this.drift.y, k * 0.6 * this.drift.z);
      }
      this.ocean.update(dt, cam, fogObj.density);
    }
    this.oasis?.update(dt, cam, fogObj.density);
    this.secoAgua?.update(dt, cam, fogObj.density);
    const c = { night: L.night };
    // janelas e postes acendem de noite / na tempestade
    const lit = Math.min(1, c.night + o.storm * 0.6);
    this.glassMat.emissiveIntensity = lit * 0.9;
    for (const m of this.litMats) m.emissiveIntensity = lit * 0.8;
    // fluido (enchente, tsunami, lava...)
    syncWater(this.fluidMat, g.sky, time, fogObj.density);
    syncWater(this.fluidTopMat, g.sky, time, fogObj.density);
    this.grass?.update(cam.position.x, cam.position.y, cam.position.z, o.pushX, o.pushZ, 0.6);
    if (this.planet) this.planet.rotation.y += dt * 0.01;
  }

  /** desenha o quadro (nuvens → cena → pós) */
  render(): void {
    this.gfx.render();
  }

  /** solta o que é do gfx (o resto da cena o jogo solta no dispose dele) */
  dispose(): void {
    this.ocean?.dispose();
    this.ocean = null;
    this.fluidMat.dispose();
    this.fluidTopMat.dispose();
    this.under?.dispose();
    this.under = null;
    this.gfx.dispose();
  }

  /** material de fogo (aditivo) para quem precisar */
  static flame(): THREE.SpriteMaterial {
    return new THREE.SpriteMaterial({ map: flameSprite(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  }
}

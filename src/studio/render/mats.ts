/* ============================================================
 *  BLOOP STUDIO — materiais (plástico, metal, vidro, madeira, neon, borracha).
 *  Cache por (cor, acabamento, estilo, modo). Tiers 0–1 usam Lambert/Phong (baratos).
 *  ESTILO (Creation.look) troca só o desenho: realista = texturas PBR do gfx,
 *  anime = sombra em degrau + contorno, low poly = faces retas. As peças não mudam.
 * ============================================================ */
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { pbrMaterial, type PbrKind } from '../../3d/gfx/pbr';
import { gfxQ } from '../../3d/gfx/quality';
import type { Finish, Look, Material } from '../format';

let rich = true; // MeshStandardMaterial
const cache = new Map<string, THREE.Material>();
let woodTex: THREE.Texture | null = null;

let look: Look = 'kids';
/** estilo do projeto aberto; true = mudou (refaça as malhas) */
export function setLook(l: Look = 'kids'): boolean {
  if (l === look) return false;
  look = l;
  return true;
}
/** low poly usa sempre as formas com menos lados */
export const lookDetail = (d: number): number => (look === 'lowpoly' ? 0 : d);

/* ---- realista: textura em metros, pela face (peça grande não estica o desenho) ---- */
const REAL: Record<'plastic' | 'metal' | 'wood' | 'rubber', [kind: PbrKind, repeat: number, gain: number]> = {
  plastic: ['paint', 0.5, 1.15],
  metal: ['metal', 0.6, 1.25],
  wood: ['planks', 0.5, 1.9],
  rubber: ['concrete', 0.45, 1.6],
};
const UV_V = `
vec3 bsS = vec3( length( modelMatrix[0].xyz ), length( modelMatrix[1].xyz ), length( modelMatrix[2].xyz ) );
#ifdef USE_INSTANCING
bsS *= vec3( length( instanceMatrix[0].xyz ), length( instanceMatrix[1].xyz ), length( instanceMatrix[2].xyz ) );
#endif
bsPos = position * bsS;
bsNor = normal / bsS;
`;
const UV_F = `
vec3 bsA = abs( bsNor );
bsUv = ( bsA.y >= bsA.x && bsA.y >= bsA.z ? bsPos.xz : bsA.x >= bsA.z ? bsPos.zy : bsPos.xy ) * BSREP;
`;
export function boxUv(m: THREE.Material, repeat: number): void {
  const prev = m.onBeforeCompile;
  const key = m.customProgramCacheKey();
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <uv_pars_vertex>', '#include <uv_pars_vertex>\nvarying vec3 bsPos;\nvarying vec3 bsNor;').replace('#include <uv_vertex>', '#include <uv_vertex>\n' + UV_V);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <uv_pars_fragment>', '#include <uv_pars_fragment>\nvarying vec3 bsPos;\nvarying vec3 bsNor;\nvec2 bsUv;\n#define vMapUv bsUv\n#define vNormalMapUv bsUv\n#define vRoughnessMapUv bsUv\n#define vMetalnessMapUv bsUv\n#define vAoMapUv bsUv')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + UV_F.replace('BSREP', repeat.toFixed(3)));
  };
  m.customProgramCacheKey = () => key + '|bsuv' + repeat;
}

/* ---- anime: 3 degraus de sombra + casco escuro em volta ---- */
let ramp3: THREE.DataTexture | null = null;
export function toonRamp(): THREE.DataTexture {
  if (ramp3) return ramp3;
  ramp3 = new THREE.DataTexture(new Uint8Array([120, 190, 255]), 3, 1, THREE.RedFormat);
  ramp3.minFilter = ramp3.magFilter = THREE.NearestFilter;
  ramp3.needsUpdate = true;
  return ramp3;
}
let hullMat: THREE.MeshBasicMaterial | null = null;
const hulls = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
const noRay = (): void => undefined;
/** contorno de uma malha (ou null, se o estilo/material não pede) */
export function outlineFor(geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh | null {
  if (look !== 'anime' || mat.transparent || !(mat instanceof THREE.MeshToonMaterial)) return null;
  let g = hulls.get(geo);
  if (!g) {
    // vértices no mesmo lugar viram um só: a normal média não abre buraco nas quinas
    const p = new THREE.BufferGeometry();
    p.setAttribute('position', geo.getAttribute('position').clone());
    if (geo.index) p.setIndex(geo.index.clone());
    g = mergeVertices(p, 1e-3);
    g.computeVertexNormals();
    hulls.set(geo, g);
    const own = g;
    geo.addEventListener('dispose', () => own.dispose());
  }
  if (!hullMat) {
    hullMat = new THREE.MeshBasicMaterial({ color: '#1d1430', side: THREE.BackSide });
    hullMat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec3 hn = normal;
        #ifdef USE_INSTANCING
        hn = mat3( instanceMatrix ) * hn;
        #endif
        mvPosition.xyz += normalize( normalMatrix * hn ) * clamp( - mvPosition.z * 0.0035, 0.008, 0.09 );
        gl_Position = projectionMatrix * mvPosition;`,
      );
    };
  }
  const m = new THREE.Mesh(g, hullMat);
  m.userData.hull = true;
  m.raycast = noRay;
  return m;
}

export function setMaterialQuality(standard: boolean): void {
  if (standard !== rich) disposeMaterials();
  rich = standard;
}

function wood(): THREE.Texture {
  if (woodTex) return woodTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = '#f4e6cf';
  x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 40; i++) {
    const y = (i * 37) % 128;
    x.strokeStyle = `rgba(120,70,30,${0.08 + ((i * 13) % 7) / 50})`;
    x.lineWidth = 1 + ((i * 7) % 3);
    x.beginPath();
    x.moveTo(0, y);
    for (let k = 0; k <= 8; k++) x.lineTo(k * 16, y + Math.sin(k * 0.9 + i) * 3);
    x.stroke();
  }
  for (let p = 0; p < 4; p++) {
    x.fillStyle = 'rgba(90,50,20,.25)';
    x.fillRect(0, p * 32, 128, 1.5);
  }
  woodTex = new THREE.CanvasTexture(c);
  woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping;
  woodTex.colorSpace = THREE.SRGBColorSpace;
  return woodTex;
}

export interface MatOpts {
  /** fantasma (prévia de colocação / zona no editor) */
  ghost?: boolean;
  /** luz acesa (papel 'light' ligado) */
  lit?: boolean;
}

export function materialFor(m: Material, o: MatOpts = {}): THREE.Material {
  const key = `${m.c}|${m.k}|${o.ghost ? 1 : 0}${o.lit ? 1 : 0}|${rich ? 1 : 0}|${look}`;
  let mat = cache.get(key);
  if (mat) return mat;
  mat = make(m.c, m.k, o);
  cache.set(key, mat);
  return mat;
}

function make(hex: string, k: Finish, o: MatOpts): THREE.Material {
  const color = new THREE.Color(hex);
  let mat: THREE.Material;
  if (k === 'neon' || o.lit) {
    mat = new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(o.lit ? 1.25 : 1.1) });
  } else if (look === 'anime') {
    const n = new THREE.MeshToonMaterial({ color, gradientMap: toonRamp() });
    if (k === 'glass') {
      n.transparent = true;
      n.opacity = 0.42;
      n.depthWrite = false;
    }
    mat = n;
  } else if (look === 'lowpoly') {
    const l = new THREE.MeshLambertMaterial({ color, flatShading: true });
    if (k === 'glass') {
      l.transparent = true;
      l.opacity = 0.45;
      l.depthWrite = false;
    }
    mat = l;
  } else if (look === 'real' && k !== 'glass') {
    const [kind, repeat, gain] = REAL[k];
    mat = pbrMaterial(kind, gfxQ(rich ? 2 : 1), { color: color.clone().multiplyScalar(gain) });
    boxUv(mat, repeat);
  } else if (rich) {
    const s = new THREE.MeshStandardMaterial({ color });
    switch (k) {
      case 'metal':
        s.metalness = 0.85;
        s.roughness = 0.28;
        break;
      case 'glass':
        s.roughness = 0.05;
        s.metalness = 0.1;
        s.transparent = true;
        s.opacity = 0.38;
        s.depthWrite = false;
        break;
      case 'wood':
        s.map = wood();
        s.roughness = 0.75;
        break;
      case 'rubber':
        s.roughness = 0.95;
        break;
      default:
        s.roughness = 0.42;
    }
    mat = s;
  } else {
    if (k === 'metal' || k === 'glass') {
      const p = new THREE.MeshPhongMaterial({ color, shininess: k === 'metal' ? 90 : 120, specular: new THREE.Color(k === 'metal' ? 0xffffff : 0xcceeff) });
      if (k === 'glass') {
        p.transparent = true;
        p.opacity = 0.4;
        p.depthWrite = false;
      }
      mat = p;
    } else {
      const l = new THREE.MeshLambertMaterial({ color });
      if (k === 'wood') l.map = wood();
      mat = l;
    }
  }
  if (o.ghost) {
    mat.transparent = true;
    (mat as THREE.MeshBasicMaterial).opacity = 0.35;
    mat.depthWrite = false;
  }
  return mat;
}

/** contorno de seleção (cor única) */
let selMat: THREE.MeshBasicMaterial | null = null;
export function selectionMaterial(): THREE.MeshBasicMaterial {
  if (!selMat) selMat = new THREE.MeshBasicMaterial({ color: 0xffd34a, side: THREE.BackSide, transparent: true, opacity: 0.9, depthWrite: false });
  return selMat;
}

export function disposeMaterials(): void {
  for (const m of cache.values()) m.dispose();
  cache.clear();
  woodTex?.dispose();
  woodTex = null;
  selMat?.dispose();
  selMat = null;
  hullMat?.dispose();
  hullMat = null;
  ramp3?.dispose();
  ramp3 = null;
}

/* ============================================================
 *  DESASTRES — areia que acumula. Um lençol de areia sobe devagar durante a tempestade: baixo no aberto, com
 *  montes encostados nas paredes do lado do vento. Dentro das casas não entra.
 * ============================================================ */
import * as THREE from 'three';
import { fbm2 } from '../../../3d/nature/noise';

interface Casa {
  x: number;
  z: number;
  w: number;
  d: number;
}
const LADO = 98;
const MAXC = 10;
export class Areia {
  readonly mesh: THREE.Mesh;
  private h: Float32Array;
  private k = 0;
  private readonly cel: number;
  constructor(mat: THREE.Material, private casas: Casa[], private R: number, vento: number, tinge: (g: THREE.BufferGeometry, n: number) => void) {
    const n = LADO;
    this.cel = (R * 2) / (n - 1);
    this.h = new Float32Array(n * n);
    const pos = new Float32Array(n * n * 3);
    const [vx, vz] = [Math.cos(vento), Math.sin(vento)];
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const x = -R + i * this.cel;
        const z = -R + j * this.cel;
        const u = x * vx + z * vz;
        const v = -x * vz + z * vx;
        let y = 0.05 + 0.2 * fbm2(u * 0.16, v * 0.07, 3) + 0.03 * Math.sin(u * 2.1 + fbm2(x * 0.3, z * 0.3, 8) * 7);
        for (const c of casas) {
          const dx = Math.max(Math.abs(x - c.x) - c.w / 2, 0);
          const dz = Math.max(Math.abs(z - c.z) - c.d / 2, 0);
          const d = Math.hypot(dx, dz);
          if (d > 6) continue;
          const l = Math.hypot(x - c.x, z - c.z) || 1;
          const lado = 0.35 + 0.65 * Math.max(0, -((x - c.x) * vx + (z - c.z) * vz) / l);
          // a porta (lado −z) fica livre
          const porta = z < c.z - c.d / 2 + 0.3 ? 0.3 : 1;
          y += 0.72 * lado * porta * Math.exp(-d / 1.5);
        }
        const rr = Math.hypot(x, z);
        y = Math.min(0.85, y) * Math.min(1, Math.max(0, (R - rr) / 3)) - (rr > R - 1 ? 0.3 : 0);
        this.h[j * n + i] = y;
        pos.set([x, y, z], (j * n + i) * 3);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    tinge(g, n * n);
    const idx: number[] = [];
    for (let j = 0; j < n - 1; j++)
      for (let i = 0; i < n - 1; i++) {
        const a = j * n + i;
        idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
      }
    g.setIndex(idx);
    g.computeVertexNormals();
    const prev = mat.onBeforeCompile;
    const key = mat.customProgramCacheKey.bind(mat);
    const cx = Array.from({ length: MAXC }, (_, i) => (casas[i] ? new THREE.Vector4(casas[i].x, casas[i].z, casas[i].w / 2 - 0.05, casas[i].d / 2 - 0.05) : new THREE.Vector4(0, 0, -1, -1)));
    mat.onBeforeCompile = (sh, r) => {
      prev.call(mat, sh, r);
      sh.uniforms.uCasa = { value: cx };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAre;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vAre = position.xz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec2 vAre;\nuniform vec4 uCasa[${MAXC}];`)
        .replace('#include <clipping_planes_fragment>', `for (int i = 0; i < ${MAXC}; i++) { vec2 q = abs(vAre - uCasa[i].xy) - uCasa[i].zw; if (max(q.x, q.y) < 0.0) discard; }\n#include <clipping_planes_fragment>`);
    };
    mat.customProgramCacheKey = () => key() + '-areia';
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.receiveShadow = true;
    this.mesh.visible = false;
  }
  /** 0 = nada, 1 = monte cheio */
  set(k: number): void {
    this.k = k;
    this.mesh.visible = k > 0.01;
    this.mesh.scale.y = Math.max(0.01, k);
    this.mesh.position.y = -0.05 * (1 - k);
  }
  /** altura da areia fofa em (x, z) */
  em(x: number, z: number): number {
    if (this.k <= 0.01) return 0;
    for (const c of this.casas) if (Math.abs(x - c.x) < c.w / 2 && Math.abs(z - c.z) < c.d / 2) return 0;
    const i = Math.round((x + this.R) / this.cel);
    const j = Math.round((z + this.R) / this.cel);
    return i < 0 || j < 0 || i >= LADO || j >= LADO ? 0 : Math.max(0, this.h[j * LADO + i] * this.k);
  }
}

/* ============================================================
 *  A GRANDE VIAGEM — o chão que se vê: malha em pedaços que dobram de detalhe perto da câmera, com saia
 *  (nenhum vão), e pedaços de 25 cm onde o chão vivo (src/3d/ground) mudou. Barro, areia, brita, mato e
 *  estrada batida se misturam por peso; molhado escurece e brilha; poça é o próprio chão subindo até o
 *  nível da água, com reflexo do céu (sem malha extra e sem corte). Também água dos rios, mata e sombras.
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../../core/quality';
import { BlobShadows, fbm2, Forest, GrassField, hash2, lerpSplat, natureFern, natureMat, natureQ, natureRock, natureTuft, NL, setSplat, splatAttributes, terrainMaterial, TL, vnoise2 } from '../../../3d/nature';
import { BN, BS, CELL, type Block, type GroundField, type Soil } from '../../../3d/ground';
import type { GfxQ, Sky } from '../../../3d/gfx';
import { riverMaterial, roadNoise } from '../../../3d/road/ground';
import { CREEK, CREEK_Y, D, type JourneyMap, type Prop, RIVER, RIVER_Y, W } from './map';

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const ss = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/* ------------------------------ material ------------------------------ */
export interface LandU {
  uSkyC: { value: THREE.Color };
  uZen: { value: THREE.Color };
  uSunD: { value: THREE.Vector3 };
  uSunC: { value: THREE.Color };
  uHead: { value: THREE.Vector4 };
  uHeadD: { value: THREE.Vector3 };
  uRain: { value: number };
  uT: { value: number };
}
/** aGnd: x molhado, y poça, z marca de esteira/pneu, w solto (torrão) */
export function landMaterial(tier: Tier): THREE.MeshLambertMaterial & { u: LandU } {
  const m = terrainMaterial({ tier: Math.max(1, tier) }) as THREE.MeshLambertMaterial & { u: LandU };
  const base = m.onBeforeCompile;
  const u: LandU = {
    uSkyC: { value: new THREE.Color(0.6, 0.7, 0.8) },
    uZen: { value: new THREE.Color(0.2, 0.4, 0.7) },
    uSunD: { value: new THREE.Vector3(0, 1, 0) },
    uSunC: { value: new THREE.Color(1, 0.95, 0.8) },
    uHead: { value: new THREE.Vector4() },
    uHeadD: { value: new THREE.Vector3(0, 0, 1) },
    uRain: { value: 0 },
    uT: { value: 0 },
  };
  m.u = u;
  const key = m.customProgramCacheKey();
  const bump = tier >= 1;
  m.onBeforeCompile = (sh, r) => {
    base.call(m, sh, r);
    sh.uniforms.uRdN = { value: roadNoise() };
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aGnd; varying vec4 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = aGnd;');
    sh.fragmentShader = sh.fragmentShader
      .replace('float f = b2 / max(b1 + b2, 1e-4);', `float b3 = 0.0; for (int i = 0; i < ${NL}; i++) if (i != i1 && i != i2) b3 = max(b3, w[i]);
  float f = (b2 - b3) / max(b1 + b2 - 2.0 * b3, 1e-3);`)
      .replace('#include <common>', `#include <common>
uniform sampler2D uRdN; uniform vec3 uSkyC; uniform vec3 uZen; uniform vec3 uSunD; uniform vec3 uSunC; uniform vec4 uHead; uniform vec3 uHeadD; uniform float uRain; uniform float uT;
varying vec4 vG; float gWat = 0.0; float gWet = 0.0;`)
      .replace(
        'diffuseColor.rgb *= col;',
        /* glsl */ `
  vec4 g1 = texture2D(uRdN, vTW.xz * 0.21);
  vec4 g2 = texture2D(uRdN, vTW.zx * 0.027 + 0.37);
  vec4 g3 = texture2D(uRdN, vTW.xz * 0.83 + 0.19);
  col *= 0.62 + 0.24 * g1.g + 0.12 * g1.r + 0.4 * (0.55 * g2.a + 0.45 * g2.g);
  // torrão e pedrinha: contraste de perto na terra solta
  col *= 1.0 + vG.w * ((g3.g - 0.5) * 0.7 + (g3.r - 0.5) * 0.45);
  // beira molhada quebrada pelo ruído: sem linha reta entre seco e molhado
  gWet = clamp(max(vG.x, uRain * 0.7) * 1.25 + (g1.g - 0.5) * 0.35 * step(0.02, vG.x) - 0.08, 0.0, 1.0);
  col *= 1.0 - 0.5 * gWet;
  gWat = smoothstep(0.25, 0.75, vG.y + (g3.g - 0.5) * 0.28 + (g1.r - 0.5) * 0.1);
  float mk = vG.z * (1.0 - gWat);
  col *= 1.0 - 0.3 * mk;
  col = mix(col, vec3(0.115, 0.074, 0.04) * (0.85 + 0.3 * g2.a), gWat * 0.9);
  diffuseColor.rgb *= col;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
${bump ? `{
  // relevo miúdo da terra (some longe e embaixo d'água)
  float fd = length(vViewPosition);
  float bk = (0.012 + 0.05 * vG.w + 0.03 * vG.z) * (1.0 - gWat) * (1.0 - smoothstep(14.0, 46.0, fd));
  if (bk > 0.0005) {
    vec2 q = vTW.xz * 0.55;
    float h0 = texture2D(uRdN, q).g + texture2D(uRdN, q * 2.7).r * 0.35;
    float hx = texture2D(uRdN, q + vec2(0.012, 0.0)).g + texture2D(uRdN, (q + vec2(0.012, 0.0)) * 2.7).r * 0.35;
    float hz = texture2D(uRdN, q + vec2(0.0, 0.012)).g + texture2D(uRdN, (q + vec2(0.0, 0.012)) * 2.7).r * 0.35;
    vec3 dn = vec3(h0 - hx, 0.0, h0 - hz) * bk * 45.0;
    normal = normalize(normal + (viewMatrix * vec4(dn, 0.0)).xyz);
  }
}` : ''}
if (gWat > 0.01) {
  float r1 = texture2D(uRdN, vTW.xz * 0.35 + vec2(uT * 0.02, uT * 0.013)).a - 0.5;
  float r2 = texture2D(uRdN, vTW.zx * 0.31 - vec2(uT * 0.017, uT * 0.021)).a - 0.5;
  vec3 wn = normalize(vec3(r1 * 0.09, 1.0, r2 * 0.09));
  normal = normalize(mix(normal, (viewMatrix * vec4(wn, 0.0)).xyz, gWat));
}`,
      )
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `{
  // barro molhado e poça devolvem o céu e o sol
  float sk = max(gWet * gWet * 0.42, gWat);
  if (sk > 0.01) {
    vec3 V = normalize(vViewPosition);
    float fr = 0.04 + 0.96 * pow(1.0 - clamp(dot(V, normal), 0.0, 1.0), 4.0);
    vec3 Rw = (vec4(reflect(-V, normal), 0.0) * viewMatrix).xyz;
    vec3 rc = mix(uSkyC, uZen, smoothstep(0.02, 0.6, Rw.y)) * 0.9;
    float sp = pow(max(dot(normalize(Rw), uSunD), 0.0), mix(22.0, 380.0, gWat)) * mix(0.35, 3.0, gWat);
    outgoingLight = mix(outgoingLight, rc, fr * sk * 0.9) + uSunC * sp * sk;
  }
}
if (uHead.w > 0.01) {
  vec3 hv = vTW - uHead.xyz; float hl = dot(hv.xz, uHeadD.xz); float hs = dot(hv.xz, vec2(uHeadD.z, -uHeadD.x));
  float w = 1.0 + hl * 0.3; float e1 = (hs - 0.8) / w; float e2 = (hs + 0.8) / w;
  float hp = (exp(-e1 * e1 * 1.6) + exp(-e2 * e2 * 1.6)) * smoothstep(0.4, 5.0, hl) * exp(-hl * 0.042);
  outgoingLight += diffuseColor.rgb * vec3(1.0, 0.92, 0.74) * hp * uHead.w;
}
#include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => key + '_viagem' + (bump ? 1 : 0);
  return m;
}

/* ------------------------------ cor e camadas ------------------------------ */
const SP = new Float32Array(NL);
const col = [0, 0, 0];
const mixc = (r: number, g: number, b: number, k: number) => {
  col[0] += (r - col[0]) * k;
  col[1] += (g - col[1]) * k;
  col[2] += (b - col[2]) * k;
};
type SoilX = Soil & { top?: number; log?: number; q?: number };
/** solo + relevo → camadas (SP) e tom (col), sempre em rampa */
function paint(map: JourneyMap, x: number, z: number, y: number, up: number, o: SoilX, cell: number): void {
  const n1 = vnoise2(x / 7.3, z / 7.3, 3);
  const n2 = vnoise2(x / 23, z / 23, 4);
  const rd = map.roadDist(x, z);
  const veg = o.veg;
  SP.fill(0);
  // terra vermelha batida da estrada
  SP[TL.redDirt] = 1;
  const v = 0.86 + n1 * 0.2 + n2 * 0.14;
  col[0] = 0.6 * v;
  col[1] = 0.315 * v;
  col[2] = 0.165 * v;
  // meio e borda da pista: cascalho espalhado; trilho mais liso e escuro
  const gv = clamp(o.grav * 1.3, 0, 1);
  lerpSplat(SP, TL.gravel, gv * 0.95);
  mixc(0.5, 0.45, 0.4, gv * 0.85);
  if (cell <= 1 && rd < 3) {
    const t = 1 - ss(0.25, 0.62, Math.abs(rd - 1.05));
    mixc(0.42, 0.21, 0.11, t * 0.5 * (1 - o.wet));
  }
  const sd = ss(0.3, 0.85, o.sand);
  lerpSplat(SP, TL.sand, sd);
  mixc(0.74, 0.6, 0.4, sd * 0.9);
  // barro: mole e molhado
  const mud = ss(0.42, 0.85, o.wet) * (1 - sd * 0.6) * (1 - gv * 0.7);
  lerpSplat(SP, TL.mud, mud);
  mixc(0.3, 0.185, 0.105, mud * 0.9);
  // mato: capim, seco, mata
  if (veg > 0.004) {
    const n3 = fbm2(x / 70, z / 70, 6, 2);
    const dens = ss(0.36, 0.52, fbm2(x * 0.014, z * 0.014, 21, 2)) * ss(8, 24, rd);
    const k = ss(0.12, 0.88, veg + (n1 - 0.5) * 0.35 * Math.min(1, 4 * veg * (1 - veg) + 0.2));
    const dry = ss(0.4, 0.8, n1 * 0.22 + n2 * 0.42 + n3 * 0.5);
    lerpSplat(SP, TL.grass, k);
    mixc(0.19 + n3 * 0.1, 0.345 + n3 * 0.08, 0.075 + n2 * 0.03, k);
    lerpSplat(SP, TL.dryGrass, k * dry * 0.85);
    mixc(0.5, 0.46, 0.17, k * dry * 0.7);
    lerpSplat(SP, TL.forestFloor, k * dens * 0.8);
    mixc(0.17, 0.2, 0.075, k * dens * 0.72);
  }
  // barranco e pedra pela inclinação
  const st = ss(0.9, 0.74, up + (n1 - 0.5) * 0.1);
  lerpSplat(SP, TL.redDirt, st);
  mixc(0.58, 0.27, 0.13, st);
  const rk = ss(0.7, 0.52, up + (n2 - 0.5) * 0.12) * (1 - ss(0.3, 0.6, o.soft));
  lerpSplat(SP, TL.stone, rk);
  mixc(0.42, 0.36, 0.31, rk);
  // leito e margem
  const wy = map.waterY(x, z);
  if (wy > -90) {
    const wt = 1 - ss(0.02, 0.7, y - wy + (n1 - 0.5) * 0.5);
    lerpSplat(SP, TL.mud, wt * 0.6);
    mixc(0.3, 0.215, 0.13, wt * 0.8);
  }
}

/* ------------------------------ malha ------------------------------ */
interface Geo {
  g: THREE.BufferGeometry;
  P: Float32Array;
  N: Float32Array;
  C: Float32Array;
  A: Uint8Array;
  sp: Uint8Array[];
}
interface Tile {
  k: string;
  x: number;
  z: number;
  size: number;
  res: number;
  m: THREE.Mesh;
  geo: Geo;
  /** soma das versões dos blocos vivos quando montou */
  ver: number;
  t: number;
  seen: number;
}
const ROOT = 128;
const S0: SoilX = { wet: 0, firm: 0, soft: 0, sand: 0, grav: 0, veg: 0, top: 0, log: 0, q: 0 };

export class Land {
  readonly mat: ReturnType<typeof landMaterial>;
  readonly group = new THREE.Group();
  private tiles = new Map<string, Tile>();
  private pool = new Map<number, Geo[]>();
  private idx = new Map<number, THREE.BufferAttribute>();
  private frame = 0;
  private K: number;
  /** pedaços por fazer (falta de tempo no quadro) */
  pending = 0;
  private hb = new Float32Array(35 * 35);
  private want: { x: number; z: number; size: number; res: number; d: number }[] = [];

  constructor(
    private map: JourneyMap,
    private g: GroundField,
    readonly tier: Tier,
    private view = [520, 640, 860, 1100][tier],
  ) {
    this.mat = landMaterial(tier);
    this.K = [1.15, 1.45, 1.9, 2.4][tier];
  }
  private index(n: number): THREE.BufferAttribute {
    let a = this.idx.get(n);
    if (a) return a;
    const ix: number[] = [];
    const q = n + 1;
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const c = j * q + i;
        if ((i + j) & 1) ix.push(c, c + q, c + 1, c + 1, c + q, c + q + 1);
        else ix.push(c, c + q, c + q + 1, c, c + q + 1, c + 1);
      }
    // saia: anel duplicado para baixo
    const ring = ringOf(n);
    const b = q * q;
    for (let i = 0; i < ring.length; i++) {
      const j = (i + 1) % ring.length;
      ix.push(ring[i], ring[j], b + i, ring[j], b + j, b + i);
    }
    a = new THREE.BufferAttribute(q * q + ring.length > 65535 ? new Uint32Array(ix) : new Uint16Array(ix), 1);
    this.idx.set(n, a);
    return a;
  }
  private take(n: number): Geo {
    const p = this.pool.get(n);
    if (p?.length) return p.pop()!;
    const g = new THREE.BufferGeometry();
    const c = (n + 1) * (n + 1) + ringOf(n).length;
    const dyn = (a: THREE.BufferAttribute) => a.setUsage(THREE.DynamicDrawUsage);
    const P = new Float32Array(c * 3);
    const N = new Float32Array(c * 3);
    const C = new Float32Array(c * 3);
    const A = new Uint8Array(c * 4);
    g.setAttribute('position', dyn(new THREE.BufferAttribute(P, 3)));
    g.setAttribute('normal', dyn(new THREE.BufferAttribute(N, 3)));
    g.setAttribute('color', dyn(new THREE.BufferAttribute(C, 3)));
    g.setAttribute('aGnd', dyn(new THREE.BufferAttribute(A, 4, true)));
    const sp = splatAttributes(g, c);
    g.setIndex(this.index(n));
    g.boundingSphere = new THREE.Sphere();
    return { g, P, N, C, A, sp };
  }
  private vers(x: number, z: number, size: number): number {
    let v = 0;
    const n = size / BS;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) v += this.g.peek(x / BS + i, z / BS + j)?.ver ?? 0;
    return v;
  }
  private build(T: Tile): void {
    const { x: x0, z: z0, size, res: n } = T;
    const { P, N, C, A, sp, g } = T.geo;
    const gf = this.g;
    const c = size / n;
    const q = n + 1;
    const Q = n + 3;
    const H = this.hb;
    const fine = Math.abs(c - CELL) < 1e-6;
    const i0 = Math.round(x0 / CELL);
    const j0 = Math.round(z0 / CELL);
    let lo = 1e9;
    let hi = -1e9;
    for (let j = 0; j < Q; j++)
      for (let i = 0; i < Q; i++) {
        const y = fine ? gf.node(i0 + i - 1, j0 + j - 1) : gf.heightAt(x0 + (i - 1) * c, z0 + (j - 1) * c);
        H[j * Q + i] = y;
        if (y < lo) lo = y;
        if (y > hi) hi = y;
      }
    let bk: Block | null = null;
    let bx = -1;
    let bz = -1;
    for (let j = 0; j < q; j++)
      for (let i = 0; i < q; i++) {
        const v = j * q + i;
        const k = (j + 1) * Q + i + 1;
        const x = x0 + i * c;
        const z = z0 + j * c;
        let nx = (H[k - 1] - H[k + 1]) / (2 * c);
        let nz = (H[k - Q] - H[k + Q]) / (2 * c);
        const l = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
        gf.soilAt(x, z, S0);
        const wq = S0.q ?? 0;
        const y = H[k] + wq;
        paint(this.map, x, z, y, l, S0, c);
        // tora deitada no barro (esteira de paus)
        const lg = S0.log ?? 0;
        if (lg > 0.02) {
          lerpSplat(SP, TL.forestFloor, lg);
          mixc(0.4, 0.27, 0.17, lg);
        }
        let trk = 0;
        const ci = Math.round(x / CELL);
        const cj = Math.round(z / CELL);
        if (bx !== ci >> 5 || bz !== cj >> 5) {
          bx = ci >> 5;
          bz = cj >> 5;
          bk = gf.peek(bx, bz);
        }
        if (bk) trk = bk.trk[(cj & 31) * BN + (ci & 31)];
        nx *= l;
        nz *= l;
        P[v * 3] = x - x0;
        P[v * 3 + 1] = y;
        P[v * 3 + 2] = z - z0;
        N[v * 3] = nx;
        N[v * 3 + 1] = l;
        N[v * 3 + 2] = nz;
        C[v * 3] = col[0];
        C[v * 3 + 1] = col[1];
        C[v * 3 + 2] = col[2];
        setSplat(sp, v, SP);
        A[v * 4] = 255 * ss(0.38, 0.92, S0.wet * (1 - 0.35 * S0.sand - 0.6 * S0.grav)) * (1 - S0.veg * 0.8);
        A[v * 4 + 1] = 255 * ss(0.004, 0.05, wq);
        A[v * 4 + 2] = trk;
        A[v * 4 + 3] = 255 * clamp((1 - S0.veg) * (0.3 + ss(0.02, 0.3, S0.soft) * 0.5 + S0.grav * 0.3), 0, 1);
      }
    // saia
    const ring = ringOf(n);
    const dn = Math.min(6, c * 1.6 + 0.25);
    ring.forEach((a, i) => {
      const v = q * q + i;
      for (let e = 0; e < 3; e++) {
        P[v * 3 + e] = P[a * 3 + e];
        N[v * 3 + e] = N[a * 3 + e];
        C[v * 3 + e] = C[a * 3 + e];
      }
      P[v * 3 + 1] -= dn;
      for (let e = 0; e < 4; e++) {
        A[v * 4 + e] = A[a * 4 + e];
        for (const s of sp) s[v * 4 + e] = s[a * 4 + e];
      }
    });
    for (const a of Object.values(g.attributes)) (a as THREE.BufferAttribute).needsUpdate = true;
    g.boundingSphere!.center.set(size / 2, (lo + hi) / 2, size / 2);
    g.boundingSphere!.radius = Math.hypot(size * 0.71, (hi - lo) / 2 + dn);
    T.m.position.set(x0, 0, z0);
  }
  private split(x: number, z: number, size: number, cx: number, cy: number, cz: number): void {
    const dx = Math.max(x - cx, 0, cx - x - size);
    const dz = Math.max(z - cz, 0, cz - z - size);
    const d = Math.hypot(dx, dz, cy * 0.7);
    if (d > this.view) return;
    if (size > BS && d < size * this.K) {
      const h = size / 2;
      this.split(x, z, h, cx, cy, cz);
      this.split(x + h, z, h, cx, cy, cz);
      this.split(x, z + h, h, cx, cy, cz);
      this.split(x + h, z + h, h, cx, cy, cz);
      return;
    }
    const live = size === BS && !!this.g.peek(x / BS, z / BS);
    const res = live && d < [20, 26, 40, 60][this.tier] ? BN : 16;
    this.want.push({ x, z, size, res, d });
  }
  /** ms = teto de tempo de montagem neste quadro (Infinity = tudo agora) */
  update(cam: THREE.Vector3, ms: number, now: number): void {
    this.frame++;
    const W0 = this.want;
    W0.length = 0;
    const gy = this.g.heightAt(clamp(cam.x, 1, W - 1), clamp(cam.z, 1, D - 1));
    const h = Math.max(0, cam.y - gy);
    for (let z = 0; z < D; z += ROOT) for (let x = 0; x < W; x += ROOT) this.split(x, z, ROOT, cam.x, h, cam.z);
    W0.sort((a, b) => a.d - b.d);
    const t0 = performance.now();
    this.pending = 0;
    let made = 0;
    for (const w of W0) {
      const k = `${w.x}|${w.z}|${w.size}|${w.res}`;
      let T = this.tiles.get(k);
      const late = made > 0 && performance.now() - t0 > ms;
      if (!T) {
        if (late) {
          this.pending++;
          continue;
        }
        const geo = this.take(w.res);
        const m = new THREE.Mesh(geo.g, this.mat);
        m.receiveShadow = this.tier >= 3;
        m.matrixAutoUpdate = false;
        T = { k, x: w.x, z: w.z, size: w.size, res: w.res, m, geo, ver: this.vers(w.x, w.z, w.size), t: now, seen: 0 };
        this.build(T);
        m.updateMatrix();
        this.group.add(m);
        this.tiles.set(k, T);
        made++;
      } else if (w.size <= 16) {
        const v = this.vers(w.x, w.z, w.size);
        // roda passando muda o bloco a cada passo: refaz poucas vezes por segundo, o mais perto primeiro
        if (v !== T.ver && now - T.t > (w.d < 14 ? 0.07 : w.d < 40 ? 0.2 : 0.7)) {
          if (late) this.pending++;
          else {
            T.ver = v;
            T.t = now;
            this.build(T);
            made++;
          }
        }
      }
      T.seen = this.frame;
    }
    // quem saiu só some depois que o lugar dele foi coberto
    if (!this.pending || ms === Infinity)
      for (const T of this.tiles.values()) {
        if (T.seen === this.frame) continue;
        this.tiles.delete(T.k);
        this.group.remove(T.m);
        const p = this.pool.get(T.res);
        if (p) p.push(T.geo);
        else this.pool.set(T.res, [T.geo]);
      }
  }
  stats(): { tiles: number } {
    return { tiles: this.tiles.size };
  }
  dispose(): void {
    for (const T of this.tiles.values()) T.geo.g.dispose();
    for (const p of this.pool.values()) for (const g of p) g.g.dispose();
    this.mat.dispose();
  }
}
const RG = new Map<number, number[]>();
/** vértices da borda, em volta (anti-horário visto de cima → saia virada para fora) */
function ringOf(n: number): number[] {
  let r = RG.get(n);
  if (r) return r;
  r = [];
  const q = n + 1;
  for (let i = 0; i < n; i++) r.push(i);
  for (let j = 0; j < n; j++) r.push(j * q + n);
  for (let i = n; i > 0; i--) r.push(n * q + i);
  for (let j = n; j > 0; j--) r.push(j * q);
  RG.set(n, r);
  return r;
}

/* ------------------------------ rios ------------------------------ */
export function waterMesh(map: JourneyMap, q: GfxQ, sky: Sky, which: 'creek' | 'river'): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const L = which === 'creek' ? CREEK : RIVER;
  const wy = which === 'creek' ? CREEK_Y : RIVER_Y;
  const c = which === 'creek' ? 1.5 : 5;
  const R = which === 'creek' ? 10.5 : 56;
  const id = new Map<number, number>();
  const P: number[] = [];
  const N: number[] = [];
  const C: number[] = [];
  const F: number[] = [];
  const ix: number[] = [];
  const near = (x: number, z: number): [number, number, number] => {
    let b = 1e18;
    let ux = 1;
    let uz = 0;
    for (let i = 0; i < L.length - 1; i++) {
      const dx = L[i + 1][0] - L[i][0];
      const dz = L[i + 1][1] - L[i][1];
      const t = clamp(((x - L[i][0]) * dx + (z - L[i][1]) * dz) / (dx * dx + dz * dz), 0, 1);
      const d = Math.hypot(x - L[i][0] - dx * t, z - L[i][1] - dz * t);
      const k = 1 / (d + 6) ** 4;
      if (d < b) b = d;
      const l = Math.hypot(dx, dz);
      // sentido da corrente emendado nas quinas
      if (i === 0) {
        ux = 0;
        uz = 0;
      }
      ux += (dx / l) * k;
      uz += (dz / l) * k;
    }
    const l = Math.hypot(ux, uz) || 1;
    return [b, ux / l, uz / l];
  };
  const vert = (i: number, j: number): number => {
    const k = j * 4096 + i;
    const o = id.get(k);
    if (o !== undefined) return o;
    const x = i * c;
    const z = j * c;
    const d = wy - map.height(clamp(x, 0, W), clamp(z, 0, D));
    const [, ux, uz] = near(x, z);
    P.push(x, wy, z);
    N.push(0, 1, 0);
    C.push(ss(0.42, 0.05, d) * 0.4, ss(0.1, -0.05, d), 0);
    const v = which === 'creek' ? 0.9 : 0.7;
    F.push(ux * v, uz * v, 1 - clamp(d / 1.5, 0, 1) * 0.62);
    id.set(k, P.length / 3 - 1);
    return P.length / 3 - 1;
  };
  const xs = L.map((p) => p[0]);
  const zs = L.map((p) => p[1]);
  for (let j = Math.floor((Math.min(...zs) - R) / c); j <= Math.min(D / c, (Math.max(...zs) + R) / c); j++)
    for (let i = Math.floor((Math.min(...xs) - R) / c); i < Math.min(W / c, (Math.max(...xs) + R) / c); i++) {
      const x = (i + 0.5) * c;
      const z = (j + 0.5) * c;
      if (near(x, z)[0] > R) continue;
      const e = c * 0.75;
      if (Math.min(map.height(x, z), map.height(x - e, z - e), map.height(x + e, z - e), map.height(x - e, z + e), map.height(x + e, z + e)) > wy + 0.12) continue;
      const a = vert(i, j);
      const b = vert(i + 1, j);
      const f = vert(i, j + 1);
      const g = vert(i + 1, j + 1);
      ix.push(a, f, b, b, f, g);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('aFlow', new THREE.Float32BufferAttribute(F, 3));
  g.setIndex(ix);
  const m = new THREE.Mesh(g, riverMaterial(q, sky));
  m.renderOrder = 2;
  return m;
}

/* ------------------------------ mata, moita, pedra e sombras ------------------------------ */
const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

export class Woods {
  readonly mata: Forest;
  readonly grass: GrassField | null = null;
  private ids = new Map<number, number>();
  private blobs: BlobShadows;
  private bx = 1e9;
  private bz = 1e9;
  private bm: THREE.MeshLambertMaterial;
  private rm = new THREE.MeshLambertMaterial({ vertexColors: true });
  private fall: { m: THREE.Mesh; t: number; ax: THREE.Vector3; q0: THREE.Quaternion; y: number }[] = [];

  constructor(
    private map: JourneyMap,
    private g: GroundField,
    private scene: THREE.Scene,
    r: THREE.WebGLRenderer,
    readonly tier: Tier,
  ) {
    this.blobs = new BlobShadows(scene, 220, 0.72);
    const F = (this.mata = new Forest(scene, r, tier, { far: [360, 460, 620, 800][tier], models: 24, block: 32 }));
    const v = tier >= 1 ? 2 : 1;
    const H = [11, 12, 10, 15];
    const S = [F.species({ kind: 'broad', h: H[0], seed: 3 }, v), F.species({ kind: 'acai', h: H[1], seed: 5 }, v), F.species({ kind: 'ipe', h: H[2], seed: 7 }, v), F.species({ kind: 'rubber', h: H[3], seed: 9 }, v)];
    const shrub = [F.species({ kind: 'mango', h: 2.5, seed: 41, leaf: '#5c9a34', leaf2: '#2c5a1c' }, 2), F.species({ kind: 'broad', h: 2.1, seed: 47, leaf: '#8a9a3c', leaf2: '#4c5a1e' }, 1)];
    this.bm = natureMat({ amp: 0.012, y0: 0.1 });
    const dye = (g: THREE.BufferGeometry, r: number, gg: number, b: number) => {
      const c = g.attributes.color as THREE.BufferAttribute;
      for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * r, c.getY(i) * gg, c.getZ(i) * b);
      return g;
    };
    const px = [15, 12, 9, 7][tier];
    const mod = (g: THREE.BufferGeometry, mat: THREE.Material, pp: number) => {
      g.computeBoundingBox();
      const bb = g.boundingBox!;
      const c = new THREE.Vector3(0, (bb.min.y + bb.max.y) / 2, 0);
      const r = Math.max(Math.hypot(bb.max.x, bb.max.z) * 0.9, (bb.max.y - bb.min.y) / 2);
      return F.field.addModel({ levels: [{ parts: [{ geo: g, mat }], px: pp }], c, r, slot: F.atlas.add(c, r, () => new THREE.Mesh(g, mat)) });
    };
    const low = [dye(natureFern(5), 0.36, 0.6, 0.2), natureTuft('#5d7a2c', '#b9b04e', 11, 0.95, undefined, 6), natureTuft('#4d7a2e', '#9cc04e', 9, 0.7, undefined, 9)].map((g) => mod(g, this.bm, px));
    const rocks = [2, 7].map((k) => mod(dye(natureRock(k, '#7a8a44', 0.3), 0.95, 0.82, 0.7), this.rm, px));
    F.ready();
    for (const p of map.props) {
      if (p.gone) continue;
      const y = map.height(p.x, p.z);
      if (p.kind === 'rock') {
        const s = p.r * 1.25;
        _m.compose(_p.set(p.x, y - 0.22 * s, p.z), _q.setFromAxisAngle(UP, p.yaw), _s.set(s, s, s));
        _c.setRGB(0.62, 0.57, 0.52);
        this.ids.set(p.id, F.field.add(rocks[p.id & 1], _m, _c));
      } else this.ids.set(p.id, F.plant(S[p.sp], p.x, y - 0.14, p.z, { s: p.h / H[p.sp], rot: p.yaw }));
    }
    // moita e touceira na borda da mata e na beira da pista; longe da estrada não planta nada
    const st = [4.2, 3.4, 2.7, 2.3][tier];
    for (let j = 0; j < D / st; j++)
      for (let i = 0; i < W / st; i++) {
        const x = (i + hash2(i, j, 31)) * st;
        const z = (j + hash2(i, j, 32)) * st;
        const rd = map.roadDist(x, z);
        if (rd < 4.6 || rd > 30) continue;
        const pick = hash2(i, j, 33);
        const sz = hash2(i, j, 34);
        const n = vnoise2(x / 5.5, z / 5.5, 11);
        if (pick > 0.62 - rd * 0.011 || (rd < 9 && n < 0.36) || map.near(x, z, 1.6).length) continue;
        if (map.muds.some((m) => Math.hypot(m.x - x, m.z - z) < m.hl + 3) || map.piles.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + 1.4)) continue;
        if (Math.hypot(x - 196, z - 62) < 26) continue;
        const y = map.height(x, z);
        if (y < map.waterY(x, z) + 0.35) continue;
        const far = rd > 9.5;
        const v = 0.8 + sz * 0.35;
        if (far && sz > 0.68) {
          const q = 0.45 + hash2(i, j, 35) * 0.8;
          F.plant(shrub[i & 1], x, y - 0.62 * q, z, { s: q });
          continue;
        }
        const rock = sz < 0.09;
        const k = rock ? rocks[i & 1] : low[far && n > 0.5 ? 0 : 1 + (i & 1)];
        const s = rock ? 0.12 + pick * 0.7 : far ? 0.8 + sz * 0.6 : 0.45 + sz * 0.5;
        _m.compose(_p.set(x, y - (rock ? 0.2 * s : 0.08), z), _q.setFromAxisAngle(UP, sz * 60), _s.set(s, s * (0.8 + n * 0.4), s));
        _c.setRGB(v * (rock ? 0.62 : 1), v * (rock ? 0.56 : 1), v * (rock ? 0.5 : 0.95));
        F.field.add(k, _m, _c);
      }
    const gq = natureQ(tier).grass;
    if (gq && tier >= 2)
      this.grass = new GrassField(
        scene,
        {
          height: (x, z) => g.heightAt(x, z),
          cell: (x, z, out) => {
            g.soilAt(x, z, SX);
            if (SX.veg < 0.45 || g.waterAt(x, z) > 0.01) return 0;
            const y = map.height(x, z);
            if (y < map.waterY(x, z) + 0.8) return 0;
            const n = vnoise2(x / 7.3, z / 7.3, 3);
            const d = vnoise2(x / 23, z / 23, 4);
            out[0] = 0.2 + d * 0.24;
            out[1] = 0.33 + d * 0.1;
            out[2] = 0.075;
            out[3] = 0.55 + n * 0.8;
            return ss(0.45, 0.9, SX.veg) * (0.35 + n * 0.75);
          },
        },
        gq,
        { width: 0.62, height: 0.6 },
      );
  }
  /** props que caíram desde a última vez: árvore tomba, pedra some */
  sync(): void {
    for (const [pid, id] of this.ids) {
      const p = this.byId.get(pid);
      if (!p?.gone) continue;
      this.ids.delete(pid);
      if (p.kind === 'tree') this.topple(p, id);
      this.mata.remove(id);
      this.bx = 1e9;
    }
  }
  private byId0: Map<number, Prop> | null = null;
  private get byId(): Map<number, Prop> {
    return (this.byId0 ??= new Map(this.map.props.map((p) => [p.id, p])));
  }
  /** direção em que a próxima árvore cai */
  push = new THREE.Vector3(1, 0, 0);
  private topple(p: Prop, id: number): void {
    const m = new THREE.Mesh(this.mata.geometryOf(id), this.mata.mat);
    const s = p.h / [11, 12, 10, 15][p.sp];
    m.scale.setScalar(s);
    m.position.set(p.x, this.g.heightAt(p.x, p.z) - 0.1, p.z);
    m.rotation.y = p.yaw;
    this.scene.add(m);
    const ax = new THREE.Vector3(this.push.z, 0, -this.push.x).normalize();
    this.fall.push({ m, t: 0, ax, q0: m.quaternion.clone(), y: m.position.y });
  }
  update(cam: THREE.PerspectiveCamera, dt: number, px: number, pz: number): void {
    this.sync();
    this.mata.update(cam, dt);
    for (let i = this.fall.length - 1; i >= 0; i--) {
      const f = this.fall[i];
      f.t += dt;
      // acelera caindo, bate e quica um pouco; depois some no mato
      const k = f.t < 1.5 ? Math.pow(f.t / 1.5, 2.6) : 1 - 0.035 * Math.abs(Math.sin((f.t - 1.5) * 9)) * Math.exp(-(f.t - 1.5) * 4);
      f.m.quaternion.setFromAxisAngle(f.ax, k * 1.5).multiply(f.q0);
      if (f.t > 14) f.m.position.y = f.y - (f.t - 14) * 0.6;
      if (f.t > 18) {
        this.scene.remove(f.m);
        this.fall.splice(i, 1);
      }
    }
    const c = cam.position;
    if (Math.hypot(c.x - this.bx, c.z - this.bz) > 7) {
      this.bx = c.x;
      this.bz = c.z;
      const R = [50, 70, 90, 115][this.tier];
      this.blobs.begin();
      const h = (x: number, z: number) => this.g.heightAt(x, z);
      for (const t of this.mata.trunks) {
        if (t.h < 0.9 && t.r < 0.05) continue;
        const dx = t.x - c.x;
        const dz = t.z - c.z;
        if (dx * dx + dz * dz > R * R) continue;
        const e = 1.6;
        this.blobs.push(t.x, t.y + 0.16, t.z, Math.min(6, 0.8 + t.r * 11), (h(t.x - e, t.z) - h(t.x + e, t.z)) / (2 * e), 1, (h(t.x, t.z - e) - h(t.x, t.z + e)) / (2 * e));
      }
      this.blobs.end();
    }
    this.grass?.update(c.x, c.y, c.z, px, pz, 2.4);
  }
  dispose(): void {
    this.mata.dispose();
    this.blobs.dispose();
    this.grass?.dispose();
    this.bm.dispose();
    this.rm.dispose();
  }
}
const SX: SoilX = { wet: 0, firm: 0, soft: 0, sand: 0, grav: 0, veg: 0 };

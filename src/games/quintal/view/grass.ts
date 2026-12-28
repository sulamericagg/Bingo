/* ============================================================
 *  O CAPIM. Cada fio é uma fita de verdade (sem cartaz com recorte), instanciada em BLOCOS de 2 m.
 *
 *  - Três níveis: fio completo (perto) → fio simples → ponta única; todos usam as MESMAS raízes, em ordem
 *    de importância. Perto da troca, os fios a mais vão murchando e os que ficam engrossam: não há "pulo".
 *  - O vértice lê o mapa de corte: o fio é CORTADO na altura (topo reto e claro), não encolhido.
 *  - A CPU só escolhe blocos: fora da câmera, sem capim ou atrás da casa não entra na lista (1 chamada de
 *    desenho por nível, qualquer que seja o tamanho do quintal).
 * ============================================================ */
import * as THREE from 'three';
import { BLK, CELL } from '../sim/field';
import type { Lot } from '../sim/lots';
import { MAX_PUSH, TURF_GLSL, Turf } from './turf';
import type { Tier } from '../../../3d/gfx';

const P = BLK * CELL;
interface GLod {
  /** fios por m², segmentos por fio, até que distância (m) */
  n: number;
  seg: number;
  to: number;
}
/** densidade por nível de qualidade; o chão texturizado esconde a falta de fio */
export const GRASS_Q: Record<Tier, { lod: GLod[]; w: number; push: number; short: number }> = {
  0: { lod: [{ n: 84, seg: 2, to: 6.5 }, { n: 34, seg: 2, to: 15 }, { n: 13, seg: 1, to: 99 }], w: 0.03, push: 3, short: 10 },
  1: { lod: [{ n: 120, seg: 3, to: 7.5 }, { n: 46, seg: 2, to: 18 }, { n: 16, seg: 1, to: 99 }], w: 0.026, push: 4, short: 13 },
  2: { lod: [{ n: 230, seg: 3, to: 8.5 }, { n: 84, seg: 2, to: 20 }, { n: 24, seg: 1, to: 99 }], w: 0.018, push: 6, short: 18 },
  3: { lod: [{ n: 300, seg: 4, to: 11 }, { n: 110, seg: 2, to: 27 }, { n: 32, seg: 1, to: 99 }], w: 0.0155, push: 6, short: 24 },
};

/** raízes do bloco em ordem: qualquer começo da lista já cobre o bloco por igual */
function roots(n: number): Float32Array {
  const out = new Float32Array(n * 4);
  let s = 12345;
  const rnd = () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9), ((s ^ (s >>> 13)) >>> 0) / 4294967296);
  for (let i = 0; i < n; i++) {
    // sequência R2 (bem espalhada em qualquer prefixo) + tremida; 1 em 3 nasce colado no anterior (touceira)
    let x = (0.5 + (i + 1) * 0.7548776662466927) % 1;
    let z = (0.5 + (i + 1) * 0.5698402909980532) % 1;
    x += (rnd() - 0.5) * 0.07;
    z += (rnd() - 0.5) * 0.07;
    if (i > 8 && rnd() < 0.34) {
      const k = Math.floor(rnd() * i) * 4;
      x = out[k] / P + 0.5 + (rnd() - 0.5) * 0.05;
      z = out[k + 1] / P + 0.5 + (rnd() - 0.5) * 0.05;
    }
    out[i * 4] = (((x + 1) % 1) - 0.5) * P;
    out[i * 4 + 1] = (((z + 1) % 1) - 0.5) * P;
    out[i * 4 + 2] = rnd() * 6.2832;
    out[i * 4 + 3] = rnd();
  }
  return out;
}

const VS = /* glsl */ `
#include <common>
${TURF_GLSL}
attribute vec4 aB;
attribute vec3 aV;
attribute vec3 iO;
uniform vec4 uLod;   // começa a murchar, termina, fração que fica, largura no fim
uniform vec2 uW;     // largura do fio, distância em que o aparado some
uniform vec4 uPush[${MAX_PUSH}];
varying vec3 vC;
varying vec4 vK;     // lado, altura 0..1, brilho próprio, topo cortado
varying float vF;
void main() {
  float q = iO.z;
  vec2 p = aB.xy;
  float yaw = aB.z + q * 1.7;
  if (q > 3.5) { p.x = -p.x; q -= 4.0; }
  if (q > 1.5) { p = -p; q -= 2.0; }
  if (q > 0.5) p = vec2(-p.y, p.x);
  vec2 r = iO.xy + p;
  vec2 rc = r + (vec2(fract(aB.w * 17.31), fract(aB.w * 91.7)) - 0.5) * 0.11;
  vec4 c = cutAt(rc);
  float h = c.r * 2.55;
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vC = vec3(0.0); vK = vec4(0.0); vF = 0.0;
  if (h < 0.012) return;
  vec4 b = baseAt(rc);
  float nat = b.r * 2.55;
  float kind = floor(b.g * 6.375 + 0.5);
  bool low = h < 0.16;
  if (low) kind = 0.0;
  float r1 = fract(aB.w * 7.13), r2 = fract(aB.w * 53.7), r3 = fract(aB.w * 311.3);
  vec3 cam = cameraPosition;
  vec2 tc = r - cam.xz;
  float dist = length(tc);
  // troca de nível: os fios a mais murcham, os outros engrossam
  float k = smoothstep(uLod.x, uLod.y, dist);
  float keep = mix(1.0, uLod.z, k);
  float live = clamp((keep - aV.z) * 14.0 + 0.5, 0.0, 1.0);
  bool cut = h < nat - 0.03;
  if (low) live *= 1.0 - smoothstep(uW.y * 0.55, uW.y, dist);
  if (live <= 0.0) return;
  float Hn = nat * (0.66 + 0.5 * r1 * (0.6 + 0.4 * r2));
  float hb = cut ? min(Hn, h * (0.72 + 0.5 * r2)) : Hn;
  float t = aV.y;
  float s = t * hb / Hn;
  float cana = step(0.5, kind) * step(kind, 1.5);
  // perfil do fio: fino embaixo, cheio no meio, ponta
  float prof = mix(0.62, 1.0, smoothstep(0.0, 0.25, s)) * (1.0 - pow(s, 2.6)) + 0.05;
  float w = uW.x * (0.7 + 0.6 * r3) * prof * mix(1.0, uLod.w, k) * live * (1.0 + 1.1 * cana);
  if (low) w *= 0.62;
  else w *= 0.8 + min(nat, 1.6) * 0.42;
  // largura mínima na tela: sem isto o fio longe pisca
  w = max(w, dist * 0.0011 * live);
  vec2 side = vec2(cos(yaw), sin(yaw));
  vec2 face = vec2(-side.y, side.x);
  // longe, o fio se vira um pouco para a câmera (nunca fica de perfil)
  vec2 pv = vec2(-tc.y, tc.x) / max(dist, 0.001);
  side = normalize(mix(side, pv * sign(dot(side, pv) + 0.0001), smoothstep(4.0, 16.0, dist) * 0.7));
  // tombo natural + vento (duas ondas que passam pelo quintal)
  vec2 lean = face * (0.10 + 0.46 * r2) * (1.0 - 0.55 * cana);
  float ph = dot(r, uWind.xy);
  float gust = 0.5 + 0.5 * sin(ph * 0.42 - uTime * 1.35 + vno(r * 0.16) * 5.0);
  float wv = (0.10 + 0.34 * gust * gust) * uWind.z + 0.05 * sin(uTime * 4.2 + aB.w * 50.0 + ph * 2.0);
  lean += uWind.xy * wv * (1.0 - 0.5 * cana);
  float press = 0.0;
  if (!low) for (int i = 0; i < PUSH_N; i++) {
    vec4 P4 = uPush[i];
    if (P4.w <= 0.0) continue;
    vec2 d = r - P4.xy;
    float l = length(d);
    float m = smoothstep(P4.z, P4.z * 0.25, l) * P4.w;
    lean += d / max(l, 0.05) * m * 1.5;
    press = max(press, m);
  }
  if (c.g > 0.0 && low) { float a = (c.g * 255.0 - 1.0) / 240.0 * TAU; lean += vec2(sin(a), cos(a)) * 0.85; }
  float y = s * Hn;
  float ll = length(lean);
  vec2 off = lean * s * s * Hn;
  y *= 1.0 - 0.30 * min(1.4, ll) * s;
  y *= 1.0 - 0.5 * press;
  float gy = gyAt(r);
  vec3 W = vec3(r.x + off.x + side.x * aV.x * w, gy + y - 0.015, r.y + off.y + side.y * aV.x * w);
  // luz por vértice: normal arredondada (o lado do fio vira um pouco) misturada com "para cima"
  vec3 T = normalize(vec3(lean.x * 2.0 * s, 1.0, lean.y * 2.0 * s));
  vec3 N = normalize(cross(vec3(side.x, 0.0, side.y), T));
  vec3 V = normalize(cam - W);
  if (dot(N, V) < 0.0) N = -N;
  N = normalize(N + vec3(side.x, 0.0, side.y) * aV.x * 0.75);
  N = normalize(mix(N, vec3(0.0, 1.0, 0.0), 0.42));
  // quanto do fio está enterrado no mato vizinho (olhando do lado da câmera): a borda do corte fica à mostra
  vec2 tw = -tc / max(dist, 0.001);
  float hN = cutAt(r + tw * 0.30).r * 2.55;
  float bury = clamp((hN - y) / max(0.25, nat * 0.9), 0.0, 1.0);
  float ao = mix(1.0, 0.16, bury * smoothstep(1.0, 0.0, s * 0.9)) * mix(0.55, 1.0, smoothstep(0.0, 0.12, y));
  float sun = sunAt(vec3(r.x, gy + y * 0.8 + 0.05, r.y));
  // sombra que o mato alto do lado do sol faz no que já foi aparado
  if (low) {
    vec2 sd = uSunDir.xz / max(0.15, uSunDir.y);
    float h1 = cutAt(r + sd * 0.22).r * 2.55, h2 = cutAt(r + sd * 0.55).r * 2.55;
    sun *= 1.0 - 0.8 * max(smoothstep(0.2, 0.45, h1), smoothstep(0.5, 0.75, h2));
  }
  vec3 tint = lawnTint(r, kind) * (0.78 + 0.5 * r3);
  tint = mix(tint, tint * vec3(1.35, 1.12, 0.62), step(0.86, r1) * 0.8);
  vec3 root = tint * vec3(0.42, 0.50, 0.40);
  vec3 col = mix(root, tint * 1.12, smoothstep(0.0, 0.75, s));
  if (!cut) col = mix(col, tint * vec3(1.55, 1.35, 1.1), smoothstep(0.72, 1.0, s) * 0.55);
  if (cana > 0.5) col *= 0.72 + 0.28 * step(0.12, fract(s * 7.0 + r1));
  // aparado: tapete mais claro, com a listra que depende de onde se olha
  if (low) {
    col = lawnTint(r, 0.0) * mix(0.72, 1.16, t) * (0.86 + 0.28 * r3);
    N = vec3(0.0, 1.0, 0.0);
    ao = mix(0.7, 1.0, t);
    if (c.g > 0.0) { float a = (c.g * 255.0 - 1.0) / 240.0 * TAU; col *= 1.0 + 0.34 * dot(-tw, vec2(sin(a), cos(a))); }
  }
  float dl = max(0.0, dot(N, uSunDir));
  float thru = low ? 0.0 : pow(max(0.0, dot(-V, uSunDir)), 3.0) * (0.35 + 0.65 * s);
  vec3 lit = uSunCol * sun * (dl * 0.92 + 0.10) + mix(uGnd, uSky, 0.5 + 0.5 * N.y);
  vec3 o = col * lit * ao;
  o += col * vec3(1.35, 1.25, 0.35) * uSunCol * sun * thru * 1.5 * mix(ao, 1.0, 0.4);
  #ifdef SPEC
  vec3 H = normalize(V + uSunDir);
  o += uSunCol * sun * pow(max(0.0, dot(N, H)), 26.0) * 0.16 * ao * smoothstep(0.2, 0.8, s);
  #endif
  float glow = 0.0;
  if (kind > 1.5 && kind < 2.5 && !low) glow = smoothstep(0.35, 1.0, s) * (0.65 + 0.35 * sin(uTime * 2.2 + r1 * 6.0 + ph));
  o = mix(o, vec3(0.20, 1.05, 0.72), glow * 0.72);
  // varinha: o que ainda falta pulsa em dourado
  if (uHint > 0.0 && !low && b.b < 0.5) {
    float pw = 0.5 + 0.5 * sin(uTime * 5.0 - dist * 1.1);
    o = mix(o, vec3(1.9, 1.15, 0.12), uHint * (0.25 + 0.6 * pw) * smoothstep(0.1, 0.9, s));
  }
  vF = fogK(distance(cam, W));
  vC = o;
  vK = vec4(aV.x, t, glow, cut ? 1.0 : 0.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(W, 1.0);
}`;
const FS = /* glsl */ `
uniform vec3 uFogC;
varying vec3 vC;
varying vec4 vK;
varying float vF;
void main() {
  // nervura clara no meio e o talho claro onde a lâmina passou
  float m = 1.0 - abs(vK.x);
  vec3 c = vC * (0.86 + 0.28 * smoothstep(0.35, 0.95, m));
  c = mix(c, vC * 1.35 + vec3(0.05, 0.07, 0.02), vK.w * smoothstep(0.80, 0.98, vK.y));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb = mix(gl_FragColor.rgb, FOGC, vF);
}`;

const _f = new THREE.Frustum();
const _m = new THREE.Matrix4();

/** caixa que tapa a visão (casa, garagem, castelo) */
export interface Occluder {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  /** até que altura é parede cheia */
  h: number;
}
/** segmento câmera→ponto atravessa a caixa, e por baixo do topo dela? */
export function hiddenBy(o: Occluder, cx: number, cy: number, cz: number, x: number, y: number, z: number): boolean {
  const dx = x - cx;
  const dz = z - cz;
  let a = 0;
  let b = 1;
  if (Math.abs(dx) < 1e-6) {
    if (cx < o.x0 || cx > o.x1) return false;
  } else {
    const t0 = (o.x0 - cx) / dx;
    const t1 = (o.x1 - cx) / dx;
    a = Math.max(a, Math.min(t0, t1));
    b = Math.min(b, Math.max(t0, t1));
  }
  if (Math.abs(dz) < 1e-6) {
    if (cz < o.z0 || cz > o.z1) return false;
  } else {
    const t0 = (o.z0 - cz) / dz;
    const t1 = (o.z1 - cz) / dz;
    a = Math.max(a, Math.min(t0, t1));
    b = Math.min(b, Math.max(t0, t1));
  }
  if (a >= b) return false;
  // basta UM ponto do trecho dentro da caixa abaixo do topo: usa o mais baixo
  const y0 = cy + (y - cy) * a;
  const y1 = cy + (y - cy) * b;
  return Math.min(y0, y1) < o.h;
}

export interface GrassStats {
  blocks: number;
  drawn: number;
  /** cortados: fora da câmera, atrás de casa, sem capim que apareça */
  frustum: number;
  hidden: number;
  bare: number;
  tris: number;
  ms: number;
}

export class Grass {
  readonly group = new THREE.Group();
  private lods: { mesh: THREE.InstancedMesh | THREE.Mesh; geo: THREE.InstancedBufferGeometry; at: THREE.InstancedBufferAttribute; arr: Float32Array; tris: number; n: number }[] = [];
  private cx: Float32Array;
  private cz: Float32Array;
  private cy: Float32Array;
  readonly stats: GrassStats = { blocks: 0, drawn: 0, frustum: 0, hidden: 0, bare: 0, tris: 0, ms: 0 };
  occluders: Occluder[] = [];
  /** liga/desliga os cortes (só para medir) */
  cull = { frustum: true, occlusion: true, lod: true };
  private q;

  constructor(
    private lot: Lot,
    turf: Turf,
    tier: Tier,
    fogToneMapped: boolean,
  ) {
    const f = lot.f;
    const N = f.bver.length;
    const Q = (this.q = GRASS_Q[tier]);
    this.cx = new Float32Array(N);
    this.cz = new Float32Array(N);
    this.cy = new Float32Array(N);
    for (let b = 0; b < N; b++) {
      this.cx[b] = f.x0 + ((b % f.bx) + 0.5) * P;
      this.cz[b] = f.z0 + (((b / f.bx) | 0) + 0.5) * P;
      this.cy[b] = lot.gy(this.cx[b], this.cz[b]);
    }
    const count = (n: number) => Math.round(n * P * P);
    const R = roots(count(Q.lod[0].n));
    Q.lod.forEach((L, i) => {
      const n = count(L.n);
      const next = Q.lod[i + 1];
      const geo = new THREE.InstancedBufferGeometry();
      const vpb = L.seg * 2 + 2;
      const B = new Float32Array(n * vpb * 4);
      const V = new Float32Array(n * vpb * 3);
      const I = new (n * vpb > 65535 ? Uint32Array : Uint16Array)(n * L.seg * 6);
      let v = 0;
      let e = 0;
      for (let k = 0; k < n; k++) {
        const v0 = v;
        for (let s = 0; s <= L.seg; s++)
          for (const side of [-1, 1]) {
            B.set(R.subarray(k * 4, k * 4 + 4), v * 4);
            V[v * 3] = side;
            // mais juntos na ponta, onde o fio curva
            V[v * 3 + 1] = L.seg === 1 ? s : 1 - Math.pow(1 - s / L.seg, 1.25);
            V[v * 3 + 2] = (k + 0.5) / n;
            v++;
          }
        for (let s = 0; s < L.seg; s++) {
          const a = v0 + s * 2;
          I.set([a, a + 1, a + 2, a + 2, a + 1, a + 3], e);
          e += 6;
        }
      }
      geo.setAttribute('aB', new THREE.BufferAttribute(B, 4));
      geo.setAttribute('aV', new THREE.BufferAttribute(V, 3));
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v * 3), 3));
      geo.deleteAttribute('position');
      geo.setIndex(new THREE.BufferAttribute(I, 1));
      const arr = new Float32Array(N * 3);
      const at = new THREE.InstancedBufferAttribute(arr, 3);
      at.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('iO', at);
      const defs: Record<string, string | number> = { PUSH_N: i === 0 ? Q.push : i === 1 ? Math.min(3, Q.push) : 0 };
      if (tier >= 2 && i < 2) defs.SPEC = 1;
      const frac = next ? next.n / L.n : 1;
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          ...turf.u,
          uLod: { value: new THREE.Vector4(next ? L.to * 0.62 : 1e4, next ? L.to - 0.2 : 2e4, frac, next ? Math.min(2.1, Math.pow(1 / frac, 0.72)) : 1) },
          uW: { value: new THREE.Vector2(Q.w * Math.pow(Q.lod[0].n / L.n, 0.72), Q.short) },
        },
        defines: defs,
        vertexShader: VS,
        fragmentShader: FS.replace('FOGC', fogToneMapped ? 'uFogC' : 'uFogC'),
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false; // cortado bloco a bloco em update()
      mesh.renderOrder = -1;
      this.group.add(mesh);
      this.lods.push({ mesh, geo, at, arr, tris: n * L.seg * 2, n: 0 });
    });
  }

  /** escolhe os blocos que aparecem e em que nível */
  update(cam: THREE.PerspectiveCamera): void {
    const t0 = performance.now();
    const f = this.lot.f;
    f.sumBlocks();
    const S = this.stats;
    S.blocks = S.drawn = S.frustum = S.hidden = S.bare = S.tris = 0;
    _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    _f.setFromProjectionMatrix(_m);
    const pl = _f.planes;
    const e = cam.matrixWorld.elements;
    const px = e[12];
    const py = e[13];
    const pz = e[14];
    for (const l of this.lods) l.n = 0;
    const L = this.q.lod;
    const N = f.bver.length;
    // perto primeiro: o que está na frente já cobre o de trás (o teste de profundidade poupa pintura)
    for (let b = 0; b < N; b++) {
      if (!f.bAny[b]) continue;
      S.blocks++;
      const x = this.cx[b];
      const z = this.cz[b];
      const y = this.cy[b];
      const top = f.bMax[b] / 100;
      const dx = Math.max(0, Math.abs(px - x) - P / 2);
      const dz = Math.max(0, Math.abs(pz - z) - P / 2);
      const d = Math.hypot(dx, dz);
      // todo aparado: só perto; longe o chão texturizado faz o papel do gramado
      if (top <= 0.16 && d > this.q.short) {
        S.bare++;
        continue;
      }
      if (this.cull.frustum) {
        let out = false;
        const hy = top / 2 + 0.25;
        const cy = y + top / 2;
        for (let i = 0; i < 5 && !out; i++) {
          const p = pl[i];
          const n = p.normal;
          // folga de 0,5 m: o fio tomba para fora do bloco
          out = n.x * x + n.y * cy + n.z * z + p.constant < -(Math.abs(n.x) + Math.abs(n.z)) * (P / 2 + 0.5) - Math.abs(n.y) * hy;
        }
        if (out) {
          S.frustum++;
          continue;
        }
      }
      if (this.cull.occlusion && d > 3) {
        let hid = false;
        for (const o of this.occluders) {
          const ty = y + top + 0.2;
          const h = P / 2 + 0.3;
          if (hiddenBy(o, px, py, pz, x - h, ty, z - h) && hiddenBy(o, px, py, pz, x + h, ty, z - h) && hiddenBy(o, px, py, pz, x - h, ty, z + h) && hiddenBy(o, px, py, pz, x + h, ty, z + h)) {
            hid = true;
            break;
          }
        }
        if (hid) {
          S.hidden++;
          continue;
        }
      }
      let k = 0;
      if (this.cull.lod) while (k < 2 && d > L[k].to) k++;
      const l = this.lods[k];
      const o = l.n++ * 3;
      l.arr[o] = x;
      l.arr[o + 1] = z;
      l.arr[o + 2] = (Math.imul(b + 7, 2654435761) >>> 29) & 7;
      S.drawn++;
      S.tris += l.tris;
    }
    for (const l of this.lods) {
      l.geo.instanceCount = l.n;
      l.mesh.visible = l.n > 0;
      if (!l.n) continue;
      l.at.clearUpdateRanges();
      l.at.addUpdateRange(0, l.n * 3);
      l.at.needsUpdate = true;
    }
    S.ms = performance.now() - t0;
  }
  dispose(): void {
    for (const l of this.lods) {
      l.geo.dispose();
      (l.mesh.material as THREE.Material).dispose();
    }
  }
}

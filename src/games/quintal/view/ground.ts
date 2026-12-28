/* ============================================================
 *  CHÃO do lote (uma malha), PILHAS de capim cortado e FIAPOS voando.
 *  O chão tem a cor média do capim de longe e do gramado aparado de perto: é ele que esconde a falta de
 *  fios no aparelho fraco. Listras, sombra do mato alto e trechos pelados saem do mesmo mapa de corte.
 * ============================================================ */
import * as THREE from 'three';
import { BLK, CELL } from '../sim/field';
import type { Lot } from '../sim/lots';
import { TURF_GLSL, Turf } from './turf';
import { pbrLowTexture, type Tier } from '../../../3d/gfx';

const P = BLK * CELL;
const END = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

const GVS = /* glsl */ `
#include <common>
${TURF_GLSL}
varying vec3 vW;
varying vec3 vN;
void main() {
  vec3 w = (modelMatrix * vec4(position, 1.0)).xyz;
  w.y = gyAt(w.xz);
  float e = 0.6;
  vN = normalize(vec3(gyAt(w.xz - vec2(e, 0)) - gyAt(w.xz + vec2(e, 0)), 2.0 * e, gyAt(w.xz - vec2(0, e)) - gyAt(w.xz + vec2(0, e))));
  vW = w;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const GFS = /* glsl */ `
#include <common>
${TURF_GLSL}
uniform sampler2D uGrassT, uDirtT;
varying vec3 vW;
varying vec3 vN;
void main() {
  vec2 p = vW.xz;
  vec2 uv = (p - uMap.xy) * uMap.z / uN;
  vec4 cs = texture2D(uCut, uv);
  vec4 c = cutAt(p);
  vec4 bs = texture2D(uBase, uv);
  vec4 b = baseAt(p);
  float h = cs.r * 2.55;
  vec3 tv = cameraPosition - vW;
  float dist = length(tv);
  tv /= dist;
  float kind = floor(b.g * 6.375 + 0.5);
  vec3 tint = lawnTint(p, h > 0.16 ? kind : 0.0);
  float g1 = texture2D(uGrassT, p * 0.55).g, g2 = texture2D(uGrassT, p * 0.093).g;
  float near = 1.0 - smoothstep(6.0, 26.0, dist);
  // gramado aparado: tapete fechado com fiapo fino
  float fa = vno(p * 5.0) * 2.6;
  vec2 fd = vec2(cos(fa), sin(fa)), fq = vec2(dot(p, fd), dot(p, vec2(-fd.y, fd.x)));
  float fine = h21(floor(fq * vec2(34.0, 230.0))) * 0.6 + h21(floor(fq.yx * vec2(260.0, 40.0)) + 3.0) * 0.4;
  vec3 lawn = tint * (0.55 + 0.75 * g1) * (0.80 + 0.4 * g2) * mix(1.0, 0.72 + 0.56 * fine, near * (1.0 - smoothstep(1.0, 9.0, dist)) );
  if (c.g > 0.0) {
    float a = (c.g * 255.0 - 1.0) / 240.0 * TAU;
    vec2 v2 = normalize(tv.xz + 1e-4);
    lawn *= 1.0 + 0.34 * dot(v2, vec2(sin(a), cos(a)));
  }
  // debaixo do mato alto: escuro de perto, cor de touceira de longe
  vec3 tall = tint * mix(vec3(0.16, 0.19, 0.16), vec3(0.62, 0.64, 0.55), smoothstep(5.0, 34.0, dist)) * (0.6 + 0.8 * g1);
  float tk = smoothstep(0.10, 0.28, h);
  vec3 col = mix(lawn, tall, tk);
  // terra/areia nos trechos sem capim
  vec3 dt = texture2D(uDirtT, p * 0.32).rgb;
  vec3 dirt = mix(vec3(0.23, 0.145, 0.082) * (0.55 + dt.r * 0.95), vec3(0.72, 0.56, 0.36) * (0.62 + dt.r * 0.5), uDry);
  float bare = smoothstep(0.42, 0.62, bs.a + (g1 - 0.5) * 0.5);
  if (uDry > 0.5) bare = max(bare, (1.0 - tk) * (0.55 + 0.45 * smoothstep(0.35, 0.6, vno(p * 1.3))));
  col = mix(col, dirt, bare);
  // risca de cal do desenho
  float ln = smoothstep(0.16, 0.05, abs(bs.b - 0.5)) * (1.0 - tk * 0.4);
  col = mix(col, vec3(0.92), ln * step(0.01, bs.b) * step(bs.b, 0.99) * 0.9);
  // sombra do mato alto (marcha curta até o sol)
  float sh = sunSoft(vW + vec3(0, 0.03, 0), 2.2);
  if (tk < 0.95) {
    vec2 sd = uSunDir.xz / max(0.15, uSunDir.y);
    float o = 0.0;
    float j = 0.75 + 0.5 * fine * near;
    #if MARCH > 2
    for (int i = 1; i <= 4; i++) { float s = 0.14 * float(i * i) * 0.55 * j + 0.05; o = max(o, smoothstep(-0.10, 0.12, texture2D(uCut, uv + sd * s * uMap.z / uN).r * 2.55 - s)); }
    #else
    for (int i = 1; i <= 2; i++) { float s = 0.26 * float(i) * j; o = max(o, step(s, cutAt(p + sd * s).r * 2.55)); }
    #endif
    sh *= 1.0 - 0.8 * o * (1.0 - tk);
  }
  vec3 N = normalize(vN);
  float dl = max(0.0, dot(N, uSunDir));
  vec3 lit = uSunCol * sh * dl + mix(uGnd, uSky, 0.5 + 0.5 * N.y);
  gl_FragColor = vec4(col * lit, 1.0);
  ${END}
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogC, fogK(dist));
}`;

/* ------------------------------ pilha ------------------------------ */
const PVS = /* glsl */ `
#include <common>
${TURF_GLSL}
attribute vec2 aP;
attribute vec2 iO;
varying vec3 vW;
varying vec3 vN;
varying float vH;
float ph(vec2 p) {
  float q = texture2D(uCut, (p - uMap.xy) * uMap.z / uN).b;
  return q * 0.62 * (0.75 + 0.5 * vno(p * 6.0));
}
void main() {
  vec2 p = iO + aP;
  float h = ph(p);
  vec2 e = vec2(0.1, 0.0);
  vN = normalize(vec3(ph(p - e.xy) - ph(p + e.xy), 0.16, ph(p - e.yx) - ph(p + e.yx)));
  vH = h;
  vW = vec3(p.x, gyAt(p) + h - 0.012, p.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;
/** palha: riscos finos em várias direções */
const STRAW = /* glsl */ `
float straw(vec2 p) {
  float s = 0.0;
  for (int i = 0; i < 3; i++) {
    float a = float(i) * 1.1 + 0.3;
    vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * p;
    vec2 id = floor(q * vec2(9.0, 85.0) + vec2(h21(vec2(floor(q.y * 85.0), float(i))) * 7.0, 0.0));
    s = max(s, h21(id + float(i) * 17.0));
  }
  return s;
}`;
const PFS = /* glsl */ `
#include <common>
${TURF_GLSL}
${STRAW}
varying vec3 vW;
varying vec3 vN;
varying float vH;
void main() {
  float n = vno(vW.xz * 21.0);
  if (vH < 0.006 + 0.016 * n) discard;
  float dist = distance(cameraPosition, vW);
  float k = 1.0 - smoothstep(5.0, 14.0, dist);
  float s = mix(0.72, straw(vW.xz + vN.xz * 0.3), k);
  vec3 base = mix(vec3(0.20, 0.36, 0.045), vec3(0.44, 0.44, 0.09), vno(vW.xz * 3.0));
  vec3 col = base * (0.35 + 0.95 * s * s) * (0.55 + 0.45 * smoothstep(0.0, 0.08, vH));
  float sh = sunSoft(vW + vec3(0.0, 0.05, 0.0), 2.2);
  vec3 N = normalize(vN);
  float dl = max(0.0, dot(N, uSunDir) * 0.85 + 0.15);
  vec3 lit = uSunCol * sh * dl + mix(uGnd, uSky, 0.5 + 0.5 * N.y);
  gl_FragColor = vec4(col * lit, 1.0);
  ${END}
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogC, fogK(dist));
}`;
/** fiapos deitados por cima da pilha: dão o volume fofo */
const LVS = /* glsl */ `
#include <common>
${TURF_GLSL}
attribute vec4 aB;
attribute vec2 aV;
attribute vec2 iO;
varying vec3 vC;
void main() {
  vec2 r = iO + aB.xy;
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vC = vec3(0.0);
  float q = texture2D(uCut, (r - uMap.xy) * uMap.z / uN).b * 0.62;
  float dist = distance(cameraPosition.xz, r);
  float live = smoothstep(0.004, 0.03, q - 0.02 * fract(aB.w * 9.7)) * (1.0 - smoothstep(LFAR * 0.6, LFAR, dist));
  if (live <= 0.0) return;
  float r1 = fract(aB.w * 7.13), r2 = fract(aB.w * 53.7);
  vec2 d = vec2(cos(aB.z), sin(aB.z)), n = vec2(-d.y, d.x);
  float len = 0.05 + 0.10 * r1;
  float w = max(0.0065 + 0.005 * r2, dist * 0.0011) * live;
  float up = (r2 - 0.25) * 0.055;
  vec2 xz = r + d * aV.x * len * 0.5 * live + n * aV.y * w * (1.0 - 0.7 * step(0.0, aV.x) * abs(aV.x));
  float h = q * (0.75 + 0.5 * vno(r * 6.0));
  vec3 W = vec3(xz.x, gyAt(r) + h * (0.72 + 0.4 * r2) + 0.006 + up * aV.x + 0.012 * (1.0 - aV.x * aV.x), xz.y);
  vec3 N = normalize(vec3(n.x * (r1 - 0.5), 1.0, n.y * (r1 - 0.5)));
  vec3 c = mix(vec3(0.24, 0.42, 0.055), vec3(0.55, 0.52, 0.13), r1 * r1) * (0.7 + 0.6 * r2);
  float sun = sunAt(W + vec3(0.0, 0.05, 0.0));
  vC = c * (uSunCol * sun * (0.25 + 0.85 * max(0.0, dot(N, uSunDir))) + mix(uGnd, uSky, 0.9));
  gl_Position = projectionMatrix * viewMatrix * vec4(W, 1.0);
}`;
const CFS = /* glsl */ `
varying vec3 vC;
void main() {
  gl_FragColor = vec4(vC, 1.0);
  ${END}
}`;

/* ------------------------------ fiapos no ar ------------------------------ */
const FVS = /* glsl */ `
#include <common>
${TURF_GLSL}
attribute vec2 aV;
attribute vec4 i0; // origem, nascimento
attribute vec4 i1; // velocidade, vida
attribute vec4 i2; // sorte, comprimento, matiz, modo (0 cai, 1 voa para o cesto)
uniform vec3 uBag;
varying vec3 vC;
void main() {
  float a = uTime - i0.w;
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vC = vec3(0.0);
  if (a < 0.0 || a > i1.w) return;
  float t = a / i1.w;
  vec3 p;
  float s = 1.0;
  if (i2.w < 0.5) {
    float dr = (1.0 - exp(-2.6 * a)) / 2.6;
    p = i0.xyz + i1.xyz * dr;
    p.y -= 1.05 * a * a * (1.0 - 0.35 * min(1.0, a)) ;
    p.xz += vec2(sin(a * 9.0 + i2.x * 40.0), cos(a * 8.0 + i2.x * 31.0)) * 0.05 * min(1.0, a * 2.0) + uWind.xy * uWind.z * 0.35 * a;
    float g = gyAt(p.xz) + 0.015;
    p.y = max(p.y, g);
    s = 1.0 - smoothstep(0.8, 1.0, t);
  } else {
    float e = t * t * (3.0 - 2.0 * t);
    vec3 m = i0.xyz + i1.xyz;
    p = mix(mix(i0.xyz, m, e), mix(m, uBag, e), e);
    s = 1.0 - 0.75 * smoothstep(0.7, 1.0, t);
  }
  float r1 = fract(i2.x * 7.13), r2 = fract(i2.x * 53.7);
  float sp = (6.0 + 10.0 * r1) * a * (i2.w < 0.5 ? step(gyAt(p.xz) + 0.02, p.y) : 1.0) + r2 * 9.0;
  vec3 ax = normalize(vec3(sin(r1 * 40.0), cos(r2 * 30.0) * 0.6, cos(r1 * 51.0)));
  vec3 u = normalize(cross(ax, vec3(0.31, 0.9, 0.17)));
  vec3 v = cross(ax, u);
  vec3 d = u * cos(sp) + v * sin(sp);
  vec3 W = p + d * aV.x * i2.y * 0.5 * s + ax * aV.y * (0.006 + 0.005 * r2) * s;
  vec3 c = i2.z > 1.5 ? vec3(0.25, 1.25, 0.8) : i2.z > 0.5 ? mix(vec3(0.62, 0.50, 0.16), vec3(0.5, 0.42, 0.12), r1) : mix(vec3(0.26, 0.52, 0.06), vec3(0.50, 0.62, 0.12), r1);
  vec3 N = normalize(cross(d, ax));
  vC = c * (uSunCol * (0.35 + 0.75 * abs(dot(N, uSunDir))) + uSky * 0.9);
  gl_Position = projectionMatrix * viewMatrix * vec4(W, 1.0);
}`;

const NQ: Record<Tier, { cell: number; march: number; lie: number; far: number; fly: number; pile: number }> = {
  0: { cell: 1, march: 1, lie: 42, far: 7, fly: 420, pile: 8 },
  1: { cell: 1, march: 2, lie: 70, far: 10, fly: 760, pile: 12 },
  2: { cell: 0.5, march: 4, lie: 130, far: 14, fly: 1500, pile: 16 },
  3: { cell: 0.5, march: 4, lie: 220, far: 18, fly: 2600, pile: 16 },
};

export class Ground {
  readonly group = new THREE.Group();
  readonly bag = new THREE.Vector3();
  private pile: THREE.InstancedBufferGeometry;
  private pileA: THREE.InstancedBufferAttribute;
  private lie: THREE.InstancedBufferGeometry;
  private lieA: THREE.InstancedBufferAttribute;
  private pileM: THREE.Mesh;
  private lieM: THREE.Mesh;
  private fly: THREE.InstancedBufferGeometry;
  private fa: THREE.InstancedBufferAttribute[];
  private head = 0;
  private w0 = 1e9;
  private w1 = -1;
  private lastBorn = -99;
  private flyM: THREE.Mesh;
  private cap: number;
  private kit: { dispose(): void }[] = [];
  private q;
  pileTris = 0;

  constructor(
    private lot: Lot,
    private turf: Turf,
    tier: Tier,
  ) {
    const f = lot.f;
    const Q = (this.q = NQ[tier]);
    const mk = (vs: string, fs: string, u: Record<string, THREE.IUniform>, defs: Record<string, string | number> = {}, side: THREE.Side = THREE.FrontSide) => {
      const m = new THREE.ShaderMaterial({ uniforms: { ...turf.u, ...u }, vertexShader: vs, fragmentShader: fs, defines: defs, side });
      this.kit.push(m);
      return m;
    };
    const tx = (k: 'grass' | 'dirt' | 'sand') => {
      const t = pbrLowTexture(k, tier >= 2 ? 256 : 128);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      return t;
    };
    // chão
    const g = new THREE.PlaneGeometry(f.w, f.d, Math.round(f.w / Q.cell), Math.round(f.d / Q.cell));
    g.rotateX(-Math.PI / 2);
    this.kit.push(g);
    const gm = new THREE.Mesh(g, mk(GVS, GFS, { uGrassT: { value: tx('grass') }, uDirtT: { value: tx(lot.ground === 'areia' ? 'sand' : 'dirt') } }, { MARCH: Q.march }));
    gm.frustumCulled = false;
    this.group.add(gm);

    // pilhas
    const N = f.bver.length;
    const pg = new THREE.InstancedBufferGeometry();
    const n = Q.pile;
    const ap = new Float32Array((n + 1) * (n + 1) * 2);
    const ix: number[] = [];
    for (let j = 0, k = 0; j <= n; j++)
      for (let i = 0; i <= n; i++, k++) {
        ap[k * 2] = (i / n - 0.5) * P;
        ap[k * 2 + 1] = (j / n - 0.5) * P;
        if (i < n && j < n) ix.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2);
      }
    pg.setAttribute('aP', new THREE.BufferAttribute(ap, 2));
    pg.setIndex(ix);
    this.pileA = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    pg.setAttribute('iO', this.pileA);
    this.pile = pg;
    this.pileM = new THREE.Mesh(pg, mk(PVS, PFS, {}));
    // fiapos deitados
    const lg = new THREE.InstancedBufferGeometry();
    const m = Math.round(Q.lie * P * P);
    const lb = new Float32Array(m * 6 * 4);
    const lv = new Float32Array(m * 6 * 2);
    const li: number[] = [];
    for (let k = 0; k < m; k++) {
      const x = (((0.5 + k * 0.7548776662) % 1) - 0.5) * P;
      const z = (((0.5 + k * 0.569840291) % 1) - 0.5) * P;
      const yaw = Math.random() * 6.283;
      const rr = Math.random();
      for (let s = 0; s < 3; s++)
        for (let e = 0; e < 2; e++) {
          const o = k * 6 + s * 2 + e;
          lb.set([x, z, yaw, rr], o * 4);
          lv.set([s - 1, e * 2 - 1], o * 2);
        }
      const a = k * 6;
      li.push(a, a + 1, a + 2, a + 2, a + 1, a + 3, a + 2, a + 3, a + 4, a + 4, a + 3, a + 5);
    }
    lg.setAttribute('aB', new THREE.BufferAttribute(lb, 4));
    lg.setAttribute('aV', new THREE.BufferAttribute(lv, 2));
    lg.setIndex(li);
    this.lieA = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    lg.setAttribute('iO', this.lieA);
    this.lie = lg;
    this.lieM = new THREE.Mesh(lg, mk(LVS, CFS, {}, { LFAR: Q.far.toFixed(1) }, THREE.DoubleSide));
    // fiapos no ar (um anel; o vértice faz a conta toda)
    const fg = new THREE.InstancedBufferGeometry();
    fg.setAttribute('aV', new THREE.BufferAttribute(new Float32Array([-1, -1, -1, 1, 1, -0.35, 1, 0.35]), 2));
    fg.setIndex([0, 1, 2, 2, 1, 3]);
    this.cap = Q.fly;
    this.fa = ['i0', 'i1', 'i2'].map((k) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(Q.fly * 4), 4);
      if (k === 'i0') a.array.fill(-999);
      a.setUsage(THREE.DynamicDrawUsage);
      fg.setAttribute(k, a);
      return a;
    });
    fg.instanceCount = Q.fly;
    this.fly = fg;
    this.flyM = new THREE.Mesh(fg, mk(FVS, CFS, { uBag: { value: this.bag } }, {}, THREE.DoubleSide));
    for (const o of [this.pileM, this.lieM, this.flyM]) {
      o.frustumCulled = false; // instanciado: cortado por bloco em update()
      this.group.add(o);
    }
    this.kit.push(pg, lg, fg);
  }

  /** solta um fiapo. modo 1 voa para o cesto */
  chip(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, len: number, hue = 0, toBag = false): void {
    const k = this.head;
    this.head = (k + 1) % this.cap;
    const o = k * 4;
    const [a, b, c] = this.fa;
    const now = this.turf.u.uTime.value as number;
    a.array[o] = x;
    a.array[o + 1] = y;
    a.array[o + 2] = z;
    a.array[o + 3] = now;
    b.array[o] = vx;
    b.array[o + 1] = vy;
    b.array[o + 2] = vz;
    b.array[o + 3] = life;
    c.array[o] = Math.random();
    c.array[o + 1] = len;
    c.array[o + 2] = hue;
    c.array[o + 3] = toBag ? 1 : 0;
    this.w0 = Math.min(this.w0, k);
    this.w1 = Math.max(this.w1, k);
    this.lastBorn = now + life;
  }

  /** blocos com pilha que a câmera vê */
  update(cam: THREE.PerspectiveCamera): void {
    const f = this.lot.f;
    const e = cam.matrixWorld.elements;
    let n = 0;
    let m = 0;
    const a = this.pileA.array as Float32Array;
    const l = this.lieA.array as Float32Array;
    const far2 = (this.q.far + 1.5) ** 2;
    for (let b = 0; b < f.bver.length; b++) {
      if (!f.bPile[b]) continue;
      const x = f.x0 + ((b % f.bx) + 0.5) * P;
      const z = f.z0 + (((b / f.bx) | 0) + 0.5) * P;
      const dx = x - e[12];
      const dz = z - e[14];
      const d2 = dx * dx + dz * dz;
      // atrás da câmera (com folga de um bloco) não desenha
      if (d2 > 9 && -(dx * e[8] + dz * e[10]) < -1.6 + Math.abs(e[9]) * -3) continue;
      a[n * 2] = x;
      a[n * 2 + 1] = z;
      n++;
      if (d2 < far2) {
        l[m * 2] = x;
        l[m * 2 + 1] = z;
        m++;
      }
    }
    const put = (g: THREE.InstancedBufferGeometry, at: THREE.InstancedBufferAttribute, mesh: THREE.Mesh, k: number) => {
      g.instanceCount = k;
      mesh.visible = k > 0;
      if (!k) return;
      at.clearUpdateRanges();
      at.addUpdateRange(0, k * 2);
      at.needsUpdate = true;
    };
    put(this.pile, this.pileA, this.pileM, n);
    put(this.lie, this.lieA, this.lieM, m);
    this.pileTris = n * this.q.pile * this.q.pile * 2 + m * Math.round(this.q.lie * P * P) * 4;
    if (this.w1 >= this.w0) {
      for (const t of this.fa) {
        t.clearUpdateRanges();
        // deu a volta no anel: sobe tudo
        t.addUpdateRange(this.w0 * 4, (this.w1 - this.w0 + 1) * 4);
        t.needsUpdate = true;
      }
      this.w0 = 1e9;
      this.w1 = -1;
    }
    this.flyM.visible = this.turf.u.uTime.value < this.lastBorn;
  }
  dispose(): void {
    for (const k of this.kit) k.dispose();
  }
}

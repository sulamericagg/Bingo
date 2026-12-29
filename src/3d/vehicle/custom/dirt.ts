/* ============================================================
 *  SUJEIRA E ÁGUA NA LATARIA — um número (0 limpo … 1 barro) quando o caminhão está na estrada; na lavagem, um
 *  mapa: quatro faces (esquerda, direita, frente/trás, cima) coladas numa imagem pequena, com quanto ainda está
 *  sujo e quanto está molhado em cada palmo. O jato apaga o mapa onde bate, e a água escorre.
 *    const m = new DirtMap(partes, 0.7);  const h = m.hit(raio);  m.spray(h.p, h.n, dt);  m.step(dt);  m.clean → 0..1
 *  `DIRT_GLSL` é o trecho de shader que paint.ts usa.
 * ============================================================ */
import * as THREE from 'three';

/** caixa do caminhão no lugar de repouso (m) */
const Z0 = -2.4;
const ZL = 9.2;
const YL = 4.4;
const XW = 3.4;
const W = 256;
const H = 512;
/** faixa de cada face na imagem: [x0, y0, largura, altura] */
const FACE = { l: [0, 0, 256, 128], r: [0, 128, 256, 128], f: [0, 256, 128, 128], b: [128, 256, 128, 128], t: [0, 384, 256, 128] } as const;
type F = keyof typeof FACE;
const KEYS = Object.keys(FACE) as F[];

export const DIRT_PARS = /* glsl */ `
uniform vec4 uDirt; uniform sampler2D uWash; varying vec3 vDW; varying vec3 vDN;
vec2 gbFace(vec4 r, vec2 q) { return texture2D(uWash, (r.xy + clamp(q * r.zw, vec2(0.6), r.zw - 0.6)) / vec2(${W}.0, ${H}.0)).xy; }
float pQ(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float pN(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(pQ(i), pQ(i + vec3(1, 0, 0)), f.x), mix(pQ(i + vec3(0, 1, 0)), pQ(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(pQ(i + vec3(0, 0, 1)), pQ(i + vec3(1, 0, 1)), f.x), mix(pQ(i + vec3(0, 1, 1)), pQ(i + vec3(1)), f.x), f.y), f.z);
}
// x = quanto sobrou de sujeira, y = molhado
vec2 gbWash() {
  vec3 n = normalize(vDN); vec3 w = pow(vec3(abs(n.x), max(n.y, 0.0), abs(n.z)), vec3(5.0)) + vec3(1e-4, 0.0, 0.0); w /= w.x + w.y + w.z;
  // a borda desmancha em manchas: o ponto lido treme um pouco com o ruído
  vec3 j = (vec3(pN(vDW * 5.3), pN(vDW * 5.3 + 31.0), pN(vDW * 13.0 + 7.0)) - 0.5) * vec3(0.03, 0.06, 0.02);
  float z = j.x + j.z + (vDW.z + ${(-Z0).toFixed(1)}) / ${ZL.toFixed(1)}; float y = j.y + vDW.y / ${YL.toFixed(1)}; float x = vDW.x / ${XW.toFixed(1)} + 0.5;
  return gbFace(n.x > 0.0 ? vec4(0.0, 0.0, 256.0, 128.0) : vec4(0.0, 128.0, 256.0, 128.0), vec2(z, y)) * w.x
    + gbFace(n.z > 0.0 ? vec4(0.0, 256.0, 128.0, 128.0) : vec4(128.0, 256.0, 128.0, 128.0), vec2(x, y)) * w.z
    + gbFace(vec4(0.0, 384.0, 256.0, 128.0), vec2(z, x)) * w.y;
}
`;
/** depois da cor pronta: pó por cima, barro embaixo, e o brilho da água. uDirt = (sujeira, molhado, usa mapa, idade da pintura; visto de dentro da cabine = -1 - idade, sem barro) */
export const DIRT_GLSL = /* glsl */ `
  float rst = 0.0;
  float dAge = uDirt.w < 0.0 ? -1.0 - uDirt.w : uDirt.w;
  if (dAge > 0.01 && gbCoat > 0.005) {
    float w = dAge; vec3 q = vGP;
    float n1 = pN(q * 1.9) * 0.55 + pN(q * 5.3 + 7.0) * 0.45; float n2 = pN(q * 19.0) * 0.55 + pN(q * 47.0) * 0.45;
    // sol: tinta queimada, sem brilho, em manchas; mais em cima
    float sun = w * (0.35 + 0.65 * smoothstep(0.3, 0.75, n1 + 0.25 * vGN.y));
    float g = dot(col, vec3(0.3, 0.5, 0.2));
    col = mix(col, mix(vec3(g), col, 0.55) * 0.8 + 0.1, sun * 0.75);
    gbR = mix(gbR, 0.74, w * 0.85); gbMe *= 1.0 - 0.8 * w; gbCoat *= 1.0 - 0.92 * w;
    // ferrugem: come de baixo para cima e em pontos soltos; borda de fundo cinza e escorrido
    float low = smoothstep(2.3, 0.5, q.y);
    float s = n1 * 0.62 + n2 * 0.38 + 0.13 * low;
    float th = 0.94 - 0.33 * w;
    rst = smoothstep(th, th + 0.025, s);
    float halo = smoothstep(th - 0.035, th - 0.01, s) - rst;
    float run = smoothstep(0.62, 0.8, pN(vec3(q.x * 17.0, q.y * 1.3, q.z * 17.0))) * smoothstep(th - 0.16, th, n1 * 0.62 + 0.2 + 0.13 * low) * w;
    col = mix(col, vec3(0.13, 0.055, 0.025), run * 0.4);
    col = mix(col, vec3(0.17, 0.15, 0.135), halo * 0.8);
    col = mix(col, mix(vec3(0.045, 0.02, 0.012), vec3(0.17, 0.066, 0.026), n2), rst);
    gbR = mix(gbR, 0.95, max(rst, run * 0.5)); gbMe *= 1.0 - rst; gbCoat *= 1.0 - rst;
  }
  float dk = uDirt.w < 0.0 ? 0.0 : uDirt.x; float wt = uDirt.y; float hy = vGP.y;
  if (uDirt.z > 0.5) { vec2 q = gbWash(); dk *= q.x; wt = max(wt, q.y); hy = vDW.y; }
  if (dk > 0.004) {
    float lo = smoothstep(2.7, 0.35, hy);
    float nz = (dB.r - 0.5) * 0.5 + (dA.r - 0.5) * 0.45;
    // pó: tira o brilho e a cor aos poucos, mais em cima dos vincos
    float film = clamp(dk * (0.62 + 0.5 * lo) + nz * 0.35 * dk, 0.0, 0.9) * (1.0 - 0.55 * gbGlow);
    col = mix(col, vec3(0.42, 0.34, 0.25) * (0.75 + 0.4 * dA.b), film * 0.72);
    gbR = mix(gbR, 0.93, clamp(film * 1.7, 0.0, 1.0)); gbMe *= 1.0 - film;
    // barro grosso, subindo a partir das rodas
    float md = smoothstep(0.5, 0.74, dk * (0.3 + 0.85 * lo) + nz * 0.8 * min(1.0, dk * 3.0));
    col = mix(col, uMud * (0.6 + 0.65 * dA.b), md * 0.93); gbR = mix(gbR, 0.97, md); gbMe *= 1.0 - md;
    m = max(m, md);
  }
  if (wt > 0.004) {
    float rough = smoothstep(0.3, 0.8, gbR);
    col *= 1.0 - 0.42 * wt * rough;
    gbR = mix(gbR, 0.12 + 0.2 * rough, wt * 0.85);
  }
`;
/** gotas paradas na lataria molhada (relevo) */
export const DROPS_GLSL = /* glsl */ `
  gbH += rst * (0.4 + dA.r) * 0.0012;
  if (wt > 0.02) {
    float px = length(fwidth(vGP));
    vec3 a = abs(vGN); vec2 uv = (a.y > a.x && a.y > a.z ? vGP.xz : a.x > a.z ? vGP.zy : vGP.xy) * 46.0;
    vec2 g = floor(uv); float r = pH(vec3(g, 3.0)); vec2 c = vec2(pH(vec3(g, 7.0)), pH(vec3(g, 11.0))) * 0.5 + 0.25;
    float d = length(fract(uv) - c) / (0.1 + 0.2 * r);
    float k = step(1.0 - 0.75 * wt, r) * (1.0 - smoothstep(0.006, 0.02, px));
    gbH += k * sqrt(max(0.0, 1.0 - d * d)) * 0.0022;
  }
`;

export interface Hit {
  p: THREE.Vector3;
  n: THREE.Vector3;
  d: number;
}
interface Drip {
  f: F;
  x: number;
  y: number;
  v: number;
  w: number;
}
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _e1 = new THREE.Vector3();
const _e2 = new THREE.Vector3();
const _n = new THREE.Vector3();
/** ruído macio 32×32 que se repete: por onde o barro solta antes */
const RUGA = (() => {
  const g = Array.from({ length: 64 }, (_, i) => Math.abs(Math.sin(i * 127.1 + 3.7) * 43758.5453) % 1);
  return Float32Array.from({ length: 1024 }, (_, i) => {
    const x = (i % 32) / 4, y = (i >> 5) / 4;
    const a = Math.floor(x), b = Math.floor(y), f = x - a, h = y - b;
    const q = (u: number, v: number) => g[(v & 7) * 8 + (u & 7)];
    const u = f * f * (3 - 2 * f), v = h * h * (3 - 2 * h);
    return (q(a, b) * (1 - u) + q(a + 1, b) * u) * (1 - v) + (q(a, b + 1) * (1 - u) + q(a + 1, b + 1) * u) * v;
  });
})();
export class DirtMap {
  readonly tex: THREE.DataTexture;
  private px = new Uint8Array(W * H * 2);
  /** onde existe lataria na imagem */
  private has = new Uint8Array(W * H);
  private total = 0;
  private left = 0;
  private tri: Float32Array;
  private drips: Drip[] = [];
  private wetT = 0;
  /** raio do jato na lataria (m) */
  size = 0.34;

  constructor(root: THREE.Object3D, mat: THREE.Material, dirt: number) {
    this.tri = gather(root, mat);
    this.cover();
    for (let i = 0; i < W * H; i++) this.px[i * 2] = 255;
    this.tex = new THREE.DataTexture(this.px, W, H, THREE.RGFormat, THREE.UnsignedByteType);
    this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter;
    this.tex.needsUpdate = true;
    this.left = this.total * 255;
    this.start = dirt;
  }
  /** sujeira com que entrou */
  readonly start: number;
  /** fração limpa 0..1 */
  get clean(): number {
    return this.total ? 1 - this.left / (this.total * 255) : 1;
  }
  /** sujeira média agora, para gravar */
  get dirt(): number {
    return this.start * (1 - this.clean);
  }
  /** marca na imagem onde cada triângulo cai */
  private cover(): void {
    const T = this.tri;
    const P = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < T.length; i += 9) {
      _a.fromArray(T, i);
      _b.fromArray(T, i + 3);
      _c.fromArray(T, i + 6);
      _n.crossVectors(_e1.subVectors(_b, _a), _e2.subVectors(_c, _a));
      const f = faceOf(_n);
      const r = FACE[f];
      [_a, _b, _c].forEach((v, k) => {
        const q = at(f, v);
        P[k * 2] = q[0] * r[2];
        P[k * 2 + 1] = q[1] * r[3];
      });
      const x0 = Math.max(0, Math.floor(Math.min(P[0], P[2], P[4])));
      const x1 = Math.min(r[2] - 1, Math.floor(Math.max(P[0], P[2], P[4])));
      // abaixo do para-choque ninguém consegue mirar: não conta
      const y0 = Math.max(f === 't' ? 0 : 9, Math.floor(Math.min(P[1], P[3], P[5])));
      const y1 = Math.min(r[3] - 1, Math.floor(Math.max(P[1], P[3], P[5])));
      const den = (P[3] - P[5]) * (P[0] - P[4]) + (P[4] - P[2]) * (P[1] - P[5]);
      if (Math.abs(den) < 1e-6) continue;
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const u = ((P[3] - P[5]) * (x + 0.5 - P[4]) + (P[4] - P[2]) * (y + 0.5 - P[5])) / den;
          const v = ((P[5] - P[1]) * (x + 0.5 - P[4]) + (P[0] - P[4]) * (y + 0.5 - P[5])) / den;
          if (u >= 0 && v >= 0 && u + v <= 1) this.has[(r[1] + y) * W + r[0] + x] = 1;
        }
    }
    // teto e chassi por cima não se alcançam do chão: lavam, mas não contam
    this.has.fill(0, FACE.t[1] * W);
    for (const q of this.has) this.total += q;
  }
  /** onde o jato acerta a lataria */
  hit(o: THREE.Vector3, dir: THREE.Vector3): Hit | null {
    const T = this.tri;
    let best = 1e9;
    let at = -1;
    for (let i = 0; i < T.length; i += 9) {
      const ax = T[i], ay = T[i + 1], az = T[i + 2];
      const e1x = T[i + 3] - ax, e1y = T[i + 4] - ay, e1z = T[i + 5] - az;
      const e2x = T[i + 6] - ax, e2y = T[i + 7] - ay, e2z = T[i + 8] - az;
      const px = dir.y * e2z - dir.z * e2y, py = dir.z * e2x - dir.x * e2z, pz = dir.x * e2y - dir.y * e2x;
      const det = e1x * px + e1y * py + e1z * pz;
      if (det > -1e-9 && det < 1e-9) continue;
      const k = 1 / det;
      const sx = o.x - ax, sy = o.y - ay, sz = o.z - az;
      const u = (sx * px + sy * py + sz * pz) * k;
      if (u < 0 || u > 1) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
      const v = (dir.x * qx + dir.y * qy + dir.z * qz) * k;
      if (v < 0 || u + v > 1) continue;
      const t = (e2x * qx + e2y * qy + e2z * qz) * k;
      if (t > 0.05 && t < best) {
        best = t;
        at = i;
      }
    }
    if (at < 0) return null;
    _a.fromArray(T, at);
    const n = new THREE.Vector3().crossVectors(_e1.fromArray(T, at + 3).sub(_a), _e2.fromArray(T, at + 6).sub(_a)).normalize();
    if (n.dot(dir) > 0) n.negate();
    return { p: o.clone().addScaledVector(dir, best), n, d: best };
  }
  /** água batendo: limpa e molha em volta do ponto. Devolve quanta sujeira saiu (0..1 de um golpe cheio) */
  spray(h: Hit, dt: number, power = 1): number {
    let out = 0;
    for (const f of KEYS) {
      const g = f === 'l' ? h.n.x : f === 'r' ? -h.n.x : f === 'f' ? h.n.z : f === 'b' ? -h.n.z : h.n.y;
      const k = Math.min(1, g * 1.5 + 0.12);
      if (k <= 0.02) continue;
      out += this.brush(f, h.p, this.size, 1500 * dt * k * power, 255);
      // escorre dali para baixo
      if (f !== 't' && g > 0.3 && this.drips.length < 46 && Math.random() < dt * 26 * g) {
        const r = FACE[f];
        const q = at(f, h.p);
        this.drips.push({ f, x: (q[0] + (Math.random() - 0.5) * 0.06) * r[2], y: q[1] * r[3], v: 14 + Math.random() * 22, w: 0.8 + Math.random() * 1.1 });
      }
    }
    this.tex.needsUpdate = true;
    return out;
  }
  private brush(f: F, p: THREE.Vector3, rad: number, eat: number, wet: number): number {
    const r = FACE[f];
    const q = at(f, p);
    const cx = q[0] * r[2];
    const cy = q[1] * r[3];
    const sx = f === 'f' || f === 'b' ? r[2] / XW : r[2] / ZL;
    const sy = f === 't' ? r[3] / XW : r[3] / YL;
    const rx = rad * sx;
    const ry = rad * sy;
    let out = 0;
    for (let y = Math.max(0, Math.floor(cy - ry)); y <= Math.min(r[3] - 1, cy + ry); y++)
      for (let x = Math.max(0, Math.floor(cx - rx)); x <= Math.min(r[2] - 1, cx + rx); x++) {
        const d = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry);
        if (d >= 1) continue;
        // miolo limpa logo; a beirada sai rala e desigual, sem linha marcada
        const k = (1 - d * d) * (0.35 + 0.65 * RUGA[((r[1] + y) & 31) * 32 + ((r[0] + x) & 31)]) * (1 - 0.55 * d);
        const i = (r[1] + y) * W + r[0] + x;
        const was = this.px[i * 2];
        const now = Math.max(0, was - eat * k);
        this.px[i * 2] = now;
        this.px[i * 2 + 1] = Math.max(this.px[i * 2 + 1], wet * Math.min(1, k * 2));
        if (this.has[i]) {
          this.left -= was - this.px[i * 2];
          out += (was - now) / 255;
        }
      }
    return out / 60;
  }
  /** água escorrendo e secando */
  step(dt: number): void {
    if (this.drips.length) {
      this.drips = this.drips.filter((d) => {
        const r = FACE[d.f];
        const y1 = d.y - d.v * dt;
        for (let y = Math.floor(d.y); y >= Math.max(0, Math.floor(y1)); y--)
          for (let x = Math.floor(d.x - d.w); x <= d.x + d.w; x++) {
            if (x < 0 || x >= r[2]) continue;
            const i = (r[1] + y) * W + r[0] + x;
            const was = this.px[i * 2];
            this.px[i * 2] = Math.max(0, was - 70);
            this.px[i * 2 + 1] = 255;
            if (this.has[i]) this.left -= was - this.px[i * 2];
          }
        d.y = y1;
        d.x += (Math.random() - 0.5) * 0.4;
        d.v *= 1 - dt * 0.35;
        return d.y > 2 && d.v > 5;
      });
      this.tex.needsUpdate = true;
    }
    this.wetT += dt;
    if (this.wetT > 0.5) {
      this.wetT = 0;
      for (let i = 1; i < this.px.length; i += 2) if (this.px[i] > 1) this.px[i] -= 2;
      this.tex.needsUpdate = true;
    }
  }
  /** lavagem automática: onde está a linha de água (k 0..1, da frente para trás) */
  front(k: number): number {
    return Z0 + ZL * (1 - Math.min(1, k));
  }
  sweep(k: number): void {
    const cut = 1 - k;
    for (const f of KEYS) {
      const r = FACE[f];
      if ((f === 'f' && k < 0.12) || (f === 'b' && k < 0.9)) continue;
      const x0 = f === 'f' || f === 'b' ? 0 : Math.max(0, Math.floor(cut * r[2]));
      for (let y = 0; y < r[3]; y++)
        for (let x = x0; x < r[2]; x++) {
          const i = (r[1] + y) * W + r[0] + x;
          if (this.has[i]) this.left -= this.px[i * 2];
          this.px[i * 2] = 0;
          this.px[i * 2 + 1] = 255;
        }
    }
    this.tex.needsUpdate = true;
  }
  /** acabou: o que sobrou sai junto, e tudo fica molhado */
  finish(): void {
    for (let i = 0; i < W * H; i++) {
      this.px[i * 2] = 0;
      this.px[i * 2 + 1] = 255;
    }
    this.left = 0;
    this.tex.needsUpdate = true;
  }
  /** ponto mais sujo de uma região, para apontar com a seta: devolve o lugar no caminhão */
  worst(): THREE.Vector3 | null {
    let best = 0;
    let where: [F, number, number] | null = null;
    for (const f of KEYS) {
      const r = FACE[f];
      for (let y = 0; y < r[3]; y += 16)
        for (let x = 0; x < r[2]; x += 16) {
          let n = 0;
          for (let b = 0; b < 16; b += 2) for (let a = 0; a < 16; a += 2) {
            const i = (r[1] + y + b) * W + r[0] + x + a;
            if (this.has[i]) n += this.px[i * 2];
          }
          if (n > best) (best = n), (where = [f, (x + 8) / r[2], (y + 8) / r[3]]);
        }
    }
    if (!where || best < 2000) return null;
    const [f, u, v] = where;
    if (f === 't') return new THREE.Vector3((v - 0.5) * XW, 3.6, u * ZL + Z0);
    if (f === 'f' || f === 'b') return new THREE.Vector3((u - 0.5) * XW, v * YL, f === 'f' ? 6 : -1.6);
    return new THREE.Vector3(f === 'l' ? 1.3 : -1.3, v * YL, u * ZL + Z0);
  }
  dispose(): void {
    this.tex.dispose();
  }
}
const faceOf = (n: THREE.Vector3): F => {
  const x = Math.abs(n.x);
  const z = Math.abs(n.z);
  if (n.y > x && n.y > z) return 't';
  return x >= z ? (n.x > 0 ? 'l' : 'r') : n.z > 0 ? 'f' : 'b';
};
const at = (f: F, p: THREE.Vector3): [number, number] => {
  const z = (p.z - Z0) / ZL;
  if (f === 't') return [z, p.x / XW + 0.5];
  return f === 'l' || f === 'r' ? [z, p.y / YL] : [p.x / XW + 0.5, p.y / YL];
};
/** triângulos da lataria no nível de detalhe do meio, já no lugar */
function gather(root: THREE.Object3D, mat: THREE.Material): Float32Array {
  const L: THREE.Mesh[] = [];
  const walk = (o: THREE.Object3D) => {
    if (!o.visible && !(o.parent as THREE.LOD | null)?.isLOD) return;
    const m = o as THREE.Mesh;
    if (m.isMesh && m.material === mat) L.push(m);
    const lod = o as THREE.LOD;
    if (lod.isLOD) {
      const q = lod.levels[Math.min(1, lod.levels.length - 1)]?.object;
      if (q) walk(q);
    } else for (const c of o.children) walk(c);
  };
  root.updateWorldMatrix(true, true);
  walk(root);
  let n = 0;
  for (const m of L) n += (m.geometry.index?.count ?? m.geometry.attributes.position.count) * 3;
  const out = new Float32Array(n);
  let k = 0;
  for (const m of L) {
    const p = m.geometry.attributes.position;
    const ix = m.geometry.index;
    const c = ix?.count ?? p.count;
    for (let i = 0; i < c; i++) {
      _a.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(m.matrixWorld).toArray(out, k);
      k += 3;
    }
  }
  return out;
}

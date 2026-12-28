/* ============================================================
 *  GFX — ruído procedural na CPU (determinístico, periódico) e texturas de ruído.
 *  Usado por materiais PBR, nuvens 2D, água, rochas e partículas.
 *  Nada aqui aloca por quadro: tudo é gerado uma vez e fica em cache.
 * ============================================================ */
import * as THREE from 'three';

/** gerador pseudoaleatório pequeno e bom (mulberry32) */
export function rng(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let q = Math.imul(a ^ (a >>> 15), 1 | a);
    q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q;
    return ((q ^ (q >>> 14)) >>> 0) / 4294967296;
  };
}
/** hash inteiro → [0,1) */
export function hash2(x: number, y: number, seed = 0): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function hash3(x: number, y: number, z: number, seed = 0): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1440662683) + Math.imul(seed | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const wrap = (i: number, p: number) => (p > 0 ? ((i % p) + p) % p : i);

/** ruído de valor 2D em [0,1]; `per` > 0 repete a cada `per` células */
export function vnoise2(x: number, y: number, per = 0, seed = 0): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = fade(x - xi);
  const fy = fade(y - yi);
  const x0 = wrap(xi, per);
  const x1 = wrap(xi + 1, per);
  const y0 = wrap(yi, per);
  const y1 = wrap(yi + 1, per);
  const a = hash2(x0, y0, seed);
  const b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed);
  const d = hash2(x1, y1, seed);
  return a + (b - a) * fx + (c - a + (a - b - c + d) * fx) * fy;
}
/** ruído de valor 3D em [0,1] */
export function vnoise3(x: number, y: number, z: number, seed = 0): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const fx = fade(x - xi);
  const fy = fade(y - yi);
  const fz = fade(z - zi);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const h = (i: number, j: number, k: number) => hash3(xi + i, yi + j, zi + k, seed);
  return l(l(l(h(0, 0, 0), h(1, 0, 0), fx), l(h(0, 1, 0), h(1, 1, 0), fx), fy), l(l(h(0, 0, 1), h(1, 0, 1), fx), l(h(0, 1, 1), h(1, 1, 1), fx), fy), fz);
}
/** fbm 2D periódico: `per` é o período da 1ª oitava (dobra a cada oitava) */
export function fbm2(x: number, y: number, oct = 4, per = 0, seed = 0, gain = 0.5): number {
  let v = 0;
  let a = 1;
  let n = 0;
  let f = 1;
  for (let i = 0; i < oct; i++) {
    v += vnoise2(x * f, y * f, per * f, seed + i * 17) * a;
    n += a;
    a *= gain;
    f *= 2;
  }
  return v / n;
}
export function fbm3(x: number, y: number, z: number, oct = 4, seed = 0, gain = 0.5): number {
  let v = 0;
  let a = 1;
  let n = 0;
  let f = 1;
  for (let i = 0; i < oct; i++) {
    v += vnoise3(x * f, y * f, z * f, seed + i * 17) * a;
    n += a;
    a *= gain;
    f *= 2;
  }
  return v / n;
}
/** fbm "de cristas" (montanhas, rachaduras) em [0,1] */
export function ridged3(x: number, y: number, z: number, oct = 4, seed = 0): number {
  let v = 0;
  let a = 1;
  let n = 0;
  let f = 1;
  for (let i = 0; i < oct; i++) {
    const r = 1 - Math.abs(vnoise3(x * f, y * f, z * f, seed + i * 31) * 2 - 1);
    v += r * r * a;
    n += a;
    a *= 0.5;
    f *= 2;
  }
  return v / n;
}
/** Worley 2D periódico: devolve [F1, F2, id da célula mais perto] (distâncias em células) */
export function worley2(x: number, y: number, per = 0, seed = 0, out: [number, number, number] = [0, 0, 0]): [number, number, number] {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let f1 = 9;
  let f2 = 9;
  let id = 0;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const cx = wrap(xi + i, per);
      const cy = wrap(yi + j, per);
      const px = xi + i + 0.1 + hash2(cx, cy, seed) * 0.8;
      const py = yi + j + 0.1 + hash2(cx, cy, seed + 91) * 0.8;
      const d = Math.hypot(px - x, py - y);
      if (d < f1) {
        f2 = f1;
        f1 = d;
        id = hash2(cx, cy, seed + 7);
      } else if (d < f2) f2 = d;
    }
  out[0] = f1;
  out[1] = f2;
  out[2] = id;
  return out;
}

/* ------------------------------ texturas ------------------------------ */
function dataTex(d: Uint8Array<ArrayBuffer>, n: number, srgb = false, mips = true): THREE.DataTexture {
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.generateMipmaps = mips;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}
export { dataTex };

const texCache = new Map<string, THREE.DataTexture>();
function cached(k: string, f: () => THREE.DataTexture): THREE.DataTexture {
  let t = texCache.get(k);
  if (!t) {
    t = f();
    texCache.set(k, t);
  }
  return t;
}
/**
 * Ruído de nuvem 2D periódico: R = fbm macio (forma), G = Worley invertido (bolhas),
 * B = fbm fino (detalhe/erosão), A = fbm de baixa frequência (variação de cobertura).
 */
export function cloudNoise2D(n = 128): THREE.DataTexture {
  return cached('cloud2d' + n, () => {
    const d = new Uint8Array(n * n * 4);
    const w: [number, number, number] = [0, 0, 0];
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const u = x / n;
        const v = y / n;
        const i = (y * n + x) * 4;
        const f = fbm2(u * 4, v * 4, 5, 4, 11);
        worley2(u * 6, v * 6, 6, 3, w);
        const wa = 1 - Math.min(1, w[0] * 1.25);
        worley2(u * 12, v * 12, 12, 5, w);
        const wb = 1 - Math.min(1, w[0] * 1.25);
        const billow = wa * 0.65 + wb * 0.35;
        // perlin-worley: o fbm dá a forma, o Worley arredonda as bordas em "couve-flor"
        const shape = Math.min(1, Math.max(0, f * 0.7 + billow * 0.45 - 0.1));
        d[i] = Math.round(Math.min(1, Math.max(0, (shape - 0.5) * 1.5 + 0.5)) * 255);
        d[i + 1] = Math.round(billow * 255);
        d[i + 2] = Math.round(fbm2(u * 16, v * 16, 3, 16, 29) * 255);
        d[i + 3] = Math.round(fbm2(u * 2, v * 2, 2, 2, 53) * 255);
      }
    return dataTex(d, n);
  });
}
/** ruído azulado barato para tremor (jitter) de raymarch/dither: 64² valores brancos filtrados */
export function jitterTex(): THREE.DataTexture {
  return cached('jitter', () => {
    const n = 64;
    const r = rng(1234);
    const d = new Uint8Array(n * n * 4);
    for (let i = 0; i < d.length; i++) d[i] = Math.floor(r() * 256);
    const t = dataTex(d, n, false, false);
    t.magFilter = t.minFilter = THREE.NearestFilter;
    return t;
  });
}
/** libera as texturas de ruído em cache (troca de contexto WebGL / fim do app) */
export function disposeNoise(): void {
  for (const t of texCache.values()) t.dispose();
  texCache.clear();
}

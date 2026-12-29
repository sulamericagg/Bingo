/* ============================================================
 *  NATUREZA — grama de lâminas na GPU.
 *  O chão em volta da câmera é dividido em "canteiros" (P×P m);
 *  cada canteiro é UMA malha (uma chamada de desenho) com milhares de
 *  touceirinhas (cartão recortado do atlas: ~12 lâminas em 2 triângulos). A CPU só grava a raiz, a cor e 4 bytes aleatórios por
 *  lâmina quando o canteiro entra no raio (≤ 1 por quadro, buffers
 *  reaproveitados: nada é alocado no laço). Forma, curvatura, vento,
 *  empurrão do jogador e a rarefação com a distância são calculados
 *  no vertex shader. A normal é a do chão: a grama acende igual ao
 *  terreno e a raiz tem a mesma cor dele (some na emenda).
 * ============================================================ */
import * as THREE from 'three';
import { cellUV, natureAtlas } from './atlas';
import { hash2, vnoise2 } from './noise';
import { WIND_GLSL, naturePush, windDir, windTime } from './wind';

export interface GrassQ {
  /** lâminas por m² (densidade máxima, perto) */
  density: number;
  /** distância (m) onde a grama termina */
  dist: number;
  /** 1 = lâmina de 1 triângulo; 2 = 3 triângulos curvados */
  segs: 1 | 2;
  /** largura da base (m) */
  width: number;
  /** multiplica a altura */
  height: number;
}

export interface GrassSource {
  /** altura exata do chão (as raízes ficam 2 cm abaixo) */
  height(x: number, z: number): number;
  /**
   * Amostra da grade (1 m): devolve a densidade 0..1 (0 = sem grama: água, pedra, caminho, construção)
   * e escreve em out a cor da raiz (linear) [r,g,b] e o multiplicador de altura [3].
   */
  cell(x: number, z: number, out: Float32Array): number;
}

const P = 16; // tamanho do canteiro (m)
const G = P + 1; // pontos da grade por lado

interface Patch {
  ix: number;
  iz: number;
  key: number;
  mesh: THREE.Mesh;
  geo: THREE.BufferGeometry;
  pos: Float32Array;
  col: Uint8Array;
  bl: Uint8Array;
  dirty: boolean;
}

const keyOf = (ix: number, iz: number) => (ix + 32768) * 65536 + (iz + 32768);

export class GrassField {
  readonly mat: THREE.MeshLambertMaterial;
  readonly uniforms = {
    uCam: { value: new THREE.Vector3() },
    uPush: { value: new THREE.Vector3(0, 0, -1e5) },
    uGrass: { value: new THREE.Vector4(20, 10, 0.08, 1) },
    uWind: { value: new THREE.Vector2(0.18, 0.1) },
    /** cor da raiz e da ponta (multiplicadores da cor do chão) */
    uGrassC: { value: new THREE.Vector2(0.78, 1.32) },
  };
  private q: GrassQ | null;
  private map = new Map<number, Patch>();
  private active: Patch[] = [];
  private pool: Patch[] = [];
  private cap = 0;
  private vpb = 4;
  private ipb = 6;
  private index: THREE.BufferAttribute | null = null;
  private shape: THREE.BufferAttribute | null = null;
  private grid = new Float32Array(G * G * 5);
  private tmp = new Float32Array(4);
  private group = new THREE.Group();
  private near = new Map<number, number[]>();
  /** canteiros montados (estatística) */
  built = 0;

  constructor(
    parent: THREE.Object3D,
    private src: GrassSource,
    q: GrassQ | null,
    /** ajuste do jogo: câmera alta pede lâminas mais largas */
    private look: { width?: number; height?: number; contrast?: number; /** mais tufos por m² (áreas pequenas: ilha, jardim) */ density?: number } = {},
  ) {
    this.group.name = 'grass';
    parent.add(this.group);
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, map: natureAtlas().map, alphaTest: 0.42 });
    const U = this.uniforms;
    this.mat.onBeforeCompile = (sh) => {
      sh.uniforms.uWindT = windTime;
      sh.uniforms.uWindD = windDir;
      sh.uniforms.uPushN = naturePush;
      sh.uniforms.uCam = U.uCam;
      sh.uniforms.uPush = U.uPush;
      sh.uniforms.uGrass = U.uGrass;
      sh.uniforms.uWind = U.uWind;
      sh.uniforms.uGrassC = U.uGrassC;
      sh.vertexShader = sh.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
#define CU vec4(${cellUV('grass').map((v) => v.toFixed(6)).join(', ')})
${WIND_GLSL}
uniform vec4 uPushN[4];
uniform vec3 uCam;
uniform vec3 uPush;
uniform vec4 uGrass;
uniform vec2 uWind;
uniform vec2 uGrassC;
attribute vec4 aBlade;
attribute vec2 aShape;
varying vec2 vTuft;`,
        )
        .replace(
          '#include <color_vertex>',
          `vTuft = vec2(aShape.y * 2.0 - 1.0, aShape.x);
vColor = color * mix(uGrassC.x * 1.5, uGrassC.y * 1.8, aShape.x);`,
        )
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
        .replace(
          '#include <begin_vertex>',
          `vec3 root = position;
float dCam = length(root.xz - uCam.xz);
// rarefação: perto todas as lâminas; perto do fim só as de rank baixo, que encolhem até sumir
float dens = 1.0 - smoothstep(uGrass.y, uGrass.x, dCam);
float vis = clamp((dens - aBlade.z) * 7.0, 0.0, 1.0);
float hh = (0.24 + aBlade.y * 0.5) * uGrass.w * vis;
float ang = aBlade.x * 6.2831853;
vec2 dir = vec2(cos(ang), sin(ang));
vec2 perp = vec2(-dir.y, dir.x);
float t = aShape.x;
float side = aShape.y * 2.0 - 1.0;
float w = uGrass.z * (3.2 + aBlade.w * 2.6) * (0.5 + 0.5 * vis);
float ph = root.x * 0.21 + root.z * 0.17;
float gust = windGust(root.xz);
float sway = sin(uWindT * 2.2 + ph * 2.0) * 0.55 + sin(uWindT * 3.6 + ph * 3.3) * 0.2;
vec2 bend = uWindD.xy * length(uWind) * ((0.15 + gust * 1.0) + sway * (0.3 + gust * 0.6)) + dir * (aBlade.w - 0.5) * 0.75;
vec2 dp = root.xz - uPush.xy;
float pd = length(dp) + 1e-4;
bend += dp / pd * smoothstep(uPush.z, 0.0, pd) * 1.2;
for (int i = 0; i < 4; i++) {
  vec4 P = uPushN[i];
  if (P.z > 0.0 && abs(root.y - P.w) < 2.0) {
    vec2 q = root.xz - P.xy;
    float l = length(q) + 1e-4;
    bend += q / l * smoothstep(P.z, P.z * 0.2, l) * 1.6;
  }
}
float tb = t * t;
vMapUv = vec2(mix(CU.x, CU.y, aBlade.x > 0.5 ? aShape.y : 1.0 - aShape.y), mix(CU.z, CU.w, t));
float bl = min(1.0, length(bend));
vec3 transformed = root + vec3(perp.x * side * w + bend.x * tb * hh, hh * t * (1.0 - 0.35 * bl * tb), perp.y * side * w + bend.y * tb * hh);`,
        );
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vTuft;').replace(
        '#include <map_fragment>',
        `vec4 atl = texture2D( map, vMapUv );
{ // não emagrece ao longe
  vec2 ts = vMapUv * vec2( textureSize( map, 0 ) );
  vec2 tdx = dFdx( ts ); vec2 tdy = dFdy( ts );
  atl.a *= 1.0 + clamp( 0.25 * log2( max( dot( tdx, tdx ) * dot( tdy, tdy ), 1e-6 ) ), 0.0, 2.5 ) * 0.25;
}
// os lados baixam e a base se desfaz: nada de retângulo fincado no chão
float edge = vTuft.x * vTuft.x;
atl.a *= 1.0 - smoothstep( 0.95 - edge * 0.75, 1.1 - edge * 0.6, vTuft.y );
atl.a *= smoothstep( -0.02, 0.16, vTuft.y - edge * 0.12 );
diffuseColor *= atl;`,
      ).replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
    };
    this.mat.customProgramCacheKey = () => 'natureGrass6';
    const ct = look.contrast ?? 1;
    this.uniforms.uGrassC.value.set(1 - 0.22 * ct, 1 + 0.32 * ct);
    this.q = null;
    this.setQuality(q);
  }

  get quality(): GrassQ | null {
    return this.q;
  }

  /** troca a qualidade (refaz os canteiros aos poucos) */
  setQuality(q: GrassQ | null): void {
    const same = q && this.q && q.density === this.q.density && q.segs === this.q.segs;
    this.q = q;
    if (q) {
      const u = this.uniforms.uGrass.value;
      u.set(q.dist, q.dist * 0.45, q.width * (this.look.width ?? 1), q.height * (this.look.height ?? 1));
    }
    if (same) return;
    for (const p of this.active) this.freePatch(p, true);
    for (const p of this.pool) this.freePatch(p, true);
    this.active.length = 0;
    this.pool.length = 0;
    this.map.clear();
    this.index = null;
    this.shape = null;
    if (!q) {
      this.cap = 0;
      return;
    }
    // cada cartão vale por uma dúzia de lâminas: menos peças e mato mais fechado que a lâmina solta
    this.cap = Math.min(Math.floor(65535 / this.vpb), Math.ceil(q.density * 0.8 * (this.look.density ?? 1) * P * P));
    const idx = new Uint16Array(this.cap * this.ipb);
    const shp = new Uint8Array(this.cap * this.vpb * 2);
    for (let b = 0; b < this.cap; b++) {
      const v = b * this.vpb;
      const i = b * this.ipb;
      idx.set([v, v + 1, v + 3, v, v + 3, v + 2], i);
      shp.set([0, 0, 0, 255, 255, 0, 255, 255], v * 2);
    }
    this.index = new THREE.BufferAttribute(idx, 1);
    this.shape = new THREE.BufferAttribute(shp, 2, true);
  }

  /**
   * Coisas fincadas no chão (tronco, pedra, poste, quina de parede): o capim cresce mais alto e mais fechado
   * no contorno, em vez de a peça "pousar" no chão liso. Lista de x, z, raio. Chamar uma vez (ou ao mudar).
   */
  setAnchors(list: Iterable<readonly [number, number, number]>): void {
    this.near.clear();
    for (const [x, z, r] of list) {
      const k = keyOf(Math.floor(x / P), Math.floor(z / P));
      let a = this.near.get(k);
      if (!a) this.near.set(k, (a = []));
      a.push(x, z, r);
    }
    this.invalidateAll();
  }

  /** marca para refazer os canteiros que tocam o retângulo (escavação, construção) */
  invalidate(x0: number, z0: number, x1: number, z1: number): void {
    for (const p of this.active) {
      const px = p.ix * P;
      const pz = p.iz * P;
      if (px <= x1 && px + P >= x0 && pz <= z1 && pz + P >= z0) p.dirty = true;
    }
  }
  invalidateAll(): void {
    for (const p of this.active) p.dirty = true;
  }

  /**
   * Chamar por quadro com a posição da câmera (e do jogador, para amassar a grama).
   * Monta no máximo um canteiro por quadro (o mais perto primeiro).
   */
  update(cx: number, cy: number, cz: number, px = 0, pz = 0, pushR = 0): void {
    this.uniforms.uCam.value.set(cx, cy, cz);
    this.uniforms.uPush.value.set(px, pz, pushR);
    const q = this.q;
    this.group.visible = !!q;
    if (!q) return;
    const reach = q.dist + P * 0.72;
    // libera os distantes
    for (let i = this.active.length - 1; i >= 0; i--) {
      const p = this.active[i];
      const d = Math.hypot(p.ix * P + P / 2 - cx, p.iz * P + P / 2 - cz);
      if (d > reach + P) {
        this.active[i] = this.active[this.active.length - 1];
        this.active.pop();
        this.map.delete(p.key);
        this.group.remove(p.mesh);
        this.pool.push(p);
      }
    }
    // o mais perto que falta (ou sujo)
    const cix = Math.floor(cx / P);
    const ciz = Math.floor(cz / P);
    const r = Math.ceil(reach / P);
    let bx = 0;
    let bz = 0;
    let bd = 1e9;
    let bp: Patch | null = null;
    for (let dz = -r; dz <= r; dz++)
      for (let dx = -r; dx <= r; dx++) {
        const ix = cix + dx;
        const iz = ciz + dz;
        const d = Math.hypot(ix * P + P / 2 - cx, iz * P + P / 2 - cz);
        if (d > reach || d >= bd) continue;
        const p = this.map.get(keyOf(ix, iz));
        if (p && !p.dirty) continue;
        bd = d;
        bx = ix;
        bz = iz;
        bp = p ?? null;
      }
    if (bd < 1e9) this.build(bx, bz, bp);
  }

  /** a origem do mundo andou (dx, dz), em múltiplos de 16 m */
  shift(dx: number, dz: number): void {
    this.map.clear();
    for (const p of this.active) {
      p.ix -= Math.round(dx / P);
      p.iz -= Math.round(dz / P);
      p.key = keyOf(p.ix, p.iz);
      this.map.set(p.key, p);
      for (let i = 0; i < p.pos.length; i += 3) {
        p.pos[i] -= dx;
        p.pos[i + 2] -= dz;
      }
      const a = p.geo.getAttribute('position') as THREE.BufferAttribute;
      a.clearUpdateRanges();
      a.needsUpdate = true;
      p.geo.boundingSphere!.center.x -= dx;
      p.geo.boundingSphere!.center.z -= dz;
    }
  }

  private build(ix: number, iz: number, p: Patch | null): void {
    if (!p) {
      p = this.pool.pop() ?? this.makePatch();
      p.ix = ix;
      p.iz = iz;
      p.key = keyOf(ix, iz);
      this.map.set(p.key, p);
      this.active.push(p);
      this.group.add(p.mesh);
    }
    p.dirty = false;
    this.fill(p);
    this.built++;
  }

  private makePatch(): Patch {
    const nv = this.cap * this.vpb;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(nv * 3);
    const col = new Uint8Array(nv * 3);
    const bl = new Uint8Array(nv * 4);
    const pa = new THREE.BufferAttribute(pos, 3);
    const ca = new THREE.BufferAttribute(col, 3, true);
    const ba = new THREE.BufferAttribute(bl, 4, true);
    geo.setAttribute('position', pa);
    geo.setAttribute('color', ca);
    geo.setAttribute('aBlade', ba);
    geo.setAttribute('aShape', this.shape!);
    geo.setIndex(this.index);
    geo.boundingSphere = new THREE.Sphere();
    const mesh = new THREE.Mesh(geo, this.mat);
    mesh.matrixAutoUpdate = false;
    mesh.receiveShadow = true;
    mesh.renderOrder = 1;
    return { ix: 0, iz: 0, key: 0, mesh, geo, pos, col, bl, dirty: false };
  }

  private freePatch(p: Patch, dispose: boolean): void {
    this.group.remove(p.mesh);
    if (dispose) p.geo.dispose();
  }

  /** preenche o canteiro (determinístico pela posição: refazer dá as mesmas lâminas) */
  private fill(p: Patch): void {
    const x0 = p.ix * P;
    const z0 = p.iz * P;
    const g = this.grid;
    const tmp = this.tmp;
    let any = false;
    for (let j = 0; j < G; j++)
      for (let i = 0; i < G; i++) {
        const o = (j * G + i) * 5;
        tmp[3] = 1;
        const k = this.src.cell(x0 + i, z0 + j, tmp);
        g[o] = k;
        g[o + 1] = tmp[0];
        g[o + 2] = tmp[1];
        g[o + 3] = tmp[2];
        g[o + 4] = tmp[3];
        if (k > 0) any = true;
      }
    let n = 0;
    let ymin = 1e9;
    let ymax = -1e9;
    const an = this.near.get(p.key);
    const na = an ? an.length / 3 : 0;
    if (any) {
      // gerador simples por canteiro
      let s = (Math.imul(p.ix, 73856093) ^ Math.imul(p.iz, 19349663)) | 0;
      const rnd = () => {
        s = (s + 0x6d2b79f5) | 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
      const vpb = this.vpb;
      const pos = p.pos;
      const col = p.col;
      const bl = p.bl;
      const ring = na ? Math.min(Math.floor(this.cap * 0.22), na * 46) : 0;
      for (let b = 0; b < this.cap; b++) {
        let fx = rnd() * P;
        let fz = rnd() * P;
        let hug = 0;
        if (b < ring) {
          const q = (b % na) * 3;
          const a = rnd() * 6.2832;
          const d = an![q + 2] * 0.92 + rnd() * rnd() * 0.42;
          fx = an![q] - x0 + Math.cos(a) * d;
          fz = an![q + 1] - z0 + Math.sin(a) * d;
          if (fx < 0 || fz < 0 || fx >= P || fz >= P) continue;
          hug = 1;
        }
        const acc = rnd();
        const a0 = rnd();
        const a1 = rnd();
        const a2 = rnd();
        const a3 = rnd();
        const i = Math.min(P - 1, fx | 0);
        const j = Math.min(P - 1, fz | 0);
        const tx = fx - i;
        const tz = fz - j;
        const o00 = (j * G + i) * 5;
        const o10 = o00 + 5;
        const o01 = o00 + G * 5;
        const o11 = o01 + 5;
        const w00 = (1 - tx) * (1 - tz);
        const w10 = tx * (1 - tz);
        const w01 = (1 - tx) * tz;
        const w11 = tx * tz;
        // sem grama se algum canto for "proibido" (borda limpa em água/caminho)
        if (g[o00] <= 0 || g[o10] <= 0 || g[o01] <= 0 || g[o11] <= 0) {
          if (g[o00] + g[o10] + g[o01] + g[o11] <= 0) continue;
          const kmin = Math.min(g[o00], g[o10], g[o01], g[o11]);
          if (kmin <= 0 && acc > 0.15) continue;
        }
        const k = g[o00] * w00 + g[o10] * w10 + g[o01] * w01 + g[o11] * w11;
        const x = x0 + fx;
        const z = z0 + fz;
        // tufos e falhas: a borda do caminho desmancha em vez de acabar numa linha
        const cl = vnoise2(x * 1.15, z * 1.15, 61);
        const kk = k + (cl - 0.5) * 2.4 * k * (1 - k) - (cl < 0.3 ? (0.3 - cl) * 1.4 : 0);
        if (!hug && acc > kk) continue;
        if (hug && k <= 0) continue;
        const y = this.src.height(x, z) - 0.02;
        if (y < ymin) ymin = y;
        if (y > ymax) ymax = y;
        const cr = g[o00 + 1] * w00 + g[o10 + 1] * w10 + g[o01 + 1] * w01 + g[o11 + 1] * w11;
        const cg = g[o00 + 2] * w00 + g[o10 + 2] * w10 + g[o01 + 2] * w01 + g[o11 + 2] * w11;
        const cb = g[o00 + 3] * w00 + g[o10 + 3] * w10 + g[o01 + 3] * w01 + g[o11 + 3] * w11;
        const hm = g[o00 + 4] * w00 + g[o10 + 4] * w10 + g[o01 + 4] * w01 + g[o11 + 4] * w11;
        // pequena variação de tom por lâmina
        const tone = 0.86 + a3 * 0.2 + cl * 0.1;
        // uma lâmina ou outra seca
        const dry = hash2(b, p.ix * 7 + p.iz, 5) < 0.09 ? 1 : 0;
        const R = Math.min(255, cr * tone * (1 + dry * 0.7) * 255) | 0;
        const Gc = Math.min(255, cg * tone * (1 + dry * 0.12) * 255) | 0;
        const B = Math.min(255, cb * tone * (1 + dry * 0.3) * 255) | 0;
        const hB = Math.min(255, (a1 * (0.55 + cl * 0.9) + hug * 0.3) * hm * (0.35 + 0.65 * Math.min(1, k + hug)) * 200) | 0;
        for (let v = 0; v < vpb; v++) {
          const vi = n * vpb + v;
          pos[vi * 3] = x;
          pos[vi * 3 + 1] = y;
          pos[vi * 3 + 2] = z;
          col[vi * 3] = R;
          col[vi * 3 + 1] = Gc;
          col[vi * 3 + 2] = B;
          bl[vi * 4] = (a0 * 255) | 0;
          bl[vi * 4 + 1] = hB;
          bl[vi * 4 + 2] = (a2 * 255) | 0;
          bl[vi * 4 + 3] = ((a3 * 0.6 + 0.2) * 255) | 0;
        }
        n++;
      }
    }
    const geo = p.geo;
    geo.setDrawRange(0, n * this.ipb);
    p.mesh.visible = n > 0;
    if (n > 0) {
      for (const k of ['position', 'color', 'aBlade'] as const) {
        const a = geo.getAttribute(k) as THREE.BufferAttribute;
        a.clearUpdateRanges();
        a.addUpdateRange(0, n * this.vpb * a.itemSize);
        a.needsUpdate = true;
      }
      const hy = (ymax - ymin) / 2;
      geo.boundingSphere!.center.set(x0 + P / 2, ymin + hy + 0.4, z0 + P / 2);
      geo.boundingSphere!.radius = Math.hypot(P * 0.71, hy + 1);
    }
  }

  dispose(): void {
    for (const p of this.active) this.freePatch(p, true);
    for (const p of this.pool) this.freePatch(p, true);
    this.active.length = 0;
    this.pool.length = 0;
    this.map.clear();
    this.group.parent?.remove(this.group);
    this.mat.dispose();
  }
}

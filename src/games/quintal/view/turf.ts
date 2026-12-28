/* ============================================================
 *  TEXTURAS E LUZ que o capim, o chão, as pilhas e as flores dividem.
 *  O mapa de corte (Field.tex) sobe para a GPU só no retângulo que mudou.
 * ============================================================ */
import * as THREE from 'three';
import { CELL } from '../sim/field';
import { GY, type Lot } from '../sim/lots';
import type { Environment } from '../../../3d/gfx';

/** quem anda no capim e o afasta: x, z, raio, força */
export const MAX_PUSH = 6;

export class Turf {
  readonly u: Record<string, THREE.IUniform>;
  private cut: THREE.DataTexture;
  private base: THREE.DataTexture;
  private gy: THREE.DataTexture;
  private white: THREE.DataTexture;
  readonly push: THREE.Vector4[] = [];
  private lot: Lot;
  /** quantos bytes subiram no último quadro (medição) */
  sent = 0;

  constructor(
    private r: THREE.WebGLRenderer,
    lot: Lot,
  ) {
    this.lot = lot;
    const f = lot.f;
    const tex = (d: Uint8Array | Uint16Array, w: number, h: number, fmt: THREE.PixelFormat, ty: THREE.TextureDataType, fil: THREE.MagnificationTextureFilter) => {
      const t = new THREE.DataTexture(d, w, h, fmt, ty);
      t.magFilter = fil;
      t.minFilter = fil;
      t.generateMipmaps = false;
      t.unpackAlignment = 1;
      t.needsUpdate = true;
      return t;
    };
    this.cut = tex(f.tex, f.nx, f.nz, THREE.RGBAFormat, THREE.UnsignedByteType, THREE.LinearFilter);
    // base: R altura natural · G tipo×40 · B tom · A pelado (0 gramado … 255 chão limpo)
    const b = new Uint8Array(f.nx * f.nz * 4);
    for (let i = 0; i < f.nat.length; i++) {
      const o = i * 4;
      b[o] = f.nat[i];
      b[o + 1] = f.kind[i] * 40;
      b[o + 2] = lot.keep?.[i] ? 255 : 0;
      b[o + 3] = f.nat[i] ? 0 : 255;
    }
    this.base = tex(b, f.nx, f.nz, THREE.RGBAFormat, THREE.UnsignedByteType, THREE.LinearFilter);
    const gw = Math.round(f.w / GY) + 1;
    const gd = Math.round(f.d / GY) + 1;
    const hf = new Uint16Array(gw * gd);
    for (let i = 0; i < hf.length; i++) hf[i] = THREE.DataUtils.toHalfFloat(lot.gyMap[i]);
    this.gy = tex(hf, gw, gd, THREE.RedFormat, THREE.HalfFloatType, THREE.LinearFilter);
    this.white = tex(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType, THREE.NearestFilter);
    for (let i = 0; i < MAX_PUSH; i++) this.push.push(new THREE.Vector4(0, 0, 0, 0));
    this.u = {
      uCut: { value: this.cut },
      uBase: { value: this.base },
      uGy: { value: this.gy },
      uShadow: { value: this.white },
      uShM: { value: new THREE.Matrix4() },
      uShOn: { value: 0 },
      uShPx: { value: 1 / 1024 },
      uMap: { value: new THREE.Vector4(f.x0, f.z0, 1 / CELL, 0) },
      uN: { value: new THREE.Vector2(f.nx, f.nz) },
      uGN: { value: new THREE.Vector2(gw, gd) },
      uTime: { value: 0 },
      uWind: { value: new THREE.Vector3(0.8, 0.6, 0.5) },
      uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.4) },
      uSunCol: { value: new THREE.Color(1, 1, 1) },
      uSky: { value: new THREE.Color(0.5, 0.6, 0.7) },
      uGnd: { value: new THREE.Color(0.3, 0.3, 0.2) },
      uFogC: { value: new THREE.Color(0.8, 0.9, 1) },
      uFogD: { value: 0.003 },
      uPush: { value: this.push },
      uHint: { value: 0 },
      uDry: { value: lot.ground === 'areia' ? 1 : 0 },
    };
  }

  /** por quadro: luz do céu, vento e o pedaço do mapa que mudou */
  update(dt: number, env: Environment): void {
    const u = this.u;
    u.uTime.value += dt;
    const L = env.sky.light;
    (u.uSunDir.value as THREE.Vector3).copy(L.sunDir);
    if (L.sunDir.y < 0.05) (u.uSunDir.value as THREE.Vector3).copy(env.sun.position).sub(env.sun.target.position).normalize();
    // mesma conta dos materiais do three: Lambert = cor/π
    (u.uSunCol.value as THREE.Color).copy(env.sun.color).multiplyScalar(env.sun.intensity / Math.PI);
    (u.uSky.value as THREE.Color).copy(env.hemi.color).multiplyScalar(env.hemi.intensity / Math.PI);
    (u.uGnd.value as THREE.Color).copy(env.hemi.groundColor).multiplyScalar(env.hemi.intensity / Math.PI);
    (u.uFogC.value as THREE.Color).copy(env.fog.color);
    u.uFogD.value = env.fog.density;
    const w = env.sky.weather;
    const d = env.sky.windDir;
    (u.uWind.value as THREE.Vector3).set(d.x, d.y, 0.55 + Math.min(1, w.wind) * 0.6);
    const sh = env.sun.shadow;
    if (sh.map?.texture && env.sun.castShadow) {
      u.uShadow.value = sh.map.texture;
      (u.uShM.value as THREE.Matrix4).copy(sh.matrix);
      u.uShOn.value = 1;
      u.uShPx.value = 1 / sh.mapSize.x;
    }
    this.flush();
  }

  /** sobe para a GPU só o retângulo de células mudadas */
  flush(): void {
    const f = this.lot.f;
    this.sent = 0;
    if (f.dx1 < f.dx0) return;
    const x = f.dx0;
    const z = f.dz0;
    const w = f.dx1 - x + 1;
    const h = f.dz1 - z + 1;
    f.dx0 = f.dz0 = 1e9;
    f.dx1 = f.dz1 = -1;
    const p = this.r.properties.get(this.cut) as { __webglTexture?: WebGLTexture };
    if (!p.__webglTexture || w * h > f.nx * f.nz * 0.7) {
      this.cut.needsUpdate = true;
      this.sent = f.nx * f.nz * 4;
      return;
    }
    const gl = this.r.getContext() as WebGL2RenderingContext;
    this.r.state.activeTexture(gl.TEXTURE0);
    this.r.state.bindTexture(gl.TEXTURE_2D, p.__webglTexture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, f.nx);
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, z);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x, z, w, h, gl.RGBA, gl.UNSIGNED_BYTE, f.tex);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
    this.sent = w * h * 4;
  }
  dispose(): void {
    for (const t of [this.cut, this.base, this.gy, this.white]) t.dispose();
  }
}

/** pedaço GLSL comum (vértice e fragmento) */
export const TURF_GLSL = /* glsl */ `
#ifndef TAU
#define TAU 6.2831853
#endif
uniform highp sampler2D uCut, uBase, uGy, uShadow;
uniform mat4 uShM;
uniform vec4 uMap;
uniform vec2 uN, uGN;
uniform float uTime, uHint, uFogD, uShOn, uShPx, uDry;
uniform vec3 uWind, uSunDir, uSunCol, uSky, uGnd, uFogC;
vec4 cutAt(vec2 p) { return texelFetch(uCut, ivec2(clamp((p - uMap.xy) * uMap.z, vec2(0.0), uN - 1.0)), 0); }
vec4 baseAt(vec2 p) { return texelFetch(uBase, ivec2(clamp((p - uMap.xy) * uMap.z, vec2(0.0), uN - 1.0)), 0); }
float gyAt(vec2 p) { return texture2D(uGy, (p - uMap.xy + 0.5) / uGN).r; }
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vno(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
float shRaw(vec3 c) {
  float d = dot(texture2D(uShadow, c.xy), vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 1.0 / 16581375.0) * 255.0 / 256.0);
  return step(c.z - 0.0016, d);
}
/** luz do sol que chega em w (0 = sombra da casa, das árvores…) */
float sunAt(vec3 w) {
  if (uShOn < 0.5) return 1.0;
  vec4 q = uShM * vec4(w, 1.0);
  vec3 c = q.xyz / q.w;
  if (c.x < 0.0 || c.y < 0.0 || c.x > 1.0 || c.y > 1.0 || c.z > 1.0) return 1.0;
  return shRaw(c);
}
float sunSoft(vec3 w, float r) {
  if (uShOn < 0.5) return 1.0;
  vec4 q = uShM * vec4(w, 1.0);
  vec3 c = q.xyz / q.w;
  if (c.x < 0.0 || c.y < 0.0 || c.x > 1.0 || c.y > 1.0 || c.z > 1.0) return 1.0;
  float e = uShPx * r;
  float a = h21(w.xz * 91.0) * TAU;
  vec2 o = vec2(cos(a), sin(a)) * e, n = vec2(-o.y, o.x);
  return (shRaw(c + vec3(o, 0)) + shRaw(c - vec3(o, 0)) + shRaw(c + vec3(n, 0) * 0.6) + shRaw(c - vec3(n, 0) * 0.6)) * 0.25;
}
/** cor do capim (linear): tom geral do lugar */
vec3 lawnTint(vec2 p, float kind) {
  float a = vno(p * 0.23), b = vno(p * 1.7 + 7.0);
  vec3 c = mix(vec3(0.115, 0.265, 0.030), vec3(0.205, 0.360, 0.048), a);
  c = mix(c, vec3(0.270, 0.370, 0.070), b * 0.35);
  if (kind > 3.5) c = mix(vec3(0.55, 0.42, 0.13), vec3(0.42, 0.40, 0.12), b);
  else if (kind > 2.5) c *= 1.05;
  else if (kind > 1.5) c = mix(vec3(0.10, 0.42, 0.22), vec3(0.16, 0.50, 0.24), b);
  else if (kind > 0.5) c = mix(vec3(0.24, 0.40, 0.06), vec3(0.36, 0.46, 0.09), b);
  return mix(c, c * vec3(1.25, 1.08, 0.9), uDry * 0.6);
}
float fogK(float d) { float k = uFogD * d; return 1.0 - exp(-k * k); }
`;

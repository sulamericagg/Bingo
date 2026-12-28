/* ============================================================
 *  NOITE — material único do cenário, das portas, dos objetos e das criaturas.
 *   · até 4 lâmpadas por sala, ASSADAS no vértice com sombra (aL): cada uma pisca, falha e apaga sozinha;
 *   · lanterna por pixel (miolo quente, anel, borda macia, alcance curto) com mapa de sombra quando dá;
 *   · clarão da foto e do raio; reflexo das lâmpadas no piso encerado/molhado por conta (retângulos);
 *   · sujeira contínua no espaço do mundo (sobe do rodapé, junta nos cantos), poça, neblina;
 *   · tom, vinheta e grão no próprio pixel: o nível Mínimo tem o mesmo clima sem passe extra.
 * ============================================================ */
import * as THREE from 'three';
import { textures } from './tex';

export const MAXL = 28;
const v3 = () => new THREE.Vector3();
/** valores comuns a todos os materiais (um objeto só) */
export const G = {
  uCol: { value: null as THREE.Texture | null },
  uNor: { value: null as THREE.Texture | null },
  uNoi: { value: null as THREE.Texture | null },
  /** cor × força de cada lâmpada */
  uLC: { value: Array.from({ length: MAXL }, v3) },
  uFlP: { value: v3() },
  uFlD: { value: new THREE.Vector3(0, 0, -1) },
  uFlC: { value: v3() },
  uFlA: { value: new THREE.Vector4(0.9, 0.975, 0.075, 1) },
  uPh: { value: 0 },
  uFog: { value: new THREE.Color('#05070c') },
  uFogD: { value: 0.085 },
  uAmb: { value: new THREE.Vector3(0.02, 0.026, 0.04) },
  uTime: { value: 0 },
  uExpo: { value: 1 },
  uRes: { value: new THREE.Vector2(1, 1) },
  uShM: { value: new THREE.Matrix4() },
  uShT: { value: null as THREE.Texture | null },
  uShK: { value: 0 },
  uGrain: { value: 0.035 },
};
export interface RoomU {
  /** lâmpadas dos 4 canais assados desta sala */
  uCh: { value: THREE.Vector4 };
  /** retângulos que aparecem refletidos no piso: centro + meia-largura (w = lâmpada) */
  uRP: { value: THREE.Vector4[] };
  uRH: { value: THREE.Vector4[] };
  uWet: { value: number };
}
export const NR = 5;
export const roomU = (): RoomU => ({ uCh: { value: new THREE.Vector4(0, 0, 0, 0) }, uRP: { value: Array.from({ length: NR }, () => new THREE.Vector4(0, -99, 0, 0)) }, uRH: { value: Array.from({ length: NR }, () => new THREE.Vector4()) }, uWet: { value: 0.35 } });

const COMMON = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray uCol, uNor;
uniform sampler2D uNoi;
uniform vec3 uFlP, uFlD, uFlC, uAmb, uFog;
uniform vec4 uFlA;
uniform float uPh, uFogD, uTime, uExpo, uGrain, uShK;
uniform vec2 uRes;
uniform mat4 uShM;
uniform highp sampler2D uShT;
float h12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 finish(vec3 c, float d){
  float f = 1.0 - exp(-d * uFogD * (0.55 + 0.45 * min(1.0, d * 0.12)));
  c = mix(c, uFog, f);
  c *= uExpo;
  vec2 s = gl_FragCoord.xy / uRes - 0.5;
  c *= 1.0 - dot(s, s) * 0.85;
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  c = pow(max(c, 0.0), vec3(1.0 / 2.2));
  c += (h12(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * uGrain;
  return c;
}
float shadowK(vec3 p, vec3 n){
  if (uShK < 0.5) return 1.0;
  vec4 q = uShM * vec4(p + n * 0.02, 1.0);
  vec3 s = q.xyz / q.w * 0.5 + 0.5;
  if (q.w <= 0.0 || s.x < 0.01 || s.x > 0.99 || s.y < 0.01 || s.y > 0.99) return 1.0;
  float z = s.z - 0.0008, a = 0.0;
  float r = 1.4 / float(textureSize(uShT, 0).x);
  float t = h12(gl_FragCoord.xy) * 6.283;
  mat2 R = mat2(cos(t), sin(t), -sin(t), cos(t)) * r;
  a += step(z, texture(uShT, s.xy + R * vec2(1.0, 0.2)).r);
  a += step(z, texture(uShT, s.xy + R * vec2(-0.6, 0.9)).r);
  a += step(z, texture(uShT, s.xy + R * vec2(-0.5, -1.0)).r);
  a += step(z, texture(uShT, s.xy + R * vec2(0.5, -0.7)).r);
  return a * 0.25;
}
/* lanterna: miolo, anel, sujeirinha da lente */
float beam(vec3 L, float d){
  float c = dot(-L, uFlD);
  float e = smoothstep(uFlA.x, uFlA.y, c);
  float core = smoothstep(uFlA.y, 1.0, c);
  float ring = smoothstep(0.02, 0.0, abs(c - mix(uFlA.x, uFlA.y, 0.45))) * 0.12;
  return (e * 0.55 + core * 1.15 + ring * e) * (0.42 + 0.58 * smoothstep(0.4, 3.4, d)) / (1.0 + d * d * uFlA.z) + smoothstep(uFlA.x - 0.35, uFlA.x, c) * 0.05 / (1.0 + d * d * 0.2);
}`;

const VERT = /* glsl */ `
#ifdef SKIN
  attribute vec4 aF;
  attribute vec4 color;
  #include <common>
  #include <skinning_pars_vertex>
  varying vec3 vRP, vRN;
#else
  attribute vec4 aM, color;
#endif
#ifdef BAKED
  attribute vec4 aL, aD;
  uniform vec4 uCh;
  varying vec3 vLit, vLd;
#endif
varying vec3 vP, vN;
varying vec4 vC, vM;
varying vec2 vUv;
varying float vAo;
uniform vec3 uGl;
#ifndef SKIN
uniform vec3 uLC[${MAXL}];
#endif
varying vec3 vEm;
void main(){
  #ifdef SKIN
    #include <skinbase_vertex>
    #include <beginnormal_vertex>
    #include <skinnormal_vertex>
    vec3 transformed = position;
    #include <skinning_vertex>
    vRP = position; vRN = normal;
    vec4 w = modelMatrix * vec4(transformed, 1.0);
    vN = normalize(mat3(modelMatrix) * objectNormal);
    vC = color; vM = aF; vAo = aF.z; vEm = vec3(0.0); vUv = vec2(0.0);
  #else
    vec4 w = modelMatrix * vec4(position, 1.0);
    vN = normalize(mat3(modelMatrix) * normal);
    vC = color; vM = aM; vUv = uv;
    vAo = 1.0;
    int gi = int(color.a * 32.0 + 0.5) - 1;
    vEm = gi < 0 ? vec3(0.0) : gi >= 30 ? color.rgb * uGl : color.rgb * uLC[gi];
  #endif
  #ifdef BAKED
    vLit = aL.x * uLC[int(uCh.x)] + aL.y * uLC[int(uCh.y)] + aL.z * uLC[int(uCh.z)] + aL.w * uLC[int(uCh.w)];
    vLit *= 2.0;
    vLd = aD.xyz; vAo = aD.w;
  #endif
  vP = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = /* glsl */ `
#ifdef SKIN
  varying vec3 vRP, vRN;
  uniform vec3 uEye; uniform float uSkinK;
#endif
#ifdef BAKED
  varying vec3 vLit, vLd;
  uniform vec4 uRP[${NR}], uRH[${NR}];
  uniform vec3 uLC[${MAXL}];
  uniform float uWet;
#else
  uniform vec3 uDP[3], uDC[3];
  uniform vec3 uTint; uniform float uFade;
#endif
varying vec3 vP, vN, vEm;
varying vec4 vC, vM;
varying vec2 vUv;
varying float vAo;
void main(){
  vec3 V = cameraPosition - vP; float dist = length(V); V /= dist;
  vec3 Ng = normalize(vN); if (dot(Ng, V) < 0.0 && !gl_FrontFacing) Ng = -Ng;
  vec3 N = Ng; vec3 alb; float rough, ao = vAo, metal = 0.0; vec3 em = vEm;
  #ifdef SKIN
    vec3 a = abs(vRN); a = a * a * a; a /= (a.x + a.y + a.z);
    vec3 p = vRP * 3.1;
    vec4 tx = texture(uCol, vec3(p.zy, 11.0)) * a.x + texture(uCol, vec3(p.xz, 11.0)) * a.y + texture(uCol, vec3(p.xy, 11.0)) * a.z;
    vec4 tn = texture(uNor, vec3(p.zy, 11.0)) * a.x + texture(uNor, vec3(p.xz, 11.0)) * a.y + texture(uNor, vec3(p.xy, 11.0)) * a.z;
    bool eye = vM.y > 0.75; bool hard = vM.y > 0.25 && !eye;
    float k = (eye || hard) ? 0.0 : uSkinK;
    alb = vC.rgb * mix(vec3(1.0), tx.rgb * 1.35, k);
    rough = eye ? 0.12 : hard ? 0.35 : clamp(vM.x * (0.7 + tx.a * 0.4), 0.2, 1.0);
    vec3 dpx = dFdx(vP), dpy = dFdy(vP);
    vec3 T1 = normalize(dpx - Ng * dot(dpx, Ng)); vec3 T2 = cross(Ng, T1);
    float hgt = tx.g; vec2 dh = vec2(dFdx(hgt), dFdy(hgt)) * k;
    N = normalize(Ng - (T1 * dh.x / max(length(dpx), 1e-4) + T2 * dot(vec2(dot(dpy, T1), dot(dpy, T2)), vec2(0.0, 1.0)) * 0.0) * 0.006);
    ao *= mix(1.0, tn.b, k);
    if (eye) em = uEye;
  #else
    float lay = floor(vM.y * 15.0 + 0.5);
    vec4 tx = texture(uCol, vec3(vUv, lay));
    vec4 tn = texture(uNor, vec3(vUv, lay));
    vec3 q1 = dFdx(vP), q2 = dFdy(vP); vec2 s1 = dFdx(vUv), s2 = dFdy(vUv);
    vec3 T = q1 * s2.y - q2 * s1.y, B = q2 * s1.x - q1 * s2.x;
    float iv = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
    vec2 nm = (tn.xy * 2.0 - 1.0) * 1.25;
    alb = vC.rgb * tx.rgb; rough = clamp(tx.a * vM.x * 2.0, 0.03, 1.0); metal = tn.a * step(0.5, tn.a);
    /* sujeira contínua: ruído do mundo + rodapé + cantos */
    vec4 n1 = texture(uNoi, vec2(vP.x + vP.z * 0.93, vP.y + vP.z * 0.11 + abs(Ng.y) * vP.z) * 0.21);
    vec4 n2 = texture(uNoi, vec2(vP.x * 0.7 + vP.z, vP.y * 0.9 + abs(Ng.y) * (vP.x - vP.z)) * 0.77);
    float wall = 1.0 - smoothstep(0.4, 0.8, abs(Ng.y));
    float foot = wall * exp(-max(vP.y, 0.0) * 4.2);
    float dirt = vM.z * (smoothstep(0.42, 0.75, n1.r * 0.62 + n2.g * 0.28 + foot * 0.55 + (1.0 - ao) * 0.55) * 0.85 + foot * 0.35);
    float drip = wall * vM.z * smoothstep(0.62, 0.8, texture(uNoi, vec2((vP.x + vP.z) * 1.3, 0.37)).r + n1.g * 0.12) * smoothstep(2.9, 1.2, vP.y) * 0.35;
    dirt = clamp(dirt + drip, 0.0, 1.0);
    alb = mix(alb, alb * vec3(0.36, 0.30, 0.22) + vec3(0.012, 0.010, 0.006), dirt * 0.8);
    rough = mix(rough, 0.95, dirt * 0.7);
    float wet = 0.0;
    #ifdef BAKED
      if (Ng.y > 0.8 && vP.y < 0.05 && uWet > 0.0) {
        float pd = texture(uNoi, vP.xz * 0.085 + 0.13).r * 0.7 + n2.g * 0.12;
        wet = smoothstep(0.62 - uWet * 0.34, 0.70 - uWet * 0.34, pd);
        alb *= mix(1.0, 0.55, wet); rough = mix(rough, 0.05, wet); nm *= 1.0 - wet * 0.93;
      }
    #endif
    N = normalize(Ng + (T * nm.x + B * nm.y) * iv);
    ao *= tn.b;
  #endif
  vec3 dif = uAmb * ao, spc = vec3(0.0);
  float gl = 1.0 - rough; float sp = exp2(1.0 + 9.0 * gl);
  #ifdef BAKED
    float bk = max(dot(N, normalize(vLd + 1e-4)), 0.0) / max(dot(Ng, normalize(vLd + 1e-4)), 0.25);
    dif += vLit * mix(0.55, 1.0, ao) * clamp(mix(1.0, bk, 0.8), 0.0, 1.8);
    /* reflexo das luminárias, letreiros e janela no piso */
    if (Ng.y > 0.8 && gl > 0.25) {
      vec3 R = reflect(-V, N);
      float fr = 0.05 + 0.95 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
      for (int i = 0; i < ${NR}; i++) {
        vec4 rp = uRP[i], rh = uRH[i];
        if (rp.y < -50.0) break;
        float t; vec2 dd;
        if (rh.w < 0.5) { if (R.y < 0.02) continue; t = (rp.y - vP.y) / R.y; dd = abs(vP.xz + R.xz * t - rp.xz) - rh.xy; }
        else if (rh.w < 1.5) { t = (rp.z - vP.z) / R.z; if (t < 0.0) continue; vec3 h = vP + R * t; dd = abs(h.xy - rp.xy) - rh.xy; }
        else { t = (rp.x - vP.x) / R.x; if (t < 0.0) continue; vec3 h = vP + R * t; dd = abs(h.zy - rp.zy) - rh.xy; }
        float bl = 0.03 + rough * rough * min(t, 9.0) * 0.55;
        float a = smoothstep(bl, -bl, dd.x) * smoothstep(bl * 1.7, -bl * 1.7, dd.y);
        spc += uLC[int(rp.w)] * a * fr * rh.z * gl / (1.0 + t * 0.10);
      }
    }
  #else
    for (int i = 0; i < 3; i++) {
      vec3 L = uDP[i] - vP; float d2 = dot(L, L); L *= inversesqrt(d2);
      float k = max(dot(N, L) * 0.8 + 0.2, 0.0) / (0.6 + d2);
      dif += uDC[i] * k * ao;
      spc += uDC[i] * pow(max(dot(N, normalize(L + V)), 0.0), sp) * gl * gl * k;
    }
  #endif
  { /* lanterna */
    vec3 L = uFlP - vP; float d = length(L); L /= d;
    float b = beam(L, d);
    if (b > 0.002 && uFlC.x > 0.001) {
      b *= mix(1.0, shadowK(vP, Ng), smoothstep(0.3, 0.8, d));
      float nl = max(dot(N, L), 0.0);
      dif += uFlC * b * (nl * 0.92 + 0.08) * mix(0.6, 1.0, ao);
      spc += uFlC * b * pow(max(dot(N, normalize(L + V)), 0.0), sp) * gl * gl * 1.4 * step(0.0, dot(Ng, L));
    }
  }
  #ifdef SKIN
    if (!eye) spc *= hard ? 0.7 : 0.3;
  #endif
  if (uPh > 0.001) { float k = uPh * (0.25 + 0.75 * max(dot(N, V), 0.0)) / (1.0 + dist * dist * 0.035); dif += vec3(1.0, 1.02, 1.1) * k * ao; spc += vec3(0.6) * uPh * pow(max(dot(N, V), 0.0), sp) * gl * gl; }
  spc = min(spc, vec3(1.3));
  vec3 c = alb * dif * (1.0 - metal * 0.65) + spc * mix(vec3(1.0), alb * 2.0, metal) + em;
  #ifndef BAKED
    c *= uTint;
    if (uFade < 0.999 && h12(floor(gl_FragCoord.xy)) > uFade) discard;
  #endif
  gl_FragColor = vec4(finish(c, dist), 1.0);
}`;

function base(): Record<string, THREE.IUniform> {
  const t = textures();
  G.uCol.value = t.col;
  G.uNor.value = t.nor;
  G.uNoi.value = t.noise;
  return { ...G, uGl: { value: new THREE.Vector3(1, 1, 1) } };
}
/** paredes, piso e móveis parados de uma sala */
export function roomMat(u: RoomU): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ name: 'noite', vertexShader: VERT, fragmentShader: COMMON + FRAG, defines: { BAKED: 1 }, uniforms: { ...base(), ...u } });
}
export interface DynU {
  uDP: { value: THREE.Vector3[] };
  uDC: { value: THREE.Vector3[] };
  uTint: { value: THREE.Vector3 };
  uFade: { value: number };
}
/** porta, objeto que muda e criatura: 3 lâmpadas mais fortes calculadas ao vivo (ver Light.probe) */
export function dynMat(skin = false, side: THREE.Side = THREE.FrontSide): THREE.ShaderMaterial & { u: DynU } {
  const u: DynU = { uDP: { value: [v3(), v3(), v3()] }, uDC: { value: [v3(), v3(), v3()] }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uFade: { value: 1 } };
  const m = new THREE.ShaderMaterial({ name: skin ? 'criatura' : 'objeto', vertexShader: VERT, fragmentShader: COMMON + FRAG, defines: skin ? { SKIN: 1 } : {}, side, uniforms: { ...base(), ...u, uEye: { value: new THREE.Vector3(1.2, 1.15, 0.95) }, uSkinK: { value: 1 } } }) as unknown as THREE.ShaderMaterial & { u: DynU };
  m.u = u;
  return m;
}

/** cartaz, placa, desenho pintado na parede: imagem com transparência, iluminada igual */
export function decalMat(map: THREE.Texture, u: RoomU): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'adesivo',
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    uniforms: { ...base(), ...u, uMap: { value: map } },
    vertexShader: /* glsl */ `
attribute vec4 aL; attribute float aE; uniform vec4 uCh; uniform vec3 uLC[${MAXL}];
varying vec3 vP, vN, vLit; varying vec2 vUv; varying float vE;
void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vUv = uv; vE = aE;
 vLit = 2.0 * (aL.x * uLC[int(uCh.x)] + aL.y * uLC[int(uCh.y)] + aL.z * uLC[int(uCh.z)] + aL.w * uLC[int(uCh.w)]);
 gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: COMMON + /* glsl */ `
uniform sampler2D uMap; varying vec3 vP, vN, vLit; varying vec2 vUv; varying float vE;
void main(){ vec4 t = texture(uMap, vUv); if (t.a < 0.02) discard;
 vec3 V = cameraPosition - vP; float dist = length(V); V /= dist; vec3 N = normalize(vN);
 vec3 dif = uAmb + vLit; vec3 L = uFlP - vP; float d = length(L); L /= d;
 dif += uFlC * beam(L, d) * shadowK(vP, N) * (max(dot(N, L), 0.0) * 0.92 + 0.08);
 dif += vec3(uPh) * (0.25 + 0.75 * max(dot(N, V), 0.0)) / (1.0 + dist * dist * 0.035);
 float n = texture(uNoi, vec2(vP.x + vP.z, vP.y) * 0.6).g;
 vec3 c = t.rgb * dif * (0.78 + 0.3 * n) + t.rgb * vE;
 gl_FragColor = vec4(finish(c, dist), t.a); }`,
  });
}
/** brilho no ar (luz da lâmpada, feixe, neblina baixa): soma, some perto da câmera e na neblina */
export function glowMat(map: THREE.Texture, blend: THREE.Blending = THREE.AdditiveBlending): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'brilho',
    transparent: true,
    depthWrite: false,
    blending: blend,
    side: THREE.DoubleSide,
    uniforms: { ...G, uMap: { value: map }, uK: { value: new THREE.Vector3(1, 1, 1) }, uLit: { value: 0 } },
    vertexShader: `varying vec2 vUv; varying vec3 vP; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: COMMON + /* glsl */ `
uniform sampler2D uMap; uniform vec3 uK; uniform float uLit; varying vec2 vUv; varying vec3 vP;
void main(){ vec4 t = texture(uMap, vUv); float d = distance(cameraPosition, vP);
 vec3 c = uK * t.a * smoothstep(0.25, 1.4, d) * exp(-d * uFogD * 0.7);
 if (uLit > 0.0) { vec3 L = uFlP - vP; float q = length(L); c += uFlC * beam(L / q, q) * uLit * t.a * smoothstep(0.25, 1.4, d); }
 gl_FragColor = vec4(pow(max(c, 0.0), vec3(1.0 / 2.2)) , t.a); }`,
  });
}

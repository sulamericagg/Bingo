/* ============================================================
 *  GARIMPO BRUTO — aparência da água que corre (malha em render.ts).
 *  Usa o céu, a tabela de reflexo e as normais do módulo comum (src/3d/gfx); o que é daqui é o
 *  que a simulação sabe por vértice: profundidade, corrente, espuma e BARRO dissolvido.
 *  - transparência por absorção: raso mostra o fundo, fundo escurece; com barro fecha em palmos;
 *  - normais que correm com a corrente (duas fases), encrespando com a velocidade e a chuva;
 *  - reflexo do céu com Fresnel, brilho do sol, espuma na margem, na correnteza, na queda e em
 *    volta do que está dentro d'água (uTouch); risco de vento do helicóptero (uWash).
 * ============================================================ */
import * as THREE from 'three';
import { SKY_LUT_GLSL, rebindWaterSky, syncWater, waterNormalTex, type Sky } from '../../../3d/gfx';

export const TOUCH = 8;

const VS = /* glsl */ `
attribute vec4 aW;
attribute float aMud;
varying vec4 vW;
varying float vMud;
varying vec3 vPos;
varying vec3 vNg;
void main(){
  vW = aW; vMud = aMud;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vPos = wp.xyz;
  vNg = normal;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const FS = /* glsl */ `
${SKY_LUT_GLSL}
uniform sampler2D uNrm; uniform float uTime; uniform float uRain;
uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uAmbCol; uniform vec3 uSunGlow; uniform vec3 uTrueSun;
uniform vec3 uFog; uniform float uFogD; uniform float uStorm; uniform float uCover;
uniform vec3 uDeep; uniform vec3 uShal; uniform vec3 uMud; uniform vec3 uMudD;
uniform vec4 uTouch[${TOUCH}]; uniform vec4 uWash;
varying vec4 vW; varying float vMud; varying vec3 vPos; varying vec3 vNg;
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// anéis de pingo de chuva: uma gota por ladrilho, em tempos sorteados
vec2 drops(vec2 p, float t){
  vec2 c = floor(p); vec2 f = fract(p) - 0.5;
  float r = h21(c); float k = fract(t * (0.8 + r * 0.7) + r * 7.0);
  vec2 o = vec2(h21(c + floor(t * (0.8 + r * 0.7) + r * 7.0) * 1.7), h21(c.yx + 3.1)) * 0.5 - 0.25;
  vec2 d = f - o; float l = length(d);
  float w = sin((l - k * 0.45) * 60.0) * smoothstep(0.06, 0.0, abs(l - k * 0.45)) * (1.0 - k);
  return d / max(l, 0.02) * w;
}
void main(){
  float dep = vW.x;
  if (dep < 0.001) discard;
  vec3 toCam = cameraPosition - vPos;
  float dist = length(toCam);
  vec3 V = toCam / dist;
  vec2 fl = vW.yz;
  float sp = length(fl);
  float mud = clamp(vMud, 0.0, 1.0);
  float near = 1.0 - smoothstep(18.0, 90.0, dist);
  // normais correndo com a água (duas fases: não estica)
  vec2 p = vPos.xz;
  // na queda a textura é projetada de lado e desce com a água (no plano ela esticaria)
  vec3 aN = abs(vNg);
  float fall = smoothstep(0.86, 0.66, normalize(vNg).y);
  if (fall > 0.5) { p = vec2(aN.x > aN.z ? vPos.z : vPos.x, vPos.y * 0.8); fl = vec2(0.0, -min(sp, 4.0)); }
  float a = fract(uTime * 0.55); float b = fract(a + 0.5); float mx = abs(a * 2.0 - 1.0);
  // passo da corrente limitado: correnteza muito desigual não torce a textura
  vec2 fo = fl * min(0.62, 0.62 / max(sp, 0.01));
  vec4 A = mix(texture2D(uNrm, p * 0.21 - fo * a * 0.5), texture2D(uNrm, p * 0.21 + 0.37 - fo * b * 0.5), mx);
  vec4 B = mix(texture2D(uNrm, p.yx * 0.63 - fo.yx * a * 1.2), texture2D(uNrm, p.yx * 0.63 + 0.61 - fo.yx * b * 1.2), mx);
  vec4 C = texture2D(uNrm, p * 0.052 + vec2(uTime * 0.012, uTime * 0.008));
  float rough = 0.05 + min(sp, 3.5) * 0.13 + uStorm * 0.12;
  vec2 nd = ((A.xy * 2.0 - 1.0) * 0.9 + (B.yx * 2.0 - 1.0) * 0.7 * near) * rough + (C.xy * 2.0 - 1.0) * 0.07;
  if (uRain > 0.03 && near > 0.0) nd += (drops(p * 2.3, uTime * 1.5) + drops(p * 3.7 + 4.2, uTime * 1.9)) * 0.55 * near * min(1.0, uRain * 1.6);
  // vento do helicóptero: ondinhas em anel fugindo do centro
  float washF = 0.0;
  if (uWash.w > 0.01) {
    vec2 d = vPos.xz - uWash.xy; float l = length(d); float r = uWash.z;
    float k = uWash.w * smoothstep(r * 1.6, r * 0.5, l);
    nd += d / max(l, 0.1) * sin(l * 3.4 - uTime * 16.0) * k * 0.6 + (B.xy * 2.0 - 1.0) * k * 0.5;
    washF = uWash.w * smoothstep(r * 0.35, r * 0.75, l) * smoothstep(r * 1.35, r * 0.8, l);
  }
  vec3 Ng = normalize(vNg);
  vec3 N = normalize(Ng + vec3(nd.x, 0.0, nd.y));
  vec3 L = normalize(uSunDir);
  float ndv = max(dot(N, V), 0.0);
  float F = 0.02 + 0.8 * pow(1.0 - ndv, 5.0);
  F *= (1.0 - mud * 0.45) * mix(0.25, 1.0, smoothstep(0.55, 0.95, Ng.y));
  vec3 R = reflect(-V, N);
  R = normalize(vec3(R.x, max(abs(R.y), 0.08), R.z));
  vec3 refl = skyLut(R);
  float sd = max(dot(R, uTrueSun), 0.0);
  refl += uSunGlow * (pow(sd, 90.0) * 0.25 + pow(sd, 12.0) * 0.04);
  refl = mix(refl, uAmbCol * 0.34, clamp(uCover * 0.55 + uStorm * 0.4, 0.0, 0.85));
  // corpo: cor pela profundidade; o barro fica claro na superfície e fecha rápido
  float path = dep / max(0.35, V.y);
  vec3 light = uAmbCol * 0.36 + uSunCol * (0.10 + 0.24 * max(dot(N, L), 0.0));
  vec3 clear = mix(uShal, uDeep, 1.0 - exp(-path * 0.75));
  vec3 brown = mix(uMud, uMudD, (1.0 - exp(-path * 0.7)) * 0.65) * (0.86 + 0.3 * A.a);
  vec3 body = mix(clear, brown, smoothstep(0.02, 0.55, mud)) * light;
  float absorb = 1.0 - exp(-path * mix(0.85, 6.0, smoothstep(0.0, 0.6, mud)));
  // espuma
  float fn = A.a * 0.45 + B.a * 0.35 + texture2D(uNrm, p * 1.9 - fo * a * 2.2).a * 0.2;
  float foam = 0.0;
  float ds = dep / (0.10 + min(sp, 2.0) * 0.06);
  foam += (1.0 - smoothstep(0.0, 1.0, ds)) * smoothstep(0.42, 0.72, fn + 0.16 * sin(uTime * 1.4 + ds * 7.0 + C.a * 9.0)) * 0.75;
  foam += (1.0 - smoothstep(0.8, 2.6, ds)) * smoothstep(0.66, 0.84, fn + 0.10 * sin(ds * 4.0 - uTime * 1.5)) * 0.35;
  float fw = clamp(vW.w, 0.0, 1.0);
  foam += smoothstep(0.80 - fw * 0.44, 1.12 - fw * 0.40, fn + (B.a - 0.5) * 0.35) * min(1.0, fw * 2.0);
  // riscos compridos na correnteza
  if (sp > 0.5) {
    vec2 dir = fl / sp; vec2 q = vec2(dot(vPos.xz, vec2(-dir.y, dir.x)) * 0.9, dot(vPos.xz, dir) * 0.09 - uTime * sp * 0.09);
    foam += smoothstep(0.66, 0.9, texture2D(uNrm, q).a) * smoothstep(0.5, 2.6, sp) * 0.55;
  }
  for (int i = 0; i < ${TOUCH}; i++) {
    vec4 t = uTouch[i];
    if (t.w <= 0.0) continue;
    float l = length(vPos.xz - t.xy);
    foam += t.w * smoothstep(t.z * 1.65, t.z * 0.95, l) * smoothstep(0.35, 0.7, fn + 0.12 * sin(l * 9.0 - uTime * 5.0));
  }
  foam += washF * smoothstep(0.4, 0.75, fn);
  foam = clamp(foam, 0.0, 1.0);
  vec3 col = body * (1.0 - F) + refl * F;
  vec3 H = normalize(L + V);
  float ndh = max(dot(N, H), 0.0);
  float spec = pow(ndh, 700.0) * 14.0 + pow(ndh, 120.0) * 0.35;
  col += uSunCol * spec * (1.0 - uStorm * 0.85) * (1.0 - foam) * 0.6;
  vec3 fc = mix(vec3(0.86, 0.88, 0.86), vec3(0.52, 0.33, 0.18), smoothstep(0.05, 0.6, mud));
  fc *= 0.72 + 0.5 * max(dot(N, L), 0.0);
  col = mix(col, fc * (uAmbCol * 0.42 + uSunCol * 0.32 * max(L.y, 0.12)), foam * 0.92);
  float al = max(1.0 - (1.0 - F) * (1.0 - absorb), foam * 0.95);
  // beirada: some no raso com recorte irregular (não em dente de serra)
  al *= smoothstep(0.0, 1.0, (dep + (fn - 0.5) * 0.12 * min(1.0, sp)) / (0.035 + min(0.32, sp * 0.09 + fw * 0.12)));
  float fd = dist * uFogD; float fog = 1.0 - exp(-fd * fd);
  col = mix(col, uFog, fog);
  gl_FragColor = vec4(col, al);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function waterMaterial(tier: number, u: Record<string, THREE.IUniform>): THREE.ShaderMaterial {
  Object.assign(u, {
    uLut: { value: null },
    uSunAz: { value: new THREE.Vector2(1, 0) },
    uExposure: { value: 1 },
    uNightZen: { value: new THREE.Color(0) },
    uNightHor: { value: new THREE.Color(0) },
    uNight: { value: 0 },
    uSunGlow: { value: new THREE.Color(0) },
    uTrueSun: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() },
    uCover: { value: 0.3 },
    uWindOff: { value: new THREE.Vector2() },
    uStorm: { value: 0 },
    uTime: { value: 0 },
    uRain: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() },
    uSunCol: { value: new THREE.Color(1.6, 1.5, 1.3) },
    uAmbCol: { value: new THREE.Color(0.8, 0.9, 1.1) },
    uFog: { value: new THREE.Color(0.7, 0.8, 0.9) },
    uFogD: { value: 0.006 },
    uDeep: { value: new THREE.Color(0x0b2f33) },
    uShal: { value: new THREE.Color(0x3f8a7c) },
    uMud: { value: new THREE.Color(0xb0743f) },
    uMudD: { value: new THREE.Color(0x6e3f20) },
    uNrm: { value: waterNormalTex(tier <= 1 ? 128 : 256) },
    uTouch: { value: Array.from({ length: TOUCH }, () => new THREE.Vector4()) },
    uWash: { value: new THREE.Vector4() },
  });
  return new THREE.ShaderMaterial({
    name: 'garimpo-agua',
    uniforms: u,
    vertexShader: VS,
    fragmentShader: FS,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
}
export { rebindWaterSky, syncWater, type Sky };

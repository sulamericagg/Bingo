/* ============================================================
 *  GARIMPO BRUTO — a TERRA por dentro e molhada (shader por cima do chão da biblioteca).
 *  - corte em CAMADAS por pixel: a profundidade (altura original − atual) vem interpolada do
 *    vértice, então a divisa entre as camadas sai nítida mesmo com malha de 0,5 m;
 *    as mesmas camadas valem para os torrões (strataColor);
 *  - parede projetada de lado, com veios, marcas de dente da caçamba e relevo na luz;
 *  - margem molhada em tudo que a água toca (textura do nível da água), lama brilhante,
 *    poças que nascem nas baixadas e nos trilhos com a chuva e refletem o céu.
 * ============================================================ */
import * as THREE from 'three';
import { TL } from '../../3d/nature';

/** camadas: até que profundidade vai (m) e cor (linear) */
const LAYERS: { to: number; c: [number, number, number] }[] = [
  { to: 0.3, c: [0.075, 0.04, 0.022] }, // terra preta com raiz
  { to: 1.05, c: [0.4, 0.115, 0.04] }, // barro vermelho
  { to: 1.8, c: [0.52, 0.225, 0.07] }, // laterita alaranjada
  { to: 2.7, c: [0.47, 0.29, 0.17] }, // saprolito rosado
  { to: 99, c: [0.235, 0.165, 0.11] }, // rocha podre cinzenta
];
const ORE: [number, number, number] = [0.5, 0.41, 0.24];

/** cor da terra naquela profundidade (torrões, poeira, carga) */
export function strataColor(depth: number, ore: number, out: THREE.Color): THREE.Color {
  let c = LAYERS[LAYERS.length - 1].c;
  for (const l of LAYERS)
    if (depth < l.to) {
      c = l.c;
      break;
    }
  out.setRGB(c[0], c[1], c[2]);
  if (ore > 0) out.lerp(_o.setRGB(ORE[0], ORE[1], ORE[2]), ore);
  return out;
}
const _o = new THREE.Color();

/** uniformes do chão (um conjunto por terreno) */
export interface GroundU {
  uRain: { value: number };
  /** céu: reflexo de poça e lama */
  uZen: { value: THREE.Color };
  uHor: { value: THREE.Color };
  uSunD: { value: THREE.Vector3 };
  uSunC: { value: THREE.Color };
  /** nível da água por célula: R = nível × peso, G = peso, B = umidade que ficou (0..1) */
  uWet: { value: THREE.Texture | null };
  uTime: { value: number };
}
export function groundUniforms(): GroundU {
  const t = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  t.needsUpdate = true;
  return {
    uRain: { value: 0 },
    uZen: { value: new THREE.Color(0.2, 0.35, 0.6) },
    uHor: { value: new THREE.Color(0.6, 0.65, 0.7) },
    uSunD: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() },
    uSunC: { value: new THREE.Color(1, 0.95, 0.85) },
    uWet: { value: t },
    uTime: { value: 0 },
  };
}

let EARTH: THREE.DataTexture | null = null;
/** ruído da terra (256², sem emenda, média 0,5): manchas, torrões e grão numa conta só */
function earthTex(): THREE.DataTexture {
  if (EARTH) return EARTH;
  const N = 256;
  const v = new Float32Array(N * N);
  let seed = 91;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const [per, w] of [[4, 0.34], [9, 0.26], [21, 0.2], [47, 0.13], [101, 0.07]]) {
    const lat = Float32Array.from({ length: per * per }, rnd);
    for (let y = 0; y < N; y++) {
      const py = (y / N) * per;
      const j = Math.floor(py);
      const fy = py - j;
      const uy = fy * fy * (3 - 2 * fy);
      const r0 = (j % per) * per;
      const r1 = ((j + 1) % per) * per;
      for (let x = 0; x < N; x++) {
        const px = (x / N) * per;
        const i = Math.floor(px);
        const fx = px - i;
        const ux = fx * fx * (3 - 2 * fx);
        const i1 = (i + 1) % per;
        const a = lat[r0 + i] + (lat[r0 + i1] - lat[r0 + i]) * ux;
        const b = lat[r1 + i] + (lat[r1 + i1] - lat[r1 + i]) * ux;
        v[y * N + x] += (a + (b - a) * uy) * w;
      }
    }
  }
  let mean = 0;
  for (const q of v) mean += q;
  mean /= v.length;
  let sd = 0;
  for (const q of v) sd += (q - mean) * (q - mean);
  sd = Math.sqrt(sd / v.length);
  const d = new Uint8Array(N * N);
  for (let i = 0; i < d.length; i++) d[i] = Math.max(0, Math.min(255, (0.5 + ((v[i] - mean) / sd) * 0.17) * 255));
  const t = new THREE.DataTexture(d, N, N, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return (EARTH = t);
}

const v3 = (c: readonly number[]) => `vec3(${c.map((x) => x.toFixed(3)).join(',')})`;

export function applyStrata(m: THREE.MeshLambertMaterial, tier: number, U: GroundU, size: number): void {
  const hi = tier >= 2;
  const mid = tier >= 1;
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    Object.assign(sh.uniforms, U, { uEarth: { value: earthTex() } });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aDig;\nattribute vec4 aGnd;\nvarying vec4 vDig;\nvarying vec4 vGnd;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDig = aDig; vGnd = aGnd;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        'void main() {',
        `uniform float uRain; uniform vec3 uZen; uniform vec3 uHor; uniform vec3 uSunD; uniform vec3 uSunC; uniform sampler2D uWet; uniform float uTime; uniform sampler2D uEarth;
varying vec4 vDig; varying vec4 vGnd;
float gWet = 0.0; float gPud = 0.0; float gCut = 0.0; float gH = 0.0; float gRel = 0.0;
float gtx(vec2 p){ return texture2D(uEarth, p).r; }
vec2 gh2(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
// pedras encravadas na terra: x = altura (cúpula), y = sorteio da pedra, z = sombra em volta
vec3 stones(vec2 p, float dens){
  vec2 c = floor(p); vec2 f = p - c; vec3 o = vec3(0.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j)); vec2 h = gh2(c + g);
    if (h.x > dens) continue;
    vec2 q = gh2(c + g + 17.0); vec2 d = g + 0.2 + q * 0.6 - f;
    float an = h.y * 6.28; d = vec2(d.x * cos(an) - d.y * sin(an), d.x * sin(an) + d.y * cos(an)) * vec2(1.0, 1.35 + q.x * 0.7);
    float l = pow(pow(abs(d.x), 2.6) + pow(abs(d.y), 2.6), 0.3846) / (0.16 + 0.24 * h.y);
    if (l < 1.0 && 1.0 - l * l > o.x) { o.x = 1.0 - l * l; o.y = h.y; }
    o.z = max(o.z, 1.0 - smoothstep(0.9, 1.45, l));
  }
  return o;
}
void main() {`,
      )
      .replace(
        '#include <specularmap_fragment>',
        `#include <specularmap_fragment>
{
  // normal do vértice misturada com a da face: num paredão de dente de serra o vértice "deitado" não vira fresta de capim
  vec3 fn = cross(dFdx(vTW), dFdy(vTW));
  fn = normalize(fn + vec3(0.0, 1e-7, 0.0)); fn *= fn.y < 0.0 ? -1.0 : 1.0;
  vec3 gn = normalize(vTN);
  gn = normalize(mix(gn, fn, smoothstep(0.9, 0.7, fn.y) * 0.7));
  float wall = smoothstep(0.86, 0.6, gn.y);
  // plano de lado: anda ao longo da parede, sobe com a altura
  vec2 dirW = normalize(vec2(-gn.z, gn.x) + vec2(1e-4, 0.0));
  // a troca de lado segue uma mancha, não uma linha reta
  float along = abs(gn.x) + (gtx(vTW.xz * 0.21 + vTW.y * 0.17) - 0.5) * 0.5 > abs(gn.z) ? vTW.z : vTW.x;
  vec2 uvS = mix(vTW.xz, vec2(along, vTW.y), step(0.5, wall));
  float n1 = gtx(vTW.xz * 0.05 + 0.13) - 0.5;
  float n2 = gtx(uvS * 0.42) - 0.5;
  float n3 = gtx(uvS * 0.93 + 0.31) - 0.5;
  float dug = vDig.x;
  float cut = smoothstep(0.03, 0.13, dug + n3 * 0.12);
  // BARRANCO de nascença: as mesmas camadas, deitadas pela altura (nada de textura de cima esticada na parede)
  float nat = smoothstep(0.80, 0.64, gn.y + n2 * 0.16 + n3 * 0.08);
  float cv = max(cut, nat);
  gCut = cut;
  if (cv > 0.003) {
    float d = dug + n1 * 0.55 + n2 * 0.16;
    if (nat > 0.003) d = mix(clamp(0.95 + (gtx(vec2(0.37 + along * 0.004, vTW.y * 0.052)) - 0.5) * 4.6 + n2 * 0.22, 0.42, 2.62), d, cut);
    vec3 c = ${v3(LAYERS[0].c)};
${LAYERS.slice(1)
  .map((l, i) => `    c = mix(c, ${v3(l.c)}, smoothstep(${(LAYERS[i].to - 0.035).toFixed(3)}, ${(LAYERS[i].to + 0.035).toFixed(3)}, d));`)
  .join('\n')}
    // veios finos dentro de cada camada (só na parede) e pedriscos
    float vein = gtx(vec2(along * 0.035, d * 1.35)) - 0.5;
    float vein2 = gtx(vec2(along * 0.09 + 0.4, d * 4.1)) - 0.5;
    c *= 1.0 + (vein * 0.9 + vein2 * 0.55) * (0.25 + 0.75 * wall);
    // filão do ouro: cascalho claro com pintas douradas
    float ob = vDig.z * smoothstep(0.62, 0.3, abs(d - vDig.y));
    if (ob > 0.01) {
      float peb = smoothstep(0.02, 0.2, n3 + n2 * 0.5);
      vec3 oc = mix(${v3(ORE)} * 0.62, ${v3(ORE)} * 1.35, peb);
      float gl = smoothstep(0.30, 0.36, gtx(uvS * 5.3) - 0.5 + n3 * 0.3);
      oc = mix(oc, vec3(1.0, 0.62, 0.09), gl * 0.85);
      c = mix(c, oc, ob);
    }
    // grão da terra (textura da biblioteca, projetada do lado certo)
    ${
      mid
        ? `float lay = d > 2.7 ? ${TL.stone.toFixed(1)} : (d > 1.8 ? ${TL.gravel.toFixed(1)} : ${TL.dirt.toFixed(1)});
    vec3 tx = texture(uTerr, vec3(uvS * 0.38, lay)).rgb / max(uMean[int(lay)], vec3(0.03));
    c *= mix(vec3(1.0), clamp(tx, 0.55, 1.5), 0.6);`
        : 'c *= 1.0 + n3 * 0.7;'
    }
    // dentes da caçamba: riscos de cima para baixo
    float teeth = gtx(vec2(along * 1.9, vTW.y * 0.12 + 0.2)) - 0.5;
    c *= 1.0 + teeth * mix(0.22, 0.45, cut) * wall;
    c *= 1.0 + n2 * 0.3;
    float stH = 0.0;
    ${
      hi
        ? `// pedras: poucas no barro, muitas no saprolito e na rocha
    float dn = d < 0.3 ? 0.05 : (d < 1.05 ? 0.13 : (d < 1.8 ? 0.24 : 0.5));
    vec3 s1 = stones(uvS * 2.1, dn); vec3 s2 = stones(uvS * 6.3 + 9.0, dn * 1.1);
    c *= 1.0 - max(s1.z, s2.z * 0.7) * 0.42;
    vec3 sc = mix(vec3(0.27, 0.20, 0.145), vec3(0.50, 0.38, 0.26), fract(s1.y * 7.3 + s2.y * 3.1));
    sc = mix(sc, c * 1.25, 0.35) * (0.85 + 0.4 * n3 + 0.3 * n2);
    c = mix(c, sc, max(smoothstep(0.0, 0.14, s1.x), smoothstep(0.0, 0.2, s2.x)));
    stH = max(sqrt(s1.x) * 0.10, sqrt(s2.x) * 0.032);`
        : ''
    }
    // raízes e umidade na terra preta de cima
    float root = smoothstep(0.022, 0.008, abs(gtx(vec2(along * 0.55, vTW.y * 0.22)) - 0.5)) * step(d, 0.55) * wall;
    c = mix(c, vec3(0.20, 0.12, 0.06), root * 0.7);
    diffuseColor.rgb = mix(diffuseColor.rgb, c * vDig.w, cv);
    gH = vein * 0.06 * wall + stH;
    gRel = cv;
  }
  // meta da área marcada: tinta fina com hachura
  float om = smoothstep(0.7, 1.0, vGnd.y);
  if (om > 0.01) {
    float q = vGnd.y - 2.0;
    float hat = smoothstep(0.35, 0.5, abs(fract((vTW.x + vTW.z) * 1.1) - 0.5) * 2.0 - 0.1);
    vec3 tc = q > 0.10 ? vec3(1.0, 0.42, 0.05) : (q > -0.12 ? vec3(0.16, 0.85, 0.18) : vec3(0.1, 0.35, 1.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, tc, om * (q > 0.10 ? mix(0.10, 0.34, hat) * (1.0 - cut * 0.75) : 0.10 + 0.24 * hat));
  }
  // ---------------- água por perto: margem molhada, lama, poça ----------------
  vec4 wt = texture2D(uWet, vTW.xz * ${(1 / size).toFixed(7)});
  float lvl = wt.g > 0.02 ? wt.r / wt.g : -99.0;
  float edge = lvl + 0.16 + n2 * 0.22;
  float mar = smoothstep(edge + 0.16, edge - 0.02, vTW.y) * smoothstep(0.02, 0.3, wt.g);
  gWet = max(mar, max(wt.b, max(vGnd.w, uRain * (0.8 + 0.4 * vGnd.x))));
  // poças: baixada, trilho de pneu e fundo plano de buraco, com a chuva
  float flatK = smoothstep(0.955, 0.99, gn.y);
  float pq = vGnd.x * 0.75 + vGnd.z * 2.6 + cut * 0.25 + n1 * 0.9 + n2 * 0.35;
  gPud = flatK * smoothstep(0.86 - uRain * 0.8, 0.97 - uRain * 0.8, pq + uRain * 0.12) * smoothstep(0.08, 0.25, uRain);
  gPud = max(gPud, flatK * smoothstep(0.55, 0.7, wt.b + n1 * 0.7 + n2 * 0.3) * 0.9);
  float wk = clamp(gWet, 0.0, 1.0);
  // terra molhada: mais escura e mais saturada
  vec3 wc = diffuseColor.rgb * diffuseColor.rgb * 0.55 + diffuseColor.rgb * 0.34;
  diffuseColor.rgb = mix(diffuseColor.rgb, wc, wk * 0.85);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.05, 0.03), gPud * 0.8);
  gH = mix(gH, 0.0, gPud);
}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        hi
          ? `#include <normal_fragment_maps>
{
  // relevo: a mesma altura que desenhou a terra inclina a luz
  float k = max(gRel, 0.35) * 1.3;
  vec3 px = dFdx(-vViewPosition); vec3 py = dFdy(-vViewPosition);
  float hx = dFdx(gH) * k; float hy = dFdy(gH) * k;
  vec3 r1 = cross(py, normal); vec3 r2 = cross(normal, px);
  float det = dot(px, r1);
  vec3 gr = sign(det) * (hx * r1 + hy * r2);
  float far = 1.0 - smoothstep(14.0, 46.0, length(vViewPosition));
  normal = normalize(abs(det) * normal - gr * far * (1.0 - gPud));
}`
          : '#include <normal_fragment_maps>',
      )
      .replace(
        '#include <opaque_fragment>',
        `{
  float wk = max(gPud, smoothstep(0.35, 0.95, gWet) * 0.45);
  if (wk > 0.01) {
    vec3 V = normalize(cameraPosition - vTW);
    vec3 nW = inverseTransformDirection(normal, viewMatrix);
    float rip = (gtx(vTW.xz * 1.3 + vec2(uTime * 0.31, uTime * 0.17)) - 0.5) * (0.05 + 0.25 * uRain);
    vec3 nP = normalize(mix(nW, vec3(rip, 1.0, -rip), gPud));
    vec3 R = reflect(-V, nP);
    float f = 0.03 + 0.97 * pow(1.0 - max(dot(nP, V), 0.0), 5.0);
    vec3 sky = mix(uHor, uZen, smoothstep(0.0, 0.7, R.y));
    outgoingLight += sky * f * wk * mix(0.22, 1.0, smoothstep(0.2, 0.6, gPud));
    float sp = pow(max(dot(R, uSunD), 0.0), mix(24.0, 420.0, gPud));
    outgoingLight += uSunC * sp * wk * mix(0.05, 2.2, gPud);
  }
}
#include <opaque_fragment>`,
      );
  };
  const key = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => key() + '|estrato4_' + (hi ? 2 : mid ? 1 : 0);
}

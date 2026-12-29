/* ============================================================
 *  DESASTRES — funil do tornado. Cascas finas com ruído girando em hélice: de longe é uma coluna de poeira
 *  torta que sobe até a nuvem; de perto continua sendo fiapo de poeira (some antes de colar na câmera).
 * ============================================================ */
import * as THREE from 'three';

const VS = /* glsl */ `
uniform float uT; uniform float uK; uniform float uSaia;
varying vec2 vU; varying vec3 vN2; varying vec3 vP2; varying float vD;
#include <fog_pars_vertex>
void main(){
  float a = uv.x * 6.2831853;
  float h = uv.y;
  // raio: fino no pé, abre em trombeta na nuvem; a saia é a poeira levantada em volta do pé
  float R = uSaia > 0.5 ? 1.5 + 3.4 * pow(h, 0.7) : 0.5 + 1.5 * h + 5.2 * pow(h, 3.4);
  R *= uK * (1.0 + 0.10 * sin(a * 2.0 + h * 9.0 - uT * 5.0) + 0.07 * sin(a * 3.0 - h * 17.0 - uT * 7.3));
  float y = uSaia > 0.5 ? h * 3.2 : h * 24.0;
  float b = uSaia > 0.5 ? h * 0.13 : h;
  vec2 c = vec2(sin(b * 3.1 + uT * 0.8), cos(b * 2.6 - uT * 0.63)) * b * 1.7;
  vec3 p = vec3(cos(a) * R + c.x, y, sin(a) * R + c.y);
  vU = vec2(a, h);
  vN2 = normalize(mat3(modelMatrix) * vec3(cos(a), -0.25, sin(a)));
  vec4 w = modelMatrix * vec4(p, 1.0);
  vP2 = w.xyz;
  vec4 mvPosition = viewMatrix * w;
  vD = -mvPosition.z;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FS = /* glsl */ `
uniform float uT; uniform float uGiro; uniform float uDens; uniform float uSaia; uniform float uSeed;
uniform vec3 uPo; uniform vec3 uNuvem; uniform float uLuz; uniform vec3 uSol;
varying vec2 vU; varying vec3 vN2; varying vec3 vP2; varying float vD;
#include <common>
#include <fog_pars_fragment>
float h3(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float n3(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
void main(){
  float h = vU.y;
  float a = vU.x + uT * uGiro - h * (uSaia > 0.5 ? 1.2 : 7.0);
  vec3 q = vec3(cos(a), 0.0, sin(a));
  float f = uSaia > 0.5 ? 3.0 : 13.0;
  float n = n3(q * 1.7 + vec3(uSeed, h * f - uT * 0.9, 0.0)) * 0.5
          + n3(q * 3.9 + vec3(4.0, h * f * 2.3 - uT * 1.6, uSeed)) * 0.3
          + n3(q * 9.0 + vec3(9.0, h * f * 4.6 - uT * 2.6, 2.0)) * 0.2;
  vec3 V = normalize(cameraPosition - vP2);
  float borda = smoothstep(0.02, 0.55, abs(dot(normalize(vN2), V)));
  float al = smoothstep(0.2, 0.56, n) * borda * uDens;
  if (uSaia > 0.5) al *= (1.0 - smoothstep(0.25, 1.0, h + (n - 0.5) * 0.7)) * smoothstep(0.0, 0.06, h + 0.03);
  else al *= (1.0 - smoothstep(0.7, 0.98, h)) * smoothstep(-0.02, 0.05, h);
  // perto da câmera desmancha em poeira rala, sem parede chapada na cara
  al *= smoothstep(0.5, 4.5, vD);
  float luz = 0.42 + 0.38 * smoothstep(0.3, 0.75, n) + 0.3 * max(0.0, dot(normalize(vN2), uSol));
  vec3 c = mix(uPo, uNuvem, smoothstep(0.05, 0.6, h * (1.0 - uSaia))) * luz * uLuz;
  gl_FragColor = vec4(c, clamp(al, 0.0, 0.96));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export interface Funil {
  group: THREE.Group;
  set(t: number, po: number, luz: number, sol: THREE.Vector3): void;
}

export function criaFunil(tier: number): Funil {
  const group = new THREE.Group();
  const uT = { value: 0 };
  const uPo = { value: new THREE.Color(0xa89478) };
  const uNuvem = { value: new THREE.Color(0x6e7480) };
  const uLuz = { value: 1 };
  const uSol = { value: new THREE.Vector3(0.4, 0.8, 0.2) };
  const casca = (k: number, giro: number, dens: number, saia: number, seed: number) => {
    const m = new THREE.ShaderMaterial({
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uK: { value: k }, uGiro: { value: giro }, uDens: { value: dens }, uSaia: { value: saia }, uSeed: { value: seed } },
      vertexShader: VS,
      fragmentShader: FS,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: true,
    });
    Object.assign(m.uniforms, { uT, uPo, uNuvem, uLuz, uSol });
    // plano (ângulo × altura): o vértice é enrolado no shader
    const me = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, tier <= 0 ? 20 : 36, saia ? 6 : tier <= 0 ? 18 : 34), m);
    me.frustumCulled = false;
    me.renderOrder = 5 + seed;
    group.add(me);
  };
  casca(0.72, 6.4, 1.15, 0, 1);
  if (tier >= 1) casca(1.05, 4.6, 0.85, 0, 2);
  casca(1.4, 3.4, 0.55, 0, 3);
  casca(1.2, 3.1, 0.9, 1, 4);
  if (tier >= 2) casca(1.8, 2.3, 0.6, 1, 5);
  return {
    group,
    set(t, po, luz, sol) {
      uT.value = t % 1000;
      uPo.value.setHex(po);
      uLuz.value = luz;
      uSol.value.copy(sol).normalize();
    },
  };
}

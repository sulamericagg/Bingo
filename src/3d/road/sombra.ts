/* ============================================================
 *  SOMBRA DO SOL NO CHÃO — sem mapa de sombra, em todo nível de aparelho: cada copa, tronco, poste, casa e veículo
 *  deita no chão a mancha que o sol daquela hora faria. Uma chamada de desenho por lista.
 *  A mancha é puxada na direção da câmera (de longe um palmo, de perto dois dedos): não some dentro da lombada nem pisca com o capim.
 * ============================================================ */
import * as THREE from 'three';
import type { SkyLight } from '../gfx/sky';

/** 0 copa (mancha furada de luz) · 1 caixa (casa, veículo) · 2 risco (tronco, poste) */
export type Forma = 0 | 1 | 2;
const _m = new THREE.Matrix4();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
let mat: THREE.ShaderMaterial | null = null;
const usam = new Set<Sombra>();
function material(): THREE.ShaderMaterial {
  return (mat ??= new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uK: { value: 0.6 }, uM: { value: 0.55 } }]),
    vertexShader: `attribute vec4 aK; varying vec2 vP; varying vec4 vK; varying vec2 vW; varying vec2 vS;
#include <fog_pars_vertex>
void main() {
  vP = position.xz; vK = aK;
  vS = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz));
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vW = aK.zw + position.xz * vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz));
  vec4 mvPosition = viewMatrix * w;
  float d = length(mvPosition.xyz);
  // de raspão, meio palmo de lombada esconde metros de sombra: quanto mais deitado o olhar, mais ela vem para a frente
  float alto = max(cameraPosition.y - w.y, 0.6);
  // de perto quase nada: puxada demais, a mancha aparecia na frente do pneu e cortava a roda ao meio
  float vem = mix(aK.x > 0.5 ? 0.035 : 0.09, 0.32, clamp((d - 14.0) / 90.0, 0.0, 1.0));
  mvPosition.xyz *= 1.0 - min(vem / alto + 0.06 / max(d, 0.1), 0.2);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: `uniform float uK, uM; varying vec2 vP; varying vec4 vK; varying vec2 vW; varying vec2 vS;
#include <fog_pars_fragment>
float h2(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float ns(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() {
  float a;
  if (vK.x < 0.5) {
    float r = length(vP) * 2.0;
    float n = ns(vW * 0.8) * 0.6 + ns(vW * 2.1) * 0.4;
    a = (1.0 - smoothstep(0.62, 1.0, r + (n - 0.5) * 0.62)) * (0.66 + 0.34 * smoothstep(0.36, 0.6, n));
  } else if (vK.x < 1.5) {
    // caixa de canto redondo, com a beira que se desfaz em meio metro (canto vivo parecia um quadrado embaixo do pneu)
    vec2 m = vS * 0.5; vec2 q = abs(vP) * vS;
    float r = min(m.x, m.y) * 0.62;
    float e = length(max(q - m + r, 0.0)) - r;
    a = 1.0 - smoothstep(-min(uM, m.x * 0.85), 0.0, e);
  } else a = (1.0 - smoothstep(0.45, 1.0, abs(vP.x) * 2.0)) * (1.0 - smoothstep(0.3, 0.5, vP.y));
  a *= vK.y * uK;
  #ifdef USE_FOG
    a *= exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
  #endif
  if (a < 0.004) discard;
  gl_FragColor = vec4(0.012, 0.018, 0.026, a);
}`,
  }));
}
export class Sombra {
  readonly mesh: THREE.InstancedMesh;
  private k: THREE.InstancedBufferAttribute;
  private n = 0;
  constructor(private cena: THREE.Object3D, private cap: number) {
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.k = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    this.k.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aK', this.k);
    this.mesh = new THREE.InstancedMesh(g, material(), cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    cena.add(this.mesh);
    usam.add(this);
  }
  begin(): void {
    this.n = 0;
  }
  /** mancha centrada em (x,y,z), virada `yaw`, larg × comp, deitada no chão de inclinação (sx, sz) */
  push(f: Forma, x: number, y: number, z: number, yaw: number, larg: number, comp: number, k = 1, sx = 0, sz = 0): void {
    if (this.n >= this.cap) return;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    // eixo de lado e de frente acompanham o chão
    _x.set(c, sx * c - sz * s, -s).multiplyScalar(larg);
    _z.set(s, sx * s + sz * c, c).multiplyScalar(comp);
    _y.set(0, 1, 0);
    _m.makeBasis(_x, _y, _z).setPosition(x, y + 0.03, z);
    this.mesh.setMatrixAt(this.n, _m);
    this.k.setXYZW(this.n++, f, k, (x * 1.37) % 97, (z * 1.37) % 97);
  }
  end(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.k.needsUpdate = true;
  }
  dispose(): void {
    this.cena.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.dispose();
    usam.delete(this);
    if (!usam.size) {
      mat?.dispose();
      mat = null;
    }
  }
}
/** para onde a sombra cai: metros no chão por metro de altura, rumo dela e esticamento */
export interface Sol {
  dx: number;
  dz: number;
  yaw: number;
  /** comprimento por metro de altura */
  l: number;
  /** muda quando o sol andou o bastante para refazer as manchas */
  key: number;
}
export function solDe(L: SkyLight, a: Sol): Sol {
  const y = Math.max(0.3, L.dir.y);
  const h = Math.hypot(L.dir.x, L.dir.z);
  const l = Math.min(2.4, h / y);
  const dx = h > 1e-4 ? (-L.dir.x / h) * l : 0;
  const dz = h > 1e-4 ? (-L.dir.z / h) * l : 0;
  material().uniforms.uK.value = 0.68 * Math.max(0, Math.min(1, L.dir.y * 7)) * (1 - 0.72 * L.night) * (0.25 + 0.75 * L.sunVis);
  // sol forte marca a beira; nublado e fim de tarde espalham
  material().uniforms.uM.value = 1.15 - 0.75 * L.sunVis * Math.min(1, L.dir.y * 3);
  if (a.key && Math.hypot(dx - a.dx, dz - a.dz) < 0.05) return a;
  return { dx, dz, yaw: Math.atan2(dx, dz), l, key: a.key + 1 };
}

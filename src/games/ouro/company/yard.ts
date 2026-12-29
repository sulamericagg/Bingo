/* ============================================================
 *  OURO TRUCK — PÁTIO DA EMPRESA: chão de concreto com a vaga pintada, galpão aberto, depósito, bomba, árvores e
 *  serra no fundo. É o lugar onde o caminhão do jogador fica em todas as telas da empresa (company/garage.ts).
 *    const y = buildYard(scene, tier, night);  y.floor.material.uniforms.uWet.value = 1;  y.dispose();
 *  De noite os postes e o galpão ficam acesos e o caminhão continua legível.
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../../core/quality';
import { S } from '../../../3d/model/mats';
import { type Mb, part } from '../../../3d/model/mb';
import { BlobShadows, natureBush, natureMat, natureTree, type TreeKind } from '../../../3d/nature';
import { crate, tyre } from '../../garimpo/models/props';
import { buildBoxTruck, buildGrain } from '../../garimpo/models/trailers';
import { buildFuel, buildGarage } from '../../garimpo/models/yard';

/** centro da vaga */
export const CZ = 2.1;

const NOISE = /* glsl */ `
float h2(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }`;
const FLOOR = {
  vertexShader: /* glsl */ `
uniform mat4 textureMatrix; varying vec4 vU; varying vec3 vW;
void main() { vU = textureMatrix * vec4(position, 1.0); vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse; uniform float uRef; uniform float uWet; uniform vec3 uSun; uniform vec3 uFog; uniform float uNight; varying vec4 vU; varying vec3 vW;
${NOISE}
float ln(float d, float w) { float a = fwidth(d) + 1e-4; return smoothstep(w + a, w - a, abs(d)); }
float bx(vec2 p, vec2 c, vec2 s) { vec2 q = max(abs(p - c) - s, 0.0); return dot(q, q); }
void main() {
  vec2 p = vW.xz; float near = 1.0 - smoothstep(10.0, 34.0, length(vW - cameraPosition));
  float n = ns(p * 0.45) * 0.5 + ns(p * 1.9) * 0.3 + mix(0.5, ns(p * 11.0), near) * 0.2;
  // laje de concreto, junta de dilatação, mancha velha de pneu e de óleo
  vec3 c = mix(vec3(0.30, 0.29, 0.27), vec3(0.42, 0.41, 0.385), n);
  c *= 1.0 - 0.16 * mix(0.0, step(0.83, ns(p * 26.0)), near);
  vec2 j = abs(fract(p / 4.7 + vec2(0.5, 0.053)) - 0.5) * 4.7; c *= 1.0 - 0.45 * max(ln(j.x, 0.014), ln(j.y, 0.014));
  float tr = smoothstep(0.42, 0.1, abs(abs(p.x + sin(p.y * 0.09) * 0.7) - 1.02)) * smoothstep(0.3, 0.75, ns(vec2(p.x * 3.0, p.y * 0.35)));
  c *= 1.0 - 0.3 * tr;
  c *= 1.0 - 0.4 * smoothstep(0.7, 0.86, ns(p * 0.8 + 40.0));
  // vaga pintada, já gasta
  vec2 b = abs(p - vec2(0.0, 2.1)) - vec2(2.35, 5.1);
  float paint = ln(max(b.x, b.y), 0.065) * smoothstep(0.2, 0.5, ns(p * 7.0) + 0.22); c = mix(c, vec3(0.82, 0.5, 0.06), paint);
  // beirada de terra e capim em volta da laje
  vec2 e = abs(p - vec2(0.0, -3.0)) - vec2(23.0, 27.0); float ed = max(e.x, e.y) + (ns(p * 0.5) - 0.5) * 2.4 + (ns(p * 2.2) - 0.5) * 0.9;
  vec3 dirt = mix(vec3(0.33, 0.2, 0.12), vec3(0.42, 0.28, 0.17), n);
  vec3 gr = mix(vec3(0.13, 0.2, 0.05), vec3(0.26, 0.31, 0.09), ns(p * 0.8) * 0.6 + ns(p * 5.0) * 0.4);
  c = mix(c, dirt, smoothstep(-0.25, 0.25, ed)); c = mix(c, gr, smoothstep(1.2, 2.8, ed));
  // sombra de contato do caminhão e das construções
  float ao = 0.72 * exp(-bx(p, vec2(0.0, 2.1), vec2(0.85, 3.55)) * 2.2) + 0.55 * exp(-bx(p, vec2(-8.0, -22.0), vec2(6.0, 4.4)) * 0.9) + 0.55 * exp(-bx(p, vec2(11.5, -26.0), vec2(9.0, 4.0)) * 0.9);
  c *= 1.0 - min(0.85, ao);
  c *= uSun;
  // poste aceso por cima da vaga
  float d = length(p - vec2(0.0, 2.1)); c *= mix(1.0, 0.16 + 1.5 * exp(-d * d * 0.011), uNight);
  float pd = uWet * smoothstep(0.0, 0.16, uWet * 1.25 - length(max(abs(p - vec2(0.0, 2.1)) - vec2(1.0, 3.8), 0.0)) * 0.3 + (ns(p * 1.1) - 0.5) * 0.55);
  c *= 1.0 - 0.5 * pd;
  if (uRef > 0.5 && pd > 0.01) {
    vec3 V = normalize(cameraPosition - vW); float fr = 0.12 + 0.75 * pow(1.0 - clamp(V.y, 0.0, 1.0), 3.0);
    vec2 u = vU.xy / vU.w + (vec2(ns(p * 14.0), ns(p * 14.0 + 7.0)) - 0.5) * 0.003;
    c = mix(c, texture2D(tDiffuse, u).rgb, clamp(pd * fr * 1.1, 0.0, 0.85));
  }
  c = mix(c, uFog, smoothstep(34.0, 105.0, length(vW.xz - vec2(0.0, 2.1))));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
};
const SKY = {
  vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uCloud; uniform vec3 uShade; uniform vec3 uSunD; uniform vec3 uSunC; uniform vec3 uHill; uniform float uNight; varying vec3 vD;
${NOISE}
float fb(vec2 p) { return ns(p) * 0.5 + ns(p * 2.1 + 7.0) * 0.27 + ns(p * 4.3 + 3.0) * 0.15 + ns(p * 9.0) * 0.08; }
void main() {
  vec3 d = normalize(vD); float h = max(d.y, 0.0);
  vec3 c = mix(uHor, uTop, 1.0 - pow(1.0 - h, 3.2));
  float s = max(dot(d, uSunD), 0.0); c += uSunC * (pow(s, 7.0) * 0.16 + pow(s, 400.0) * 3.0);
  // estrelas
  vec2 g = d.xz / (d.y + 0.35) * 60.0; float st = step(0.985, h2(floor(g))) * smoothstep(0.35, 0.0, length(fract(g) - 0.5)); c += uNight * st * smoothstep(0.05, 0.3, h);
  // nuvens gordas, com a barriga mais escura
  vec2 q = d.xz / (d.y + 0.16) * 0.95; float f = fb(q + 11.0); float k = smoothstep(0.5, 0.66, f) * smoothstep(0.02, 0.16, d.y);
  float lit = clamp((f - fb(q + 11.0 - uSunD.xz * 0.16)) * 5.0 + 0.62, 0.0, 1.0);
  c = mix(c, mix(uShade, uCloud, lit), k * 0.92);
  // duas serras no horizonte
  float a = atan(d.z, d.x); float r1 = 0.05 + 0.055 * ns(vec2(a * 2.2 + 9.0, 1.0)) + 0.018 * ns(vec2(a * 9.0, 4.0)); float r2 = 0.018 + 0.045 * ns(vec2(a * 3.4 + 30.0, 2.0)) + 0.012 * ns(vec2(a * 17.0, 7.0));
  float w = fwidth(d.y) + 0.001;
  c = mix(c, mix(uHill, uHor, 0.55), smoothstep(r1 + w, r1 - w, d.y)); c = mix(c, mix(uHill, uHor, 0.2), smoothstep(r2 + w, r2 - w, d.y));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
};

/** depósito com portões de enrolar, muro, postes e miudezas */
function lot(b: Mb): void {
  const W = 0xe9e4d6;
  const DK = 0x2f4a4c;
  // depósito: x 2.5..20.5, frente em z = −22
  b.at(11.5, 0, -26, () => {
    b.use(S.paintMatte, W).box(18, 5.6, 8, 0, 2.8, 0, 0.03);
    b.use(S.paintMatte, 0x9c3d22).box(18.06, 1.1, 8.06, 0, 0.55, 0, 0);
    b.use(S.paint, 0xe8a01c).box(18.08, 0.12, 8.08, 0, 1.16, 0, 0);
    b.use(S.paintMatte, DK).box(18.5, 0.7, 8.5, 0, 5.75, 0, 0.03).box(18.7, 0.12, 8.7, 0, 6.14, 0, 0);
    for (const x of [-6, 0, 6]) {
      b.use(S.paintMatte, 0x4b5259).box(4.5, 4.3, 0.14, x, 2.15, 4, 0);
      for (let i = 0; i < 14; i++) b.use(S.steel, i % 2 ? 0xb4bbc1 : 0xa3aab1).box(4.1, 0.28, 0.07, x, 0.2 + i * 0.29, 4.07, 0.012);
      b.use(S.paint, 0xe8a01c).box(4.1, 0.16, 0.1, x, 0.1, 4.08, 0.01);
      b.use(S.plastic, 0x22262a).box(0.5, 0.14, 0.4, x, 4.75, 4.2, 0.02);
      b.light(0xffe6b0, 0.9).box(0.4, 0.03, 0.3, x, 4.67, 4.2, 0);
      // batente de borracha
      b.use(S.rubber, 0x1b1c1e).box(0.2, 0.5, 0.2, x - 2.5, 0.5, 4.1, 0.02).box(0.2, 0.5, 0.2, x + 2.5, 0.5, 4.1, 0.02);
    }
    b.fine(() => b.use(S.steel, 0x8f979e).box(0.12, 5.2, 0.12, -8.8, 2.7, 4.08, 0.01).box(0.12, 5.2, 0.12, 8.8, 2.7, 4.08, 0.01));
  });
  // muro baixo com pilares, em volta de tudo, e a saída na frente
  const wall = (x0: number, z0: number, x1: number, z1: number) => {
    const L = Math.hypot(x1 - x0, z1 - z0);
    b.at((x0 + x1) / 2, 0, (z0 + z1) / 2, () => {
      b.use(S.concrete, 0xd9d2c1).box(L, 1.7, 0.18, 0, 0.85, 0, 0);
      b.use(S.concrete, 0x9c3d22).box(L, 0.5, 0.2, 0, 0.25, 0, 0);
      b.use(S.concrete, 0xb9b2a2).box(L, 0.1, 0.3, 0, 1.74, 0, 0);
      for (let i = 0; i <= Math.round(L / 4); i++) b.box(0.32, 1.95, 0.32, -L / 2 + (i / Math.round(L / 4)) * L, 0.97, 0, 0.02);
    }, 0, -Math.atan2(z1 - z0, x1 - x0));
  };
  wall(-22, -30, -22, 23);
  wall(22, -30, 22, 23);
  wall(-22, 23, -7, 23);
  wall(7, 23, 22, 23);
  wall(-22, -30, 22, -30);
  // postes
  for (const [x, z, r] of [[-9.5, -13, 1], [12.5, -14, -1], [-18, 14, 1], [18, 14, -1]] as const) {
    b.use(S.steel, 0x7d868e).cyl(0.09, 7.4, 'y', x, 3.7, z, 12, 0).box(1.7, 0.09, 0.09, x + r * 0.8, 7.35, z, 0.01);
    b.use(S.concrete, 0xe8a01c).cyl(0.24, 0.9, 'y', x, 0.45, z, 12, 0.02);
    b.use(S.plastic, 0x2a2f34).box(0.75, 0.12, 0.32, x + r * 1.55, 7.33, z, 0.02);
    b.light(0xfff0cc, 1).box(0.62, 0.03, 0.24, x + r * 1.55, 7.26, z, 0);
  }
  // canto do pneu velho, paletes e tambores
  for (const [x, z, n] of [[-19.6, -12, 5], [-18.5, -12.4, 4], [-19.2, -10.9, 3], [19.8, 6, 4]] as const) for (let i = 0; i < n; i++) tyre(b, x + (i % 2) * 0.06, i * 0.25, z, 0.52);
  crate(b, 1.4, 0, -20.2, 1.3, 1.0, 1.1, 0.1);
  crate(b, 1.5, 1.0, -20.2, 1.0, 0.8, 0.9, 0.3);
  crate(b, 0.1, 0, -20.5, 1.1, 0.9, 1.1, -0.2, 0xa57b48);
  for (const [x, c] of [[20.4, 0x2f6fa0], [19.6, 0xc0392b], [20.1, 0x3e7e4f]] as const) b.use(S.paint, c).cyl(0.3, 0.9, 'y', x, 0.45, c & 1 ? -18 : -18.6, 18, 0.02);
  // cones na vaga
  b.fine(() => {
    for (const [x, z] of [[-3.4, -3.4], [3.4, -3.4]]) b.use(S.plastic, 0x1d1f22).box(0.42, 0.04, 0.42, x, 0.02, z, 0.01).use(S.plastic, 0xf0641e).lathe([[0.15, 0], [0.035, 0.62], [0, 0.63]], 'y', x, 0.04, z, 18).use(S.plastic, 0xf6f6f2).lathe([[0.112, 0], [0.079, 0.17]], 'y', x, 0.22, z, 18);
  });
}

const TREES: [TreeKind, number, number, number][] = [
  ['ipe', 9.5, -17.5, -16], ['mango', 11, -27, -24], ['oak', 12, 1, -35], ['ipe', 10, 25, -20], ['coconut', 10, -19.5, 3], ['coconut', 8.6, -20.4, 5.6], ['mango', 12, 28, -6], ['oak', 11, -28, -4], ['eucalyptus', 16, -14, -36], ['eucalyptus', 17, 24, -37], ['eucalyptus', 15, 27.5, -34],
  ['mango', 10, -27, 14], ['oak', 12, 27, 16], ['ipe', 10, -12, 30], ['oak', 12, 13, 31], ['coconut', 9, 19.8, 19], ['mango', 11, -25, 30], ['eucalyptus', 16, 30, 32],
];
export interface Yard {
  root: THREE.Group;
  floor: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** luz principal, com sombra */
  sun: THREE.DirectionalLight;
  /** o céu acompanha a câmera */
  follow(c: THREE.Camera): void;
  dispose(): void;
}
export function buildYard(tier: Tier, night: boolean): Yard {
  const root = new THREE.Group();
  const col = (x: number) => new THREE.Color(x);
  const fog = night ? col(0x101c30) : col(0xc9dde6);
  const sun = new THREE.DirectionalLight(night ? 0xfff0d2 : 0xffedcf, night ? 2.9 : 3.3);
  // de lado e um pouco à frente: a lataria ganha volume e a sombra cai para trás
  sun.position.set(night ? 5.5 : 8.6, 10, CZ + (night ? 6.5 : 4.6));
  sun.target.position.set(0, 0.8, CZ);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(tier >= 2 ? 2048 : 1024);
  Object.assign(sun.shadow.camera, { left: -7.5, right: 7.5, top: 7, bottom: -7, near: 1, far: 30 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.014;
  const back = new THREE.DirectionalLight(night ? 0x86a8ff : 0xbfd8ff, night ? 1.5 : 0.9);
  back.position.set(-7, 6, -7);
  root.add(sun, sun.target, back, new THREE.HemisphereLight(night ? 0x9db4e0 : 0xd4e6fb, night ? 0x4a4338 : 0x8d8069, (tier >= 2 ? 1.7 : 1) * (night ? 0.95 : 1)));

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1, 24, 14),
    new THREE.ShaderMaterial({
      ...SKY, side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        uTop: { value: night ? col(0x060d1e) : col(0x2f7fcf) }, uHor: { value: fog }, uCloud: { value: night ? col(0x2a3850) : col(0xffffff) }, uShade: { value: night ? col(0x121b2c) : col(0x9fb4c8) }, uHill: { value: night ? col(0x0a1420) : col(0x4d7a5e) },
        uSunD: { value: night ? new THREE.Vector3(-0.5, 0.42, -0.75).normalize() : new THREE.Vector3(8.6, 9.2, 4.6).normalize() }, uSunC: { value: night ? col(0x8ea6cc) : col(0xffe9b8) }, uNight: { value: night ? 1 : 0 },
      },
    }),
  );
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(230, 230),
    new THREE.ShaderMaterial({
      ...FLOOR,
      uniforms: { tDiffuse: { value: null }, textureMatrix: { value: new THREE.Matrix4() }, uRef: { value: 0 }, uWet: { value: 0 }, uSun: { value: night ? col(0x7f86a0) : new THREE.Color(1.55, 1.46, 1.3) }, uFog: { value: fog }, uNight: { value: night ? 1 : 0 } },
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, CZ);
  // a sombra de verdade, do sol, por cima da laje
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ color: night ? 0x03060c : 0x141a26, opacity: 0.55, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  shade.rotation.x = -Math.PI / 2;
  shade.position.set(0, 0.004, CZ);
  shade.receiveShadow = true;
  root.add(sky, floor, shade, part(lot, 70, 0.14));

  const shop = buildGarage();
  shop.position.set(-8, 0, -22);
  const fuel = buildFuel();
  fuel.position.set(-18.6, 0, -4);
  fuel.rotation.y = Math.PI;
  root.add(shop, fuel);
  if (tier >= 1) {
    const a = buildGrain(10.5, true, 3).root;
    a.position.set(17.6, 0, -6);
    a.rotation.y = -0.06;
    root.add(a);
    if (tier >= 2) {
      const f = buildBoxTruck().root;
      f.position.set(-15.5, 0, 9);
      f.rotation.y = 2.7;
      root.add(f);
    }
  }

  // mata: uma malha por árvore, com vento
  const wood = natureMat({ amp: 0.0012, y0: 2 });
  const spots = new BlobShadows(root, 64, night ? 0.3 : 0.42);
  spots.begin();
  const put = (g: THREE.BufferGeometry, x: number, z: number, r: number, k = 1) => {
    const m = new THREE.Mesh(g, wood);
    m.position.set(x, 0, z);
    m.rotation.y = x * 1.7 + z;
    m.scale.setScalar(k);
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    root.add(m);
    spots.push(x, 0.02, z, r);
  };
  TREES.slice(0, [9, 13, 18, 18][tier]).forEach(([kind, h, x, z], i) => put(natureTree({ kind, h, seed: i + 3, detail: tier >= 2 && i < 6 ? 1 : 2 }), x, z, h * 0.36));
  const bush = [natureBush(2, tier >= 2 ? 0 : 1), natureBush(7, tier >= 2 ? 0 : 1)];
  for (let i = 0; i < [6, 10, 18, 22][tier]; i++) {
    const s = i % 2 ? 1 : -1;
    put(bush[i % 2], s * (20.6 + (i % 3) * 0.3), i < 14 ? -28 + i * 3.4 : 8 + (i - 14) * 2.6, 0.9, 0.8 + (i % 4) * 0.16);
  }
  spots.end();
  return {
    root, floor, sun,
    follow(c) {
      sky.position.copy(c.position);
      sky.scale.setScalar(110);
    },
    dispose() {
      sun.shadow.map?.dispose();
      wood.dispose();
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        if (m === floor || m === sky || m === shade) (m.material as THREE.Material).dispose();
      });
    },
  };
}

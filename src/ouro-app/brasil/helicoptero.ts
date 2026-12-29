/* ============================================================
 *  HELICÓPTERO DE REPORTAGEM — desenho e nome nossos (Estrada Viva no Ar): bolha de vidro, dois a bordo, esquis, rotor em
 *  borrão, luzes e a câmera redonda embaixo do nariz. Voa em volta de um ponto só pelo tempo, e a câmera dele é uma vista do jogo.
 * ============================================================ */
import * as THREE from 'three';
import { S } from '../../3d/model/mats';
import { part, type Mb, type P3 } from '../../3d/model/mb';
import type { Lamps } from '../../3d/road/lamps';
import { pessoa } from './gente';
import { curva } from './resgate-caminho';

const PI = Math.PI;
/** meia largura, meia altura e centro da fuselagem ao longo de z */
const Hw = curva([[-6.1, 0.1], [-2.9, 0.19], [-2.2, 0.31], [-1.4, 0.62], [-0.6, 0.83], [0.5, 0.87], [1.2, 0.81], [1.8, 0.62], [2.2, 0.34], [2.36, 0.03]]);
const Hh = curva([[-6.1, 0.11], [-2.9, 0.2], [-2.2, 0.34], [-1.4, 0.66], [-0.6, 0.86], [0.5, 0.9], [1.2, 0.83], [1.8, 0.62], [2.2, 0.33], [2.36, 0.03]]);
const Cy = curva([[-6.1, 0.55], [-2.9, 0.4], [-2.2, 0.34], [-1.4, 0.16], [-0.6, 0.05], [0.5, 0], [1.2, -0.03], [1.8, -0.12], [2.36, -0.24]]);
/** ponto da casca: a = 0 no lado +x, π/2 em cima */
const casca = (a: number, z: number, fora = 0): P3 => {
  const e = 0.86;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [Math.sign(c) * Math.abs(c) ** e * (Hw(z) + fora), Cy(z) + Math.sign(s) * Math.abs(s) ** e * (Hh(z) + fora), z];
};
const BASE = 0xd6d3c8;
const FAIXA = 0x29445f;
const VIVO = 0xb5652c;
function corpo(b: Mb): void {
  const n = b.far ? 10 : b.lo ? 18 : 36;
  const casco = (a0: number, a1: number, z0: number, z1: number, m = n) => b.surf((u, v) => casca(a0 + (a1 - a0) * u, z0 + (z1 - z0) * v), m, n, { two: 0.012 });
  // barriga e traseira pintadas; vidro só na frente, da cintura para cima
  b.use(S.paint, FAIXA);
  casco(PI + 0.42, PI * 2 - 0.42, -6.1, 2.35);
  b.use(S.paint, VIVO);
  casco(-0.42, -0.3, -6.1, 2.34, 2);
  casco(PI + 0.3, PI + 0.42, -6.1, 2.34, 2);
  b.use(S.paint, BASE);
  casco(-0.3, -0.12, -6.1, 2.33, 3);
  casco(PI + 0.12, PI + 0.3, -6.1, 2.33, 3);
  casco(-0.12, PI + 0.12, -6.1, -0.62);
  // teto entre o vidro da frente e o rotor
  b.surf((u, v) => casca(0.95 + (PI - 1.9) * u, -0.63 + 1.05 * v), n, 8, { two: 0.012 });
  // montantes
  b.use(S.paint, BASE);
  const arco = (z: number, a0: number, a1: number, r: number) => b.tube(Array.from({ length: 9 }, (_, i) => casca(a0 + ((a1 - a0) * i) / 8, z, 0.004)), r, 6, 2);
  arco(0.42, -0.12, PI + 0.12, 0.035);
  arco(-0.62, -0.12, PI + 0.12, 0.03);
  for (const a of [0.95, PI - 0.95]) b.tube([-0.62, -0.2, 0.42].map((z) => casca(a, z, 0.004)), 0.028, 6, 3);
  b.tube([0.42, 1.0, 1.6, 2.05, 2.32].map((z) => casca(PI / 2, z, 0.004)), 0.02, 6, 4);
  for (const a of [-0.12, PI + 0.12]) b.tube([-0.6, 0.4, 1.2, 1.8, 2.15, 2.34].map((z) => casca(a, z, 0.004)), 0.022, 6, 4);
  arco(1.24, -0.12, PI + 0.12, 0.014);
  // dentro: piso, bancos, painel, piloto e cinegrafista
  b.use(S.plastic, 0x2a2d30).box(1.2, 0.05, 2.0, 0, -0.55, 0.3, 0.02).box(0.9, 0.34, 0.3, 0, -0.12, 1.42, 0.06);
  for (const x of [0.36, -0.36]) b.use(S.leather, 0x3b3f44).box(0.46, 0.14, 0.5, x, -0.3, 0.35, 0.05).box(0.46, 0.7, 0.12, x, 0.06, 0.08, 0.05);
  if (!b.far) for (const x of [0.36, -0.36]) b.at(x, -1.02, 0.36, () => b.at(0, 0, 0, () => pessoa(b, { camisa: x > 0 ? 0x34424f : 0x6f6a58, calca: 0x3a3d42, pele: x > 0 ? 0x9a6a4a : 0xb98a68, chapeu: 'bone', corChapeu: 0x22262a, montado: true, maoE: [0.14, 0.98, 0.42], maoD: [-0.14, 0.98, 0.42] })));
  // carenagem do motor, escape e mastro
  b.use(S.paint, BASE).loft([-1.75, -1.35, -0.7, -0.1, 0.25].map((z, i) => Array.from({ length: 12 }, (_, k) => { const a = (k / 12) * PI * 2; const w = [0.12, 0.36, 0.42, 0.36, 0.12][i]; const h = [0.1, 0.24, 0.3, 0.26, 0.08][i]; return [Math.cos(a) * w, 0.92 - i * 0.004 + (i === 0 ? -0.22 : 0) + Math.sin(a) * h, z] as P3; })), 30);
  b.use(S.iron, 0x4a4540).tube([[0.22, 0.98, -1.2], [0.34, 1.05, -1.6], [0.4, 1.08, -1.85]], 0.07, 10, 4);
  b.use(S.rubber, 0x15171a).box(0.5, 0.14, 0.03, 0, 1.05, 0.12, 0.01, -0.5);
  b.use(S.steel, 0x7f858a).cyl(0.055, 0.7, 'y', 0, 1.4, -0.45, 14, 0.01);
  // cauda: deriva, estabilizador, guarda do rotor
  b.use(S.paint, FAIXA).plate([[-5.6, 0.55], [-6.15, 0.55], [-6.75, 1.75], [-6.4, 1.78], [-5.9, 0.9]], 0.05, 0, 0, 0, 0.012);
  b.plate([[-5.75, 0.45], [-6.15, 0.45], [-6.45, -0.25], [-6.2, -0.25]], 0.04, 0, 0, 0, 0.01);
  b.use(S.paint, VIVO).plate([[-6.28, 1.42], [-6.6, 1.42], [-6.75, 1.75], [-6.4, 1.78]], 0.056, 0, 0, 0, 0.012);
  b.use(S.paint, BASE).box(1.9, 0.035, 0.36, 0, 0.5, -4.9, 0.012);
  b.both(() => {
    b.use(S.paint, FAIXA).box(0.03, 0.42, 0.42, 0.95, 0.5, -4.92, 0.012);
    // esquis
    b.use(S.paintMatte, 0x2c3034).tube([[0.98, -1.42, 1.95], [1.0, -1.52, 1.6], [1.0, -1.54, 1.0], [1.0, -1.54, -1.5]], 0.04, 8, 5);
    for (const z of [0.95, -0.85]) b.tube([[0, -0.82, z], [0.45, -0.88, z], [0.85, -1.15, z], [1.0, -1.52, z]], 0.032, 8, 5);
    b.use(S.steel, 0x6b7075).box(0.2, 0.02, 1.4, 0.93, -1.08, 0.05, 0.006);
    // farol de pouso
    b.light(0xfff0d0, 0.8).cyl(0.07, 0.02, 'z', 0.24, -0.62, 1.72, 12, 0.004);
  });
  // câmera giroestabilizada: suporte, bola e lente
  b.use(S.iron, 0x2b2e31).cyl(0.1, 0.16, 'y', 0, -0.92, 1.25, 14, 0.01).box(0.44, 0.06, 0.12, 0, -1.0, 1.25, 0.02);
  b.both(() => b.box(0.035, 0.26, 0.1, 0.21, -1.12, 1.25, 0.012));
  b.use(S.paintMatte, 0xc9c6bc).ball(0.185, 0, -1.16, 1.25, b.lo ? 12 : 22);
  b.use(S.rubber, 0x0c0d0f).cyl(0.085, 0.06, 'z', 0, -1.17, 1.41, 18, 0.01);
  b.use([0.05, 0.4, 0, 0], 0x1d2b3a).cyl(0.068, 0.02, 'z', 0, -1.17, 1.44, 18, 0.004);
  // vidro por último
  b.glass(0x7f9aa6, 0.3);
  b.surf((u, v) => casca(-0.12 + (PI + 0.24) * u, 0.42 + 1.94 * v), n, n, { two: 0.004 });
  for (const [a0, a1] of [[-0.12, 0.95], [PI - 0.95, PI + 0.12]]) b.surf((u, v) => casca(a0 + (a1 - a0) * u, -0.62 + 1.04 * v), 10, 6, { two: 0.004 });
}
function letreiro(): THREE.Group {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 192;
  const x = c.getContext('2d')!;
  x.fillStyle = '#29445f';
  x.textBaseline = 'middle';
  x.textAlign = 'center';
  x.font = 'italic 800 116px system-ui, sans-serif';
  x.fillText('ESTRADA VIVA', 470, 78, 900);
  x.fillStyle = '#b5652c';
  x.font = '700 58px system-ui, sans-serif';
  x.fillText('NO AR', 860, 158, 220);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const s of [1, -1]) {
    const q = new THREE.PlaneGeometry(1, 1, 20, 4);
    const P = q.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const z = -1.72 - (s > 0 ? P.getX(i) : -P.getX(i)) * 2.05;
      const a = 0.24 + P.getY(i) * 0.62 * (0.8 / Math.max(0.25, Hh(z)));
      const p = casca(s > 0 ? a : PI - a, z, 0.018);
      P.setXYZ(i, p[0], p[1], p[2]);
    }
    q.computeVertexNormals();
    g.add(new THREE.Mesh(q, mat));
  }
  return g;
}
/** disco do rotor: três pás borradas pelo giro */
function disco(r: number, pas: number, k: number): THREE.Mesh {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uA: { value: 0 }, uK: { value: k } },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uA; uniform float uK; varying vec2 vP;
void main() {
  float r = length(vP) / ${r.toFixed(2)};
  if (r > 1.0 || r < 0.04) discard;
  float a = fract((atan(vP.y, vP.x) + uA) * ${(pas / (2 * PI)).toFixed(5)});
  // a pá passou agora: escuro na frente, rastro atrás
  float pa = smoothstep(0.0, 0.03, a) * exp(-a * 5.5);
  float beira = smoothstep(1.0, 0.97, r) * smoothstep(0.04, 0.12, r);
  float ponta = smoothstep(0.9, 0.93, r) * smoothstep(0.985, 0.97, r);
  gl_FragColor = vec4(mix(vec3(0.05, 0.055, 0.06), vec3(0.75, 0.6, 0.3), ponta * 0.5), (0.09 + 0.5 * pa) * beira * uK);
}`,
  });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), m);
  o.renderOrder = 5;
  return o;
}
const _p = new THREE.Vector3();
const _q = new THREE.Vector3();
const _e = new THREE.Euler();
export class Helicoptero {
  readonly root = new THREE.Group();
  private rotor: THREE.Mesh;
  private cauda: THREE.Mesh;
  private cubo: THREE.Group;
  constructor() {
    this.root.add(part(corpo, 90, 0.06), letreiro());
    this.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = true; });
    this.rotor = disco(5.1, 3, 1);
    this.rotor.rotation.x = -PI / 2;
    this.rotor.position.set(0, 1.78, -0.45);
    this.cauda = disco(0.86, 2, 1.2);
    this.cauda.rotation.y = PI / 2;
    this.cauda.position.set(0.22, 0.72, -6.2);
    this.cubo = part((b) => {
      b.use(S.iron, 0x3a3e42).cyl(0.16, 0.12, 'y', 0, 0, 0, 14, 0.02).cyl(0.07, 0.2, 'y', 0, 0.1, 0, 12, 0.02);
      for (let i = 0; i < 3; i++) b.at(0, 0, 0, () => b.box(0.12, 0.05, 1.1, 0, 0.02, 0.62, 0.012), 0, (i * PI * 2) / 3);
    }, 90);
    this.cubo.position.copy(this.rotor.position);
    this.root.add(this.rotor, this.cauda, this.cubo);
    this.root.rotation.order = 'YXZ';
  }
  /** volta larga em torno de (x, y, z); `giro` = rumo da estrada */
  voa(t: number, x: number, y: number, z: number, giro: number, fase = 0): void {
    const onde = (q: number, o: THREE.Vector3): THREE.Vector3 => {
      const a = fase + q * 0.085;
      const u = Math.cos(a) * 44;
      const w = Math.sin(a) * 31;
      const s = Math.sin(giro);
      const c = Math.cos(giro);
      return o.set(x + s * u + c * w, y + 23 + Math.sin(q * 0.21) * 2.2 + Math.sin(q * 0.9) * 0.18, z + c * u - s * w);
    };
    onde(t, this.root.position);
    onde(t + 0.6, _p).sub(this.root.position);
    const r = this.root.rotation;
    r.y = Math.atan2(_p.x, _p.z);
    r.x = 0.05 + Math.sin(t * 0.7) * 0.012;
    // inclina para dentro da curva
    _q.set(x, 0, z).sub(this.root.position);
    r.z = (_q.x * Math.cos(r.y) - _q.z * Math.sin(r.y) > 0 ? -1 : 1) * 0.13 + Math.sin(t * 1.1) * 0.01;
    (this.rotor.material as THREE.ShaderMaterial).uniforms.uA.value = (t * 21) % (PI * 2);
    (this.cauda.material as THREE.ShaderMaterial).uniforms.uA.value = (t * 34) % (PI * 2);
    this.cubo.rotation.y = (t * 21) % (PI * 2);
  }
  /** onde fica a lente e para onde ela olha: tremida leve de mão, sem enjoar */
  filma(cam: THREE.PerspectiveCamera, alvo: THREE.Vector3, t: number, yaw = 0, pitch = 0): void {
    this.root.updateMatrixWorld(true);
    cam.position.set(0, -1.5, 1.3).applyMatrix4(this.root.matrixWorld);
    const n = (a: number, b: number) => Math.sin(t * a + b) * 0.6 + Math.sin(t * a * 2.3 + b * 3) * 0.4;
    cam.lookAt(alvo);
    cam.quaternion.multiply(new THREE.Quaternion().setFromEuler(_e.set(n(1.9, 0) * 0.0034 + pitch, n(1.5, 2) * 0.0042 + yaw, n(0.8, 4) * 0.006)));
    cam.updateMatrixWorld();
  }
  luzes(l: Lamps, t: number, cam: THREE.Vector3): void {
    const o = this.root;
    const f = t % 1.1 < 0.09 || (t % 1.1 > 0.18 && t % 1.1 < 0.25);
    for (const v of [true, false]) {
      l.put(o, 0.98, 0.52, -4.9, 0.5, 0xff2a1c, 0.8, v, cam);
      l.put(o, -0.98, 0.52, -4.9, 0.5, 0x2cff6a, 0.8, v, cam);
      if (f) l.put(o, 0, -0.95, -0.6, 1.4, 0xffffff, 1, v, cam), l.put(o, 0, 1.8, -6.6, 1.1, 0xff3a2a, 1, v, cam);
    }
  }
  dispose(): void {
    this.root.removeFromParent();
    this.root.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  }
}

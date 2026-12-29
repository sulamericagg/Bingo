/* ============================================================
 *  HELICÓPTERO DO CORPO DE BOMBEIROS — visto de 60 m para lá: casco liso com vidro grande na frente, esqui, cauda e
 *  estabilizador, rotor em disco que risca, e o balde de lona pendurado num cabo que balança com a física dele.
 *  Quem manda no caminho é incendio.ts: aqui entra a posição a cada quadro e sai o corpo inclinado como voa um de verdade.
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../core/quality';
import { S, solidMat, type Surf } from '../../3d/model/mats';
import { geom, type Mb, type P3 } from '../../3d/model/mb';

/** cortes do casco: [z, meia largura, fundo, teto]; nariz em +z, esqui no zero */
const CASCO: [number, number, number, number][] = [
  [3.32, 0.02, 1.22, 1.28], [3.22, 0.24, 1.02, 1.5], [2.95, 0.5, 0.84, 1.78], [2.5, 0.72, 0.7, 2.12], [1.9, 0.86, 0.6, 2.42], [1.2, 0.93, 0.55, 2.58], [0.2, 0.95, 0.54, 2.62], [-0.8, 0.92, 0.6, 2.58], [-1.6, 0.76, 0.82, 2.46], [-2.3, 0.46, 1.2, 2.3], [-3, 0.27, 1.5, 2.16], [-4.4, 0.21, 1.66, 2.12], [-6.4, 0.14, 1.84, 2.14], [-7.1, 0.08, 1.92, 2.12],
];
/** ponto do casco: z e volta (0 = barriga, π/2 = lado +x, π = teto) */
function casco(z: number, a: number, fora = 0): P3 {
  let i = 1;
  while (i < CASCO.length - 1 && CASCO[i][0] > z) i++;
  const [z0, w0, b0, t0] = CASCO[i - 1];
  const [z1, w1, b1, t1] = CASCO[i];
  let f = Math.max(0, Math.min(1, (z0 - z) / (z0 - z1)));
  f = f * f * (3 - 2 * f) * 0.35 + f * 0.65;
  const w = w0 + (w1 - w0) * f + fora;
  const b = b0 + (b1 - b0) * f - fora;
  const t = t0 + (t1 - t0) * f + fora;
  // entre elipse e caixa de canto redondo
  const p = 0.76;
  const s = Math.sin(a);
  const c = -Math.cos(a);
  return [Math.sign(s) * Math.abs(s) ** p * w, (b + t) / 2 + (Math.sign(c) * Math.abs(c) ** p * (t - b)) / 2, z];
}
const VERMELHO: Surf = [0.3, 0, 0.04, 0.03];
const VIDRO: Surf = [0.06, 0.75, 0, 0];
const PI = Math.PI;
function corpo(b: Mb): void {
  const faixa = (z0: number, z1: number, a0: number, a1: number, fora: number, nu = 6, nv = 6) => {
    b.surf((u, v) => casco(z0 + (z1 - z0) * u, a0 + (a1 - a0) * v, fora), nu, nv, { crease: 60, flip: a1 > a0 });
  };
  // casco inteiro
  b.use(VERMELHO, 0xb3231b);
  b.surf((u, v) => casco(3.32 - u * 10.42, v * PI * 2), b.lo ? 20 : 34, b.lo ? 12 : 20, { crease: 60, flip: true });
  // barriga e faixa branca que sobe para a cauda
  b.use([0.35, 0, 0.04, 0.05], 0xe2ded4);
  for (const s of [1, -1]) {
    faixa(2.6, -2.2, s * PI * 0.27, s * PI * 0.37, 0.012, 8, 2);
    faixa(-5.2, -6.6, s * PI * 0.02, s * PI * 0.98, 0.012, 3, 6);
  }
  // para-brisa em duas folhas, bolha do piso e janelas das portas
  b.use(VIDRO, 0x1c2a32);
  for (const s of [1, -1]) {
    faixa(3.12, 1.72, s * PI * 0.985, s * PI * 0.56, 0.018, 7, 6);
    faixa(3.1, 2.62, s * PI * 0.06, s * PI * 0.32, 0.018, 3, 3);
    faixa(1.55, 0.66, s * PI * 0.8, s * PI * 0.54, 0.018, 3, 4);
    faixa(0.5, -0.62, s * PI * 0.8, s * PI * 0.54, 0.018, 3, 4);
  }
  // capota do motor, mastro, entradas de ar e escape
  b.use(VERMELHO, 0xa82119).loft([[0.95, 0.12, 2.5, 2.62], [0.7, 0.42, 2.45, 2.92], [-0.2, 0.52, 2.4, 3.06], [-1.4, 0.46, 2.3, 2.98], [-2.3, 0.26, 2.2, 2.7]].map(([z, w, y0, y1]) => Array.from({ length: 10 }, (_, i): P3 => {
    const a = (i / 10) * PI * 2;
    return [Math.sin(a) * w, (y0 + y1) / 2 - (Math.cos(a) * (y1 - y0)) / 2, z];
  }).reverse()), 60);
  b.use(S.iron, 0x26292c).both(() => b.box(0.1, 0.24, 0.5, 0.47, 2.78, 0.1, 0.03));
  b.use(S.worn, 0x6e655c).cyl(0.17, 0.9, 'z', 0, 2.78, -2.35, 10, 0.03);
  b.use(S.steel, 0x54585b).cyl(0.085, 0.62, 'y', 0, 3.3, 0, 8, 0.01).box(0.62, 0.12, 0.24, 0, 3.56, 0, 0.04).box(0.24, 0.12, 0.62, 0, 3.56, 0, 0.04);
  // cauda: estabilizador, deriva em seta e quilha
  b.use(VERMELHO, 0xb3231b).box(2.3, 0.07, 0.46, 0, 2.02, -5.05, 0.03);
  b.both(() => b.box(0.05, 0.62, 0.6, 1.15, 2.05, -5.1, 0.02, 0.18));
  const deriva = (y0: number, y1: number, z0: number, z1: number, c0: number, c1: number) => b.loft([[y0, z0, c0], [y1, z1, c1]].map(([y, z, c]): P3[] => [[0.05, y, z + c * 0.3], [0, y, z + c / 2], [-0.05, y, z + c * 0.3], [-0.015, y, z - c / 2], [0.015, y, z - c / 2]]), 40);
  b.use([0.35, 0, 0.04, 0.03], 0xd9a32a);
  deriva(2, 3.3, -6.85, -7.55, 0.95, 0.5);
  b.use(VERMELHO, 0xb3231b);
  deriva(2, 1.05, -6.75, -7.2, 0.7, 0.34);
  // esquis
  b.use(S.iron, 0x3a3d40);
  b.both(() => {
    b.tube([[0.98, 0.34, 2.75], [1.02, 0.09, 2.3], [1.03, 0.05, 1.8], [1.03, 0.05, -1.7]], 0.05, 6, 3);
    for (const z of [1.35, -0.95]) b.tube([[0.42, 0.62, z], [0.82, 0.42, z], [1.03, 0.07, z]], 0.045, 6, 3);
  });
  // gancho, farol e antena
  b.box(0.16, 0.2, 0.16, 0, 0.46, 0.05, 0.03).use(S.chrome, 0xc8cdd0).ball(0.13, 0.28, 0.66, 2.5, 8);
  b.use(S.iron, 0x33373a).bar([0, 0.6, -0.9], [0, 0.3, -1.3], 0.012, 4);
}
/** lona dobrada em gomos, com cinta e correntes até o cabo; a boca fica em y 0 */
function balde(b: Mb): void {
  const n = b.lo ? 10 : 16;
  const anel = (y: number, r: number): P3[] => Array.from({ length: n }, (_, i) => {
    const a = -(i / n) * PI * 2;
    const q = r * (1 + (i % 2 ? -0.045 : 0.03));
    return [Math.cos(a) * q, y, Math.sin(a) * q];
  });
  b.use([0.62, 0, 0.12, 0.1], 0xe0601c).loft([anel(-1.75, 0.42), anel(-1.6, 0.68), anel(-1, 0.88), anel(-0.4, 0.93), anel(0, 0.84)], 70, true);
  b.use([0.6, 0, 0.1, 0.1], 0x2b2f33).loft([anel(-0.98, 0.9), anel(-0.86, 0.92)], 70, false);
  b.use(S.iron, 0x3f4447).lathe([[0.87, -0.05], [0.9, 0.04], [0.8, 0.05]], 'y', 0, 0, 0, n);
  for (let i = 0; i < 6; i++) b.use(S.iron, 0x4b4f52).bar([Math.cos(i * 1.047) * 0.86, 0, Math.sin(i * 1.047) * 0.86], [0, 1.7, 0], 0.018, 3);
}
const ROTOR = { r: 5.35, y: 3.6, cr: 0.95, cy: 2.35, cz: -7.15 };
export const CABO = 11;
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const CIMA = new THREE.Vector3(0, 1, 0);
const NOS = 9;
export class Helicoptero {
  readonly grp = new THREE.Group();
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  /** boca do balde */
  readonly balde = new THREE.Vector3();
  /** 0 vazio … 1 cheio */
  cheio = 0;
  /** soltando a água */
  abre = false;
  yaw = 0;
  private vb = new THREE.Vector3();
  private va = new THREE.Vector3();
  private arf = 0;
  private rol = 0;
  private corpo: THREE.Mesh;
  private lona: THREE.Mesh;
  private rotor: THREE.Mesh;
  private cabo: THREE.Mesh;
  private uR = { value: 0 };
  private uSol = { value: new THREE.Color(1, 1, 1) };
  private novo = true;
  constructor(pai: THREE.Object3D, tier: Tier) {
    const l = tier >= 1 ? 0 : 1;
    this.corpo = new THREE.Mesh(geom(corpo, l), solidMat());
    this.lona = new THREE.Mesh(geom(balde, 1), solidMat());
    this.corpo.castShadow = this.lona.castShadow = tier >= 2;
    // rotor principal deitado e o da cauda em pé, no mesmo desenho
    const g = new THREE.BufferGeometry();
    const { r, y, cr, cy, cz } = ROTOR;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-r, y, -r, r, y, -r, r, y, r, -r, y, r, 0.2, cy - cr, cz - cr, 0.2, cy - cr, cz + cr, 0.2, cy + cr, cz + cr, 0.2, cy + cr, cz - cr], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([-1, -1, 1, -1, 1, 1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1], 2));
    g.setAttribute('aT', new THREE.Float32BufferAttribute([3, 3, 3, 3, 2, 2, 2, 2], 1));
    g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    this.rotor = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uR: this.uR, uSol: this.uSol }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'attribute float aT; varying vec2 vU; varying float vT; void main(){ vU = uv; vT = aT; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uR; uniform vec3 uSol; varying vec2 vU; varying float vT;
void main(){
  float r = length(vU); if (r > 1.0) discard;
  float a = atan(vU.y, vU.x) / 6.28318 + uR * (vT > 2.5 ? 1.0 : 2.3);
  // pá borrada pelo giro: miolo escuro e um rastro que se apaga
  float f = fract(a * vT); float pa = smoothstep(0.0, 0.03, f) * (1.0 - smoothstep(0.03, 0.34, f));
  float ponta = smoothstep(0.9, 0.93, r) * (1.0 - smoothstep(0.97, 1.0, r));
  float al = (0.1 + 0.62 * pa) * smoothstep(1.0, 0.985, r) * smoothstep(0.03, 0.1, r);
  gl_FragColor = vec4(mix(vec3(0.05, 0.055, 0.06), vec3(0.75, 0.6, 0.2), ponta * pa) * uSol, al);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    }));
    this.rotor.renderOrder = 7;
    // cabo: três lados, NOS nós, reescrito a cada quadro
    const c = new THREE.BufferGeometry();
    c.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NOS * 9), 3));
    const idx: number[] = [];
    for (let i = 0; i < NOS - 1; i++) for (let k = 0; k < 3; k++) idx.push(i * 3 + k, i * 3 + ((k + 1) % 3), i * 3 + 3 + k, i * 3 + ((k + 1) % 3), i * 3 + 3 + ((k + 1) % 3), i * 3 + 3 + k);
    c.setIndex(idx);
    this.cabo = new THREE.Mesh(c, new THREE.MeshBasicMaterial({ color: 0x15181a, side: THREE.DoubleSide }));
    this.cabo.frustumCulled = false;
    this.corpo.add(this.rotor);
    this.grp.add(this.corpo, this.lona, this.cabo);
    pai.add(this.grp);
  }
  set visivel(v: boolean) {
    this.grp.visible = v;
  }
  /** vai para `p`; `agua` = altura do rio ali (null: longe do rio); `rumo` = para onde olhar parado */
  passo(dt: number, p: THREE.Vector3, agua: number | null, rumo: number, luz: THREE.Color, nitido: number): void {
    if (dt <= 0) return;
    if (this.novo) {
      this.pos.copy(p);
      this.vel.set(0, 0, 0);
      this.balde.copy(p).y -= CABO + 1.2;
    }
    _a.copy(p).sub(this.pos).divideScalar(dt);
    if (_a.length() > 120) _a.setLength(1);
    const k = 1 - Math.exp(-dt * 3.2);
    _b.copy(_a).sub(this.vel).divideScalar(dt).clampLength(0, 9);
    this.va.lerp(_b, 1 - Math.exp(-dt * 1.8));
    this.vel.copy(_a);
    this.pos.copy(p);
    // rumo: segue a velocidade quando anda, fica de lado para a ponte quando paira
    const v = Math.hypot(this.vel.x, this.vel.z);
    const quer = v > 5 ? Math.atan2(this.vel.x, this.vel.z) : rumo;
    const dif = Math.atan2(Math.sin(quer - this.yaw), Math.cos(quer - this.yaw));
    const giro = this.novo ? dif / dt : Math.max(-0.95, Math.min(0.95, dif * 1.5));
    this.yaw += giro * dt;
    // abaixa o nariz para acelerar, levanta para frear, deita na curva
    const s = Math.sin(this.yaw);
    const c = Math.cos(this.yaw);
    const reto = this.va.x * s + this.va.z * c;
    const arf = Math.max(-0.3, Math.min(0.32, reto * 0.075 + v * 0.0035));
    const rol = Math.max(-0.5, Math.min(0.5, -giro * Math.min(v, 26) * 0.045));
    this.arf += ((this.novo ? 0 : arf) - this.arf) * k * 0.6;
    this.rol += (rol - this.rol) * k * 0.6;
    this.corpo.position.copy(this.pos);
    this.corpo.quaternion.setFromEuler(_e.set(this.arf, this.yaw, this.rol, 'YXZ'));
    this.uR.value = (this.uR.value + dt * 1.37) % 100;
    this.uSol.value.copy(luz);
    this.pendulo(dt, agua);
    this.novo = false;
    this.rotor.visible = nitido > 0;
  }
  private pendulo(dt: number, agua: number | null): void {
    // gancho debaixo da barriga
    const g = _b.set(0, 0.36, 0.05).applyQuaternion(this.corpo.quaternion).add(this.pos);
    const n = Math.max(1, Math.ceil(dt / 0.012));
    const h = dt / n;
    const b = this.balde;
    const vb = this.vb;
    const L = CABO + 1.7;
    for (let i = 0; i < n; i++) {
      const dentro = agua === null ? 0 : Math.max(0, Math.min(1.75, agua - (b.y - 1.75)));
      vb.y -= 9.8 * h;
      // lona vazia boia deitada; cheia afunda até a boca
      if (dentro > 0) {
        vb.y += dentro * (13 - this.cheio * 6.4) * h;
        vb.multiplyScalar(Math.exp(-h * 2.6));
        this.cheio = Math.min(1, this.cheio + (dentro > 0.8 ? 0.34 : 0.06) * h);
      }
      const ar = Math.exp(-h * (0.32 - 0.2 * this.cheio));
      vb.x *= ar;
      vb.z *= ar;
      b.addScaledVector(vb, h);
      // cabo não estica
      _a.copy(b).sub(g);
      const d = _a.length();
      if (d > L) {
        _a.divideScalar(d);
        b.copy(g).addScaledVector(_a, L);
        const fora = vb.x * _a.x + vb.y * _a.y + vb.z * _a.z - (this.vel.x * _a.x + this.vel.y * _a.y + this.vel.z * _a.z);
        if (fora > 0) vb.addScaledVector(_a, -fora);
      }
    }
    if (this.abre) this.cheio = Math.max(0, this.cheio - dt * 0.24);
    _a.copy(g).sub(b).normalize();
    this.lona.position.copy(b);
    this.lona.quaternion.copy(_q.setFromUnitVectors(CIMA, _a));
    // cabo: reto quando puxa, com barriga quando sobra
    const p = (this.cabo.geometry.attributes.position as THREE.BufferAttribute).array as Float32Array;
    const topo = _a.multiplyScalar(1.7).add(b);
    const folga = Math.max(0, CABO - topo.distanceTo(g));
    const w = Math.sqrt(folga * CABO * 0.4);
    for (let i = 0; i < NOS; i++) {
      const t = i / (NOS - 1);
      const s = Math.sin(t * PI) * w;
      const x = g.x + (topo.x - g.x) * t + s * 0.7;
      const y = g.y + (topo.y - g.y) * t - s * 0.25;
      const z = g.z + (topo.z - g.z) * t + s * 0.4;
      for (let k = 0; k < 3; k++) p.set([x + Math.cos(k * 2.094) * 0.045, y, z + Math.sin(k * 2.094) * 0.045], (i * 3 + k) * 3);
    }
    this.cabo.geometry.attributes.position.needsUpdate = true;
  }
  dispose(): void {
    this.grp.removeFromParent();
    this.grp.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    (this.rotor.material as THREE.Material).dispose();
    (this.cabo.material as THREE.Material).dispose();
  }
}

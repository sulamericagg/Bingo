/* ============================================================
 *  OURO TRUCK — COMER, sentado à mesa da lanchonete, em primeira pessoa. O dedo leva o garfo: encostou na comida, pegou;
 *  desceu para a boca, segura para soprar e solta para morder. Tocar no copo bebe enquanto segura. Correr com o garfo cheio
 *  derruba grão, o ovo escorrega na primeira, comida quente sem soprar arde: nada castiga, só vale menos capricho.
 *    const c = await Comer.abre({...});  c.quadro(dt, W, H);  c.fecha();
 *  Som: só nomes de evento em `som` (mordida, mastiga, gole, talher, chiado, sopro); quem toca é src/games/ouro/som.
 * ============================================================ */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Tier } from '../../../core/quality';
import { caixa, presa, type Sdf } from '../../../3d/people/dedos';
import type { Look } from '../../../3d/people/look';
import type { HandP, V3 } from '../../../3d/people/pose';
import { t } from '../../../i18n';
import { acoInox, caboY, COPO, Copo, curva, garfo, louca, massa, Prato, sorte, Vapor, type Tipo } from './comida';
import { IC } from './icones';
import { Lateral, RECUO, type Ceu, type LadoO } from './lateral';
import { Maos } from './maos';
import { Salao } from './salao';

export type SomComida = 'mordida' | 'mastiga' | 'gole' | 'talher' | 'chiado' | 'sopro';
export interface ComerO {
  renderer: THREE.WebGLRenderer;
  tier: Tier;
  look: Look;
  wrap: HTMLElement;
  /** na caixa-cozinha da carreta; sem isto, na lanchonete */
  lado?: LadoO;
  som?(nome: SomComida, forca: number): void;
  /** comeu: quanto do prato (0..1), capricho (0..1) e quanto bebeu (0..1) */
  fim(comeu: number, capricho: number, bebeu: number): void;
}
/** olho de quem está sentado e o caminho da câmera */
const OLHO = new THREE.Vector3(0.0, 0.425, 0.5);
/** onde o garfo para na frente da boca, medido a partir do olho */
const BOCA = new THREE.Vector3(0.012, -0.088, -0.2);
const COPO_EM = new THREE.Vector3(-0.205, 0, -0.075);
/** ponto do cabo em que a mão fecha */
const PEGA = -0.122;
/** prato: casca fina com o perfil da louça, para o dedão pousar na borda */
export const formaPrato: Sdf = (x, y, z) => {
  const r = Math.hypot(x, z);
  return Math.max(Math.abs(y - louca(Math.min(r, 0.137)) + 0.0014) - 0.002, r - 0.1375);
};
/** cabo do garfo, para os dedos pararem na superfície */
export const formaGarfo: Sdf = (x, y, z) => {
  const c = Math.max(-0.196, Math.min(-0.062, z)), k = -c;
  return caixa(x, y - caboY(c), z - c, 0.0036 + 0.0052 * Math.max(0, Math.min(1, (k - 0.1) / 0.08)), 0.0019, 0.0001, 0.0018);
};
const MADEIRA = /* glsl */ `uniform vec4 uAo[4];
void massa(vec3 p, vec2 q, inout vec3 c, inout float r, inout float h, inout float a){
  float ta = floor(p.z / 11.5 + 100.0); float fz = fract(p.z / 11.5 + 100.0); vec3 w = vec3(p.x * 0.045 + ta * 7.3, ta * 3.1, p.z * 0.62);
  float ond = fb(w * 1.6) * 5.5 + p.z * 0.24; float an = abs(fract(ond) - 0.5) * 2.0; float po = n3(vec3(p.x * 0.7, ta, p.z * 21.0)); float fi = fb(vec3(p.x * 0.22, 1.0 + ta, p.z * 7.0));
  c = mix(vec3(0.2, 0.082, 0.03), vec3(0.46, 0.225, 0.092), smoothstep(0.05, 0.95, an * 0.5 + fi * 0.62)); c *= 0.82 + 0.36 * hh(vec3(ta, 2.0, 5.0)); c = mix(c, vec3(0.1, 0.038, 0.014), smoothstep(0.66, 0.92, po) * 0.55);
  float ju = smoothstep(0.012, 0.004, min(fz, 1.0 - fz)); c *= 1.0 - 0.8 * ju;
  // verniz gasto: marca de copo, risco e brilho desigual
  float ge = fb(p * 0.16 + 4.0); r = 0.2 + 0.22 * ge + 0.12 * po; float an2 = abs(length(p.xz - vec2(24.0, -21.0)) - 3.1); r += 0.22 * smoothstep(0.16, 0.05, an2);
  h = -ju * 0.09 - smoothstep(0.7, 0.95, po) * 0.006 + fi * 0.006;
  if (p.y > -0.1) for (int i = 0; i < 4; i++) { float d = length(p.xz * 0.01 - uAo[i].xy) - uAo[i].z; c *= 1.0 - uAo[i].w * exp(-max(d, 0.0) * 62.0) * step(-0.001, uAo[i].z); }
}`;
const suave = (k: number): number => k * k * (3 - 2 * k);
const f01 = (x: number): number => Math.max(0, Math.min(1, x));
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
interface Carga {
  tipo: Tipo;
  o: THREE.Object3D;
  calor: number;
  cheio: number;
}
interface Grao {
  p: THREE.Vector3;
  v: THREE.Vector3;
  t: number;
  q: THREE.Quaternion;
}

/** luz da mesa: sol da tarde na lanchonete; na carreta, o sol da hora do jogo e a luzinha da caixa */
export function luzMesa(S: THREE.Scene, tier: Tier, c: Ceu | undefined, recuo: THREE.Vector3): void {
  S.add(new THREE.HemisphereLight(0xffe6c4, 0x6b3d20, 0.35));
  // sol da tarde pela janela, de frente e da esquerda: a gordura acende contra a luz
  const sol = new THREE.DirectionalLight(0xffd3a0, 3.3);
  sol.position.set(-0.75, 0.95, -0.6);
  if (c) {
    sol.color.copy(c.sol);
    sol.intensity = c.forca * 0.74;
    sol.position.copy(c.dir).multiplyScalar(1.6);
    // luzinha de dentro da caixa: de dia quase não aparece, de noite é ela que clareia a mesa
    const l = new THREE.PointLight(0xffd9a0, 0.12 + 1.7 * c.noite, 3, 1.6);
    l.position.set(-0.1, 0.52, -0.46).add(recuo);
    S.add(l);
  }
  sol.castShadow = true;
  sol.shadow.mapSize.setScalar(tier >= 2 ? 2048 : 1024);
  const q = c ? 0.85 : 0.42;
  Object.assign(sol.shadow.camera, { left: -q, right: q, top: q, bottom: -q, near: 0.2, far: 3.4 });
  sol.shadow.bias = -0.0004;
  sol.shadow.normalBias = 0.0011;
  sol.shadow.radius = 3.2;
  const cheia = new THREE.DirectionalLight(0xffd0a0, c ? 0.3 + 0.25 * (1 - c.noite) : 1.25);
  cheia.position.set(0.7, 1.2, 0.8);
  S.add(sol, sol.target, cheia);
}
/** fundo desfocado primeiro, a mesa nítida por cima */
export function pintaMesa(r: THREE.WebGLRenderer, fundo: Salao, scene: THREE.Scene, cam: THREE.PerspectiveCamera, foco: number): void {
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 0.95;
  const sm = r.shadowMap.autoUpdate, ac = r.autoClear;
  r.shadowMap.autoUpdate = false;
  fundo.pinta(r, cam, foco);
  r.shadowMap.needsUpdate = true;
  r.autoClear = false;
  r.render(scene, cam);
  r.autoClear = ac;
  r.shadowMap.autoUpdate = sm;
}

export class Comer {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(54, 2, 0.02, 90);
  readonly el = document.createElement('div');
  readonly prato: Prato;
  readonly copo: Copo;
  private copoEm = COPO_EM.clone();
  /** mão do prato: punho, para onde os dedos apontam e o dedão pousado na borda */
  punho: { at: V3; dir: V3; dedao?: HandP['dedao'] } = { at: [-0.145, -0.03, 0.12], dir: [0.65, -0.12, -0.75], dedao: [1.037, 0.324, 0.529, 0.996] };
  readonly salao: Salao;
  maos!: Maos;
  private garfo = new THREE.Group();
  private vapor = [new Vapor(0.15, 0.2), new Vapor(0.12, 0.17), new Vapor(0.05, 0.085)];
  private aco = acoInox();
  private corpo = new THREE.PerspectiveCamera();
  /** ponta do garfo e para onde ela aponta */
  readonly ponta = new THREE.Vector3(0.12, 0.075, 0.06);
  private vel = new THREE.Vector3();
  private rumo = new THREE.Quaternion();
  private carga: Carga | null = null;
  private dedo: { x: number; y: number } | null = null;
  /** câmera parada olhando o prato: o dedo mede por ela, então a cabeça mexer não tira o garfo do lugar */
  private fixa = new THREE.PerspectiveCamera();
  private desvio = new THREE.Vector3();
  private baixa = 0;
  private naBoca = 0;
  private morde = 0;
  private mastiga = 0;
  private batida = 0;
  private bebe = 0;
  private bebendo = false;
  private segura = 0;
  private espera = 0;
  private olha = new THREE.Vector2(0, -0.42);
  private tremor = 0;
  private tempo = 0;
  private calor = 1;
  private foiOvo = false;
  private solto: Grao[] = [];
  private chao: THREE.InstancedMesh;
  private nGrao = 0;
  private garfadas = 0;
  private boas = 0;
  private bebeu = 0;
  private auto = 0;
  private visto = -1;
  private morto = false;
  private acabou = 0;
  private anel = document.createElement('i');
  private guia = document.createElement('div');
  private constructor(private o: ComerO) {
    const { tier } = o;
    this.prato = new Prato(tier);
    this.copo = new Copo(tier);
    this.lat = o.lado ? Lateral.novo(tier, o.lado) : null;
    this.salao = this.lat ?? new Salao(tier);
    if (this.lat && !o.lado?.sentado) this.chega = 1e-3;
    if (this.lat) this.copoEm.set(-0.22, 0.0, -0.02).add(RECUO);
    this.copo.root.position.copy(this.copoEm);
    this.garfo.add(garfo(this.aco));
    this.scene.add(this.prato.root, this.copo.root, this.garfo, ...this.vapor.map((v) => v.mesh));
    this.vapor[0].mesh.position.set(-0.035, 0.03, -0.01);
    this.vapor[1].mesh.position.set(0.05, 0.025, 0.03);
    this.chao = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0032, 7, 6).scale(1, 0.42, 0.45), new THREE.MeshStandardMaterial({ color: 0xe9ddc2, roughness: 0.5 }), 90);
    this.chao.castShadow = true;
    this.chao.frustumCulled = false;
    this.chao.count = 0;
    this.scene.add(this.chao);
    if (this.lat) {
      const g = new THREE.Group();
      this.lat.mesa(g);
      g.position.copy(RECUO);
      this.lat.fora.position.copy(RECUO);
      this.scene.add(g);
    }
    else this.mesa();
    luzMesa(this.scene, tier, this.lat?.c, RECUO);
    this.tela();
  }
  static async abre(o: ComerO): Promise<Comer> {
    const c = new Comer(o);
    c.scene.environment = c.salao.reflexo(o.renderer);
    c.scene.environmentIntensity = o.lado ? 0.42 : 0.85;
    c.maos = await Maos.make(o.look, o.tier >= 2 ? 1024 : 512, true);
    if (c.morto) return c.maos.dispose(), c;
    c.scene.add(c.maos.root);
    c.maos.root.traverse((q) => {
      const m = q as THREE.Mesh;
      if (m.isMesh) m.castShadow = m.receiveShadow = true;
    });
    void c.salao.gente();
    return c;
  }
  /* ---------------- mesa ---------------- */
  private mesa(): void {
    const ao = [new THREE.Vector4(0, 0, 0.083, 0.8), new THREE.Vector4(COPO_EM.x, COPO_EM.z, 0.026, 0.75), new THREE.Vector4(0.17, -0.36, 0.05, 0.6), new THREE.Vector4(-0.29, -0.3, 0.031, 0.7)];
    const tampo = new THREE.Mesh(new RoundedBoxGeometry(1.24, 0.034, 0.86, 4, 0.012).translate(0, -0.017, 0), massa({ key: 'madeira', glsl: MADEIRA, uni: { uAo: { value: ao } }, mat: { clearcoat: 0.35, clearcoatRoughness: 0.22 } }));
    tampo.position.set(0, 0, -0.1);
    ao.forEach((v) => (v.y += 0.1));
    tampo.receiveShadow = true;
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, ry = 0): THREE.Mesh => {
      const k = new THREE.Mesh(g, m);
      k.position.set(x, y, z);
      k.rotation.y = ry;
      k.castShadow = k.receiveShadow = true;
      this.scene.add(k);
      return k;
    };
    this.scene.add(tampo);
    const torno = (p: [number, number][], n = 48): THREE.BufferGeometry => new THREE.LatheGeometry(curva(p, 60).map(([x, y]) => new THREE.Vector2(x, y)), n);
    // guardanapeira de aço com papel
    add(new RoundedBoxGeometry(0.115, 0.088, 0.062, 4, 0.008), this.aco, 0.17, 0.046, -0.36, 0.3);
    const papel = new THREE.MeshStandardMaterial({ color: 0xf6f1e6, roughness: 0.9, side: THREE.DoubleSide });
    const pg = new THREE.PlaneGeometry(0.085, 0.05, 16, 8), pp = pg.attributes.position;
    for (let i = 0; i < pp.count; i++) pp.setZ(i, 0.012 * Math.sin((pp.getY(i) + 0.025) * 40) + 0.003 * Math.sin(pp.getX(i) * 70));
    pg.computeVertexNormals();
    add(pg, papel, 0.17, 0.105, -0.36, 0.3);
    // bisnagas sem marca
    const bis = torno([[0, 0], [0.024, 0], [0.0265, 0.004], [0.0265, 0.05], [0.0262, 0.1], [0.023, 0.114], [0.016, 0.12], [0.0155, 0.126], [0.0085, 0.13], [0.0032, 0.165], [0.0018, 0.167], [0, 0.167]]);
    add(bis, new THREE.MeshPhysicalMaterial({ color: 0xa3150c, roughness: 0.3, sheen: 0.2, clearcoat: 0.4 }), 0.305, 0, -0.33);
    add(bis, new THREE.MeshPhysicalMaterial({ color: 0xdf9a10, roughness: 0.3, sheen: 0.2, clearcoat: 0.4 }), 0.36, 0, -0.385);
    // garrafa de vidro do refrigerante, sem marca, tampa tirada
    const gar = torno([[0, 0.003], [0.026, 0], [0.0305, 0.006], [0.0305, 0.06], [0.0285, 0.085], [0.0305, 0.11], [0.029, 0.135], [0.018, 0.175], [0.0128, 0.2], [0.0125, 0.228], [0.0142, 0.231], [0.0142, 0.238], [0.0118, 0.24]]);
    add(gar, massa({ key: 'garrafa', mat: { transparent: true, opacity: 0.9, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.5 },
      glsl: 'void massa(vec3 p, vec2 q, inout vec3 c, inout float r, inout float h, inout float a){ float f = abs(dot(normalize(vViewPosition), normalize(vNormal))); float l = smoothstep(9.0, 8.8, p.y); c = mix(vec3(0.035, 0.07, 0.02), mix(vec3(0.2, 0.32, 0.11), vec3(0.5, 0.2, 0.02), l), f); r = 0.06; float g = smoothstep(0.7, 0.82, n3(p * 5.0)); h = g * 0.07; }' }), -0.29, 0, -0.3);
    // paliteiro e sal
    const lou = new THREE.MeshPhysicalMaterial({ color: 0xece5d6, roughness: 0.2, clearcoat: 0.6 });
    add(torno([[0, 0], [0.017, 0], [0.0195, 0.004], [0.018, 0.03], [0.014, 0.047], [0.015, 0.05], [0.0125, 0.05], [0.012, 0.03], [0, 0.028]]), lou, 0.075, 0, -0.35);
    const R = sorte(5), pal = new THREE.MeshStandardMaterial({ color: 0xd9b277, roughness: 0.7 });
    for (let i = 0; i < 14; i++) {
      const m = add(new THREE.CylinderGeometry(0.0006, 0.0009, 0.05, 6), pal, 0.075 + (R() - 0.5) * 0.014, 0.05, -0.35 + (R() - 0.5) * 0.014);
      m.rotation.set((R() - 0.5) * 0.4, 0, (R() - 0.5) * 0.4);
    }
    // guardanapo dobrado com a faca
    const gu = new RoundedBoxGeometry(0.075, 0.003, 0.13, 3, 0.0012);
    add(gu, papel, -0.215, 0.0018, 0.09, 0.1);
  }
  private tela(): void {
    const { el, o } = this;
    el.className = 'op-tela op-comer';
    el.innerHTML = `<div class="op-barra">${IC.raio}<i><u></u></i></div><button class="op-b op-sai" aria-label="${t('ouro.p.voltar', 'Voltar')}">${IC.voltar}</button><button class="op-tudo">${t('ouro.c.rapido', 'Comer rápido')}</button>`;
    this.anel.className = 'op-calor';
    this.guia.className = 'op-guia';
    this.guia.innerHTML = '<i></i>';
    el.append(this.anel, this.guia);
    for (const b of el.querySelectorAll('button')) b.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.querySelector('.op-sai')!.addEventListener('click', () => this.fecha());
    el.querySelector('.op-tudo')!.addEventListener('click', () => this.rapido());
    const xy = (e: PointerEvent): { x: number; y: number } => {
      const r = el.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: 1 - ((e.clientY - r.top) / r.height) * 2 };
    };
    el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      el.setPointerCapture(e.pointerId);
      const p = xy(e);
      this.toca(p.x, p.y);
    });
    el.addEventListener('pointermove', (e) => {
      if (!this.dedo && !this.bebendo) return;
      const p = xy(e);
      this.arrasta(p.x, p.y);
    });
    for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, () => this.larga());
    o.wrap.append(el);
  }
  private som(n: SomComida, f = 1): void {
    this.o.som?.(n, f);
  }
  /* ---------------- dedo (−1..1; também serve para o teste) ---------------- */
  toca(x: number, y: number): void {
    if (this.auto || this.acabou || this.chega) return;
    const c = _a.copy(this.copoEm).add(_b.set(0, COPO.h * 0.5, 0)).project(this.camera), a = this.camera.aspect;
    if (!this.carga && this.copo.nivel > 0.04 && Math.hypot((x - c.x) * a, y - c.y) < 0.34) {
      this.bebendo = true;
      this.segura = 0;
      this.som('talher', 0.3);
      return;
    }
    this.dedo = { x, y };
    this.desvio.copy(this.mundo(this.camera, x, y)).sub(this.mundo(this.fixa, x, y));
  }
  arrasta(x: number, y: number): void {
    if (this.dedo) this.dedo = { x, y };
  }
  larga(): void {
    this.bebendo = false;
    this.dedo = null;
    if (this.carga && !this.morde) this.morde = 1e-3;
  }
  rapido(): void {
    if (this.auto || this.acabou) return;
    this.larga();
    if (this.chega) this.chega = Math.max(this.chega, 1.75);
    this.auto = 1e-3;
    this.el.querySelector<HTMLElement>('.op-tudo')!.style.display = 'none';
  }
  /** ponto do prato embaixo do dedo */
  private noPrato(): THREE.Vector3 {
    const d = this.dedo!;
    const p = this.mundo(this.fixa, d.x, d.y).add(this.desvio);
    const r = Math.hypot(p.x, p.z), m = 0.125;
    if (r > m) (p.x *= m / r), (p.z *= m / r);
    if (this.carga || this.prato.perto(p.x, p.z)) return p;
    // dedo gordo: vale a comida mais perto
    for (const q of [0.008, 0.016, 0.026]) for (let i = 0; i < 10; i++) {
      const x = p.x + Math.cos(i * 0.628) * q, z = p.z + Math.sin(i * 0.628) * q;
      if (this.prato.perto(x, z)) return p.set(x, p.y, z);
    }
    return p;
  }
  private mundo(cam: THREE.PerspectiveCamera, x: number, y: number): THREE.Vector3 {
    // a ponta do garfo fica um pouco acima do dedo, à vista
    const v = new THREE.Vector3(x, Math.min(0.98, y + 0.13), 0.5).unproject(cam).sub(cam.position).normalize();
    return v.multiplyScalar((0.018 - cam.position.y) / Math.min(-0.05, v.y)).add(cam.position);
  }
  private pega(): void {
    const p = this.ponta;
    const q = this.prato.perto(p.x, p.z);
    if (!q) return;
    if (q.tipo === 'ovo' && !this.foiOvo) {
      // escorrega para longe do garfo
      this.foiOvo = true;
      this.fuga.set(0.013, 0, -0.012);
      this.som('talher', 0.6);
      this.espera = 0.5;
      return;
    }
    const g = this.prato.tira(p.x, p.z);
    if (!g) return;
    this.som('talher', 0.8);
    this.garfo.add(g.o);
    this.carga = { tipo: g.tipo, o: g.o, calor: g.quente ? this.calor : 0, cheio: 1 };
    this.baixa = 0;
  }
  private fuga = new THREE.Vector3();
  private derruba(n: number): void {
    for (let i = 0; i < n; i++) {
      const k = this.nGrao++ % 90;
      this.solto[k] = { p: this.ponta.clone().add(_c.set((Math.random() - 0.5) * 0.016, 0.006, (Math.random() - 0.5) * 0.016)), v: this.vel.clone().multiplyScalar(0.35), t: 0, q: new THREE.Quaternion().random() };
    }
    this.chao.count = Math.min(90, this.nGrao);
  }
  private engole(): void {
    const c = this.carga!;
    c.o.removeFromParent();
    const arde = c.calor > 0.42, inteira = c.cheio > 0.7;
    this.garfadas++;
    if (!arde && inteira) this.boas++;
    if (arde && !this.auto) this.tremor = 1;
    this.carga = null;
    this.mastiga = this.auto ? 0.5 : 1.5;
    this.batida = 0;
    this.som('mordida', 1);
  }
  /* ---------------- quadro ---------------- */
  quadro(dt: number, W: number, H: number): void {
    if (this.morto || !this.maos) return;
    dt = Math.min(dt, 0.05);
    this.tempo += dt;
    this.calor = Math.max(0.25, this.calor - dt / 70);
    const x = this.fixa;
    x.aspect = this.camera.aspect = W / H;
    x.fov = this.camera.fov = W > H ? 58 : 80;
    x.position.copy(OLHO);
    x.rotation.set(-0.42, 0, 0);
    x.updateProjectionMatrix();
    x.updateMatrixWorld(true);
    if (this.lat) {
      if (this.chega && (this.chega += dt) > 2.4) this.chega = 0;
      this.entrou = this.lat.abre(this.chega || 9);
      const e = this.entrou, colo = suave(f01(this.bebe * 2));
      // sai da tampa para a mão; na hora de beber, descansa no colo
      this.prato.root.position.set(0, RECUO.y * (1 - e) - 0.13 * colo, (RECUO.z - 0.42) * (1 - e) - 0.04 * colo);
      this.prato.root.visible = this.copo.root.visible = this.entrou > 0;
      this.garfo.visible = !this.chega || this.chega > 1.9;
      this.maos.root.visible = this.garfo.visible;
      this.lat.olho(dt, this.camera);
    }
    if (this.auto && !this.chega) this.piloto(dt);
    this.anda(dt * (this.auto ? 3 : 1));
    this.cabeca(dt);
    this.mostraMaos(dt);
    this.graos(dt);
    const e = this.prato.ovo.root;
    e.position.addScaledVector(this.fuga, Math.min(1, dt * 9));
    e.position.y += this.fuga.y;
    this.fuga.multiplyScalar(1 - Math.min(1, dt * 9));
    this.copo.passo(dt);
    // vapor
    const q = this.calor * Math.min(1, this.prato.resto * 1.6) * (this.entrou >= 1 ? 1 : 0);
    this.vapor[0].passo(dt, this.camera, q);
    this.vapor[1].passo(dt, this.camera, q * 0.75);
    const g = this.vapor[2];
    g.mesh.position.copy(this.ponta).add(_a.set(0, 0.012, 0).addScaledVector(_b.set(0, 0, -0.015).applyQuaternion(this.rumo), 1));
    g.passo(dt, this.camera, this.carga && this.morde < 0.5 ? this.carga.calor * 1.3 : 0, this.soprando ? 1 : 0);
    this.barra(W, H);
    this.salao.passo(dt);
    this.desenha();
    if (!this.acabou && this.prato.resto < 0.16 && !this.carga && !this.morde) this.acabou = 1e-3;
    if (this.acabou && (this.acabou += dt) > 1.6) this.fecha();
  }
  private soprando = false;
  private lat: Lateral | null = null;
  /** segundos desde que a tampa começou a abrir (0 = já está sentado) */
  private chega = 0;
  private entrou = 1;
  private anda(dt: number): void {
    const { ponta: p, carga } = this;
    const alvo = _b, d = this.dedo;
    let boca = 0;
    this.espera = Math.max(0, this.espera - dt);
    this.soprando = false;
    const bp = _c.copy(BOCA).applyQuaternion(this.camera.quaternion).add(this.camera.position).clone();
    if (this.morde) {
      // vai para a boca e volta vazio
      this.morde += dt / 0.62;
      boca = 1;
      const k = suave(f01((this.morde - 0.25) / 0.45));
      alvo.copy(bp).addScaledVector(_a.set(0, -0.022, 0.15).applyQuaternion(this.camera.quaternion), k);
      if (this.morde > 0.85 && carga) this.engole();
      if (this.morde > 1.25) this.morde = 0;
    } else if (d) {
      const q = this.noPrato();
      boca = carga ? suave(f01((-0.3 - d.y) / 0.42)) : 0;
      const s = this.prato.perto(q.x, q.z);
      const chao = louca(Math.hypot(q.x, q.z)) + (s?.y ?? 0);
      if (carga) alvo.set(q.x, chao + 0.05, q.z);
      else {
        // desce até encostar e pega
        const longe = Math.hypot(p.x - q.x, p.z - q.z);
        this.baixa = longe < 0.016 && s && !this.espera ? Math.min(1, this.baixa + dt * 5) : Math.max(0, this.baixa - dt * 5);
        alvo.set(q.x, chao + 0.034 * (1 - this.baixa) - 0.001, q.z);
        if (this.baixa >= 1 && p.y < chao + 0.006) this.pega();
      }
      alvo.lerp(bp, boca);
      if (carga && boca > 0.85 && this.naBoca > 0.8) {
        if (carga.calor > 0.05) {
          this.soprando = true;
          if (Math.floor(this.tempo * 2) !== Math.floor((this.tempo - dt) * 2)) this.som('sopro', 0.7);
        }
        carga.calor = Math.max(0, carga.calor - dt * 0.85);
      }
    } else alvo.set(0.125, 0.072 + Math.sin(this.tempo * 1.4) * 0.0015, 0.045);
    this.naBoca += (boca - this.naBoca) * Math.min(1, dt * 7);
    const antes = _a.copy(p);
    p.lerp(alvo, 1 - Math.exp(-dt * (this.morde ? 15 : 11)));
    this.vel.copy(p).sub(antes).divideScalar(Math.max(dt, 1e-3));
    // garfo cheio correndo derruba
    if (carga && !this.morde && !this.auto && this.vel.length() > 0.95 && carga.tipo !== 'bife' && carga.tipo !== 'salada' && carga.cheio > 0.3) {
      const n = 1 + Math.round(Math.random() * 3);
      this.derruba(n);
      carga.cheio -= 0.05 * n;
      const m = carga.o.children[0] as THREE.InstancedMesh;
      if (m.isInstancedMesh) m.count = Math.round(m.instanceMatrix.count * Math.max(0.25, carga.cheio));
    }
    // rumo: no prato aponta para a esquerda e para baixo; perto da boca vira para ela
    const e = this.naBoca, b = this.baixa * (1 - e);
    const F = new THREE.Vector3(-0.7, -0.52 + (carga ? 0.3 : 0) - 0.1 * b, -0.5).normalize().lerp(_a.set(-0.72, 0.08, 0.62), suave(e)).normalize();
    const cima = new THREE.Vector3(0.05, 1, 0.06);
    const X = new THREE.Vector3().crossVectors(cima, F).normalize();
    _q.setFromRotationMatrix(_m.makeBasis(X, new THREE.Vector3().crossVectors(F, X), F));
    this.rumo.slerp(_q, 1 - Math.exp(-dt * 12));
    this.garfo.position.copy(p);
    this.garfo.quaternion.copy(this.rumo);
    this.garfo.updateMatrixWorld(true);
    /* ---- copo ---- */
    this.bebe += ((this.bebendo ? 1 : 0) - this.bebe) * Math.min(1, dt * 5.5);
    if (this.bebendo && this.bebe > 0.9) {
      this.segura += dt;
      const antes2 = this.copo.nivel;
      this.copo.nivel = Math.max(0.02, antes2 - dt * 0.15);
      this.bebeu += antes2 - this.copo.nivel;
      if (Math.floor(this.segura / 0.55) !== Math.floor((this.segura - dt) / 0.55)) this.som('gole', 1);
      if (this.copo.nivel <= 0.03) this.bebendo = false;
    }
  }
  private cabeca(dt: number): void {
    const { camera: cam } = this;
    // o olho fica no prato: a cabeça só se mexe para beber
    const mast = this.mastiga > 0 ? 1 : 0;
    this.mastiga = Math.max(0, this.mastiga - dt);
    this.tremor = Math.max(0, this.tremor - dt * 1.8);
    let py = -0.42, px = 0;
    if (this.morde) py = -0.38;
    if (this.bebe > 0.05) (py = -0.42 + this.bebe * 0.3), (px = 0.03);
    if (this.dedo) (py = -0.42 + this.naBoca * 0.07), (px = 0);
    const k = 1 - Math.exp(-dt * 3.6);
    this.olha.x += (px - this.olha.x) * k;
    this.olha.y += (py - this.olha.y) * k;
    let bob = 0;
    if (mast) {
      // a mandíbula balança a cabeça
      this.batida += dt * 2.3;
      bob = Math.sin(this.batida * Math.PI * 2);
      if (Math.floor(this.batida) !== Math.floor(this.batida - dt * 2.3)) this.som('mastiga', 0.8);
    }
    const T = this.tempo;
    cam.position.copy(OLHO).add(_a.set(Math.sin(T * 0.7) * 0.0015, bob * 0.0019 + Math.sin(T * 1.5) * 0.0012, this.bebe * 0.02));
    cam.rotation.set(this.olha.y + bob * 0.0042 + Math.sin(T * 47) * 0.004 * this.tremor, this.olha.x + bob * 0.0016 + Math.sin(T * 39) * 0.006 * this.tremor, 0, 'YXZ');
    if (this.chega) {
      // de pé ao lado da carreta; a tampa desce e só então senta
      const k = suave(f01((this.chega - 1.25) / 1.05));
      cam.position.lerpVectors(_b.set(0.85, 0.78, 1.75), _c.copy(cam.position), k);
      cam.rotation.set(-0.24 + (this.olha.y + 0.24) * k, 0.37 + (this.olha.x - 0.37) * k, 0, 'YXZ');
    }
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
  }
  /** as duas mãos: garfo na direita, copo na esquerda */
  private mostraMaos(dt: number): void {
    void dt;
    const { maos } = this;
    this.corpo.position.set(0, OLHO.y - 0.03, OLHO.z + 0.02);
    this.corpo.rotation.set(0, 0, 0);
    maos.segue(this.corpo, 0, 0);
    const inv = maos.root.quaternion.clone().invert();
    const dir = (v: V3, q: THREE.Quaternion): V3 => new THREE.Vector3(...v).applyQuaternion(q).applyQuaternion(inv).toArray();
    const no = (v: V3, o: THREE.Object3D): V3 => maos.dentro(o.localToWorld(new THREE.Vector3(...v))).toArray();
    // mão por cima do cabo, polegar para as pontas; o pulso acompanha o antebraço
    const cR = no([0, caboY(PEGA), PEGA], this.garfo), F = new THREE.Vector3(0, 0, 1).applyQuaternion(this.rumo);
    const D = new THREE.Vector3(-0.42, -0.05, -0.9).addScaledVector(F, -F.dot(new THREE.Vector3(-0.42, -0.05, -0.9))).normalize();
    const pal = new THREE.Vector3().crossVectors(F, D);
    const R: HandP = {
      at: cR, dir: D.applyQuaternion(inv).toArray(), palm: pal.applyQuaternion(inv).toArray(), elbow: [-0.8, -0.8, -0.2], curl: [0.4, 0.5, 0.7, 0.8, 0.8], fan: 0, hold: 1,
      bar: { c: cR, t: F.applyQuaternion(inv).toArray(), rim: 0.0045 }, forma: presa(new THREE.Matrix4().copy(this.garfo.matrixWorld).invert().multiply(maos.chao), formaGarfo),
    };
    // copo: a mão chega, fecha, leva e inclina
    const c = this.copo.root, b = this.bebe, leva = suave(f01((b - 0.35) / 0.65));
    const lab = _a.set(-0.004, -0.105, -0.075).applyQuaternion(this.camera.quaternion).add(this.camera.position);
    const inc = leva * (0.5 + 0.85 * (1 - this.copo.nivel));
    c.quaternion.setFromEuler(new THREE.Euler(inc, 0, -0.1 * leva));
    // a borda do copo encosta na boca
    const borda = _b.set(0, COPO.h, COPO.r).applyQuaternion(c.quaternion);
    c.position.copy(this.copoEm).lerp(_c.copy(lab).sub(borda), leva);
    c.position.y += Math.sin(leva * Math.PI) * 0.03;
    c.position.z -= 0.42 * (1 - this.entrou);
    c.updateMatrixWorld(true);
    let L: HandP | null = null;
    if (this.lat) {
      // palma por baixo do prato, dedos abertos para o meio e polegar na borda
      const p = this.prato.root, um = _q.identity();
      p.updateMatrixWorld(true);
      const g = this.punho;
      L = { at: no(g.at, p), dedao: g.dedao, dir: dir(g.dir, um), palm: dir([0, 1, 0.03], um), elbow: [0.85, -0.9, -0.25], curl: [0.1, 0, 0, 0, 0.02], fan: 0.2, hold: 0.9, forma: presa(new THREE.Matrix4().copy(p.matrixWorld).invert().multiply(maos.root.matrixWorld), formaPrato) };
    }
    if (b > 0.01) {
      const cen = no([0, 0.062, 0], c), eixo = dir([0, 1, 0], c.quaternion);
      const pega: HandP = { at: cen, dir: [-0.75, 0.12, 0.62], palm: [-0.62, 0, -0.75], elbow: [0.85, -0.8, -0.2], curl: [0.3, 0.4, 0.42, 0.44, 0.46], fan: 0, hold: 1, bar: { c: cen, t: eixo, rim: 0.0302 } };
      const vem = suave(f01(b / 0.35));
      L = vem < 1 ? { ...maos.mistura(L ?? Maos.folga(1), { ...pega, at: [cen[0] + 0.09, cen[1] - 0.01, cen[2] - 0.1], bar: undefined, hold: 0 }, vem) } : pega;
    }
    maos.poe(L, R);
  }
  private graos(dt: number): void {
    let mudou = false;
    this.solto.forEach((g, i) => {
      if (g.t < 0) return;
      mudou = true;
      g.v.y -= 9.8 * dt;
      g.p.addScaledVector(g.v, dt);
      const r = Math.hypot(g.p.x, g.p.z), y = (r < 0.137 ? louca(r) : this.lat ? -0.2 : 0) + 0.0016;
      if (g.p.y < y) {
        g.p.y = y;
        g.v.set(g.v.x * 0.35, Math.abs(g.v.y) * 0.25, g.v.z * 0.35);
        if (g.v.length() < 0.06) (g.t = -1), g.q.setFromAxisAngle(_a.set(0, 1, 0), i * 2.4);
      }
      this.chao.setMatrixAt(i, _m.compose(g.p, g.q, _a.set(1, 1, 1)));
    });
    if (mudou) this.chao.instanceMatrix.needsUpdate = true;
  }
  /** come sozinho: "Comer rápido" */
  private piloto(dt: number): void {
    this.auto += dt;
    if (this.carga) {
      if (!this.morde) this.morde = 1e-3;
      this.dedo = null;
      return;
    }
    if (this.morde) return;
    if (this.auto > 9) return void (this.acabou ||= 1e-3);
    const s = this.proximo();
    if (!s) return void (this.acabou ||= 1e-3);
    this.foiOvo = true;
    this.dedo = s;
    this.desvio.set(0, 0, 0);
  }
  /** onde tocar para pegar a próxima comida (tela, −1..1) */
  proximo(): { x: number; y: number } | null {
    const P = this.prato, m = P.montes;
    const l: [number, number, number][] = [];
    for (const n of ['arroz', 'feijao', 'farofa'] as const) {
      let h = 0, bx = 0, bz = 0;
      for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) {
        const x = (i / 6) * m[n].o.r * 0.8, z = (j / 6) * m[n].o.r * 0.8, a = m[n].alto(x, z) * (1 + j * 0.02);
        if (a > h) (h = a), (bx = x + m[n].o.x), (bz = z + m[n].o.z);
      }
      if (h > 0.004) l.push([bx, bz, m[n].resto * (n === 'arroz' ? 1.1 : 1)]);
    }
    for (const s of P.soltos) if (s.vivo) l.push([s.x, s.z, 0.45 + 0.02 * s.x * 10]);
    if (P.ovoVivo) {
      const e = P.ovo.root.position;
      busca: for (let i = -3; i <= 3; i++) for (let j = 3; j >= -3; j--) {
        const x = e.x + i * 0.011, z = e.z + j * 0.011;
        if (P.perto(x, z)?.tipo === 'ovo') {
          l.push([x, z, 0.75]);
          break busca;
        }
      }
    }
    if (!l.length) return null;
    l.sort((a, b) => b[2] - a[2]);
    return this.tela2(l[0][0], l[0][1]);
  }
  /** posição de tela do dedo para o garfo cair em (x, z) do prato */
  tela2(x: number, z: number): { x: number; y: number } {
    const v = _a.set(x, 0.018, z).project(this.auto ? this.fixa : this.camera);
    return { x: v.x, y: v.y - 0.13 };
  }
  /** nas primeiras garfadas uma bolinha mostra o caminho do dedo: da comida até a boca, embaixo */
  private ensina(W: number, H: number): void {
    const on = this.garfadas < 2 && !this.dedo && !this.morde && !this.auto && !this.chega && !this.acabou && !this.bebendo;
    this.guia.style.opacity = on ? '1' : '0';
    if (!on) return;
    const q = this.proximo();
    if (!q) return;
    const k = (this.tempo % 2.4) / 2.4, a = suave(f01((k - 0.18) / 0.5));
    const x = ((q.x + 1) / 2) * W, y = ((1 - q.y) / 2) * H;
    this.guia.style.transform = `translate(${x + (W / 2 - x) * a}px, ${y + (H * 0.93 - y) * a}px) scale(${k < 0.14 ? 1.5 - k * 3.5 : 1})`;
    (this.guia.firstChild as HTMLElement).style.opacity = String(k > 0.82 ? (1 - k) / 0.18 : 1);
  }
  private barra(W: number, H: number): void {
    this.ensina(W, H);
    const v = Math.round((1 - this.prato.resto) * 100);
    if (v !== this.visto) {
      this.visto = v;
      this.el.querySelector<HTMLElement>('.op-barra u')!.style.width = `${Math.min(100, v * 1.16)}%`;
    }
    // anel do calor em volta da garfada, só na hora de soprar
    const c = this.carga, on = !!c && this.naBoca > 0.55 && !this.morde && c.calor > 0.02;
    this.anel.style.opacity = on ? '1' : '0';
    if (on) {
      _a.set(0, 0.008, -0.018).applyQuaternion(this.rumo).add(this.ponta).project(this.camera);
      this.anel.style.transform = `translate(${((_a.x + 1) / 2) * W}px, ${((1 - _a.y) / 2) * H}px)`;
      this.anel.style.setProperty('--k', String(Math.round(c!.calor * 100)));
      this.anel.style.setProperty('--c', c!.calor > 0.42 ? '#ff6a2c' : '#5fce62');
    }
  }
  private desenha(): void {
    pintaMesa(this.o.renderer, this.salao, this.scene, this.camera, f01(1.1 - Math.max(0, this.olha.y + 0.42) * 3.2));
  }
  fecha(): void {
    if (this.morto) return;
    this.morto = true;
    this.el.remove();
    this.prato.dispose();
    this.maos?.dispose();
    this.salao.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const s = o as THREE.DirectionalLight;
      if (s.isDirectionalLight) s.shadow.map?.dispose();
    });
    this.o.renderer.shadowMap.needsUpdate = true;
    this.o.fim(this.auto && this.acabou ? 1 : Math.min(1, (1 - this.prato.resto) * 1.16), this.garfadas ? this.boas / this.garfadas : 0, Math.min(1, this.bebeu));
  }
}

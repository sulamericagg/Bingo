/* ============================================================
 *  OURO TRUCK — FAZER O LANCHE na tampa da caixa da carreta, em primeira pessoa: cada toque num ingrediente põe uma fatia no prato, na
 *  ordem que a pessoa quiser, e o pão de cima é escolha dela (sem ele o recheio encosta no ferro e queima antes); toque na torrada
 *  leva para a chapa, baixa a tampa, espera a luz verde, abre, tira para o prato, corta em triângulo
 *  e come: uma mão segura a torrada pela casca e a outra, se a pessoa quiser, pega a lata. Tocar na torrada morde, na lata bebe.
 *  Toque curto faz a coisa certa sozinho; arrastar também vale. Ninguém perde: cru, no ponto ou queimado, dá para comer.
 *    const l = await Lanche.abre({...});  l.quadro(dt, W, H);  l.fecha();
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../../core/quality';
import { S } from '../../../3d/model/mats';
import { part } from '../../../3d/model/mb';
import type { Look } from '../../../3d/people/look';
import { caixa, presa, type Sdf } from '../../../3d/people/dedos';
import type { HandP, V3 } from '../../../3d/people/pose';
import { t } from '../../../i18n';
import { luzMesa, pintaMesa, type SomComida } from './comer';
import { Chapa, DENTES, GROSSO, Pedaco, Torrada, type Fatia, type Metade } from './chapa';
import { curva, Vapor } from './comida';
import { ponto, type Ponto } from './energia';
import { IC } from './icones';
import { Lateral, type LadoO } from './lateral';
import { Maos } from './maos';
import { N as NP, Pano } from './pano';

export interface LancheO {
  renderer: THREE.WebGLRenderer;
  tier: Tier;
  look: Look;
  wrap: HTMLElement;
  lado: LadoO;
  som?(nome: SomComida, forca: number): void;
  /** nulo = desistiu antes de pôr a primeira fatia */
  fim(r: { ponto: Ponto; partes: number; comeu: number; bebeu: number } | null): void;
}
type Fase = 'monta' | 'leva' | 'fecha' | 'assa' | 'tira' | 'corta' | 'vai' | 'come' | 'fim';
const OLHO = new THREE.Vector3(0.02, 0.44, 0.47);
const PRATO = new THREE.Vector3(0.0, 0, 0.075);
const CHAPA = new THREE.Vector3(-0.2, 0, -0.13);
const TABUA = new THREE.Vector3(0.27, 0, -0.07);
/** onde está cada pilha em cima da tábua */
const PILHA: Record<Fatia, [number, number]> = { pao: [0.206, -0.132], presunto: [0.335, -0.128], queijo: [0.272, -0.006] };
const TEM: Record<Fatia, number> = { pao: 4, queijo: 4, presunto: 4 };
/** fatias no total */
const MAX = 7;
/** segundos com a tampa fechada até o ponto */
const TEMPO = 7.5;
const f01 = (x: number): number => Math.max(0, Math.min(1, x));
const suave = (k: number): number => k * k * (3 - 2 * k);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
interface Voo {
  o: THREE.Object3D;
  de: THREE.Vector3;
  para: THREE.Vector3;
  t: number;
  T: number;
  alto: number;
  fim(): void;
}
interface Dedo {
  x: number;
  y: number;
  x0: number;
  y0: number;
  t: number;
  /** o que segura */
  tem: 'fatia' | 'torrada' | 'tampa' | 'boca';
  p?: Pedaco;
  k0: number;
}

export class Lanche {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(58, 2, 0.02, 90);
  readonly el = document.createElement('div');
  readonly torrada: Torrada;
  readonly chapa = new Chapa();
  fase: Fase = 'monta';
  /** quanto tostou embaixo e em cima (1 = no ponto) */
  a = 0;
  b = 0;
  private maos!: Maos;
  private lat: Lateral;
  private pilhas: Record<Fatia, Pedaco[]> = { pao: [], queijo: [], presunto: [] };
  private corpo = new THREE.PerspectiveCamera();
  private dedo: Dedo | null = null;
  private voo: Voo | null = null;
  /** a fatia mole que está no ar (uma por vez) */
  private pano: Pano | null = null;
  private quer = 1;
  private olha = new THREE.Vector2(0.02, -0.55);
  private bafo = new Vapor(0.26, 0.26);
  private quente = new Vapor(0.12, 0.16);
  private fumo = new Vapor(0.34, 0.42, '0.3, 0.29, 0.28', 1.1);
  private R: HandP | null = null;
  private L: HandP | null = null;
  private boca = 0;
  private mordeu = false;
  /** tocou para morder: vai até o fim mesmo soltando logo */
  private vai = false;
  private parado = 0;
  private perto = 0;
  /** triângulo que está na mão */
  private na: Metade | null = null;
  /** punho direito na casca da torrada: lugar, para onde os dedos apontam e quanto a mão abraça a beirada */
  pega: { at: V3; d: [number, number]; abraca: number; curl: number; dedao?: HandP['dedao'] } = { at: [0.018, 0.045, 0.173], d: [-0.15, -0.989], abraca: 0.8, curl: 0.4, dedao: [-0.316, 0.997, 0.299, -0.298] };
  /** a mão por baixo da fatia: indicador e médio esticados, os outros dois fechados num rolinho (x, y, raio) que não aparece */
  private sobMao: { at: V3; curl: HandP['curl']; hold: number; dedao: HandP['dedao']; rolo: V3 } = { at: [0.2, -0.03, 0.015], curl: [0.1, 0.1, 0.1, 0.85, 0.9], hold: 0.9, dedao: [0.35, 0.05, 0.1, 0.1], rolo: [0.09, 0.01, 0.011] };
  private faca!: THREE.Group;
  private corte = 0;
  /** suco é opcional: a outra mão só aparece depois do primeiro toque na lata */
  private pegou = false;
  private bebe = 0;
  private bebendo = false;
  private bebeu = 0;
  private lataEm = new THREE.Vector3();
  private mastiga = 0;
  private batida = 0;
  private tempo = 0;
  private chia = 0;
  private auto = 0;
  private acabou = 0;
  private morto = false;
  private migalha: { p: THREE.Vector3; v: THREE.Vector3; vivo: boolean }[] = [];
  private farelo: THREE.InstancedMesh;
  private anel = document.createElement('i');
  private dica = document.createElement('div');

  private constructor(private o: LancheO) {
    const { tier } = o, S0 = this.scene, fino = tier >= 2;
    this.torrada = new Torrada(tier);
    this.lat = Lateral.novo(tier, { ...o.lado, lanche: true });
    this.lat.mesa(S0);
    this.lat.abre(9);
    this.chapa.root.position.copy(CHAPA);
    this.chapa.root.rotation.y = 0.1;
    this.torrada.root.position.copy(PRATO).setY(0.0062);
    // sai de baixo da tampa e sobe na frente dela
    this.bafo.mesh.material.depthTest = this.fumo.mesh.material.depthTest = false;
    S0.add(this.chapa.root, this.torrada.root, this.bafo.mesh, this.quente.mesh, this.fumo.mesh);
    // tábua de madeira com cabo e o prato raso
    const tab = part((b) => {
      b.use([0.6, 0, 0.1, 0], 0xb98249).box(0.262, 0.013, 0.262, TABUA.x, 0.0065, TABUA.z, 0.004);
      b.use([0.62, 0, 0.1, 0], 0xa8733c);
      for (const x of [-0.088, 0, 0.088]) b.box(0.0012, 0.0004, 0.258, TABUA.x + x + 0.02, 0.0131, TABUA.z, 0);
      b.use(S.steel, 0xb9bec2).cyl(0.0065, 0.0136, 'y', TABUA.x + 0.115, 0.0066, TABUA.z - 0.115, 22, 0.001);
    }, 14, 0.02);
    const pr = new THREE.Mesh(new THREE.LatheGeometry(curva([[0, 0.0055], [0.06, 0.0055], [0.074, 0.0065], [0.09, 0.0125], [0.1, 0.0158], [0.1012, 0.0146], [0.09, 0.009], [0.07, 0.001], [0.06, 0], [0, 0.0012]], 60).map(([x, y]) => new THREE.Vector2(x, y)), fino ? 96 : 56), new THREE.MeshPhysicalMaterial({ color: 0xf1ede4, roughness: 0.17, clearcoat: 0.6, clearcoatRoughness: 0.06, side: THREE.DoubleSide }));
    pr.position.copy(PRATO);
    S0.add(tab, pr);
    for (const o2 of [tab, pr]) o2.traverse((q) => (q.castShadow = q.receiveShadow = true));
    for (const n of ['pao', 'queijo', 'presunto'] as const) for (let i = 0; i < TEM[n]; i++) {
      const p = new Pedaco(n, fino, i * 2.3 + 0.4);
      this.casa(p, i);
      this.pilhas[n].push(p);
      S0.add(p.mesh);
    }
    this.farelo = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.0013, 0), new THREE.MeshStandardMaterial({ color: 0xc58a45, roughness: 0.9 }), 60);
    this.farelo.count = 0;
    this.farelo.castShadow = true;
    this.farelo.frustumCulled = false;
    S0.add(this.farelo);
    // faca de mesa: lâmina em −z, cabo em +z
    this.faca = part((b) => {
      b.use(S.chrome, 0xd9dcde).box(0.0012, 0.02, 0.17, 0, 0.01, -0.02, 0.0005).box(0.0018, 0.012, 0.014, 0, 0.011, 0.07, 0.0008);
      b.use(S.rubber, 0x161617).box(0.013, 0.021, 0.105, 0, 0.0115, 0.128, 0.006).use(S.chrome, 0xc9ccce);
      for (const z of [0.1, 0.128, 0.156]) b.cyl(0.0028, 0.0136, 'x', 0, 0.0115, z, 14, 0.0004);
    }, 12, 0.02) as THREE.Group;
    this.faca.visible = false;
    this.faca.traverse((q) => (q.castShadow = true));
    S0.add(this.faca);
    this.lataEm.copy(this.lat.lata.position);
    luzMesa(S0, tier, this.lat.c, new THREE.Vector3());
    this.tela();
  }
  static async abre(o: LancheO): Promise<Lanche> {
    const l = new Lanche(o);
    l.scene.environment = l.lat.reflexo(o.renderer);
    l.scene.environmentIntensity = 0.42;
    l.maos = await Maos.make(o.look, o.tier >= 2 ? 1024 : 512, true);
    if (l.morto) return l.maos.dispose(), l;
    l.scene.add(l.maos.root);
    l.maos.root.traverse((q) => {
      const m = q as THREE.Mesh;
      if (m.isMesh) m.castShadow = m.receiveShadow = true;
    });
    return l;
  }
  private casa(p: Pedaco, i: number): void {
    const [x, z] = PILHA[p.tipo];
    p.mesh.position.set(x + Math.sin(i * 2.1) * 0.0022, 0.0132 + i * GROSSO[p.tipo], z + Math.cos(i * 3.3) * 0.0022);
    p.mesh.rotation.y = Math.sin(i * 4.7) * 0.05;
  }
  /* ---------------- tela ---------------- */
  private tela(): void {
    const { el, o } = this;
    el.className = 'op-tela op-comer op-lanche';
    el.innerHTML = `<button class="op-b op-sai" aria-label="${t('ouro.p.voltar', 'Voltar')}">${IC.voltar}</button><button class="op-tudo">${t('ouro.c.fazRapido', 'Fazer rápido')}</button>`;
    this.anel.className = 'op-anel';
    this.dica.className = 'op-dica';
    el.append(this.anel, this.dica);
    for (const b of el.querySelectorAll('button')) b.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.querySelector('.op-sai')!.addEventListener('click', () => this.fecha());
    el.querySelector('.op-tudo')!.addEventListener('click', () => this.rapido());
    const xy = (e: PointerEvent): [number, number] => {
      const r = el.getBoundingClientRect();
      return [((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2];
    };
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      this.toca(...xy(e));
    });
    el.addEventListener('pointermove', (e) => this.dedo && this.arrasta(...xy(e)));
    for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, () => this.larga());
    o.wrap.append(el);
  }
  private som(n: SomComida, f = 1): void {
    this.o.som?.(n, f);
  }
  /** onde um ponto do mundo aparece (−1..1) */
  naTela(p: THREE.Vector3): { x: number; y: number } {
    const v = _c.copy(p).project(this.camera);
    return { x: v.x, y: v.y };
  }
  /** ponto embaixo do dedo num plano deitado */
  private plano(x: number, y: number, h: number): THREE.Vector3 {
    const c = this.camera, v = new THREE.Vector3(x, y, 0.5).unproject(c).sub(c.position).normalize();
    return v.multiplyScalar((h - c.position.y) / Math.min(-0.05, v.y)).add(c.position);
  }
  private topo(n: Fatia): Pedaco | undefined {
    const l = this.pilhas[n];
    return l[l.length - 1];
  }
  /** centro de cada coisa que dá para tocar agora */
  alvos(): { id: string; p: THREE.Vector3; r: number }[] {
    const l: { id: string; p: THREE.Vector3; r: number }[] = [], T = this.torrada;
    if (this.fase === 'monta') {
      for (const n of ['pao', 'queijo', 'presunto'] as const) {
        if (!this.topo(n) || T.camadas.length >= MAX) continue;
        l.push({ id: n, p: this.topo(n)!.mesh.position.clone(), r: 0.26 });
      }
      if (T.temPao) l.push({ id: 'torrada', p: T.root.position.clone().setY(T.root.position.y + T.altura), r: 0.3 });
    } else if (this.fase === 'tira' || (this.fase === 'corta' && !this.corte)) l.push({ id: 'torrada', p: this.torrada.root.position.clone().setY(this.torrada.root.position.y + 0.03), r: 0.34 });
    if (this.fase === 'fecha' || this.fase === 'assa' || (this.fase === 'tira' && this.b < 0.55)) l.push({ id: 'tampa', p: this.chapa.puxador(), r: 0.36 });
    return l;
  }
  /* ---------------- dedo ---------------- */
  toca(x: number, y: number): void {
    if (this.voo || this.auto || this.acabou || this.dedo) return;
    const base = { x, y, x0: x, y0: y, t: 0, k0: this.chapa.k };
    if (this.fase === 'come') {
      this.dedo = { ...base, tem: 'boca' };
      // tocou na lata bebe; no resto, morde
      const l = this.lat.lata.position, s = this.naTela(_a.set(l.x, l.y + 0.06, l.z));
      if (Math.hypot((s.x - x) * this.camera.aspect, s.y - y) < 0.42) {
        this.bebendo = this.bebeu < 0.98 && this.boca < 0.2;
        this.pegou ||= this.bebendo;
      } else this.vai = this.mastiga < 0.35 && !this.bebendo;
      return;
    }
    if (this.fase === 'corta') return void (this.corte ||= 1e-3);
    let q: string | null = null, menor = 1;
    for (const a of this.alvos()) {
      const s = this.naTela(a.p), d = Math.hypot((s.x - x) * this.camera.aspect, s.y - y) / (a.r * 1.5);
      if (d < menor) (menor = d), (q = a.id);
    }
    if (!q) return;
    if (q === 'torrada') this.dedo = { ...base, tem: 'torrada' };
    else if (q === 'tampa') this.dedo = { ...base, tem: 'tampa' };
    else {
      const p = this.pilhas[q as Fatia].pop()!;
      this.dedo = { ...base, tem: 'fatia', p };
    }
    if (this.dedo?.p) this.amolece(this.dedo.p);
    this.som('talher', 0.25);
  }
  private amolece(p: Pedaco): void {
    p.mesh.rotation.set(0, 0, 0);
    p.grade ??= new Float32Array(NP * NP * 3);
    this.pano = new Pano(p, this.torrada.giro);
  }
  /** altura do que está embaixo de um ponto da mesa */
  private apoio = (x: number, z: number): number => {
    const T = this.torrada, r = Math.hypot(x - PRATO.x, z - PRATO.z), px = Math.abs(x - PRATO.x), pz = Math.abs(z - PRATO.z);
    if (T.camadas.length && px < 0.0575 && pz < 0.0575 && px + pz < 0.107) return T.root.position.y + T.altura;
    if (r < 0.101) return 0.0062 + (r > 0.074 ? (r - 0.074) * 0.4 : 0) + 0.0022 * T.camadas.length;
    if (Math.abs(x - TABUA.x) > 0.131 || Math.abs(z - TABUA.z) > 0.131) return 0.0005;
    for (const n of ['pao', 'queijo', 'presunto'] as const) {
      const [a, b] = PILHA[n];
      if (Math.abs(x - a) < 0.056 && Math.abs(z - b) < 0.056) return 0.0132 + this.pilhas[n].length * GROSSO[n];
    }
    return 0.0132;
  };
  arrasta(x: number, y: number): void {
    if (this.dedo) (this.dedo.x = x), (this.dedo.y = y);
  }
  larga(): void {
    const d = this.dedo;
    if (!d) return;
    this.dedo = null;
    const curto = d.t < 0.3 && Math.hypot(d.x - d.x0, d.y - d.y0) < 0.12;
    if (d.tem === 'fatia') {
      const p = d.p!, perto = Math.hypot(p.mesh.position.x - PRATO.x, p.mesh.position.z - PRATO.z) < 0.13;
      if (curto || perto) this.assenta(p);
      else {
        // soltou longe: volta para a pilha
        const l = this.pilhas[p.tipo], i = l.length, [px, pz] = PILHA[p.tipo];
        this.voa(p.mesh, _a.set(px, 0.0132 + i * p.grosso, pz), 0.28, 0.03, () => (l.push(p), this.reta(p), this.casa(p, i)));
      }
    } else if (d.tem === 'torrada') {
      const r = this.torrada.root.position, leva = this.fase === 'monta', c = leva ? CHAPA : PRATO;
      if (curto || Math.hypot(r.x - c.x, r.z - c.z) < 0.14) this.muda();
      else this.voa(this.torrada.root, leva ? this.noPrato : this.naChapa, 0.3, 0.03, () => 0);
    } else if (d.tem === 'tampa') this.quer = curto ? (d.k0 > 0.5 ? 0 : 1) : this.chapa.k > (d.k0 > 0.5 ? 0.72 : 0.28) ? 1 : 0;
  }
  private get noPrato(): THREE.Vector3 {
    return PRATO.clone().setY(0.0062);
  }
  private get naChapa(): THREE.Vector3 {
    return CHAPA.clone().setY(Chapa.Y);
  }
  private voa(o: THREE.Object3D, para: THREE.Vector3, T: number, alto: number, fim: () => void): void {
    this.voo = { o, de: o.position.clone(), para: para.clone(), t: 0, T: T / (this.auto ? 1.6 : 1), alto, fim };
  }
  private reta(p: Pedaco): void {
    p.grade = null;
    p.refaz([]);
  }
  private assenta(p: Pedaco): void {
    if (this.pano?.f !== p) this.amolece(p);
    const alvo = this.noPrato;
    alvo.y += this.torrada.altura + 0.026;
    this.voa(p.mesh, alvo, 0.46, 0.05, () => {
      // o lugar da fatia é em cima da última; a grade guarda o caimento
      const o = this.noPrato.setY(this.noPrato.y + this.torrada.altura);
      this.pano!.de(o, p.grade!);
      this.torrada.recebe(p);
      if (p.tipo === 'pao') this.solta(5, this.torrada.root.position);
    });
  }
  /** do prato para a chapa e da chapa para o prato */
  private muda(): void {
    const leva = this.fase === 'monta', r = this.torrada.root;
    if (leva) this.fase = 'leva';
    this.voa(r, leva ? this.naChapa : this.noPrato, 0.5, 0.09, () => {
      r.rotation.y = leva ? this.chapa.root.rotation.y : 0;
      if (leva) (this.fase = 'fecha'), this.som('chiado', 0.4);
      else {
        this.fase = 'corta';
        this.som('talher', 0.5);
      }
    });
  }
  rapido(): void {
    if (this.auto || this.acabou) return;
    this.larga();
    this.auto = 1e-3;
    this.el.querySelector<HTMLElement>('.op-tudo')!.style.display = 'none';
  }
  /** a receita de sempre: pão, queijo, presunto, pão; nulo quando já fechou */
  private proxima(): Fatia | null {
    const T = this.torrada;
    if (T.fechada) return null;
    return !T.temPao ? 'pao' : T.recheios < 2 ? (T.camadas.some((c) => c.tipo === 'queijo') ? 'presunto' : 'queijo') : 'pao';
  }
  /** faz o próximo passo sozinho */
  private piloto(): void {
    if (this.voo) return;
    if (this.fase === 'monta') {
      const n = this.proxima(), p = n && this.pilhas[n].pop();
      if (!n) this.muda();
      else if (p) this.assenta(p);
    } else if (this.fase === 'tira' && this.chapa.k > 0.97) this.muda();
    else if (this.fase === 'corta') this.corte ||= 1e-3;
    else if (this.fase === 'fecha') this.quer = 0;
    else if (this.fase === 'assa' && this.b >= 0.96) this.quer = 1;
  }
  /* ---------------- quadro ---------------- */
  quadro(dt: number, W: number, H: number): void {
    if (this.morto || !this.maos) return;
    dt = Math.min(dt, 0.05);
    this.tempo += dt;
    this.camera.aspect = W / H;
    this.camera.fov = W > H ? 58 : 82;
    this.cabeca(dt);
    if (this.auto) this.piloto();
    this.mexe(dt);
    this.assa(dt);
    this.parte(dt);
    this.come(dt);
    this.gole(dt);
    this.torrada.passo(dt);
    this.mostraMaos(dt);
    this.cai(dt);
    this.lat.passo(dt);
    this.guia(W, H);
    this.desenha();
    if (this.acabou && (this.acabou += dt) > 1.3) this.fecha();
  }
  private desenha(): void {
    pintaMesa(this.o.renderer, this.lat, this.scene, this.camera, 1);
  }
  private cabeca(dt: number): void {
    const c = this.camera, chapa = this.fase === 'fecha' || this.fase === 'assa' || this.fase === 'tira' || this.fase === 'leva';
    this.mastiga = Math.max(0, this.mastiga - dt);
    let px = chapa ? 0.1 : 0.0, py = chapa ? -0.56 : -0.56;
    if (this.fase === 'come' || this.fase === 'vai') (px = 0), (py = -0.45);
    if (this.mastiga > 0.2 && this.boca < 0.1 && !this.bebe) py = -0.36;
    if (this.fase === 'come' && this.bebe > 0.3) py = -0.27;
    const k = 1 - Math.exp(-dt * 3.4);
    this.olha.x += (px - this.olha.x) * k;
    this.olha.y += (py - this.olha.y) * k;
    let bob = 0;
    if (this.mastiga > 0) {
      this.batida += dt * 2.3;
      bob = Math.sin(this.batida * Math.PI * 2);
      if (Math.floor(this.batida) !== Math.floor(this.batida - dt * 2.3)) this.som('mastiga', 0.8);
    }
    // chega o rosto perto da chapa enquanto a torrada está nela
    this.perto += ((chapa ? 1 : 0) - this.perto) * (1 - Math.exp(-dt * 2.6));
    c.position.copy(OLHO).addScaledVector(_b.set(-0.1, -0.05, -0.13), this.perto).add(_a.set(Math.sin(this.tempo * 0.7) * 0.0015, bob * 0.0018 + Math.sin(this.tempo * 1.5) * 0.0012, 0));
    c.rotation.set(this.olha.y + bob * 0.004, this.olha.x, 0, 'YXZ');
    c.updateProjectionMatrix();
    c.updateMatrixWorld(true);
  }
  private mexe(dt: number): void {
    const v = this.voo, d = this.dedo;
    if (v) {
      v.t += dt / v.T;
      const k = f01(v.t), q = suave(k);
      v.o.position.lerpVectors(v.de, v.para, q);
      // sobe e cai com peso no fim
      v.o.position.y += Math.sin(Math.PI * Math.min(1, k * 0.92 + 0.04)) * v.alto * (1 - k ** 5);
      if (k >= 1) {
        v.o.position.copy(v.para);
        const p = this.pano;
        if (p && !p.solto) {
          p.solto = true;
          this.som('talher', p.f.rigidez > 0.5 ? 0.5 : 0.3);
        }
        if (!p || p.parado) {
          this.voo = null;
          v.fim();
          this.pano = null;
        }
      }
    }
    if (d) {
      d.t += dt;
      if (d.tem === 'fatia' || d.tem === 'torrada') {
        const o = d.tem === 'fatia' ? d.p!.mesh : this.torrada.root, movido = d.t > 0.12 || Math.hypot(d.x - d.x0, d.y - d.y0) > 0.05;
        if (movido) {
          const h = d.tem === 'torrada' ? 0.115 : 0.075, p = this.plano(d.x, Math.min(0.9, d.y + 0.06), h);
          p.x = Math.max(-0.4, Math.min(0.42, p.x));
          p.z = Math.max(-0.26, Math.min(0.2, p.z));
          const antes = _a.copy(o.position);
          o.position.lerp(p, 1 - Math.exp(-dt * 14));
          const vx = (o.position.x - antes.x) / Math.max(dt, 1e-3);
          if (d.tem === 'torrada') o.rotation.z += (Math.max(-0.35, Math.min(0.35, vx * 0.35)) - o.rotation.z) * Math.min(1, dt * 9);
        }
      } else if (d.tem === 'tampa') this.quer = f01(d.k0 + (d.y - d.y0) * 1.15);
    } else if (this.torrada.root.rotation.z) this.torrada.root.rotation.z *= 1 - Math.min(1, dt * 12);
    for (const l of Object.values(this.pilhas)) for (const p of l) p.mesh.rotation.z = 0;
    if (v) v.o.rotation.z *= 1 - Math.min(1, dt * 14);
    if (this.pano && !this.pano.parado) {
      const p = this.pano, f = p.f as Pedaco;
      p.passo(dt, f.mesh.position, this.apoio);
      p.de(f.mesh.position, f.grade!);
      f.molda();
    }
    /* tampa: cai mais depressa do que sobe */
    const c = this.chapa, antes = c.k, alvo = this.fase === 'fecha' || this.fase === 'assa' || this.fase === 'tira' ? this.quer : 1;
    const passo = d?.tem === 'tampa' ? dt * 6 : dt * (alvo < c.k ? 1.5 + 2.2 * (1 - c.k) : 1.9);
    const k = Math.abs(alvo - c.k) < passo ? alvo : c.k + Math.sign(alvo - c.k) * passo, T = this.torrada;
    T.aperto = this.fase === 'assa' || this.fase === 'tira' || this.fase === 'fecha' ? Math.max(this.fase === 'fecha' ? 0 : 0.55, 1 - k * 5) : this.fase === 'come' || this.fase === 'vai' ? 0.55 : 0;
    c.abre(k, T.altura - 0.0005);
    if (antes > 0 && k === 0 && this.fase !== 'assa') {
      this.fase = 'assa';
      this.som('talher', 1);
      this.som('chiado', 1);
    }
    if (this.fase === 'assa' && k > 0.9) this.fase = 'tira';
  }
  private assa(dt: number): void {
    const c = this.chapa, na = this.fase === 'fecha' || this.fase === 'assa' || this.fase === 'tira', fechada = c.k < 0.04 && this.fase === 'assa', x = this.auto ? 2.2 : 1;
    if (fechada) (this.a += (dt / TEMPO) * x), (this.b += (dt / TEMPO) * x);
    else if (na && !this.voo) this.a += (dt / TEMPO) * 0.16 * (this.a < 1.1 ? 1 : 0);
    if (na) this.torrada.tosta(this.a, this.b);
    c.luz(na || this.fase === 'monta' || this.fase === 'leva', this.b >= 0.84);
    if (na && (this.chia += dt) > 0.45) {
      this.chia = 0;
      this.som('chiado', fechada ? 0.55 + 0.4 * Math.min(1, this.b) : 0.25);
    }
    const nota = this.torrada.notas(this.a, this.b), queima = f01((Math.max(nota[0], nota[1]) - 1.2) / 0.3), alto = c.k;
    this.bafo.mesh.position.set(CHAPA.x + 0.012, 0.07, CHAPA.z + 0.12);
    this.bafo.passo(dt, this.camera, fechada ? (0.7 + 1.1 * Math.min(1, this.b * 1.5)) * (1 - 0.7 * queima) : 0);
    const r = this.torrada.root;
    this.quente.mesh.position.copy(r.position).setY(r.position.y + 0.03);
    this.quente.passo(dt, this.camera, this.b > 0.4 && alto > 0.4 && this.fase !== 'come' ? 1.2 : 0);
    this.fumo.mesh.position.set(CHAPA.x, 0.09, CHAPA.z + 0.03);
    this.fumo.passo(dt, this.camera, queima * (na ? 1 : 0));
  }
  /** a faca desce na diagonal e as metades se afastam */
  private parte(dt: number): void {
    const T = this.torrada, f = this.faca;
    f.visible = this.fase === 'corta' && this.corte > 0;
    if (!f.visible) return;
    const antes = this.corte, k = (this.corte += dt * (this.auto ? 1.8 : 1.1));
    // chega, serra uma vez e sai
    const desce = suave(f01(k / 0.45)) - suave(f01((k - 0.75) / 0.25)), serra = Math.sin(f01((k - 0.35) / 0.4) * Math.PI * 2) * 0.022;
    f.rotation.set(0, Math.PI / 4, 0);
    f.position.set(PRATO.x + 0.012 + serra * 0.7, 0.0075 + (1 - desce) * 0.12, PRATO.z + 0.012 + serra * 0.7);
    if (antes < 0.45 && k >= 0.45) {
      T.root.rotation.set(0, 0, 0);
      T.corta();
      T.tosta(this.a, this.b);
      this.som('mordida', 0.5);
      this.solta(8, T.root.position);
    }
    const l = suave(f01((k - 0.5) / 0.4)) * 0.006;
    T.metades.forEach((m, i) => m.root.position.set(i ? l : -l, 0, i ? -l : l));
    if (k >= 1) {
      this.fase = 'vai';
      this.na = T.metades[0];
      this.boca = 0;
    }
  }
  /** a outra mão: lata sobe, inclina, bebe e volta */
  private gole(dt: number): void {
    if (this.fase !== 'come') this.bebendo = false;
    this.bebe = f01(this.bebe + dt * (this.bebendo ? 1.7 : -2.1));
    if (this.bebe >= 1 && this.bebendo) {
      const antes = this.bebeu;
      this.bebeu = Math.min(1, antes + dt * 0.3);
      if (Math.floor(antes * 9) !== Math.floor(this.bebeu * 9)) this.som('gole', 0.9);
      // toque curto dá um gole; segurar continua bebendo
      if (this.bebeu >= 1 || (!this.dedo && Math.floor(antes * 4) !== Math.floor(this.bebeu * 4))) this.bebendo = false;
    }
    const c = this.lat.lata, k = suave(f01((this.bebe - 0.3) / 0.7)), inc = k * (0.62 + 0.7 * this.bebeu);
    c.quaternion.setFromEuler(new THREE.Euler(inc, 0, -0.08 * k));
    const borda = _b.set(0, 0.121, 0.026).applyQuaternion(c.quaternion);
    const lab = _c.set(-0.012, -0.088, -0.1).applyQuaternion(this.camera.quaternion).add(this.camera.position).sub(borda);
    c.position.copy(this.lataEm).lerp(lab, k);
    c.position.y += Math.sin(k * Math.PI) * 0.03;
    c.updateMatrixWorld(true);
  }
  /** torrada numa mão só: morde a ponta, mastiga e desce; acabou um triângulo, pega o outro */
  private come(dt: number): void {
    const T = this.torrada, m = this.na;
    if (!m) return;
    if (this.fase === 'vai') {
      this.boca = Math.min(1, this.boca + dt / 0.7);
      this.posa(m, suave(this.boca), 0);
      if (this.boca >= 1) (this.fase = 'come'), (this.boca = 0);
      return;
    }
    if (this.fase !== 'come') return;
    if (this.auto && this.mastiga < 0.25 && !this.mordeu && this.bebe < 0.2) this.boca += dt * 3.4;
    else if (this.vai && !this.mordeu) this.boca += dt * 2.3;
    else this.boca -= dt * 2.8;
    this.boca = f01(this.boca);
    if (this.boca >= 1 && !this.mordeu) {
      this.mordeu = true;
      this.vai = false;
      this.som('mordida', 1);
      const g = Torrada.alvo(m);
      this.solta(9, _b.set(g.x, 0, g.z).applyMatrix4(this.quadroNa(m)));
      this.mastiga = this.auto ? 0.5 : 1.1;
      if (T.morde(m)) {
        this.boca = 0;
        this.mordeu = false;
        if (m !== T.metades[1]) (this.na = T.metades[1]), (this.fase = 'vai');
        else (this.fase = 'fim'), (this.acabou = 1e-3);
        return;
      }
    }
    if (this.mordeu && this.boca <= 0.02) this.mordeu = false;
    this.posa(m, 1, suave(this.boca));
  }
  /** referencial do triângulo com a ponta para longe (o segundo está girado meia volta) */
  private quadroNa(m: Metade): THREE.Matrix4 {
    m.root.updateWorldMatrix(true, false);
    const M = m.root.matrixWorld.clone();
    return m === this.torrada.metades[1] ? M.multiply(new THREE.Matrix4().makeRotationY(Math.PI)) : M;
  }
  private posa(m: Metade, mao: number, boca: number): void {
    const r = m.root, c = this.camera, i = m === this.torrada.metades[1], g = Torrada.alvo(m), Y = new THREE.Vector3(0, 1, 0);
    // ponta para cima, um pouco virada: a casca fica embaixo, na mão. Bebendo, a mão desce
    const ang = 0.92 + 0.5 * boca, baixo = suave(this.bebe), l = i ? -0.006 : 0.006;
    _q.setFromAxisAngle(_b.set(1, 0, 0), ang).multiply(new THREE.Quaternion().setFromAxisAngle(Y, -0.36));
    const alvo = _b.set(g.x, 0.012, g.z).applyQuaternion(_q), la = _c.set(0, -0.062, -0.165).applyQuaternion(c.quaternion).add(c.position).sub(alvo);
    const perto = _a.set(0.075 + 0.05 * baixo, 0.225 - 0.075 * baixo, 0.195).lerp(la, boca).sub(this.torrada.root.position);
    r.position.set(-l, 0, l).lerp(perto, mao);
    r.position.y += Math.sin(Math.PI * mao) * 0.03;
    if (i) _q.multiply(new THREE.Quaternion().setFromAxisAngle(Y, Math.PI));
    r.quaternion.identity().slerp(_q, mao);
  }
  /** pega pela casca: dedos juntos por baixo, dedão deitado em cima */
  private naMao(m: Metade, dir: (x: number, y: number, z: number, q?: THREE.Quaternion) => V3): HandP {
    const g = this.pega, F = this.quadroNa(m), q = new THREE.Quaternion().setFromRotationMatrix(F), s = Math.sin(g.abraca), c = Math.cos(g.abraca), h = this.torrada.altura / 2, k = g.curl;
    const tri: Sdf = (x, y, z) => Math.max(caixa(x, y - h, z, 0.0585, h + 0.0004, 0.0585, 0.005), (x - z) / Math.SQRT2);
    return {
      at: this.maos.dentro(new THREE.Vector3(...g.at).applyMatrix4(F)).toArray(), dir: dir(g.d[0] * c, -s, g.d[1] * c, q), palm: dir(g.d[0] * s, c, g.d[1] * s, q),
      elbow: [-0.85, -0.9, -0.2], curl: [k, k, k, k, k], fan: 0, hold: 0.9, dedao: g.dedao, forma: presa(F.clone().invert().multiply(this.maos.root.matrixWorld), tri),
    };
  }
  private solta(n: number, de: THREE.Vector3): void {
    for (let i = 0; i < n; i++) this.migalha.push({ p: de.clone().add(_c.set((Math.random() - 0.5) * 0.06, 0.004, (Math.random() - 0.5) * 0.04)), v: new THREE.Vector3((Math.random() - 0.5) * 0.12, 0.05, (Math.random() - 0.5) * 0.12), vivo: true });
    this.migalha.splice(0, Math.max(0, this.migalha.length - 60));
  }
  private cai(dt: number): void {
    this.migalha.forEach((g, i) => {
      if (g.vivo) {
        g.v.y -= 9.8 * dt;
        g.p.addScaledVector(g.v, dt);
        const y = Math.hypot(g.p.x - PRATO.x, g.p.z - PRATO.z) < 0.095 ? 0.0066 : 0.001;
        if (g.p.y < y) (g.p.y = y), (g.vivo = false);
      }
      this.farelo.setMatrixAt(i, _m.makeScale(1, 0.7, 1).setPosition(g.p));
    });
    this.farelo.count = this.migalha.length;
    this.farelo.instanceMatrix.needsUpdate = true;
  }
  /* ---------------- mãos ---------------- */
  private mostraMaos(dt: number): void {
    const { maos } = this;
    // o corpo se inclina junto: sem isso o braço não alcança a chapa
    this.corpo.position.set(OLHO.x - 0.13 * this.perto, OLHO.y - 0.03 - 0.03 * this.perto, OLHO.z + 0.03 - 0.27 * this.perto);
    maos.segue(this.corpo, 0, 0);
    const inv = maos.root.quaternion.clone().invert();
    const dir = (x: number, y: number, z: number, q?: THREE.Quaternion): V3 => {
      const v = new THREE.Vector3(x, y, z);
      if (q) v.applyQuaternion(q);
      return v.applyQuaternion(inv).toArray();
    };
    const no = (v: THREE.Vector3): V3 => maos.dentro(v).toArray();
    let R: HandP | null = null, L: HandP | null = null, firme = false;
    const o = this.dedo?.tem === 'fatia' ? this.dedo.p!.mesh : this.dedo?.tem === 'torrada' ? this.torrada.root : this.voo?.o;
    const come = this.fase === 'come' || this.fase === 'vai';
    if (come && this.na) {
      R = this.naMao(this.na, dir);
      if (this.pegou) {
        const c = this.lat.lata, cen = no(c.localToWorld(new THREE.Vector3(0, 0.056, 0)));
        L = { at: cen, dir: [-0.75, 0.12, 0.62], palm: [-0.62, 0, -0.75], elbow: [0.85, -0.8, -0.2], curl: [0.3, 0.4, 0.42, 0.44, 0.46], fan: 0, hold: 1, bar: { c: cen, t: dir(0, 1, 0, c.quaternion), rim: 0.0335 } };
      }
    } else if (this.fase === 'corta' && this.corte > 0) {
      const f = this.faca;
      f.updateMatrixWorld(true);
      const c = no(f.localToWorld(new THREE.Vector3(0, 0.0115, 0.128)));
      firme = true;
      R = { at: c, dir: dir(0.45, -0.4, -0.8), palm: dir(-0.3, -0.9, 0.2), elbow: [-0.8, -0.6, -0.3], curl: [0.4, 0.7, 0.75, 0.78, 0.8], fan: 0, hold: 1, bar: { c, t: dir(0, 0, -1, f.quaternion), rim: 0.0095 } };
    } else if (o) {
      const p = o.position;
      if (this.pano) {
        // fatia mole deitada por cima dos dedos, palma para cima; largou, a mão sai por baixo
        if (!this.pano.solto) {
          const l = maos.root.worldToLocal(_b.copy(p)), h = l.y - 0.003, z0 = l.z - 0.026, g = this.sobMao;
          R = { at: no(_a.set(p.x + g.at[0], p.y + g.at[1], p.z + g.at[2])), dir: dir(-1, 0.04, 0), palm: dir(0.04, 1, 0), elbow: [-0.9, -0.5, -0.3], curl: g.curl, fan: 0, hold: g.hold, dedao: g.dedao, forma: (x, y, z) => (z < z0 ? Math.hypot(x - l.x + g.rolo[0], y - h - g.rolo[1]) - g.rolo[2] : h - y) };
        }
      } else R = { at: no(_a.set(p.x + 0.142, p.y + this.torrada.altura + 0.024, p.z + 0.058)), dir: dir(-0.88, -0.1, -0.42), palm: dir(-0.18, -1, 0.12), elbow: [-0.85, -0.5, -0.3], curl: [0.5, 0.07, 0.06, 0.08, 0.1], fan: 0.2, hold: 0 };
    } else if (this.dedo?.tem === 'tampa' || (this.fase === 'assa' && this.chapa.k > 0.02 && this.quer !== this.chapa.k) || (this.fase === 'fecha' && this.quer < this.chapa.k)) {
      const c = no(this.chapa.puxador().add(_b.set(0.05, 0, 0))), k = this.chapa.k;
      firme = true;
      R = { at: c, dir: dir(-0.12, -0.15 + 0.7 * k, -1), palm: dir(0, -1, 0.15 - 0.7 * k), elbow: [-0.7, -0.8, -0.2], curl: [0.4, 0.7, 0.75, 0.78, 0.8], fan: 0, hold: 1, bar: { c, t: dir(-1, 0, 0), rim: 0.0108 } };
    }
    R ??= { at: no(_a.set(0.3, 0.045, 0.27)), dir: dir(-0.55, -0.2, -0.8), palm: dir(-0.2, -1, 0), elbow: [-0.8, -0.6, -0.3], curl: [0.25, 0.3, 0.35, 0.4, 0.45], fan: 0.1, hold: 0 };
    L ??= Maos.folga(1);
    // a mão viaja até o lugar novo em vez de saltar; a pega firme só vale quando chegou
    const anda = (de: HandP | null, para: HandP): HandP => {
      const q: HandP = { ...para, hold: 0, bar: undefined, forma: undefined };
      if (para.bar) q.at = [para.at[0], para.at[1] - 0.07 * para.dir[1] + 0.01, para.at[2] - 0.075 * para.dir[2]];
      return de ? { ...maos.mistura(de, q, 1 - Math.exp(-dt * (come ? 16 : 11))), hold: 0 } : q;
    };
    this.R = anda(this.R, R);
    this.L = anda(this.L, L);
    const longe = (a: HandP, b: HandP): number => Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1], a.at[2] - b.at[2]);
    const rR = this.fase === 'come' || (!!this.pano && !this.pano.solto && longe(this.R, R) < 0.06) || (firme && this.dedo?.tem !== 'fatia' && longe(this.R, R) < 0.17);
    maos.poe(come && this.pegou ? (longe(this.L, L) < 0.15 ? L : this.L) : null, rR ? R : this.R);
  }
  /* ---------------- guia ---------------- */
  private guia(W: number, H: number): void {
    const T = this.torrada, l = this.alvos();
    const sugere = this.fase === 'monta' ? (this.proxima() ?? 'torrada') : this.fase === 'tira' || this.fase === 'corta' ? 'torrada' : l[0]?.id;
    const a = l.find((q) => q.id === sugere), livre = !this.voo && !this.dedo && !this.auto && !this.acabou;
    const espera = this.fase === 'assa' && this.b < 0.84;
    this.parado = livre && !espera ? this.parado + 1 / 60 : 0;
    // o anel só aparece quando a pessoa para um instante sem saber o que fazer
    const on = this.parado > 0.7 && !!a;
    this.anel.style.display = on ? '' : 'none';
    if (on) {
      const s = this.naTela(a.p);
      this.anel.style.left = `${((s.x + 1) / 2) * W}px`;
      this.anel.style.top = `${((1 - s.y) / 2) * H}px`;
    }
    const d = this.auto ? '' : this.fase === 'monta' ? (T.temPao && T.camadas.length > 1 ? t('ouro.l.pronto', 'Toque na torrada para levar à chapa') : t('ouro.l.monta', 'Toque nos ingredientes')) : this.fase === 'leva' ? t('ouro.l.leva', 'Leve para a chapa') : this.fase === 'fecha' ? t('ouro.l.fecha', 'Baixe a tampa')
      : this.fase === 'assa' ? (Math.max(...T.notas(this.a, this.b)) > 1.2 ? t('ouro.l.queima', 'Está queimando!') : espera ? t('ouro.l.espera', 'Espere a luz verde') : t('ouro.l.abre', 'No ponto: abra')) : this.fase === 'tira' ? t('ouro.l.tira', 'Tire para o prato') : this.fase === 'corta' ? t('ouro.l.corta', 'Corte ao meio') : this.fase === 'come' && T.mordidas < 2 && !this.bebeu ? t('ouro.l.come', 'Torrada morde, lata bebe') : '';
    if (d !== this.dica.textContent) this.dica.textContent = d;
  }
  fecha(): void {
    if (this.morto) return;
    this.morto = true;
    const T = this.torrada, r = T.camadas.length ? { ponto: ponto(...T.notas(this.a, this.b)), partes: T.recheios, comeu: Math.min(1, T.mordidas / (DENTES * 2)), bebeu: this.bebeu } : null;
    this.el.remove();
    this.maos?.dispose();
    this.lat.dispose();
    T.dispose();
    this.scene.traverse((o) => {
      (o as THREE.Mesh).geometry?.dispose();
      const s = o as THREE.DirectionalLight;
      if (s.isDirectionalLight) s.shadow.map?.dispose();
    });
    this.o.renderer.shadowMap.needsUpdate = true;
    this.o.fim(r);
  }
}

/* ============================================================
 *  CENA DO TUBO — só desenha: recebe posição, giro e anéis já interpolados e não decide nada do jogo.
 *  Tudo é criado uma vez (8 anéis de reserva, moedas instanciadas, uma esteira de malha) e reaproveitado.
 * ============================================================ */
import * as THREE from 'three';
import { settingsFor, type Tier } from '../../core/quality';
import { GpuParticles } from '../../3d/gfx/particles';
import { Post } from '../../3d/gfx/post';
import { gfxQ } from '../../3d/gfx/quality';
import { setNatureTier } from '../../3d/nature/tier';
import { natureMat, windTime } from '../../3d/nature/wind';
import { Caminho, novoQuadro } from './caminho';
import { Esteira } from './malha';
import { fazEnfeites, geoPortal, matPelicula, type Enfeite, type Peca } from './enfeites';
import { materialDoTubo, PERIODO, poeBioma, type TuboUniforms } from './material';
import { Descedor, geoArco, geoColar, geoMoeda, geoParede, matBolha, type Mat } from './pecas';
import { ARCOS, CORPO, PAREDES, RAIO, volta, type Anel } from './regras';
import { ZONES } from './zones';

/** metros de tubo à frente e atrás da câmera */
const FRENTE = 118;
const ATRAS = 9;
const NA = 8;
const NM = 48;
const NP = 40;
/** enfeites de cada forma ao mesmo tempo, e quantos por anel */
const NE = 28;
const EPA = [3, 4, 5, 6];
const NB = 5;
/** sorteio fixo por número (o enfeite do anel 12 é sempre o mesmo) */
const sorte = (a: number, b: number): number => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const suave = (a: number, b: number, x: number): number => {
  x = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return x * x * (3 - 2 * x);
};

export interface Quadro3 {
  s: number;
  a: number;
  /** giro da câmera em volta do tubo */
  rola: number;
  vel: number;
  tomba: number;
  vira: number;
  amassa: number;
  tonto: number;
  salto: number;
  escudo: number;
  turbo: number;
  treme: number;
  aneis: readonly Anel[];
  parado: boolean;
  /** próximo acontecimento do bioma (metro) */
  evento: number;
}

interface VistaAnel {
  g: THREE.Group;
  roda: THREE.Group;
  paredes: THREE.Mesh[];
  arco: THREE.Mesh;
  anel: Anel | null;
  estica: number;
}

const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _v = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _c = new THREE.Color();
const _qt = new THREE.Quaternion();
const _e = new THREE.Euler();

export class Cena {
  readonly r: THREE.WebGLRenderer;
  readonly via = new Caminho();
  readonly cam = new THREE.PerspectiveCamera(64, 2, 0.12, 200);
  readonly esteira: Esteira;
  private cena = new THREE.Scene();
  private u: TuboUniforms;
  private matTubo: THREE.Material;
  private post: Post | null = null;
  readonly fx: GpuParticles;
  private heroi: Descedor;
  private sol = new THREE.DirectionalLight('#fff', 2);
  private hemi = new THREE.HemisphereLight('#fff', '#888', 1);
  private luzAtras = new THREE.DirectionalLight('#fff', 0.45);
  private vistas: VistaAnel[] = [];
  private geoP: THREE.BufferGeometry[] = [];
  private geoA: THREE.BufferGeometry[] = [];
  private moedas: THREE.InstancedMesh;
  private bolhas: THREE.Mesh[] = [];
  private lixo: { dispose(): void }[] = [];
  private q = novoQuadro();
  private q2 = novoQuadro();
  private t = 0;
  private solOlho = 1;
  foco: { x: number; y: number } | null = null;
  private W = 1;
  private H = 1;
  private cores = ZONES.map((z) => ({ a: new THREE.Color(z.a), b: new THREE.Color(z.b), alto: new THREE.Color(z.alto), hor: new THREE.Color(z.hor), mar: new THREE.Color(z.mar), luz: new THREE.Color(z.luz), sol: new THREE.Color(z.sol) }));
  /** bioma (posição em ZONES) em cada ponto do tubo, e o próximo portal a partir dele */
  biomaEm: (s: number) => number = () => 0;
  portalDepois: (s: number) => number = () => 1e9;
  private enfeites: Enfeite[] = [];
  private pecas: THREE.InstancedMesh[][] = [];
  private conta: number[][] = [];
  private bichos: THREE.InstancedMesh[] = [];
  private lados = [-1, -1];
  private portal = new THREE.Group();
  private aro!: THREE.Mesh;
  private pelicula = matPelicula();
  private ar = 0;
  // pedaços de parede estourada: posição, velocidade, giro (sem criar nada na hora)
  private pedacos: THREE.InstancedMesh;
  private pd = new Float32Array(NP * 11);
  private pi = 0;
  private pVivos = 0;

  constructor(
    readonly tela: HTMLCanvasElement,
    readonly tier: Tier,
  ) {
    const st = settingsFor(tier);
    const comPost = tier >= 3;
    this.r = new THREE.WebGLRenderer({ canvas: tela, antialias: st.antialias && !comPost, powerPreference: 'high-performance', alpha: false, stencil: false });
    this.r.toneMapping = THREE.ACESFilmicToneMapping;
    this.r.toneMappingExposure = 0.95;
    this.r.info.autoReset = true;
    const gq = gfxQ(tier);
    if (comPost) this.post = new Post(this.r, gq, { bloom: 0.1, bloomThreshold: 2.6, motionBlur: 0, vignette: 0.26 });
    const rico = tier >= 2;
    const det = [0.6, 0.75, 1, 1.35][tier];

    const { mat, u } = materialDoTubo(tier);
    this.matTubo = mat;
    this.u = u;
    this.esteira = new Esteira(this.via, [36, 48, 72, 96][tier], FRENTE + ATRAS + 2, (s, a, b) => {
      const c = this.cores[this.biomaEm(s)];
      a.copy(c.a);
      b.copy(c.b);
    });
    const tubo = new THREE.Mesh(this.esteira.geo, mat);
    tubo.frustumCulled = false;
    this.cena.add(tubo);
    this.cena.fog = new THREE.Fog('#fff', 58, FRENTE - 6);
    this.cena.background = new THREE.Color('#fff');
    this.cena.add(this.sol, this.sol.target, this.hemi, this.luzAtras, this.luzAtras.target);

    const M: Mat = (o) => {
      const p = { color: o.cor ?? '#ffffff', vertexColors: !!o.vert, emissive: new THREE.Color(o.brilho ?? '#000000'), emissiveIntensity: o.forca ?? 1 };
      const m = rico ? new THREE.MeshStandardMaterial({ ...p, roughness: o.liso ?? 0.4, metalness: o.metal ?? 0, envMapIntensity: 0.55 }) : new THREE.MeshLambertMaterial(p);
      this.lixo.push(m);
      return m;
    };
    const mParede = M({ vert: true, liso: 0.27 });
    const mArco = M({ vert: true, liso: 0.3, brilho: '#0b7a30', forca: 0.55 });
    const mColar = M({ cor: '#f3f6fa', liso: 0.3 });
    this.geoP = PAREDES.map((w) => geoParede(w, det));
    this.geoA = ARCOS.map((w) => geoArco(w, det));
    const gColar = geoColar(det);
    for (let i = 0; i < NA; i++) {
      const g = new THREE.Group();
      const roda = new THREE.Group();
      const paredes = [0, 1].map(() => new THREE.Mesh(this.geoP[0], mParede));
      const arco = new THREE.Mesh(this.geoA[0], mArco);
      roda.add(...paredes, arco);
      g.add(roda, new THREE.Mesh(gColar, mColar));
      g.visible = false;
      g.matrixAutoUpdate = false;
      this.cena.add(g);
      this.vistas.push({ g, roda, paredes, arco, anel: null, estica: 0 });
    }
    const gm = geoMoeda(det);
    this.moedas = new THREE.InstancedMesh(gm, M({ vert: true, liso: 0.24, metal: rico ? 0.55 : 0, brilho: '#7a4a00', forca: 0.5 }), NM);
    this.moedas.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.moedas.frustumCulled = false;
    this.moedas.count = 0;
    this.cena.add(this.moedas);
    const gp = new THREE.SphereGeometry(0.3, 14, 10).scale(1, 0.62, 0.8);
    this.pedacos = new THREE.InstancedMesh(gp, M({ liso: 0.3 }), NP);
    this.pedacos.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.pedacos.frustumCulled = false;
    this.pedacos.count = 0;
    for (let i = 0; i < NP; i++) this.pedacos.setColorAt(i, _c.set(i % 2 ? '#fff4f0' : '#e0142f'));
    this.cena.add(this.pedacos);
    const mB = matBolha(0.5);
    this.lixo.push(mB);
    const gB = new THREE.SphereGeometry(0.62, 24, 16);
    const gE = new THREE.IcosahedronGeometry(0.26, 0);
    const mE = M({ cor: '#ffffff', liso: 0.2, brilho: '#6fd0ff', forca: 0.6 });
    for (let i = 0; i < 2; i++) {
      const b = new THREE.Mesh(gB, mB);
      b.add(new THREE.Mesh(gE, mE));
      b.visible = false;
      this.cena.add(b);
      this.bolhas.push(b);
    }
    // enfeites dos 10 biomas: tudo pronto (e já na placa de vídeo) antes da partida
    setNatureTier(tier);
    this.enfeites = fazEnfeites(det, tier);
    const mPlanta = natureMat();
    const inst = (p: Peca, max: number) => {
      const m = new THREE.InstancedMesh(p.geo, p.planta ? mPlanta : M({ vert: true, liso: 0.42, brilho: p.brilho, forca: p.forca }), max);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.count = 0;
      m.visible = false;
      this.cena.add(m);
      this.lixo.push(m, p.geo);
      return m;
    };
    for (const e of this.enfeites) {
      this.pecas.push(e.pecas.map((p) => inst(p, NE)));
      this.conta.push(e.pecas.map(() => 0));
      this.bichos.push(inst(e.bicho, NB));
    }
    const gPo = geoPortal(det);
    const gPe = new THREE.CircleGeometry(RAIO, 48);
    this.aro = new THREE.Mesh(gPo, M({ vert: true, liso: 0.25, brilho: '#ffffff', forca: 0.16 }));
    this.portal.add(this.aro, new THREE.Mesh(gPe, this.pelicula));
    this.portal.matrixAutoUpdate = false;
    this.portal.visible = false;
    this.cena.add(this.portal);
    this.lixo.push(gPo, gPe, this.pelicula, mPlanta);
    this.heroi = new Descedor(M, det);
    this.raizHeroi.add(this.heroi.raiz);
    this.raizHeroi.matrixAutoUpdate = false;
    this.cena.add(this.raizHeroi);
    this.fx = new GpuParticles(gq, { max: [160, 260, 480, 800][tier] });
    this.cena.add(this.fx.object);
    this.lixo.push(gColar, gm, gp, gB, gE, mat, u.uN.value, ...this.geoP, ...this.geoA, this.moedas, this.pedacos);
    if (rico) this.ambiente();
  }
  private raizHeroi = new THREE.Group();

  /** reflexo do ambiente: dentro de um tubo claro, com as janelas acesas em cima */
  private ambiente(): void {
    const s = new THREE.Scene();
    const casca = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: 'varying vec3 p; void main(){ vec3 d = normalize(p); float t = d.y*.5+.5; vec3 c = mix(vec3(.30,.27,.25), vec3(.62,.66,.72), t); float j = smoothstep(.22,.3,d.y-.55+.0*d.x)*smoothstep(.75,.6,abs(d.x)); c += vec3(3.2,3.3,3.5)*j; c += vec3(1.1,1.0,.85)*smoothstep(.90,.97,abs(d.z)); gl_FragColor = vec4(c,1.); }',
    }));
    s.add(casca);
    const pm = new THREE.PMREMGenerator(this.r);
    const rt = pm.fromScene(s, 0.02);
    this.cena.environment = rt.texture;
    pm.dispose();
    casca.geometry.dispose();
    casca.material.dispose();
    this.lixo.push(rt);
  }

  tamanho(w: number, h: number): void {
    this.W = w;
    this.H = h;
    const pr = Math.min(window.devicePixelRatio || 1, settingsFor(this.tier).pr3d);
    this.r.setPixelRatio(pr);
    this.r.setSize(w, h, false);
    this.post?.setSize(w, h, pr);
    this.cam.aspect = w / h;
    this.fx.viewportHeight = h * pr;
  }

  /** no meio da partida só a resolução acompanha o nível (o resto troca na próxima) */
  escala(tier: Tier): void {
    const pr = Math.min(window.devicePixelRatio || 1, settingsFor(tier).pr3d, settingsFor(this.tier).pr3d);
    this.r.setPixelRatio(pr);
    this.post?.setSize(this.W, this.H, pr);
  }

  /** compila os programas antes da partida (nada compila no meio da descida) */
  async prepara(): Promise<void> {
    const vis = this.vistas.map((v) => v.g.visible);
    for (const v of this.vistas) v.g.visible = true;
    for (const b of this.bolhas) b.visible = true;
    this.heroi.bolha.visible = true;
    this.moedas.count = this.pedacos.count = 1;
    const todos = [...this.pecas.flat(), ...this.bichos];
    for (const m of todos) {
      m.count = 1;
      m.visible = true;
      m.setMatrixAt(0, _m.makeScale(0, 0, 0));
    }
    this.portal.visible = true;
    try {
      await this.r.compileAsync(this.cena, this.cam);
    } catch {
      /* compila ao desenhar */
    }
    if (!this.solto) this.r.render(this.cena, this.cam); // manda as formas para a placa agora, e não na 1ª vez que aparecem
    for (const m of todos) {
      m.count = 0;
      m.visible = false;
    }
    this.portal.visible = false;
    this.vistas.forEach((v, i) => (v.g.visible = vis[i]));
    for (const b of this.bolhas) b.visible = false;
  }

  /** matriz de um ponto preso na parede do tubo: x = para a direita de quem desce, y = para o centro, -z = frente */
  private naParede(s: number, a: number, r: number, out: THREE.Matrix4): THREE.Matrix4 {
    const q = this.via.em(s, this.q2);
    const sa = Math.sin(a);
    const ca = Math.cos(a);
    _y.set(-(q.rx * sa - q.ux * ca), -(q.ry * sa - q.uy * ca), -(q.rz * sa - q.uz * ca));
    _x.set(q.rx * ca + q.ux * sa, q.ry * ca + q.uy * sa, q.rz * ca + q.uz * sa);
    _z.set(-q.tx, -q.ty, -q.tz);
    out.makeBasis(_x, _y, _z);
    out.setPosition(q.x - _y.x * r, q.y - _y.y * r, q.z - _y.z * r);
    return out;
  }
  ponto(s: number, a: number, r: number, out: THREE.Vector3): THREE.Vector3 {
    return out.setFromMatrixPosition(this.naParede(s, a, r, _m2));
  }

  /** a parede estoura em gomos que voam para a frente e caem */
  estoura(g: Anel, vel: number): void {
    const v = this.vistas.find((k) => k.anel === g);
    if (v) for (const p of v.paredes) p.visible = false;
    let n = 0;
    for (const p of g.paredes) {
      const L = PAREDES[p.w];
      const k = Math.min(NP / 2, Math.round(L * 7));
      for (let i = 0; i < k && n < NP; i++, n++) {
        const a = p.a + ((i + 0.5) / k - 0.5) * L;
        const r = 1.9 + Math.random() * 2;
        this.ponto(g.s, a, r, _v);
        const q = this.q2;
        const o = this.pi * 11;
        this.pi = (this.pi + 1) % NP;
        const f = vel * (0.75 + Math.random() * 0.8);
        const lx = (Math.random() - 0.5) * 7;
        const ly = (Math.random() - 0.2) * 7;
        this.pd.set([_v.x, _v.y, _v.z, q.tx * f + q.rx * lx + q.ux * ly, q.ty * f + q.ry * lx + q.uy * ly, q.tz * f + q.rz * lx + q.uz * ly, Math.random() * 6, Math.random() * 6, 1.5 + Math.random() * 0.6, 0.8 + Math.random() * 0.8, 0], o);
      }
      this.ponto(g.s, p.a, 3, _v);
      this.fx.burst('foam', _v, { count: 8, speed: 2.4, size: 1.3 });
    }
    this.pVivos = 2.4;
  }
  /** passou no arco: ele estica e solta espuma */
  festeja(g: Anel): void {
    const v = this.vistas.find((k) => k.anel === g);
    if (v) v.estica = 1;
  }
  respinga(s: number, a: number, n: number, forca: number): void {
    const q = this.ponto(s, a, RAIO - 0.2, _v) && this.q2;
    this.fx.burst('splash', _v, { count: n, speed: forca, size: 1.5, vel: { x: q.tx * 8, y: q.ty * 8, z: q.tz * 8 } });
  }
  faisca(s: number, a: number, r: number, cor: string, n: number, vel: number): void {
    const q = this.ponto(s, a, r, _v) && this.q2;
    this.fx.burst('sparks', _v, { count: n, color: cor, size: 1.6, speed: 0.7, vel: { x: q.tx * vel, y: q.ty * vel, z: q.tz * vel } });
  }

  private gotas = 0;
  desenha(f: Quadro3, dt: number): void {
    this.t += dt;
    const { u } = this;
    // esteira: reescreve só as fileiras que ficaram para trás
    this.esteira.leva(f.s - ATRAS);
    const s0 = Math.floor((f.s - ATRAS) / PERIODO) * PERIODO;
    u.uS0.value = s0;
    u.uT.value = this.t % 960;

    // biomas dos dois lados do próximo portal (a parede troca exatamente embaixo do anel)
    const sp = this.portalDepois(f.s - ATRAS);
    const iA = this.biomaEm(f.s - ATRAS);
    const iB = this.biomaEm(sp + 1);
    if (this.lados[0] !== iA) poeBioma(u, 0, (this.lados[0] = iA));
    if (this.lados[1] !== iB) poeBioma(u, 1, (this.lados[1] = iB));
    u.uBS.value = Math.min(1e4, sp - s0);
    u.uAnd.value = (f.s * 0.0011) % 1;
    windTime.value = this.t;
    const A = this.cores[iA];
    const B = this.cores[iB];
    const k = suave(sp - 7, sp + 7, f.s);
    const zA = ZONES[iA];
    const zB = ZONES[iB];
    const fs = zA.fs + (zB.fs - zA.fs) * k;
    const fl = zA.fl + (zB.fl - zA.fl) * k;
    u.uSolC.value.copy(A.sol).lerp(B.sol, k).multiplyScalar(2.7 * fs);
    const fog = this.cena.fog as THREE.Fog;
    fog.color.copy(A.luz).lerp(B.luz, suave(sp - 95, sp - 25, f.s));
    (this.cena.background as THREE.Color).copy(fog.color);
    u.uRef.value.copy(A.b).lerp(B.b, k).lerp(_c.set('#ffffff'), 0.55).multiplyScalar(this.tier >= 2 ? 0.2 : 0.3);
    this.hemi.color.copy(A.hor).lerp(B.hor, k).lerp(_c.set('#ffffff'), 0.68);
    this.hemi.groundColor.copy(A.b).lerp(B.b, k).lerp(_c.set('#8a8a9a'), 0.3).multiplyScalar(0.6);
    this.hemi.intensity = (this.tier >= 2 ? 0.95 : 1.75) * fl;
    this.poePortal(f, sp, iB);

    // câmera: atrás do Bloop, do lado de dentro, girando com ele (o tubo inteiro parece rodar)
    const q = this.via.em(f.s, this.q);
    const w = u.uSolW.value;
    u.uSolL.value.set(w.x * q.rx + w.y * q.ry + w.z * q.rz, w.x * q.ux + w.y * q.uy + w.z * q.uz, w.x * q.tx + w.y * q.ty + w.z * q.tz);
    const larg = this.W / this.H;
    const tras = larg < 1 ? 8.2 : 6.6;
    this.naParede(f.s - tras, f.rola, 0.75, _m);
    this.cam.position.setFromMatrixPosition(_m);
    _y.setFromMatrixColumn(_m, 1);
    this.cam.up.copy(_y);
    this.ponto(f.s + 10, f.rola, 1.55, _v);
    this.cam.lookAt(_v);
    if (f.treme > 0.001) {
      this.cam.rotateX(Math.sin(this.t * 61) * 0.012 * f.treme);
      this.cam.rotateZ(Math.sin(this.t * 47) * 0.018 * f.treme);
    }
    const base = 60 + Math.min(12, (f.vel - 12) * 0.6) + f.turbo * 7;
    this.cam.fov = larg >= 1 ? base : Math.min(92, (2 * Math.atan(Math.tan((base * Math.PI) / 360) / Math.max(0.55, larg * 1.1)) * 180) / Math.PI);
    // no menu, o Bloop aparece no meio da janela da tela de início (e não atrás dos botões)
    if (this.foco) this.cam.setViewOffset(this.W, this.H, this.W / 2 - this.foco.x, this.H / 2 - this.foco.y, this.W, this.H);
    else if (this.cam.view) this.cam.clearViewOffset();
    this.cam.updateProjectionMatrix();

    // Bloop
    const h = this.heroi;
    this.naParede(f.s, f.a, RAIO - 0.02 - f.salto, this.raizHeroi.matrix);
    this.raizHeroi.matrixWorldNeedsUpdate = true;
    const mola = Math.sin(this.t * 11) * 0.012 * Math.min(1, f.vel / 15);
    h.raiz.position.y = 0.03 + mola;
    h.raiz.rotation.set(0.05, 0, -f.tomba * 0.2);
    h.anima(dt, this.t, f.tomba, f.vira, f.amassa, f.tonto);
    h.bolha.visible = f.escudo > 0;
    if (h.bolha.visible) h.bolha.scale.setScalar(f.escudo * (1 + Math.sin(this.t * 4) * 0.02));
    u.uH.value.set(f.a, f.s - s0, 0.68 / (1 + f.salto * 1.5), 0);

    // sol: o Bloop clareia quando passa embaixo de uma janela
    const L = u.uSolL.value;
    const jan = this.claridade(f.s, f.a, L);
    this.solOlho += (jan - this.solOlho) * Math.min(1, dt * 9);
    this.sol.color.copy(A.sol).lerp(B.sol, k);
    this.sol.intensity = 0.7 + 1.5 * this.solOlho * fs;
    _v.setFromMatrixPosition(this.raizHeroi.matrix);
    this.sol.target.position.copy(_v);
    this.sol.position.copy(_v).addScaledVector(w, 20);
    this.sol.target.updateMatrixWorld();
    // luz suave de quem olha (o lado virado para a câmera nunca fica preto)
    this.luzAtras.position.copy(this.cam.position);
    this.luzAtras.target.position.copy(_v);
    this.luzAtras.target.updateMatrixWorld();

    this.poeAneis(f, s0, dt);
    this.poePedacos(dt);
    this.poeEnfeites(f);
    this.poeBichos(f);
    this.poeAr(f, dt, f.s < sp ? iA : iB);

    // gotas saindo da boia
    if (!f.parado) {
      this.gotas += dt * f.vel * (Math.abs(volta(f.a)) < 0.75 ? 1.5 : 0.35) * settingsFor(this.tier).particleBudget;
      while (this.gotas > 1) {
        this.gotas--;
        const lado = Math.random() < 0.5 ? -1 : 1;
        this.ponto(f.s - 0.7, f.a + lado * 0.2, RAIO - 0.15, _v);
        const g = this.q2;
        this.fx.burst('splash', _v, { count: 1, speed: 0.55, size: 1.25, vel: { x: g.tx * f.vel * 0.72, y: g.ty * f.vel * 0.72 + 1, z: g.tz * f.vel * 0.72 } });
      }
    }
    if (f.turbo > 0.2 && !f.parado) {
      this.ponto(f.s - 0.6, f.a + (Math.random() - 0.5) * 0.3, RAIO - 0.6 - Math.random() * 0.6, _v);
      this.fx.burst('sparks', _v, { count: 1, size: 2, speed: 0.4, color: '#ffe27a', vel: { x: q.tx * f.vel * 0.5, y: q.ty * f.vel * 0.5, z: q.tz * f.vel * 0.5 } });
    }
    this.fx.light.copy(this.hemi.color);
    this.fx.update(dt, this.cam);

    if (this.post) this.post.render(this.cena, this.cam, dt);
    else this.r.render(this.cena, this.cam);
  }

  /** 0..1: quanto sol chega ao ponto (mesma conta da mancha de luz do material, só com a janela do teto) */
  private claridade(s: number, a: number, L: THREE.Vector3): number {
    const x = Math.sin(a) * (RAIO - CORPO);
    const y = -Math.cos(a) * (RAIO - CORPO);
    const b = x * L.x + y * L.y;
    const d = Math.max(0.02, L.x * L.x + L.y * L.y);
    const t = (-b + Math.sqrt(Math.max(0, b * b + d * (RAIO * RAIO - x * x - y * y)))) / d;
    const an = Math.atan2(x + L.x * t, -(y + L.y * t));
    const sm = ((((s + L.z * t) % 16) + 16) % 16) - 8;
    const da = (Math.PI - Math.abs(an)) * RAIO;
    return da < 2.4 && Math.abs(sm) < 5 ? 1 : 0;
  }

  private poeAneis(f: Quadro3, s0: number, dt: number): void {
    const { u } = this;
    // devolve os que ficaram para trás
    for (const v of this.vistas)
      if (v.anel && (v.anel.s < f.s - ATRAS - 2 || !f.aneis.includes(v.anel))) {
        v.anel = null;
        v.g.visible = false;
      }
    let nm = 0;
    let nb = 0;
    let ng = 0;
    let vaga = 1; // no máximo um anel entra em cena por quadro
    for (const b of this.bolhas) b.visible = false;
    for (const g of f.aneis) {
      if (g.s > f.s + FRENTE - 8) break;
      let v = this.vistas.find((k) => k.anel === g);
      if (!v && vaga > 0) {
        v = this.vistas.find((k) => !k.anel);
        if (v) {
          vaga--;
          v.anel = g;
          v.estica = 0;
          v.g.visible = true;
          v.arco.geometry = this.geoA[g.arco];
          v.arco.rotation.z = g.c;
          v.paredes.forEach((m, i) => {
            const p = g.paredes[i];
            m.visible = !!p && !g.quebrou;
            if (p) {
              m.geometry = this.geoP[p.w];
              m.rotation.z = p.a;
            }
          });
          const q = this.via.em(g.s, this.q2);
          v.g.matrix.makeBasis(_x.set(q.rx, q.ry, q.rz), _y.set(q.ux, q.uy, q.uz), _z.set(-q.tx, -q.ty, -q.tz)).setPosition(q.x, q.y, q.z);
          v.g.matrixWorldNeedsUpdate = true;
        }
      }
      const falta = g.s - f.s;
      const giro = falta > 0 ? g.gira * falta : 0;
      if (v) {
        v.roda.rotation.z = giro;
        v.estica = Math.max(0, v.estica - dt * 2.2);
        const e = 1 + Math.sin((1 - v.estica) * 14) * v.estica * 0.05;
        v.arco.scale.set(e, e, 1);
      }
      if (ng < 3 && falta > -1.6) u.uG.value[ng++].set(g.s - s0, volta(g.c + giro), ARCOS[g.arco], 1);
      for (const it of g.itens) {
        if (it.pego || it.s < f.s - 6 || it.s > f.s + 80) continue;
        if (it.escudo) {
          const b = this.bolhas[nb++];
          if (!b) continue;
          b.visible = true;
          this.ponto(it.s, it.a, RAIO - 0.95, b.position);
          b.children[0].rotation.set(this.t * 1.3, this.t * 1.7, 0);
        } else if (nm < NM) {
          this.naParede(it.s, it.a, RAIO - 0.85 - Math.sin(this.t * 3 + it.s) * 0.06, _m);
          _m.multiply(_m2.makeRotationY(this.t * 2.6 + it.s * 0.35)).scale(_v.set(1.25, 1.25, 1.25));
          this.moedas.setMatrixAt(nm++, _m);
        }
      }
    }
    for (; ng < 3; ng++) u.uG.value[ng].w = 0;
    this.moedas.count = nm;
    if (nm) this.moedas.instanceMatrix.needsUpdate = true;
  }

  private poePortal(f: Quadro3, sp: number, prox: number): void {
    const v = (this.portal.visible = sp - f.s < FRENTE - 6);
    if (!v) return;
    const q = this.via.em(sp, this.q2);
    this.portal.matrix.makeBasis(_x.set(q.rx, q.ry, q.rz), _y.set(q.ux, q.uy, q.uz), _z.set(-q.tx, -q.ty, -q.tz)).setPosition(q.x, q.y, q.z);
    this.portal.matrixWorldNeedsUpdate = true;
    this.aro.rotation.z = this.t * 0.7;
    const p = this.pelicula.uniforms;
    p.uT.value = this.t;
    p.uC.value.copy(this.cores[prox].luz);
    // some antes de encostar na câmera: nunca vira um clarão na tela
    p.uF.value = suave(2, 12, sp - f.s);
  }

  /** peças presas na parede, sempre longe do arco; as que ficariam no caminho do Bloop se abaixam para ele passar */
  private poeEnfeites(f: Quadro3): void {
    for (const c of this.conta) c.fill(0);
    const por = EPA[this.tier];
    for (const g of f.aneis) {
      if (g.s > f.s + 88) break;
      for (let j = 0; j < por; j++) {
        const s = g.s - 4.5 - ((j + sorte(g.idx, j) * 0.7) / por) * 17;
        if (s < f.s - 5) continue;
        const b = this.biomaEm(s);
        if (Math.abs(this.portalDepois(s) - s) < 2.4 || Math.abs(this.portalDepois(s - 2.4) - s) < 2.4) continue;
        const e = this.enfeites[b];
        const t = Math.floor(sorte(j, g.idx + 9) * e.pecas.length);
        const n = this.conta[b][t];
        if (n >= NE) continue;
        this.conta[b][t]++;
        const lado = j % 2 ? 1 : -1;
        const a = g.c + lado * (1.05 + sorte(g.idx + 3, j * 5) * 1.75);
        const p = e.pecas[t];
        let k = p.esc[0] + (p.esc[1] - p.esc[0]) * sorte(j + 17, g.idx);
        const ds = s - f.s;
        const da = Math.abs(volta(a - f.a));
        const abaixa = (1 - suave(0.32, 0.62, da)) * (1 - suave(1.5, 6, ds)) * suave(-4, -1.5, ds);
        k *= suave(88, 70, ds);
        this.naParede(s, a, RAIO + 0.03, _m);
        _m.multiply(_m2.makeRotationY(sorte(g.idx, j + 31) * (p.planta ? 6 : 1.4) - (p.planta ? 0 : 0.7)));
        _m.scale(_v.set(k * (1 + abaixa * 0.25), k * (1 - abaixa * 0.9), k * (1 + abaixa * 0.25)));
        this.pecas[b][t].setMatrixAt(n, _m);
      }
    }
    for (let b = 0; b < this.pecas.length; b++)
      for (let t = 0; t < this.pecas[b].length; t++) {
        const m = this.pecas[b][t];
        m.count = this.conta[b][t];
        m.visible = m.count > 0;
        if (m.visible) m.instanceMatrix.needsUpdate = true;
      }
  }

  /** o bando do acontecimento passa pelo lado oposto ao do Bloop: enfeita sem tapar o caminho */
  private poeBichos(f: Quadro3): void {
    const d = f.s - f.evento;
    const b = this.biomaEm(f.evento);
    for (let i = 0; i < this.bichos.length; i++) this.bichos[i].visible = i === b && d > -34 && d < 52;
    const m = this.bichos[b];
    if (!m.visible) return;
    const e = this.enfeites[b];
    const k = suave(-34, -22, d) * suave(52, 40, d) * e.bicho.esc[0];
    for (let i = 0; i < NB; i++) {
      const junto = e.jeito === 'junto';
      const s = junto ? f.s + 9 + i * 1.7 + Math.sin(this.t * 1.1 + i * 2) * 0.8 + Math.max(0, d - 30) * 0.9 : f.evento + 58 - (d + 34) * 0.55 + i * 5.5;
      const a = f.rola + Math.PI + (i - 2) * 0.42 + Math.sin(this.t * 1.3 + i * 1.7) * 0.22;
      this.naParede(s, a, 2.5 + Math.sin(this.t * 2.1 + i) * 0.25, _m);
      if (junto) _qt.setFromEuler(_e.set(Math.sin(this.t * 3 + i) * 0.12, Math.sin(this.t * 1.9 + i) * 0.3, Math.sin(this.t * (b === 2 ? 16 : 4) + i) * 0.28));
      else _qt.setFromEuler(_e.set(this.t * 2.4 + i, this.t * 1.7 + i * 2, 0));
      const kk = s > f.s + 1 ? k : 0;
      _m.multiply(_m2.compose(_v.set(0, 0, 0), _qt, _x.set(kk, kk, kk)));
      m.setMatrixAt(i, _m);
    }
    m.count = NB;
    m.instanceMatrix.needsUpdate = true;
  }

  /** o que voa no ar do bioma, sempre à frente e longe do meio */
  private poeAr(f: Quadro3, dt: number, b: number): void {
    if (f.parado) return;
    const { k, cor, n, tam } = this.enfeites[b].ar;
    this.ar += dt * n * settingsFor(this.tier).particleBudget;
    while (this.ar > 1) {
      this.ar--;
      const q = this.ponto(f.s + 10 + Math.random() * 16, Math.random() * 6.28, 1.5 + Math.random() * 2, _v) && this.q2;
      this.fx.burst(k, _v, { count: 1, color: cor, size: tam, speed: 0.2, vel: { x: q.tx * f.vel * 0.35, y: q.ty * f.vel * 0.35, z: q.tz * f.vel * 0.35 } });
    }
  }
  /** estouro de boas-vindas em volta do tubo: portal e acontecimento */
  festa(s: number, b: number, vel: number, forca = 1): void {
    const e = this.enfeites[b].festa;
    const n = Math.round(12 * forca * (0.4 + 0.6 * settingsFor(this.tier).particleBudget));
    for (let i = 0; i < n; i++) {
      const q = this.ponto(s + 5 + Math.random() * 5, (i / n) * 6.28, RAIO - 0.7, _v) && this.q2;
      this.fx.burst(e.k, _v, { count: 2, color: e.cor, size: 1.1, speed: 0.6, vel: { x: q.tx * vel * 0.8, y: q.ty * vel * 0.8, z: q.tz * vel * 0.8 } });
    }
  }
  /** pulo e tremida do acontecimento do bioma */
  jeitoDe(b: number): { pulo: number; treme: number } {
    return { pulo: this.enfeites[b].pulo, treme: this.enfeites[b].treme ?? 0 };
  }

  private poePedacos(dt: number): void {
    if (this.pVivos <= 0) {
      this.pedacos.count = 0;
      return;
    }
    this.pVivos -= dt;
    const d = this.pd;
    for (let i = 0; i < NP; i++) {
      const o = i * 11;
      const vida = (d[o + 8] -= dt);
      d[o + 4] -= 9 * dt;
      for (let k = 0; k < 3; k++) d[o + k] += d[o + 3 + k] * dt;
      d[o + 6] += dt * 7;
      d[o + 7] += dt * 5;
      const e = vida > 0 ? d[o + 9] * Math.min(1, vida * 2.5) : 0;
      _m.compose(_v.set(d[o], d[o + 1], d[o + 2]), _qt.setFromEuler(_e.set(d[o + 6], d[o + 7], 0)), _x.set(e, e, e));
      this.pedacos.setMatrixAt(i, _m);
    }
    this.pedacos.count = NP;
    this.pedacos.instanceMatrix.needsUpdate = true;
  }

  private solto = false;
  solta(): void {
    this.solto = true;
    this.heroi.solta();
    this.fx.dispose();
    this.post?.dispose();
    for (const l of this.lixo) l.dispose();
    this.esteira.geo.dispose();
    this.matTubo.dispose();
    this.cena.environment = null;
    this.r.dispose();
    this.r.forceContextLoss();
  }
}

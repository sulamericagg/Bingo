/* ============================================================
 *  OURO TRUCK — COZINHA DA CARRETA: sentado no banquinho, de frente para a caixa na lateral da carreta. A tampa desce presa nas
 *  correntes e vira mesa; fogareiro aceso, panela, lata. Atrás, por baixo e dos lados, o pátio na hora do jogo, sem parede.
 *  Mesma troca do `Salao` (fundo desfocado e reflexo); `mesa(cena)` monta o que fica de perto e `abre(t)` toca a chegada.
 *  Origem no meio do prato: a tampa aberta é y = 0, a carreta corre em x, a pessoa olha para −z.
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../../core/quality';
import { S as M } from '../../../3d/model/mats';
import { part } from '../../../3d/model/mb';
import { wheelMesh } from '../../../3d/model/parts';
import { pesado } from '../../../3d/road/cars';
import { CAIXA, caixaCozinha } from '../../../3d/vehicle/kit/cozinha';
import { acoInox, curva, Vapor } from './comida';
import { Junta, Salao, tela } from './salao';

export interface LadoO {
  /** cor da lataria do jogador */
  cor: string;
  /** hora do jogo, 0..24 */
  hora: number;
  /** já está no banquinho com o prato na mão: sem a chegada */
  sentado?: boolean;
  /** a chapa vai no lugar do fogareiro (lanche.ts) */
  lanche?: boolean;
}
/** o prato fica na mão, na altura do peito: a caixa e o chão ficam para a frente e para baixo dele */
export const RECUO = new THREE.Vector3(0, -0.27, -0.62);
const SOLO = -0.56;
/** dobradiça da tampa: a tampa vai daqui até perto do peito */
const DOBRA = -0.4;
let pedido: LadoO = { cor: '#2f6f8f', hora: 16 };
export interface Ceu {
  sol: THREE.Color;
  forca: number;
  alto: THREE.Color;
  baixo: THREE.Color;
  dir: THREE.Vector3;
  noite: number;
}
/** céu e sol pela hora: manhã e tarde douradas, meio-dia branco, noite azul */
export function ceu(h: number): Ceu {
  const y = Math.sin(((h - 6) / 12.5) * Math.PI), dia = Math.max(0, Math.min(1, (y + 0.06) / 0.2)), our = dia * Math.max(0, 1 - Math.max(0, y) / 0.75);
  const c = (a: number[], b: number[], k: number): THREE.Color => new THREE.Color(...(a.map((v, i) => v + (b[i] - v) * k) as [number, number, number]));
  const s = h < 12.2 ? 1 : -1;
  return {
    sol: c([1, 0.95, 0.86], [1, 0.68, 0.38], our), forca: 0.12 + 3.6 * dia, noite: 1 - dia,
    alto: c([0.02, 0.03, 0.07], [0.62, 0.78, 0.98], dia), baixo: dia < 0.02 ? c([0.05, 0.06, 0.11], [0, 0, 0], 0) : c([0.05, 0.06, 0.11], our > 0.5 ? [2.0, 1.35, 0.8] : [1.25, 1.4, 1.5], dia),
    dir: new THREE.Vector3(s * 0.75, 0.45 + Math.max(0, y) * 0.7, 0.62).normalize(),
  };
}
/** lata de 350 ml de marca inventada: nome, sabor, cor de baixo, cor de cima e cor do detalhe */
export function lataDe(nome: string, sabor: string, a: string, b: string, c: string): THREE.Group {
  const g = new THREE.Group(), lt = (p: [number, number][]): THREE.BufferGeometry => new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), 64);
  const rot = tela(1024, 512, (x) => {
    const f = x.createLinearGradient(0, 0, 0, 512);
    f.addColorStop(0, b);
    f.addColorStop(1, a);
    x.fillStyle = f;
    x.fillRect(0, 0, 1024, 512);
    for (const o of [0, 512]) {
      x.save();
      x.translate(o + 256, 256);
      // onda clara atrás do nome e bolhas
      x.fillStyle = c;
      x.beginPath();
      x.moveTo(-256, 70);
      x.bezierCurveTo(-120, 10, 90, 150, 256, 60);
      x.lineTo(256, 104);
      x.bezierCurveTo(90, 190, -120, 60, -256, 116);
      x.fill();
      x.fillStyle = 'rgba(255,255,255,0.22)';
      for (let i = 0; i < 26; i++) { x.beginPath(); x.arc(((i * 97) % 480) - 240, ((i * 61) % 460) - 230, 4 + ((i * 13) % 13), 0, 7); x.fill(); }
      x.rotate(-0.12);
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.font = 'italic 900 118px "Barlow Condensed", "Arial Narrow", sans-serif';
      x.lineJoin = 'round';
      x.lineWidth = 20;
      x.strokeStyle = a;
      x.strokeText(nome, 0, -40);
      x.fillStyle = '#ffffff';
      x.fillText(nome, 0, -40);
      x.rotate(0.12);
      x.font = '800 44px "Barlow Condensed", "Arial Narrow", sans-serif';
      x.fillStyle = '#ffffff';
      x.fillText(`sabor ${sabor}`, 0, 165);
      x.font = '700 26px "Barlow Condensed", "Arial Narrow", sans-serif';
      x.fillText('350 ml', 0, 212);
      x.restore();
    }
  });
  const al = acoInox();
  const corpo = new THREE.Mesh(lt([[0.0322, 0.0125], [0.0332, 0.0155], [0.0332, 0.06], [0.0332, 0.1035], [0.0322, 0.107]]), new THREE.MeshPhysicalMaterial({ map: rot, roughness: 0.3, metalness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.2 }));
  const fundo = new THREE.Mesh(lt([[0, 0.008], [0.02, 0.006], [0.0245, 0.0005], [0.0262, 0.0008], [0.0322, 0.0125]]), al);
  const topo = new THREE.Mesh(lt([[0.0322, 0.107], [0.028, 0.1165], [0.0276, 0.119], [0.0284, 0.121], [0.0276, 0.1222], [0.0264, 0.121], [0.0258, 0.1165], [0.0244, 0.1168], [0.0236, 0.1178], [0, 0.1178]]), al);
  const anel = new THREE.Mesh(new THREE.TorusGeometry(0.0062, 0.0013, 10, 28).rotateX(Math.PI / 2).scale(1, 1, 1.35), al);
  anel.position.set(0, 0.1192, 0.0075);
  const lin = new THREE.Mesh(new THREE.CylinderGeometry(0.0046, 0.0046, 0.0012, 20).scale(1, 1, 1.5), al);
  lin.position.set(0, 0.1188, -0.0035);
  const boca = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.0004, 28).scale(0.85, 1, 1.15), new THREE.MeshStandardMaterial({ color: 0x8e9398, metalness: 0.9, roughness: 0.45 }));
  boca.position.set(0, 0.1181, -0.0125);
  g.add(corpo, fundo, topo, anel, lin, boca);
  g.rotation.y = -1.9;
  return g;
}
export class Lateral extends Salao {
  private caixa!: THREE.Group;
  private coisas = new THREE.Group();
  lata!: THREE.Group;
  private fogo!: THREE.InstancedMesh;
  private bafo = new Vapor(0.12, 0.2);
  private T = 0;
  readonly c: Ceu;
  private constructor(tier: Tier, readonly lado: LadoO) {
    super(tier);
    this.c = ceu(lado.hora);
  }
  static novo(tier: Tier, o: LadoO): Lateral {
    pedido = o;
    return new Lateral(tier, o);
  }
  /* ---------------- longe ---------------- */
  protected override patio(): void {
    const S = this.fora, c = ceu(pedido.hora);
    S.add(new THREE.Mesh(new THREE.SphereGeometry(80, 24, 14), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: { a: { value: c.alto }, b: { value: c.baixo } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 a; uniform vec3 b; varying vec3 vP; void main(){ float y = max(normalize(vP).y, 0.0); gl_FragColor = vec4(mix(b, a, smoothstep(0.0, 0.45, y)), 1.0); }',
    })));
    const hemi = new THREE.HemisphereLight(c.alto.clone().lerp(new THREE.Color(1, 1, 1), 0.4), 0x8a7a62, 0.25 + 1.5 * (1 - c.noite));
    const sol = new THREE.DirectionalLight(c.sol, c.forca);
    sol.position.copy(c.dir).multiplyScalar(20);
    S.add(hemi, sol);
    // paralelepípedo do pátio, com areia na junta
    const p = tela(512, 512, (x) => {
      x.fillStyle = '#6d6353';
      x.fillRect(0, 0, 512, 512);
      for (let j = 0; j < 12; j++) for (let i = 0; i < 9; i++) {
        const v = 112 + ((i * 37 + j * 71) % 38);
        x.fillStyle = `rgb(${v + 6},${v},${v - 10})`;
        x.beginPath();
        x.roundRect(i * 64 - (j % 2) * 32 + 3, j * 42.67 + 3, 57, 36, 8);
        x.fill();
      }
    });
    p.wrapS = p.wrapT = THREE.RepeatWrapping;
    p.repeat.set(90, 90);
    const ch = new THREE.Mesh(new THREE.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: p, roughness: 0.92 }));
    ch.position.y = SOLO;
    S.add(ch);
    // sombra da carreta no chão
    const so = new THREE.Mesh(new THREE.PlaneGeometry(13.4, 3.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0c0a08, transparent: true, opacity: 0.6 * (1 - c.noite * 0.5), depthWrite: false }));
    so.position.set(-0.8 - c.dir.x * 0.8, SOLO + 0.006, -2.3);
    S.add(so);
    const m = new Junta();
    for (let i = 0; i < 70; i++) {
      const a = (i / 70) * 6.283, d = 34 + ((i * 37) % 13), r = 2.4 + ((i * 53) % 17) * 0.15;
      m.add(new THREE.IcosahedronGeometry(r, 1).scale(1, 1.2, 1), [0x3e5a26, 0x4d6a2c, 0x35502a, 0x5a6e30][i % 4], Math.sin(a) * d, SOLO + r * 0.7, Math.cos(a) * d);
    }
    S.add(m.fim({ roughness: 1 }));
    ([['bau', 0xb23a24, -9.5, -9, 1.2], ['grao', 0xdedad2, 8.5, -8.5, 1.9], ['tanque', 0x2f5f96, 13, -15, 1.7], ['bau', 0xe0a32a, -16, -17, 1.3]] as const).forEach(([q, cor, x, z, a], i) => {
      const k = pesado(q, cor, 70 + i).root;
      k.position.set(x, SOLO, z);
      k.rotation.y = a;
      S.add(k);
    });
  }
  protected override sala(): void {
    const c = ceu(pedido.hora), sol = new THREE.DirectionalLight(c.sol, c.forca);
    sol.position.copy(c.dir);
    this.dentro.add(new THREE.HemisphereLight(0xffffff, 0x8a7a62, 0.3 + 1.2 * (1 - c.noite)), sol);
  }
  override async gente(): Promise<void> {}
  override passo(dt: number): void {
    this.T += dt;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * 6.283, h = 0.021 + 0.004 * Math.sin(this.T * 31 + i * 2.7) + 0.003 * Math.sin(this.T * 17 + i);
      this.fogo.setMatrixAt(i, m.compose(new THREE.Vector3(Math.cos(a) * 0.028, 0.064, Math.sin(a) * 0.028), q.setFromEuler(new THREE.Euler(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35)), new THREE.Vector3(0.0042, h, 0.0042)));
    }
    this.fogo.instanceMatrix.needsUpdate = true;
  }
  /** vapor da panela precisa saber onde está o olho */
  olho(dt: number, cam: THREE.Camera): void {
    this.bafo.passo(dt, cam, this.coisas.visible ? 0.8 : 0);
  }
  /** chegada: 0..1 s a tampa desce; depois as coisas saem da caixa. Devolve quanto elas já chegaram (0..1) */
  abre(t: number): number {
    const k = Math.min(1, t), q = k * k * (3 - 2 * k), v = t > 1 && t < 1.5 ? Math.sin((t - 1) * 26) * 0.012 * (1.5 - t) : 0;
    (this.caixa.userData.abre as (k: number) => void)(q - Math.abs(v));
    const e = Math.max(0, Math.min(1, (t - 1.05) / 0.7)), s = e * e * (3 - 2 * e);
    this.coisas.visible = e > 0;
    this.coisas.position.z = -0.42 * (1 - s);
    return s;
  }
  /* ---------------- de perto ---------------- */
  mesa(cena: THREE.Object3D): void {
    const cor = new THREE.Color(this.lado.cor).getHex();
    const c = (this.caixa = caixaCozinha(0));
    // +x da caixa vira +z da cena; a tampa aberta fica em y = 0
    c.rotation.y = -Math.PI / 2;
    c.position.set(0, CAIXA.y, DOBRA - CAIXA.x);
    const Y = CAIXA.y + 0.05;
    const car = part((b) => {
      // longarina da borda com refletivo, tábuas na cor do jogador, colunas e trincos
      b.use(M.paintMatte, 0x1b1d20).box(12.6, 0.17, 0.09, -0.8, Y + 0.085, DOBRA - 0.02, 0.008);
      b.use(M.paintMatte, 0x15171a).box(12.6, 1.12, 0.02, -0.8, Y + 0.72, DOBRA - 0.05, 0);
      b.use(M.paint, cor);
      for (let i = 0; i < 4; i++) b.box(12.6, 0.265, 0.03, -0.8, Y + 0.32 + i * 0.28, DOBRA - 0.02, 0.006);
      for (let i = 0; i < 17; i++) {
        const x = -6.9 + i * 0.76;
        b.use(M.paint, cor).box(0.075, 1.14, 0.05, x, Y + 0.74, DOBRA + 0.012, 0.01);
        b.use(M.steel, 0x9aa0a4).box(0.03, 0.12, 0.022, x, Y + 0.2, DOBRA + 0.044, 0.005);
        if (i < 16) b.use([0.3, 0, 0, 0], 0xf0f0ea).box(0.15, 0.055, 0.004, x + 0.3, Y + 0.09, DOBRA + 0.027, 0.001).use([0.3, 0, 0, 0], 0xc41a18).box(0.15, 0.055, 0.004, x + 0.45, Y + 0.09, DOBRA + 0.027, 0.001);
      }
      // chassi por baixo, eixos e travessas
      b.use(M.iron, 0x1d1f21);
      for (const z of [-1.15, -2.0]) b.box(12.4, 0.32, 0.1, -0.8, Y - 0.12, z, 0.01);
      for (let i = 0; i < 9; i++) b.box(0.08, 0.1, 2.5, -6.4 + i * 1.4, Y + 0.02, DOBRA - 1.28, 0.008);
      // protetor lateral de alumínio dos dois lados da caixa
      b.use(M.steel, 0xc9cdd0);
      for (const y of [0.36, 0.06]) b.box(1.05, 0.1, 0.025, -1.2, y, DOBRA, 0.006).box(1.5, 0.1, 0.025, 2.35, y, DOBRA, 0.006);
      b.use(M.paintMatte, 0x1b1d20);
      for (const x of [-0.75, -1.6, 1.75, 3.0]) b.box(0.05, 0.62, 0.04, x, 0.32, DOBRA - 0.035, 0.006);
      // pé de apoio
      b.use(M.paintMatte, 0x24272a).box(0.13, 0.75, 0.13, 1.25, 0.3, DOBRA - 0.3, 0.012).use(M.worn, 0xa9adb0).box(0.095, 0.4, 0.095, 1.25, -0.24, DOBRA - 0.3, 0.008).use(M.iron, 0x2b2e31).box(0.3, 0.03, 0.26, 1.25, -0.44, DOBRA - 0.3, 0.008);
      b.use(M.steel, 0x8d9296).tube([[1.25, 0.32, DOBRA - 0.22], [1.25, 0.32, DOBRA - 0.05], [1.36, 0.2, DOBRA - 0.02], [1.36, 0.2, DOBRA + 0.08]], 0.011, 10, 8);
      // paralama
      b.use(M.rubber, 0x1a1b1d);
      for (let i = 0; i < 3; i++) b.box(1.05, 0.03, 0.55, -2.55 - i * 1.25, 0.53, DOBRA - 0.3, 0.012);
    }, 40, 0.01);
    cena.add(car, c);
    for (let i = 0; i < 3; i++) for (const z of [DOBRA - 0.3, DOBRA - 2.2]) {
      const w = wheelMesh(0.5, 0.5, 0xb9bec2, 'roadDual', 30);
      w.position.set(-2.55 - i * 1.25, SOLO + 0.5, z);
      w.rotation.y = -Math.PI / 2;
      cena.add(w);
    }
    // banquinho de ripa
    cena.add(part((b) => {
      b.at(-0.02, SOLO, 1.2, () => {
        b.use(M.wood, 0xc99a5a);
        for (let i = 0; i < 6; i++) b.box(0.36, 0.016, 0.042, 0, 0.44, -0.125 + i * 0.05, 0.004);
        for (const s of [1, -1]) {
          b.box(0.03, 0.03, 0.3, s * 0.15, 0.418, 0, 0.004);
          for (const q of [1, -1]) b.box(0.03, 0.47, 0.022, s * (0.15 + q * 0.014), 0.215, 0, 0.004, q * 0.42);
        }
        for (const q of [1, -1]) b.box(0.32, 0.024, 0.018, 0, 0.09, q * 0.055, 0.004);
      });
    }, 20, 0.004));
    /* fogareiro, panela e lata */
    const g = this.coisas, f = new THREE.Group();
    f.position.set(-0.41, 0, -0.17);
    f.rotation.y = 0.12;
    f.add(part((b) => {
      b.use(M.iron, 0x3a3d40);
      for (const x of [-0.14, 0.14]) {
        for (const z of [-0.1, 0.1]) b.box(0.012, 0.1, 0.012, x, 0.05, z, 0.002);
        b.box(0.012, 0.012, 0.2, x, 0.096, 0, 0.002);
      }
      for (const z of [-0.1, -0.035, 0.035, 0.1]) b.box(0.29, 0.008, 0.008, 0, 0.098, z, 0.002);
      b.use(M.steel, 0x8f9498).cyl(0.034, 0.018, 'y', 0, 0.05, 0, 28, 0.004).cyl(0.012, 0.05, 'y', 0, 0.028, 0, 14, 0.002).cyl(0.05, 0.006, 'y', 0, 0.004, 0, 28, 0.002);
      b.use(M.paint, 0x2a62a8).cyl(0.016, 0.028, 'z', 0.06, 0.028, 0.07, 20, 0.004).use(M.steel, 0xb0a070).tube([[0, 0.028, 0], [0.03, 0.028, 0.03], [0.06, 0.028, 0.06]], 0.005, 10, 8);
      b.use(M.rubber, 0xb5601f).tube([[0.06, 0.028, 0.08], [0.0, 0.008, 0.15], [-0.12, 0.008, 0.13], [-0.17, 0.008, -0.05], [-0.1, 0.05, -0.24]], 0.0055, 20, 8);
    }, 20, 0.002));
    const lt = (p: [number, number][]): THREE.BufferGeometry => new THREE.LatheGeometry(curva(p, 70).map(([x, y]) => new THREE.Vector2(x, y)), 64);
    const esm = new THREE.MeshPhysicalMaterial({ color: 0x2b2d30, roughness: 0.42, metalness: 0.35, clearcoat: 0.3, side: THREE.DoubleSide });
    const pan = new THREE.Mesh(lt([[0, 0.103], [0.09, 0.103], [0.101, 0.108], [0.103, 0.13], [0.104, 0.18], [0.108, 0.186], [0.107, 0.19], [0.1, 0.189]]), esm);
    const tam = new THREE.Mesh(lt([[0.106, 0.19], [0.1, 0.197], [0.07, 0.207], [0.03, 0.213], [0.009, 0.214], [0.008, 0.224], [0.017, 0.229], [0.017, 0.237], [0.01, 0.241], [0, 0.2415]]), acoInox());
    f.add(pan, tam, part((b) => {
      b.use(M.rubber, 0x1a1b1d);
      for (const s of [1, -1]) b.tube([[s * 0.1, 0.172, -0.03], [s * 0.135, 0.175, -0.024], [s * 0.14, 0.175, 0], [s * 0.135, 0.175, 0.024], [s * 0.1, 0.172, 0.03]], 0.006, 16, 10);
    }, 20, 0.002));
    this.fogo = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 10).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 0.75, 3.2), transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }), 20);
    this.fogo.frustumCulled = false;
    f.add(this.fogo);
    this.bafo.mesh.position.set(0.05, 0.19, 0.02);
    f.add(this.bafo.mesh);
    // lata de refrigerante de verdade: corpo com rótulo, pescoço e fundo de alumínio, tampa funda com anel
    const lata = this.lata = lataDe('Uvita', 'uva', '#5b1f8c', '#8f3fc4', '#f3d23a');
    lata.position.set(0.27, 0, -0.2);
    const pn = new THREE.PlaneGeometry(0.17, 0.12, 40, 28).rotateX(-Math.PI / 2), pp = pn.attributes.position;
    for (let i = 0; i < pp.count; i++) {
      const x = pp.getX(i), z = pp.getZ(i);
      pp.setXYZ(i, x + Math.sin(z * 60) * 0.006, 0.006 + 0.006 * Math.sin(x * 75 + z * 30) + 0.004 * Math.sin(z * 110 + x * 20) + 0.0065, z + Math.sin(x * 45) * 0.008);
    }
    pn.computeVertexNormals();
    const pano = new THREE.Mesh(pn, new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.95, side: THREE.DoubleSide }));
    pano.position.set(0.34, 0, 0.03);
    pano.rotation.y = 0.5;
    g.add(f, lata, pano);
    if (this.lado.lanche) {
      f.visible = pano.visible = false;
      lata.position.set(-0.345, 0, 0.1);
    }
    cena.add(g);
    cena.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m !== this.fogo && !(m.material as THREE.Material).transparent) m.castShadow = m.receiveShadow = true;
    });
  }
}

/* ============================================================
 *  OURO TRUCK — SALÃO DA LANCHONETE visto da mesa: vidro com o pátio e os caminhões lá fora, balcão com estufa, cardápio,
 *  televisão ligada e gente almoçando. Fica atrás da mesa e fora de foco, como numa foto: é desenhado pequeno, desfocado
 *  com disco (as luzes viram bolinhas) e serve também de reflexo para louça, talher e copo.
 *    const s = new Salao(tier); await s.gente(quem);  s.pinta(renderer, cam, foco)  antes da mesa;  s.reflexo(renderer)
 *  Origem no meio do prato, tampo em y = 0, a pessoa olha para −z, janela à esquerda (−x).
 * ============================================================ */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Tier } from '../../../core/quality';
import type { Actor } from '../../../3d/people';
import { TIOZAO, type Look } from '../../../3d/people/look';
import { pesado } from '../../../3d/road/cars';
import { gente } from './elenco';

const CHAO = -0.76;
const TETO = 2.24;
const JAN = -1.35;
const FUNDO = -7.4;
/** gente do salão: nenhum é motorista do elenco */
const P = (o: Partial<Look>): Look => ({ ...TIOZAO, beard: undefined, cap: undefined, smile: 0.4, arms: 0.2, sun: 0.3, ...o });
export const ATENDENTE: Look = P({
  sex: 'f', age: 44, height: 1.62, weight: 0.6, muscle: 0.4, mix: [0.3, 0.55, 0.15], tone: 0.58, smile: 0.85,
  traits: { round: 0.4, cheek: 0.35, cheekBone: 0.25, noseW: 0.3, noseFlare: 0.2, lipUp: 0.35, lipLow: 0.4, eyeSize: 0.15, laugh: 0.3, mouthAng: 0.4, hipW: 0.3, bust: 0.25, neckFat: 0.2 },
  hair: { id: 'coque', color: '#231812' }, brow: { id: 3, color: '#2a1e17' },
  wear: [{ id: 'teef', a: '#a83a2c', print: 'liso' }, { id: 'jeansf', a: '#6d747c' }, { id: 'botaf', a: '#5b4d40' }],
});
const FREGUESES: Look[] = [
  P({ age: 38, height: 1.78, weight: 0.5, mix: [0.5, 0.4, 0.1], tone: 0.45, traits: { jaw: 0.2, noseW: 0.15, foreH: 0.1 }, hair: { id: 'short04', color: '#1f1712' }, brow: { id: 0, color: '#241b15' }, wear: [{ id: 'shirt', a: '#3f5f78', b: '#24313c', print: 'listra', roll: 0.2 }, { id: 'jeans', a: '#7e8288' }, { id: 'shoes', a: '#5f574c' }] }),
  P({ sex: 'f', age: 33, height: 1.66, weight: 0.45, mix: [0.65, 0.2, 0.15], tone: 0.25, traits: { oval: 0.3, cheekBone: 0.2, lipLow: 0.2, hipW: 0.2 }, hair: { id: 'long01', color: '#5b3a22' }, brow: { id: 1, color: '#4a3322' }, wear: [{ id: 'teef', a: '#d3c39a', print: 'liso' }, { id: 'jeansf', a: '#5c6b7d' }, { id: 'botaf', a: '#77695f' }] }),
  P({ age: 66, height: 1.7, weight: 0.65, mix: [0.8, 0.1, 0.1], tone: 0.15, traits: { round: 0.3, neckFat: 0.4, eyeBag: 0.3, noseVol: 0.2 }, hair: { id: 'short04', color: '#b9b2a8', grey: 0.9 }, brow: { id: 0, color: '#a39c92' }, wear: [{ id: 'shirt', a: '#8d8a72', b: '#5d6468', print: 'xadrez', roll: 0.4 }, { id: 'jeans', a: '#a9adb2' }, { id: 'shoes', a: '#6b6256' }] }),
];

export function tela(w: number, h: number, f: (x: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  f(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
/** peças de cor lisa juntas numa malha só */
export class Junta {
  private g: THREE.BufferGeometry[] = [];
  private c = new THREE.Color();
  add(g: THREE.BufferGeometry, cor: number, x = 0, y = 0, z = 0, ry = 0): this {
    const n = (g.index ? g.toNonIndexed() : g).rotateY(ry).translate(x, y, z);
    this.c.set(cor);
    const k = new Float32Array(n.attributes.position.count * 3);
    for (let i = 0; i < k.length; i += 3) k.set([this.c.r, this.c.g, this.c.b], i);
    n.setAttribute('color', new THREE.BufferAttribute(k, 3));
    n.deleteAttribute('uv');
    this.g.push(n);
    return this;
  }
  cx(w: number, h: number, d: number, x: number, y: number, z: number, cor: number, r = 0.015, ry = 0): this {
    return this.add(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), cor, x, y, z, ry);
  }
  cil(r0: number, r1: number, h: number, x: number, y: number, z: number, cor: number): this {
    return this.add(new THREE.CylinderGeometry(r0, r1, h, 20), cor, x, y, z);
  }
  fim(m: THREE.MeshStandardMaterialParameters): THREE.Mesh {
    return new THREE.Mesh(mergeGeometries(this.g), new THREE.MeshStandardMaterial({ vertexColors: true, ...m }));
  }
}
const TELA_V = 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }';

export class Salao {
  readonly dentro = new THREE.Scene();
  readonly fora = new THREE.Scene();
  private rt: THREE.WebGLRenderTarget;
  private quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private so = new THREE.Scene();
  private oc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private tv!: { x: CanvasRenderingContext2D; t: THREE.CanvasTexture };
  private atores: Actor[] = [];
  private env: THREE.WebGLRenderTarget | null = null;
  private tempo = 0;
  private n = 0;
  private morto = false;
  constructor(protected tier: Tier) {
    this.patio();
    this.sala();
    this.rt = new THREE.WebGLRenderTarget(64, 64, { type: THREE.HalfFloatType, samples: tier >= 2 ? 4 : 0 });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { uI: { value: this.rt.texture }, uR: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false,
      vertexShader: TELA_V,
      // disco de amostras em espiral; ponto forte pesa mais, então a lâmpada vira bola de luz
      fragmentShader: `uniform sampler2D uI; uniform vec2 uR; varying vec2 vU;
        void main(){ vec3 s = vec3(0.0); float w = 0.0; float g = 6.2832 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))));
          for (int i = 0; i < ${tier >= 2 ? 34 : 18}; i++) { float k = sqrt((float(i) + 0.5) / ${tier >= 2 ? '34.0' : '18.0'}), a = float(i) * 2.39996 + g * 0.35; vec3 c = texture2D(uI, vU + vec2(cos(a), sin(a)) * k * uR).rgb; if (isnan(c.r + c.g + c.b) || isinf(c.r + c.g + c.b)) continue;
            // ponto estourado (brilho sem fim) não entra na conta
            if (c.r >= 0.0 && c.r < 60.0 && c.g >= 0.0 && c.g < 60.0 && c.b >= 0.0 && c.b < 60.0) { c = min(c, vec3(2.6)); float l = 1.0 + dot(c, vec3(0.4)); s += c * l; w += l; } }
          gl_FragColor = vec4(s / max(w, 1e-3), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.quad.frustumCulled = false;
    this.so.add(this.quad);
  }
  /* ---------------- lá fora ---------------- */
  protected patio(): void {
    const S = this.fora;
    S.add(new THREE.Mesh(new THREE.SphereGeometry(70, 24, 12), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vP; void main(){ vec3 d = normalize(vP); float y = max(d.y, 0.0); vec3 c = mix(vec3(2.1, 1.5, 0.88), vec3(0.5, 0.78, 1.15), smoothstep(0.0, 0.42, y)); float s = max(dot(d, normalize(vec3(-0.72, 0.3, -0.62))), 0.0); c += vec3(3.4, 2.1, 0.95) * pow(s, 14.0) * 0.6 + vec3(9.0, 7.0, 4.0) * pow(s, 420.0); gl_FragColor = vec4(c, 1.0); }`,
    })));
    S.add(new THREE.HemisphereLight(0xbfd6f0, 0x8a7355, 1.7));
    const sol = new THREE.DirectionalLight(0xffc98a, 4.6);
    sol.position.set(-6, 4.2, 1.5);
    S.add(sol);
    const chao = new THREE.Mesh(new THREE.PlaneGeometry(140, 140).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8b857b, roughness: 0.95 }));
    chao.position.y = CHAO - 0.12;
    S.add(chao);
    // mata ao fundo
    const m = new Junta();
    for (let i = 0; i < 60; i++) {
      const a = 1.25 + (i / 60) * 2.7, d = 38 + ((i * 37) % 11), r = 2.6 + ((i * 53) % 17) * 0.13;
      m.add(new THREE.IcosahedronGeometry(r, 1).scale(1, 1.25, 1), [0x3e5a26, 0x4d6a2c, 0x35502a, 0x5a6e30][i % 4], -Math.sin(a) * d, CHAO + r * 0.75, Math.cos(a) * d);
    }
    S.add(m.fim({ roughness: 1 }));
    // caminhões parados no pátio
    const p = [['bau', 0xb23a24, -7.6, -6.2, 0.55], ['grao', 0x2f5f96, -13.5, -13.5, 0.4], ['tanque', 0xdedad2, -9.5, 3.5, 0.62], ['bau', 0xe0a32a, -19, -23, 0.35]] as const;
    p.forEach(([q, cor, x, z, a], i) => {
      const c = pesado(q, cor, 60 + i).root;
      c.position.set(x, CHAO - 0.12, z);
      c.rotation.y = a;
      S.add(c);
    });
    const pilar = new Junta();
    for (const z of [-17, -10]) pilar.cil(0.16, 0.16, 5.2, -24, CHAO + 2.5, z, 0xe8e4da);
    pilar.cx(9, 0.8, 11, -24, 4.7, -13.5, 0xd8b52c, 0.1);
    S.add(pilar.fim({ roughness: 0.6 }));
  }
  /* ---------------- salão ---------------- */
  protected sala(): void {
    const S = this.dentro;
    S.add(new THREE.HemisphereLight(0xffe2b8, 0x9a6a42, 2.1));
    const jan = new THREE.DirectionalLight(0xffcf96, 2.2);
    jan.position.set(-4, 2.4, -1.4);
    S.add(jan);
    const luz = (x: number, y: number, z: number, f: number, d: number): void => {
      const l = new THREE.PointLight(0xffb765, f, d, 1.7);
      l.position.set(x, y, z);
      S.add(l);
    };
    luz(0.2, 1.5, -2.6, 5, 6);
    luz(1.8, 1.5, -4.8, 6, 6);
    luz(0.6, 1.3, FUNDO + 0.9, 7, 5);
    // piso de ladrilho com o sol da janela deitado nele
    const piso = tela(512, 512, (x) => {
      for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
        const v = (i * 31 + j * 17) % 7;
        x.fillStyle = (i + j) % 2 ? `hsl(24 38% ${31 + v}%)` : `hsl(34 34% ${62 + v}%)`;
        x.fillRect(i * 64, j * 64, 64, 64);
        x.strokeStyle = 'rgba(60,35,20,.55)';
        x.lineWidth = 2;
        x.strokeRect(i * 64, j * 64, 64, 64);
      }
    });
    piso.wrapS = piso.wrapT = THREE.RepeatWrapping;
    piso.repeat.set(3, 4);
    const ch = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 11).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: piso, roughness: 0.35 }));
    ch.position.set(JAN + 3.7, CHAO, -2.4);
    S.add(ch);
    for (let i = 0; i < 4; i++) {
      const g = new THREE.BufferGeometry();
      const z = -0.7 - i * 1.9, x = JAN + 0.25;
      g.setAttribute('position', new THREE.Float32BufferAttribute([x, 0, z, x, 0, z - 1.45, x + 1.9, 0, z + 0.05, x + 1.9, 0, z - 1.4], 3));
      g.setIndex([0, 2, 1, 1, 2, 3]);
      const q = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.78, 0.3), transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false }));
      q.position.y = CHAO + 0.004;
      S.add(q);
    }
    const J = new Junta(), W = 7.4, cx = JAN + W / 2;
    // paredes: lambri de madeira embaixo, amarelo quente em cima; teto
    J.cx(W, 1.1, 0.1, cx, CHAO + 0.55, FUNDO, 0x6e3f22).cx(W, 2.0, 0.1, cx, CHAO + 2.05, FUNDO, 0xd99f4e);
    J.cx(0.1, 1.1, 11, JAN + W, CHAO + 0.55, -2.4, 0x6e3f22).cx(0.1, 2.0, 11, JAN + W, CHAO + 2.05, -2.4, 0xdca452);
    J.cx(W, 0.1, 11, cx, TETO, -2.4, 0xcdb892).cx(W, 3, 0.1, cx, CHAO + 1.5, 3.1, 0xcf9a55);
    // janela: mureta, travessas e montantes
    J.cx(0.14, 0.72, 11, JAN, CHAO + 0.36, -2.4, 0x7a4728).cx(0.24, 0.05, 11, JAN + 0.05, CHAO + 0.74, -2.4, 0xa56a3a).cx(0.14, 0.3, 11, JAN, TETO - 0.15, -2.4, 0x7a4728);
    for (let z = 1.4; z > FUNDO; z -= 1.9) J.cx(0.1, 2.4, 0.07, JAN, CHAO + 1.8, z, 0x5a3520);
    // balcão com estufa
    J.cx(4.6, 1.0, 0.7, 1.7, CHAO + 0.5, FUNDO + 1.75, 0x8a4c26, 0.03).cx(4.8, 0.06, 0.86, 1.7, CHAO + 1.03, FUNDO + 1.75, 0x4a2a18, 0.02);
    for (let i = 0; i < 9; i++) J.cx(0.03, 0.9, 0.02, -0.4 + i * 0.52, CHAO + 0.5, FUNDO + 2.11, 0x5a2f17, 0.005);
    J.cx(1.7, 0.05, 0.5, 2.4, CHAO + 1.5, FUNDO + 1.75, 0xb9bcc0, 0.01).cx(1.7, 0.03, 0.5, 2.4, CHAO + 1.28, FUNDO + 1.75, 0xb9bcc0, 0.01);
    for (let i = 0; i < 16; i++) J.add(new THREE.SphereGeometry(0.052, 10, 8).scale(1.25, 0.75, 1), [0xc98436, 0xd99a45, 0xb8702a][i % 3], 1.68 + (i % 8) * 0.205, CHAO + (i < 8 ? 1.11 : 1.33), FUNDO + 1.8);
    // prateleira com garrafas, cafeteira e geladeira
    J.cx(2.6, 0.04, 0.24, 2.4, CHAO + 1.42, FUNDO + 0.2, 0x5a3520).cx(2.6, 0.04, 0.24, 2.4, CHAO + 1.02, FUNDO + 0.2, 0x5a3520);
    for (let i = 0; i < 22; i++) {
      const y = i < 11 ? 1.04 : 1.44, h = 0.16 + ((i * 7) % 5) * 0.025;
      J.cil(0.032, 0.034, h, 1.25 + (i % 11) * 0.23, CHAO + y + h / 2, FUNDO + 0.22, [0x3f6b34, 0xa8531c, 0xd9b54a, 0x7a2018, 0xe7dcc4][i % 5]);
    }
    J.cx(0.5, 0.42, 0.36, 0.25, CHAO + 1.27, FUNDO + 1.7, 0xc3c6c9, 0.05).cx(0.42, 0.1, 0.3, 0.25, CHAO + 1.51, FUNDO + 1.7, 0x9a2a1e, 0.03);
    J.cx(0.85, 1.95, 0.7, 4.95, CHAO + 0.98, FUNDO + 0.6, 0xa82a20, 0.05);
    // mesas e cadeiras
    const mesa = (x: number, z: number): void => {
      J.cx(1.0, 0.045, 0.78, x, -0.03, z, 0xa86a36, 0.02).cil(0.035, 0.035, 0.7, x, CHAO + 0.36, z, 0x33291f).cil(0.24, 0.27, 0.03, x, CHAO + 0.02, z, 0x33291f);
      for (const s of [-1, 1]) {
        const k = z + s * 0.68;
        J.cx(0.42, 0.045, 0.42, x, CHAO + 0.45, k, 0x7d4a27, 0.02).cx(0.4, 0.2, 0.035, x, CHAO + 0.82, k + s * 0.2, 0x7d4a27, 0.016);
        for (const a of [-0.18, 0.18]) J.cx(0.035, 0.9, 0.035, x + a, CHAO + 0.45, k + s * 0.2, 0x5f371c, 0.01).cx(0.035, 0.44, 0.035, x + a, CHAO + 0.22, k - s * 0.17, 0x5f371c, 0.01);
      }
      J.cil(0.11, 0.075, 0.018, x + 0.12, 0.002, z + 0.12, 0xf1ece0).cil(0.032, 0.027, 0.12, x - 0.17, 0.055, z + 0.06, 0xc97722).cil(0.02, 0.024, 0.16, x + 0.34, 0.075, z - 0.05, 0xb3241a).cil(0.02, 0.024, 0.16, x + 0.28, 0.075, z - 0.11, 0xe0ab22);
    };
    mesa(-0.35, -2.35);
    mesa(1.75, -2.9);
    mesa(-0.45, -4.6);
    mesa(3.7, -1.6);
    // cadeira vazia do outro lado da nossa mesa
    J.cx(0.42, 0.045, 0.42, 0.02, CHAO + 0.45, -0.86, 0x7d4a27, 0.02).cx(0.4, 0.2, 0.035, 0.02, CHAO + 0.86, -1.06, 0x7d4a27, 0.016);
    for (const a of [-0.18, 0.18]) J.cx(0.035, 0.95, 0.035, 0.02 + a, CHAO + 0.48, -1.06, 0x5f371c, 0.01);
    S.add(J.fim({ roughness: 0.55 }));
    // luminárias
    for (const [x, z] of [[0.2, -2.6], [1.9, -3.4], [-0.3, -4.7], [1.0, FUNDO + 1.8], [2.4, FUNDO + 1.8], [3.8, FUNDO + 1.8]]) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.16, 28, 1, true), new THREE.MeshStandardMaterial({ color: 0x8a2a1a, roughness: 0.4, side: THREE.DoubleSide }));
      c.position.set(x, 1.62, z);
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(16, 9.5, 4) }));
      b.position.set(x, 1.55, z);
      const f = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.6), new THREE.MeshBasicMaterial({ color: 0x1a120c }));
      f.position.set(x, 1.98, z);
      S.add(c, b, f);
    }
    // estufa acesa e cardápio na parede
    const vit = new THREE.Mesh(new THREE.PlaneGeometry(1.66, 0.42), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.85, 0.3), transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false }));
    vit.position.set(2.4, CHAO + 1.28, FUNDO + 2.02);
    S.add(vit);
    const card = tela(512, 256, (x) => {
      x.fillStyle = '#23180f';
      x.fillRect(0, 0, 512, 256);
      x.font = '600 25px sans-serif';
      [['Prato feito', '28,00'], ['Xis', '24,00'], ['Pastel', '12,00'], ['Pão de queijo', '7,00'], ['Café', '5,00']].forEach(([a, b], i) => {
        x.fillStyle = '#fff1d2';
        x.fillText(a, 28, 52 + i * 43);
        x.fillStyle = '#ffc545';
        x.fillText('R$ ' + b, 350, 52 + i * 43);
      });
    });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.86), new THREE.MeshStandardMaterial({ map: card, emissive: 0xffffff, emissiveMap: card, emissiveIntensity: 0.9 }));
    q.position.set(2.4, 1.36, FUNDO + 0.08);
    S.add(q);
    // televisão: jogo de bola
    const t = tela(192, 108, () => 0);
    this.tv = { x: (t.image as HTMLCanvasElement).getContext('2d')!, t };
    const v = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.6), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.7, 1.7, 1.7) }));
    v.position.set(0.35, 1.3, FUNDO + 0.16);
    const m = new THREE.Mesh(new RoundedBoxGeometry(1.13, 0.68, 0.06, 2, 0.02), new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.3 }));
    m.position.set(0.35, 1.3, FUNDO + 0.12);
    S.add(m, v);
    this.jogo();
  }
  private jogo(): void {
    const { x, t } = this.tv, T = this.tempo;
    const pan = Math.sin(T * 0.25) * 60;
    for (let i = -2; i < 8; i++) {
      x.fillStyle = i % 2 ? '#3f8f35' : '#4c9f3d';
      x.fillRect(i * 32 + (pan % 64), 0, 32, 108);
    }
    x.fillStyle = '#5a5f6e';
    x.fillRect(0, 0, 192, 20);
    x.strokeStyle = 'rgba(255,255,255,.75)';
    x.lineWidth = 1.5;
    x.beginPath();
    x.arc(96 + pan, 66, 24, 0, 7);
    x.moveTo(96 + pan, 20);
    x.lineTo(96 + pan, 108);
    x.stroke();
    for (let i = 0; i < 14; i++) {
      x.fillStyle = i % 2 ? '#f4d31f' : '#e9ecf2';
      const a = (i * 47) % 190, b = 30 + ((i * 29) % 70);
      x.fillRect(a + pan * 0.9 + Math.sin(T * (0.5 + (i % 5) * 0.13) + i) * 14, b + Math.cos(T * 0.6 + i * 2) * 6, 4, 9);
    }
    t.needsUpdate = true;
  }
  /** quem está no salão; chega depois que a mesa já apareceu */
  async gente(): Promise<void> {
    const G = await gente();
    const lug: [Look, number, number, number, boolean][] = [
      [ATENDENTE, 0.95, FUNDO + 1.05, 0, false],
      [FREGUESES[0], -0.35, -3.03, 0, true],
      [FREGUESES[1], 1.75, -3.58, 0, true],
      [FREGUESES[2], -0.45, -5.28, 0, true],
    ];
    for (const [l, x, z, a, senta] of lug.slice(0, this.tier >= 2 ? 4 : this.tier === 1 ? 3 : 2)) {
      const p = await G.makePerson(l, { size: 512, far: true });
      if (this.morto) return p.dispose();
      p.setLevel(1);
      p.root.position.set(x, CHAO, z);
      p.root.rotation.y = a;
      this.dentro.add(p.root);
      const k = new G.Actor(p, this.atores.length + 2);
      k.play(senta ? 'sentar' : 'parado', senta ? { seat: 0.46 } : {}, true);
      if (senta) k.over = (q, m) => {
        // almoçando: uma mão na mesa, a outra leva o garfo à boca de vez em quando
        const c = Math.max(0, Math.sin(k.t * 0.8)) ** 3;
        const y = 0.88 * 1;
        return { ...q, spine: [0.22, 0, 0], L: { ...q.L, at: [0.17, y, m.front + 0.3], dir: [-0.4, -0.1, 1], elbow: [0.8, -0.8, -0.3] }, R: { ...q.R, at: [-0.13 + c * 0.04, y + c * 0.27, m.front + 0.3 - c * 0.06], dir: [0.45, -0.1 + c * 0.7, 1 - c * 0.5], elbow: [-0.8, -0.8, -0.3], curl: [0.5, 0.6, 0.6, 0.6, 0.6] } };
      };
      this.atores.push(k);
    }
  }
  /** reflexo do salão visto do prato, para louça e talher */
  reflexo(r: THREE.WebGLRenderer): THREE.Texture {
    const pm = new THREE.PMREMGenerator(r);
    const S = new THREE.Scene();
    const a = this.dentro.children.slice(), b = this.fora.children.filter((o) => !(o as THREE.Light).isLight);
    S.add(...a, ...b);
    this.env = pm.fromScene(S, 0.012, 0.05, 90);
    this.dentro.add(...a);
    this.fora.add(...b);
    // as luzes de fora continuaram lá
    pm.dispose();
    return this.env.texture;
  }
  passo(dt: number): void {
    this.tempo += dt;
    this.n++;
    if (this.n % 3 === 0) this.jogo();
    if (this.tier >= 2 || this.n % 2) for (const k of this.atores) k.update(this.tier >= 2 ? dt : dt * 2);
  }
  /** desenha o fundo na tela inteira. `foco`: 0 nítido … 1 bem desfocado */
  pinta(r: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera, foco: number): void {
    const b = r.getDrawingBufferSize(new THREE.Vector2()), k = this.tier >= 2 ? 0.62 : 0.45;
    const w = Math.max(2, Math.round(b.x * k)), h = Math.max(2, Math.round(b.y * k));
    if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    const ac = r.autoClear;
    r.setRenderTarget(this.rt);
    r.autoClear = false;
    r.clear();
    r.render(this.fora, cam);
    r.clearDepth();
    r.render(this.dentro, cam);
    r.setRenderTarget(null);
    r.clear();
    const R = 0.0035 + 0.0125 * foco;
    this.quad.material.uniforms.uR.value.set((R * b.y) / b.x, R);
    r.render(this.so, this.oc);
    r.clearDepth();
    r.autoClear = ac;
  }
  dispose(): void {
    this.morto = true;
    for (const k of this.atores) k.p.dispose();
    this.rt.dispose();
    this.env?.dispose();
    for (const S of [this.dentro, this.fora, this.so]) S.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  }
}

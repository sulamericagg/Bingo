/* ============================================================
 *  FROTA — os caminhões dos amigos que estão a média distância e longe, desenhados em bloco:
 *   - modelo igual é uma malha só (cópias); a cor e o desenho da lataria de cada um vêm de uma linha de uma textura de dados;
 *   - adesivos de todos num quadro só (atlas) e numa chamada; os nomes também.
 *  Os modelos têm contagem de uso: quando o último caminhão solta, a malha sai da memória.
 * ============================================================ */
import * as THREE from 'three';
import { comNivel } from '../../3d/model/level';
import { buildKit } from '../../3d/vehicle/kit';
import { buildEscort } from '../../3d/vehicle/cargo/escort';
import { partsOf, susOf, type TruckLook } from '../../3d/vehicle/custom/look';
import { FINISH, FLIPS, LIVERIES, PAINT, paintMat } from '../../3d/vehicle/custom/paint';
import { FLAP_RATIO, STRIP } from '../../3d/vehicle/skin/apply';
import type { Layer, Skin } from '../../3d/vehicle/skin/data';
import { paint, ready } from '../../3d/vehicle/skin/draw';
import { type Spot, type Surf, TARP } from '../../3d/vehicle/skin/surf';
import { BASE as FUNDO } from '../../3d/vehicle/skin/tex';
import { buildBody, rides, tintHeap, tripLook } from './body';
import { coze, roda } from './coze';
import type { Cargo } from './freight';
import { buildCart, type Cart, dye, skinOf } from './loads';
import { cartSpots } from './skin/cart';

export const VAGAS = 24;
/* ---------------- quadro de adesivos ---------------- */
const AW = 1024;
const AH = 960;
const SW = 256;
const SH = 160;
/** lugar de cada superfície dentro da vaga do caminhão (pontos): x, y, largura, altura */
const CELA: Record<Surf, [number, number, number, number]> = {
  bauE: [0, 0, 256, 40], bauD: [0, 40, 256, 40], tampa: [0, 80, 96, 48], bauT: [0, 80, 96, 48],
  portaE: [96, 80, 48, 48], portaD: [144, 80, 48, 48], capo: [192, 80, 48, 48], barro: [0, 128, 128, 32], brisa: [128, 128, 128, 32],
};
const _q = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _m = new THREE.Matrix4();

/** adesivo solto: onde fica no modelo e que pedaço do quadro mostra */
export interface Solto {
  m: THREE.Matrix4;
  uv: [number, number, number, number];
}
export interface Modelo {
  chave: string;
  uso: number;
  im: THREE.InstancedMesh;
  id: THREE.InstancedBufferAttribute;
  n: number;
  /** superfícies de adesivo do caminhão, já no referencial do modelo e encostadas na chapa */
  lugares: Spot[];
  /** os mesmos com a lona de ponta a ponta */
  inteira: Spot[];
  tri: number;
}
export class Frota {
  readonly grupo = new THREE.Group();
  private linhas = new Float32Array(8 * VAGAS * 4);
  private dados = new THREE.DataTexture(this.linhas, 8, VAGAS, THREE.RGBAFormat, THREE.FloatType);
  private mat: THREE.Material;
  private modelos = new Map<string, Modelo>();
  private livre = Array.from({ length: VAGAS }, (_, i) => VAGAS - 1 - i);
  /** quadro de adesivos na placa de vídeo, e o papel onde cada vaga é desenhada antes de ir para lá */
  private atlas = new THREE.FramebufferTexture(AW, AH);
  private papel = Object.assign(document.createElement('canvas'), { width: SW, height: SH });
  private folha = new THREE.CanvasTexture(this.papel);
  private skins = new Map<number, [Skin, readonly Spot[]]>();
  private ades: THREE.InstancedMesh;
  private adUv: THREE.InstancedBufferAttribute;
  private na = 0;
  private nomes: Nomes;
  constructor(
    scene: THREE.Object3D,
    private renderer: THREE.WebGLRenderer,
    private cam: THREE.Camera,
  ) {
    this.dados.needsUpdate = true;
    this.mat = comNivel(0, () => pinturaDaFrota(this.dados));
    const a = this.atlas;
    a.colorSpace = THREE.SRGBColorSpace;
    a.premultiplyAlpha = true;
    a.generateMipmaps = true;
    a.minFilter = THREE.LinearMipmapLinearFilter;
    a.magFilter = THREE.LinearFilter;
    a.anisotropy = 2;
    this.folha.colorSpace = THREE.SRGBColorSpace;
    const g = new THREE.PlaneGeometry(1, 1);
    this.adUv = new THREE.InstancedBufferAttribute(new Float32Array(VAGAS * 10 * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iUv', this.adUv);
    this.ades = new THREE.InstancedMesh(g, papelMat(a), VAGAS * 10);
    this.ades.name = 'adesivos-frota';
    this.ades.receiveShadow = false;
    this.nomes = new Nomes();
    // um modelo vazio só para o material já nascer compilado junto com a estrada
    const molde = new THREE.InstancedMesh(vazio(), this.mat, 1);
    molde.count = 0;
    // onde a cena é desenhada (tela ou quadro do efeito): o material de quem chega é preparado para o mesmo lugar
    molde.onBeforeRender = (r, _s, c) => void (c === this.cam && (this.alvo = r.getRenderTarget()));
    for (const o of [this.ades, this.nomes.mesh, molde]) {
      o.frustumCulled = false;
      o.count = 0;
      this.grupo.add(o);
    }
    this.grupo.name = 'frota';
    scene.add(this.grupo);
    // o Android apaga a memória de vídeo quando o aplicativo fica no fundo: desenha tudo de novo
    renderer.domElement.addEventListener('webglcontextrestored', this.volta);
  }
  private volta = (): void => {
    for (const [i, [k, q]] of this.skins) this.pinta(i, k, q);
  };
  private alvo: THREE.WebGLRenderTarget | null = null;
  /** prepara os materiais destes modelos sem prender o quadro */
  async compila(L: THREE.Object3D[], scene: THREE.Scene): Promise<void> {
    const r = this.renderer;
    const was = r.getRenderTarget();
    r.setRenderTarget(this.alvo);
    const p = L.map((o) => r.compileAsync(o, this.cam, scene));
    r.setRenderTarget(was);
    await Promise.all(p).catch(() => 0);
  }
  vaga(): number {
    return this.livre.pop() ?? -1;
  }
  solta(i: number): void {
    if (i < 0) return;
    this.livre.push(i);
    this.skins.delete(i);
  }
  /** cores e acabamento do caminhão na linha dele */
  cor(i: number, l: TruckLook): void {
    const c = new THREE.Color();
    const o = i * 32;
    const p = (k: number, h: string, w: number) => (c.set(h), this.linhas.set([c.r, c.g, c.b, w], o + k * 4));
    p(0, l.body, LIVERIES.indexOf(l.livery));
    p(1, l.trim, l.flip ? FLIPS[l.flipK] ?? 0 : 0);
    p(2, l.rimColor, 0);
    this.linhas.set(FINISH[l.finish], o + 12);
    this.linhas.set(FINISH[l.rimFinish], o + 16);
    this.linhas.set(FINISH[l.trimFinish] ?? FINISH.brilho, o + 20);
    p(6, l.flip || '#ffffff', 0);
    this.dados.needsUpdate = true;
  }
  /** desenha os adesivos deste caminhão na vaga dele e manda só esse pedaço para a placa de vídeo */
  pinta(i: number, k: Skin, lugares: readonly Spot[]): void {
    const eu: [Skin, readonly Spot[]] = [k, lugares];
    this.skins.set(i, eu);
    const L = Object.entries(k.s) as [Surf, Layer[]][];
    if (!L.length) return;
    const go = () => {
      if (this.skins.get(i) !== eu) return;
      const x = this.papel.getContext('2d')!;
      x.clearRect(0, 0, SW, SH);
      for (const [s, l] of L) {
        const [cx, cy, w, h] = CELA[s];
        const q = lugares.find((z) => z.surf === s);
        if (!q) continue;
        const r = s === 'barro' ? FLAP_RATIO[k.flap ? 1 : 0] : q.w / q.h;
        x.save();
        x.translate(cx, cy);
        x.beginPath();
        x.rect(0, 0, w, h);
        x.clip();
        x.scale(1, (h * r) / w);
        paint(x, w, w / r, l, { bg: q.tarp ? TARP : FUNDO[s] });
        x.restore();
      }
      this.folha.needsUpdate = true;
      this.renderer.copyTextureToTexture(this.folha, this.atlas, null, new THREE.Vector2((i % 4) * SW, Math.floor(i / 4) * SH));
    };
    go();
    void ready(L.flatMap(([, l]) => l))?.then(go);
  }
  /** pega um modelo pronto, ou monta. Quem pega tem de soltar com `larga` */
  pega(chave: string, faz: () => { g: THREE.BufferGeometry; lugares: Spot[]; inteira?: Spot[] }): Modelo {
    let q = this.modelos.get(chave);
    if (!q) {
      const { g, lugares, inteira = lugares } = faz();
      const id = new THREE.InstancedBufferAttribute(new Float32Array(VAGAS * 3), 3).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('iA', id);
      const im = new THREE.InstancedMesh(g, this.mat, VAGAS);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.frustumCulled = false;
      im.visible = false;
      im.name = chave.slice(0, 40);
      this.grupo.add(im);
      this.modelos.set(chave, (q = { chave, uso: 0, im, id, n: 0, lugares, inteira, tri: g.index!.count / 3 }));
    }
    q.uso++;
    return q;
  }
  tem(chave: string): boolean {
    return this.modelos.has(chave);
  }
  larga(q: Modelo | null): void {
    if (!q || --q.uso > 0) return;
    this.modelos.delete(q.chave);
    q.im.removeFromParent();
    q.im.geometry.dispose();
    q.im.dispose();
  }
  begin(): void {
    this.na = 0;
    for (const q of this.modelos.values()) q.n = 0;
    this.nomes.begin();
  }
  put(q: Modelo, onde: THREE.Matrix4, linha: number, giro: number, volante: number): void {
    if (q.n >= VAGAS) return;
    q.im.setMatrixAt(q.n, onde);
    q.id.setXYZ(q.n++, linha, giro, volante);
  }
  adesivos(L: readonly Solto[], onde: THREE.Matrix4): void {
    for (const a of L) {
      if (this.na >= VAGAS * 10) return;
      this.ades.setMatrixAt(this.na, _m.multiplyMatrices(onde, a.m));
      this.adUv.setXYZW(this.na++, ...a.uv);
    }
  }
  nome(i: number, s: string, p: THREE.Vector3, g: number, a: number): void {
    this.nomes.put(i, s, p, g, a);
  }
  end(): void {
    for (const q of this.modelos.values()) {
      q.im.visible = q.n > 0;
      q.im.count = q.n;
      if (q.n) q.im.instanceMatrix.needsUpdate = q.id.needsUpdate = true;
    }
    this.ades.count = this.na;
    this.ades.visible = this.na > 0;
    this.ades.instanceMatrix.needsUpdate = this.adUv.needsUpdate = true;
    this.nomes.end();
  }
  /** quantos modelos diferentes estão guardados (testes) */
  get guardados(): number {
    return this.modelos.size;
  }
  dispose(): void {
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.volta);
    this.grupo.removeFromParent();
    for (const q of [...this.modelos.values()]) (q.uso = 1), this.larga(q);
    this.nomes.dispose();
    this.ades.geometry.dispose();
    (this.ades.material as THREE.Material).dispose();
    this.ades.dispose();
    this.mat.dispose();
    for (const t of [this.atlas, this.folha, this.dados]) t.dispose();
  }

  /* ---------------- montagem ---------------- */
  /** caminhão numa malha só. `simples` = o de longe: peças de fábrica, para muitos caminhões dividirem a mesma malha */
  caminhao(look: TruckLook, cargo: Cargo, simples: boolean): Modelo {
    const l = tripLook(look, cargo);
    const body = rides(look, cargo);
    const parts = partsOf(l);
    const sus = susOf(l);
    delete parts.porca;
    if (simples) for (const k of Object.keys(parts)) if (!['carroceria', 'parachoque', 'paralama', 'tanque', 'retrovisor'].includes(k)) delete parts[k as keyof typeof parts];
    const p = simples ? { ...parts, parachoque: { id: 'liso', finish: 'pintado' as const }, paralama: { id: 'arco', finish: 'preto' as const }, tanque: { id: 'aluminio', finish: 'aco' as const }, retrovisor: { id: 'duplo', finish: 'preto' as const }, roda: { id: 'aco' }, pneu: { id: 'estrada' }, grade: { id: 'laminas', finish: 'preto' as const } } : parts;
    const chave = JSON.stringify([simples ? 'l' : 'm', l.chassis, p, sus, body ? cargo : '']);
    return this.pega(chave, () =>
      comNivel(2, () => {
        const kit = buildKit({ chassis: l.chassis, parts: p, sus }, { body: PAINT.corpo, trim: PAINT.detalhe });
        if (body) {
          if (body === 'cacamba') tintHeap(kit.root, cargo);
          buildBody(look, cargo, body, kit.root);
        }
        const g = coze(kit.root, 2, null, new Map(kit.wheels.map((w) => [w.o, w.steer ? 2 : 1])), false).lata!;
        const lugares = kit.skins.map((q) => encosta(noModelo(q, (q.cab ? kit.cab : kit.chassis).matrix), g));
        return { g, lugares };
      }),
    );
  }
  /** carro de alerta da carga larga: o mesmo para todos */
  alerta(): Modelo {
    return this.pega('alerta', () => comNivel(2, () => {
      const v = buildEscort('furgao');
      return { g: coze(v.root, 2, null, new Map(v.wheels.map((w) => [w, 1])), false).lata!, lugares: [] };
    }));
  }
  carreta(cargo: Cargo, sus: [number, number]): Modelo {
    return this.pega(JSON.stringify(['c', cargo, sus]), () =>
      comNivel(2, () => {
        const c = montaCarreta(cargo, sus);
        const g = coze(c.cart.root, 2, null, new Map(c.cart.wheels.map((w) => [w, 1])), false).lata!;
        const m = c.rake.stance.matrix;
        // as duas medidas de lona ficam prontas: qual usar depende do desenho de cada um
        const de = (full: number) => cartSpots({ flap: 0, full, s: {} }, skinOf(c.haul)).map((q) => noModelo(q, m));
        return { g, lugares: de(0), inteira: de(1) };
      }),
    );
  }
  /** adesivos que este desenho tem nestes lugares */
  soltos(k: Skin, i: number, lugares: readonly Spot[]): Solto[] {
    const out: Solto[] = [];
    const u0 = (i % 4) * SW;
    const v0 = Math.floor(i / 4) * SH;
    const poe = (s: Surf, q: Spot, w: number, h: number, up: number, a = 0, b = 1) => {
      const [cx, cy, cw, ch] = CELA[s];
      const m = base(q).multiply(_m.makeTranslation(0, 0, up)).scale(_q.set(w, h, 1));
      const x0 = u0 + cx + cw * a + 0.75;
      const x1 = u0 + cx + cw * b - 0.75;
      out.push({ m, uv: [x0 / AW, (v0 + cy + ch - 0.75) / AH, (x1 - x0) / AW, (1.5 - ch) / AH] });
    };
    const barro = lugares.filter((q) => q.surf === 'barro');
    for (const q of lugares) if (q.surf !== 'barro' && k.s[q.surf]?.length) poe(q.surf, q, q.w, q.h, (q.tarp ?? 0) + 0.02);
    if (k.s.barro?.length && barro.length) {
      if (k.flap) poe('barro', { ...barro[0], p: [0, barro[0].p[1], barro[0].p[2]] }, STRIP.hw * 2, STRIP.h, 0.15);
      else {
        const lado = (q: Spot) => _x.crossVectors(_y.fromArray(q.up), _z.fromArray(q.out)).dot(_q.fromArray(q.p));
        [...barro].sort((a, b) => lado(a) - lado(b)).forEach((q, j, B) => poe('barro', q, q.w, q.h, 0.03, j / B.length, (j + 1) / B.length));
      }
    }
    return out;
  }
}
/** carreta do amigo, com a carga e a altura da suspensão */
export function montaCarreta(cargo: Cargo, sus: [number, number]): Cart {
  const c = buildCart(cargo, 1);
  c.cart.legs.position.y = 0.42;
  c.cart.setLoad(1);
  if (c.haul.grain) dye(c.cart, cargo);
  c.rake.set(sus[0], sus[1]);
  c.cart.root.updateMatrixWorld(true);
  return c;
}
const base = (q: Spot): THREE.Matrix4 => {
  _y.fromArray(q.up);
  _z.fromArray(q.out);
  _x.crossVectors(_y, _z).normalize();
  return new THREE.Matrix4().makeBasis(_x, _y, _z).setPosition(q.p[0], q.p[1], q.p[2]);
};
const noModelo = (q: Spot, m: THREE.Matrix4): Spot => ({
  ...q,
  p: _q.fromArray(q.p).applyMatrix4(m).toArray(),
  up: _q.fromArray(q.up).transformDirection(m).toArray(),
  out: _q.fromArray(q.out).transformDirection(m).toArray(),
});
/** chapa curva (porta, capô, para-brisa): o quadro plano encosta no ponto mais saltado da malha simples */
function encosta(q: Spot, g: THREE.BufferGeometry): Spot {
  if (!q.deep && !q.grid) return q;
  const p = g.attributes.position;
  const inv = base(q).invert();
  const fundo = q.deep || 0.35;
  let k = 0;
  for (let i = 0; i < p.count; i++) {
    _q.fromBufferAttribute(p, i).applyMatrix4(inv);
    if (Math.abs(_q.x) < q.w * 0.5 && Math.abs(_q.y) < q.h * 0.5 && _q.z < fundo) k = Math.max(k, _q.z);
  }
  _z.fromArray(q.out);
  return { ...q, p: _q.fromArray(q.p).addScaledVector(_z, k).toArray() };
}

/* ---------------- materiais ---------------- */
/** a pintura do caminhão, com as cores lidas da linha de cada cópia em vez de números do material */
function pinturaDaFrota(dados: THREE.Texture): THREE.Material {
  const { mat } = paintMat();
  const was = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    was.call(mat, sh, r);
    sh.uniforms.uFr = { value: dados };
    sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n  vFr = iA.x;');
    roda(sh, 'iA.yz', 'attribute vec3 iA; flat varying float vFr;');
    sh.fragmentShader = sh.fragmentShader
      .replace('uniform vec3 uP1; uniform vec3 uP2; uniform vec3 uP3; uniform vec4 uPF; uniform vec4 uPR; uniform float uLiv; uniform vec4 uPT; uniform vec3 uFlip; uniform float uFlipK;', `uniform highp sampler2D uFr; flat varying float vFr;
vec3 uP1, uP2, uP3, uFlip; vec4 uPF, uPR, uPT; float uLiv, uFlipK;
void leCor() {
  int l = int(vFr + 0.5);
  vec4 a = texelFetch(uFr, ivec2(0, l), 0), b = texelFetch(uFr, ivec2(1, l), 0);
  uP1 = a.rgb; uLiv = a.a; uP2 = b.rgb; uFlipK = b.a; uP3 = texelFetch(uFr, ivec2(2, l), 0).rgb;
  uPF = texelFetch(uFr, ivec2(3, l), 0); uPR = texelFetch(uFr, ivec2(4, l), 0); uPT = texelFetch(uFr, ivec2(5, l), 0); uFlip = texelFetch(uFr, ivec2(6, l), 0).rgb;
}`)
      .replace('if (col.r > 0.995 && col.g < 0.004 && col.b > 0.12) {', 'if (col.r > 0.995 && col.g < 0.004 && col.b > 0.12) {\n    leCor();');
  };
  mat.customProgramCacheKey = () => key + '-frota';
  return mat;
}
/** adesivos: cada cópia mostra um pedaço do quadro */
function papelMat(map: THREE.Texture): THREE.Material {
  const m = new THREE.MeshLambertMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iUv;').replace('#include <uv_vertex>', '#include <uv_vertex>\n  vMapUv = iUv.xy + uv * iUv.zw;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n  if (diffuseColor.a < 0.02) discard;\n  diffuseColor.rgb /= diffuseColor.a;');
  };
  m.customProgramCacheKey = () => 'ad-frota';
  return m;
}
function vazio(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const [n, k] of [['position', 3], ['normal', 3], ['color', 4], ['aM', 4], ['aR', 4]] as const) g.setAttribute(n, new THREE.Float32BufferAttribute(new Float32Array(3 * k), k));
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(3), 3));
  return g;
}

/* ---------------- nomes ---------------- */
const NW = 256;
const NH = 64;
/** o nome em cima de cada caminhão: todos num quadro só e numa chamada */
class Nomes {
  readonly mesh: THREE.InstancedMesh;
  private cv = Object.assign(document.createElement('canvas'), { width: NW * 2, height: (NH * VAGAS) / 2 });
  private t = new THREE.CanvasTexture(this.cv);
  private tem: string[] = [];
  private p: THREE.InstancedBufferAttribute;
  private c: THREE.InstancedBufferAttribute;
  private n = 0;
  constructor() {
    this.t.colorSpace = THREE.SRGBColorSpace;
    this.t.generateMipmaps = false;
    this.t.minFilter = THREE.LinearFilter;
    const g = new THREE.PlaneGeometry(1, 1);
    this.p = new THREE.InstancedBufferAttribute(new Float32Array(VAGAS * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.c = new THREE.InstancedBufferAttribute(new Float32Array(VAGAS * 2), 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iP', this.p);
    g.setAttribute('iC', this.c);
    const m = new THREE.ShaderMaterial({
      uniforms: { map: { value: this.t } }, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: `attribute vec4 iP; attribute vec2 iC; varying vec2 vU; varying float vA;
void main() {
  vec4 p = viewMatrix * vec4(iP.xyz, 1.0);
  p.xy += position.xy * vec2(2.4, 0.6) * iP.w;
  float l = floor(iC.x * 0.5), k = iC.x - l * 2.0;
  vU = vec2((k + uv.x) * 0.5, 1.0 - (l + 1.0 - uv.y) / ${(VAGAS / 2).toFixed(1)}); vA = iC.y;
  gl_Position = projectionMatrix * p;
}`,
      fragmentShader: `uniform sampler2D map; varying vec2 vU; varying float vA;
void main() {
  gl_FragColor = texture2D(map, vU); gl_FragColor.a *= vA;
  #include <colorspace_fragment>
}`,
    });
    this.mesh = new THREE.InstancedMesh(g, m, VAGAS);
    this.mesh.renderOrder = 9;
    this.mesh.name = 'nomes-frota';
  }
  begin(): void {
    this.n = 0;
  }
  put(i: number, s: string, p: THREE.Vector3, g: number, a: number): void {
    if (i < 0 || a < 0.01) return;
    if (this.tem[i] !== s) this.escreve(i, s);
    this.p.setXYZW(this.n, p.x, p.y, p.z, g);
    this.c.setXY(this.n++, i, a);
  }
  private escreve(i: number, s: string): void {
    this.tem[i] = s;
    const x = this.cv.getContext('2d')!;
    x.save();
    x.translate((i % 2) * NW, Math.floor(i / 2) * NH);
    x.clearRect(0, 0, NW, NH);
    x.font = "600 29px 'Fredoka', sans-serif";
    const w = Math.min(245, x.measureText(s).width + 26);
    x.fillStyle = 'rgba(16,17,21,.72)';
    x.beginPath();
    x.roundRect(128 - w / 2, 10, w, 44, 15);
    x.fill();
    x.fillStyle = '#ffd25a';
    x.textAlign = 'center';
    x.fillText(s, 128, 42, 230);
    x.restore();
    this.t.needsUpdate = true;
  }
  end(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    this.p.needsUpdate = this.c.needsUpdate = true;
  }
  dispose(): void {
    this.t.dispose();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
    this.cv.width = this.cv.height = 0;
  }
}

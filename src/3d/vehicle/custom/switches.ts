/* ============================================================
 *  COMANDOS DA CABINE — cada peça é um objeto de verdade: gira, afunda ou inclina conforme o estado, com o desenho aceso
 *  na cor certa. O console do meio vira para o motorista, embaixo do navegador; as alavancas saem da coluna.
 *    const c = new Switches(mat); banco.add(c.root); c.draw({ radio: '<svg…>', … });
 *    c.tick(dt, estado);  c.pick(camera, W, H, x, y) → nome da peça debaixo do dedo
 * ============================================================ */
import * as THREE from 'three';
import { createWetGlass, type GfxQ, type Sky, type WetGlass } from '../../gfx';
import type { Mb, P3 } from '../../model/mb';
import { gripTo } from '../../model/hands';
import { interiorPart, NAV } from './interior';
import { smooth } from './soft';
import { tr } from './trim';

export type Piece = 'radio' | 'hazard' | 'air' | 'lamp' | 'key' | 'window' | 'hand' | 'ret' | 'blink' | 'wiper' | 'horn' | 'nav' | 'glass' | 'phone';
export interface SwitchState {
  radio: boolean;
  hazard: boolean;
  air: boolean;
  lamp: boolean;
  /** motor ligado */
  key: boolean;
  /** 0 fechado … 1 aberto */
  window: number;
  hand: boolean;
  ret: number;
  blink: number;
  wipe: number;
}
/** colunas e fileiras do console, em metros (≈44 pontos de tela no celular deitado) */
const STEP = 0.112;
const X0 = 0.118;
const ROW = [-0.166, -0.268];
const GRID: [Piece, number, number][] = [['radio', 0, 0], ['hazard', 1, 0], ['air', 2, 0], ['lamp', 3, 0], ['key', 0, 1], ['window', 1, 1], ['hand', 2, 1], ['ret', 3, 1]];
const at = (c: number, r: number): [number, number] => [X0 + (c - 1.5) * STEP, ROW[r]];
/** face do console e altura do desenho sobre a peça */
const FACE = 0.004;
const OFF = new THREE.Color(0xcfd6dc).multiplyScalar(0.62);
/** desenho escuro da tecla amarela */
const INK = new THREE.Color(0x2a2008);
const GREEN = new THREE.Color(0x58f08a);
const RED = new THREE.Color(0xff4a2e);
const AMBER = new THREE.Color(0xffc04a);
const _v = new THREE.Vector3();

const panel = (b: Mb): void => {
  if (b.far) return;
  b.edge = 0;
  const w = STEP * 4 + 0.03;
  b.use(tr('plastico', 'painel2'), 0xffffff).box(w, 0.246, 0.12, X0, -0.227, -0.06, 0.016);
  b.use(tr('liso', 'direto', 0.32), 0x0b0d10).box(w - 0.02, 0.226, 0.004, X0, -0.227, 0.001, 0.002);
  // berço de cada peça
  b.use(tr('escovado'), 0x8b929a);
  for (const [k, c, r] of GRID) {
    const [x, y] = at(c, r);
    if (k === 'radio' || k === 'air' || k === 'lamp' || k === 'ret' || k === 'key') b.lathe([[0.0275, 0], [0.027, 0.004], [0.0235, 0.004], [0.023, 0]], 'z', x, y - 0.015, FACE, 32);
  }
};
const knob = (b: Mb): void => {
  if (b.far) return;
  b.edge = 0;
  b.use(tr('plastico'), 0x24272c).lathe([[0.0225, 0], [0.0215, 0.017], [0.0195, 0.021]], 'z', 0, 0, 0, 30);
  b.use(tr('escovado'), 0xc2c8ce).lathe([[0.02, 0.0205], [0.0185, 0.0225], [0, 0.0218]], 'z', 0, 0, 0, 30);
  b.use(tr('liso', 'direto', 0.5), 0xff8a1c, 0.7).box(0.0034, 0.011, 0.002, 0, 0.0125, 0.0225, 0.0006);
};
const keyPart = (b: Mb): void => {
  if (b.far) return;
  b.edge = 0;
  b.use(tr('liso', 'direto', 0.16, 1), 0xd5dade).lathe([[0.017, 0], [0.0165, 0.007], [0.0075, 0.0075], [0, 0.0072]], 'z', 0, 0, 0, 28);
  b.use(tr('liso', 'direto', 0.2, 1), 0xb9bfc5).box(0.004, 0.013, 0.016, 0, 0, 0.014, 0.001);
  b.use(tr('plastico'), 0x1a1c20).box(0.011, 0.034, 0.026, 0, 0, 0.03, 0.005);
  // chaveiro pendurado: argola e plaquinha
  b.use(tr('liso', 'direto', 0.16, 1), 0xd5dade).tube(Array.from({ length: 13 }, (_, i): P3 => [Math.sin((i / 12) * 6.2832) * 0.007, -0.023 + Math.cos((i / 12) * 6.2832) * 0.007, 0.036]), 0.0013, 6, 1);
  b.use(tr('couro'), 0xb8622a).box(0.013, 0.024, 0.004, 0, -0.042, 0.036, 0.003);
};
const rocker = (col: number, w: number) => (b: Mb): void => {
  if (b.far) return;
  b.edge = 0;
  b.use(tr('plastico'), col).box(w, 0.05, 0.016, 0, 0, 0.002, 0.005);
};
/** ponta de cada alavanca a partir da coluna: seta (esquerda), limpador e, embaixo dele, o freio motor */
const TIP: Record<'blink' | 'wiper' | 'brake', P3> = { blink: [0.176, 0.082, -0.026], wiper: [-0.176, 0.082, -0.026], brake: [-0.172, -0.012, -0.03] };
/** alavanca de borracha fosca: gola, haste curva, punho com anel giratório e desenho aceso virado para o motorista */
const stalk = (k: keyof typeof TIP) => (b: Mb): void => {
  if (b.far) return;
  b.edge = 0;
  const [x, y, z] = TIP[k];
  const s = Math.sign(x);
  const p = (t: number): P3 => [s * 0.03 + (x - s * 0.03) * t, y * t ** 1.4, z * t];
  b.use(tr('plastico', 'direto', 0.8), 0x0e0f11).ball(0.019, s * 0.034, 0.002, 0, 14, 1, 1, 1);
  b.use(tr('plastico', 'direto', 0.7), 0x1d2023).tube([p(0), p(0.3), p(0.55), p(0.66)], 0.0078, 12, 4);
  const a = Math.atan2(p(1)[1] - p(0.6)[1], p(1)[0] - p(0.6)[0]);
  // punho achatado, com barriga
  const g = p(0.8);
  b.at(g[0], g[1], g[2], () => {
    b.use(tr('plastico', 'direto', 0.62), 0x26292d);
    smooth(b, (u, v) => {
      const q = v * 6.2832;
      const w = Math.sin(Math.min(1, u * 5) * 1.57) * Math.sin(Math.min(1, (1 - u) * 5) * 1.57);
      return [(u - 0.5) * 0.074, Math.cos(q) * 0.0125 * (0.55 + 0.45 * w) * (0.9 + 0.2 * u), Math.sin(q) * 0.0098 * (0.55 + 0.45 * w)];
    }, 14, 16, false, true);
    b.use(tr('escovado', 'raio', 0.45, 0.8), 0xffffff).cyl(0.0121, 0.0035, 'x', -0.017, 0, 0, 18, 0.001);
    b.use(tr('plastico', 'direto', 0.8), 0x141619).cyl(0.0134, 0.012, 'x', 0.031, 0, 0, 18, 0.002);
    // desenho na face de cima, virada para o motorista (−z)
    b.use(tr('liso', 'direto', 0.6), 0xe4eaef, 0.5);
    const Z = -0.0102;
    const f = s < 0 ? -1 : 1;
    if (k === 'blink') for (const e of [1, -1]) b.box(0.0075, 0.0014, 0.0004, 0.006 * f + e * 0.006, 0, Z, 0).box(0.005, 0.0014, 0.0004, 0.006 * f + e * 0.0085, 0.0014, Z, 0, 0, 0, -e * 0.75).box(0.005, 0.0014, 0.0004, 0.006 * f + e * 0.0085, -0.0014, Z, 0, 0, 0, e * 0.75);
    else if (k === 'wiper') {
      for (let i = 0; i < 5; i++) { const q = -0.7 + i * 0.35; b.box(0.0036, 0.0011, 0.0004, 0.006 * f + Math.sin(q) * 0.0085, Math.cos(q) * 0.0085 - 0.005, Z, 0, 0, 0, -q); }
      b.box(0.0085, 0.0011, 0.0004, 0.006 * f + 0.002, -0.001, Z, 0, 0, 0, 1);
    } else for (let i = 0; i < 4; i++) b.box(0.0022, 0.0024 + i * 0.0014, 0.0004, 0.006 * f + (i - 1.5) * 0.0046, 0, Z, 0);
  }, 0, 0, a);
};
export class Switches {
  readonly root = new THREE.Group();
  /** peças novas para assar a sombra de contato */
  readonly parts: THREE.Object3D[] = [];
  private p = {} as Record<Piece, THREE.Object3D>;
  private spin = {} as Record<Piece, THREE.Object3D>;
  private grip: THREE.Object3D;
  /** alavanca do freio motor: desce um dente por nível */
  private brake: THREE.Object3D;
  private icons: THREE.Mesh;
  private col: THREE.BufferAttribute;
  private seen: Partial<Record<Piece, THREE.Color>> = {};
  private s: Record<string, number> = {};
  constructor(mat: THREE.Material, wheel: P3) {
    const deck = new THREE.Group();
    deck.position.set(...NAV.at);
    deck.rotation.set(NAV.rx, NAV.ry, 0, 'YXZ');
    this.root.add(deck);
    const put = (n: Piece | null, o: THREE.Object3D, to: THREE.Object3D, x: number, y: number, z: number) => {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      g.add(o);
      to.add(g);
      this.parts.push(o);
      if (n) {
        this.p[n] = g;
        this.spin[n] = o;
      }
    };
    put(null, interiorPart(panel, mat), deck, 0, 0, 0);
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    GRID.forEach(([k, c, r], i) => {
      const [x, y] = at(c, r);
      const push = k === 'hazard' || k === 'window' || k === 'hand';
      const o = k === 'key' ? keyPart : push ? rocker(k === 'hand' ? 0xb98a12 : 0x24272c, k === 'hand' ? 0.05 : 0.044) : knob;
      put(k, interiorPart(o, mat), deck, x, y - (push ? 0 : 0.015), FACE);
      // desenho: em cima da tecla, ou logo acima do botão giratório
      const h = push ? 0.019 : 0.0165;
      const cy = push ? y : y + 0.031;
      const z = push ? 0.0152 : 0.0042;
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        pos.push(x + (u * 2 - 1) * h, cy + (v * 2 - 1) * h, z);
        uv.push((i + u) / 8, v);
      }
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    this.col = new THREE.Float32BufferAttribute(new Float32Array(GRID.length * 12).fill(0.6), 3);
    g.setAttribute('color', this.col);
    g.setIndex(idx);
    this.icons = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.icons.visible = false;
    deck.add(this.icons);
    const [cx, cy, cz] = [wheel[0], wheel[1] - 0.03, wheel[2] + 0.062];
    put('blink', interiorPart(stalk('blink'), mat), this.root, cx, cy, cz);
    put('wiper', interiorPart(stalk('wiper'), mat), this.root, cx, cy, cz);
    this.brake = interiorPart(stalk('brake'), mat);
    put(null, this.brake, this.root, cx, cy, cz);
    this.mark('horn', wheel[0], wheel[1], wheel[2] - 0.05, this.root);
    this.mark('nav', 0, 0, 0, deck);
    this.mark('glass', 1.19, 2.72, 5.02, this.root);
    // mão que chega na peça: dedo para a frente, punho para trás e para baixo
    this.grip = new THREE.Object3D();
    this.root.add(this.grip);
  }
  /** ponto que responde ao toque sem peça própria (tela, vidro, telefone) */
  mark(n: Piece, x: number, y: number, z: number, to: THREE.Object3D): void {
    const o = new THREE.Object3D();
    o.position.set(x, y, z);
    to.add(o);
    this.p[n] = this.spin[n] = o;
  }
  /** desenhos (svg com currentColor) para o atlas dos botões */
  draw(svg: Partial<Record<Piece, string>>): void {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 128;
    const x = c.getContext('2d')!;
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    GRID.forEach(([k], i) => {
      const s = svg[k];
      if (!s) return;
      const im = new Image();
      im.onload = () => {
        x.drawImage(im, i * 128 + 8, 8, 112, 112);
        tex.needsUpdate = true;
      };
      im.src = 'data:image/svg+xml;utf8,' + encodeURIComponent(s.replace(/class="[^"]*"/, 'xmlns="http://www.w3.org/2000/svg" width="112" height="112"').replaceAll('currentColor', '#fff'));
    });
    const m = this.icons.material as THREE.MeshBasicMaterial;
    m.map?.dispose();
    m.map = tex;
    m.needsUpdate = true;
    this.icons.visible = true;
  }
  /** ponto da peça que o dedo procura e a mão alcança */
  private tip(n: Piece, out: THREE.Vector3): THREE.Vector3 {
    if (n === 'blink' || n === 'wiper') return this.p[n].localToWorld(out.set(...TIP[n]));
    return this.p[n].localToWorld(out.set(0, 0, n === 'nav' || n === 'horn' || n === 'glass' || n === 'phone' ? 0 : 0.02));
  }
  /** peça mais perto do dedo; `up` = tocou acima do meio dela */
  pick(cam: THREE.Camera, W: number, H: number, x: number, y: number): { n: Piece; up: boolean } | null {
    let best: { n: Piece; up: boolean } | null = null;
    let bd = 1;
    this.root.updateWorldMatrix(true, true);
    for (const n of Object.keys(this.p) as Piece[]) {
      this.tip(n, _v).project(cam);
      if (_v.z > 1) continue;
      const px = ((_v.x + 1) / 2) * W;
      const py = ((1 - _v.y) / 2) * H;
      // a peça vale um círculo de 23 pontos ou mais; navegador, buzina e vidro são maiores
      const [rx, ry] = n === 'nav' ? [H * 0.16, H * 0.1] : n === 'horn' ? [H * 0.09, H * 0.075] : n === 'phone' ? [H * 0.1, H * 0.065] : n === 'glass' ? [H * 0.13, H * 0.2] : [Math.max(23, H * 0.056), Math.max(23, H * 0.056)];
      const d = Math.hypot((x - px) / rx, (y - py) / ry);
      if (d < bd) {
        bd = d;
        best = { n, up: y < py };
      }
    }
    return best;
  }
  /** onde a mão pousa para mexer em `n`; null = a peça já está debaixo da mão */
  reach(n: Piece): { o: THREE.Object3D; hand: 0 | 1 } | null {
    if (n === 'horn' || n === 'blink' || n === 'wiper') return null;
    const g = this.grip;
    this.root.worldToLocal(this.tip(n, g.position));
    const h = n === 'glass' || n === 'phone' ? 0 : 1;
    const s = h ? 1 : -1;
    g.position.z -= 0.03;
    gripTo(g, h ? -1 : 1, g.position.clone(), [s * 0.75, 0.45, 0.35], [s * 0.18, -0.3, -1]);
    return { o: g, hand: h };
  }
  tick(dt: number, q: SwitchState, beat: boolean): void {
    const go = (k: string, v: number, sp = 14) => (this.s[k] = (this.s[k] ?? v) + (v - (this.s[k] ?? v)) * Math.min(1, dt * sp));
    const S = this.spin;
    S.radio.rotation.z = go('radio', q.radio ? -0.9 : 1.2);
    S.air.rotation.z = go('air', q.air ? -1.2 : 1.2);
    S.lamp.rotation.z = go('lamp', q.lamp ? -0.8 : 0.8);
    S.ret.rotation.z = go('ret', 1.2 - q.ret * 0.8);
    this.brake.rotation.z = go('brake', q.ret * 0.075);
    S.key.rotation.z = go('key', q.key ? -0.9 : 0.35, 11);
    S.hazard.position.z = go('hazard', q.hazard ? -0.006 : 0, 24);
    S.hand.position.z = go('hand', q.hand ? 0.012 : 0, 20);
    S.window.rotation.x = go('window', this.press > 0 ? 0.22 : 0, 24);
    this.press = Math.max(0, this.press - dt);
    S.blink.rotation.z = go('blink', q.blink * -0.13, 18);
    S.wiper.rotation.z = go('wiper', -0.07 * q.wipe + 0.05, 18);
    this.paint('radio', q.radio ? GREEN : OFF);
    this.paint('hazard', q.hazard ? (beat ? RED : OFF) : RED.clone().multiplyScalar(0.45));
    this.paint('air', q.air ? GREEN : OFF);
    this.paint('lamp', q.lamp ? GREEN : OFF);
    this.paint('key', q.key ? GREEN : AMBER);
    this.paint('window', q.window > 0.02 ? GREEN : OFF);
    this.paint('hand', q.hand ? RED : INK);
    this.paint('ret', q.ret ? GREEN : OFF);
  }
  /** segundos com a tecla do vidro apertada */
  press = 0;
  private paint(n: Piece, c: THREE.Color): void {
    const was = this.seen[n];
    if (was?.equals(c)) return;
    this.seen[n] = c.clone();
    const i = GRID.findIndex((q) => q[0] === n);
    for (let k = 0; k < 4; k++) this.col.setXYZ(i * 4 + k, c.r, c.g, c.b);
    this.col.needsUpdate = true;
  }
  dispose(): void {
    this.icons.geometry.dispose();
    (this.icons.material as THREE.MeshBasicMaterial).map?.dispose();
    (this.icons.material as THREE.Material).dispose();
  }
}
/** vidros das portas: descem para dentro da porta; de longe não existem */
const Y0 = 2.24;
const Y1 = 3.21;
export class DoorGlass {
  readonly root = new THREE.Group();
  private panes: THREE.Mesh[] = [];
  /** 0 fechado … 1 aberto (lado do motorista) */
  open = 0;
  private wetness: WetGlass[] = [];
  constructor() {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    for (const s of [1, -1]) {
      const pos: number[] = [];
      const col: number[] = [];
      const idx: number[] = [];
      const uv: number[] = [];
      const N = 6;
      for (let j = 0; j <= N; j++)
        for (let i = 0; i <= N; i++) {
          const v = j / N;
          const u = i / N;
          const y = v * (Y1 - Y0);
          const wide = 1 - 0.028 * Math.max(0, y + Y0 - 2.3) ** 1.3;
          pos.push(s * 1.232 * wide, y, 4.44 + u * (5.66 - v * 0.12 - 4.44));
          uv.push(u, v);
          // reflexo leve em faixa inclinada e borda de cima verde
          const band = Math.exp(-(((u + v * 0.5 - 0.72) / 0.12) ** 2));
          col.push(0.8, 0.95, 1, (j === N ? 0.4 : 0.035 + 0.1 * band));
          if (i < N && j < N) {
            const a = j * (N + 1) + i;
            idx.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1);
          }
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat);
      m.position.y = Y0;
      m.renderOrder = 5;
      this.panes.push(m);
      this.root.add(m);
    }
  }
  /** vidro que molha: gota escorre para trás com a velocidade, a borracha limpa o que entrou na porta */
  wet(quality: GfxQ, sky: Sky): void {
    if (this.wetness.length) return;
    const n = quality.tier > 0 ? 2 : 1;
    for (let i = 0; i < n; i++) this.wetness.push(createWetGlass(this.panes[i], { quality, sky, size: [1.2, Y1 - Y0], wind: [-1, 0] }));
  }
  /** `k` = de dentro da cabine (de fora a simulação para) */
  rain(dt: number, r: THREE.WebGLRenderer, k: boolean, rain: number, v: number, fog: number, ac: number): void {
    this.wetness.forEach((g, i) => {
      if (!i) g.window(this.open);
      if (!k) return;
      g.rain = rain * 0.6;
      g.speed = Math.abs(v);
      g.fog = fog;
      g.ac = ac;
      g.dry = rain > 0.05 ? 0 : 0.5;
      g.update(dt, r);
    });
  }
  /** desce inteiro para dentro da porta */
  tick(): void {
    this.panes[0].visible = this.open < 0.98;
    this.panes[0].position.y = Y0 - this.open * (Y1 - Y0);
  }
  dispose(): void {
    for (const g of this.wetness) g.dispose();
    this.wetness = [];
    for (const m of this.panes) m.geometry.dispose();
    (this.panes[0].material as THREE.Material).dispose();
  }
}

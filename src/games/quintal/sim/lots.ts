/* ============================================================
 *  OS LOTES (puro): a casa engolida e os clientes da vizinhança.
 *  Cada lote pinta o capim no Field (altura, tipo, área), diz o que é parede, o que está escondido
 *  embaixo do mato e quais enfeites o cenário 3D deve montar. Mesma semente = mesmo lote em todo aparelho.
 *  Eixos: x para a direita, z para a RUA (frente do lote = z grande).
 * ============================================================ */
import { CELL, Field, KIND } from './field';

export interface Prop {
  k: string;
  x: number;
  z: number;
  ry?: number;
  s?: number;
  /** largura/comprimento (cerca, caminho, muro) */
  w?: number;
  d?: number;
  h?: number;
  c?: string;
  c2?: string;
  n?: number;
}
export type SecretKind = 'gnomo' | 'pedras' | 'fonte' | 'parquinho' | 'carro' | 'lago' | 'cachorro' | 'tesouro' | 'trampolim' | 'bola' | 'coreto' | 'barco' | 'prancha' | 'canhao' | 'espada' | 'placar' | 'pato';
export interface Secret {
  id: number;
  k: SecretKind;
  x: number;
  z: number;
  ry: number;
  /** raio que precisa estar aparado para aparecer */
  r: number;
  coins: number;
}
export interface Zone {
  /** nome curto (pt) e chave de tradução `qt.z.<key>` */
  key: string;
  name: string;
  coins: number;
}
export interface Solid {
  x: number;
  z: number;
  /** caixa: meia-largura/meia-profundidade; círculo: hw = raio, hd = 0 */
  hw: number;
  hd: number;
  /** altura (a câmera e o pulo usam) */
  h: number;
  /** objeto escondido: só vale depois de aparecer */
  sec?: number;
}
export interface Lot {
  id: string;
  f: Field;
  zones: Zone[];
  props: Prop[];
  secrets: Secret[];
  solids: Solid[];
  spawn: { x: number; z: number; yaw: number };
  /** composteira (vende o capim) */
  bin: { x: number; z: number };
  /** vagas das máquinas */
  park: { x: number; z: number; yaw: number }[];
  /** altura do chão */
  gy(x: number, z: number): number;
  gyMap: Float32Array;
  /** desenho no gramado: não cortar fora dele */
  keep?: Uint8Array;
  sky: { hour: number; weather: 'clear' | 'fair' | 'cloudy' };
  ground: 'terra' | 'areia';
}
export interface LotDef {
  id: string;
  name: string;
  /** frase do pedido */
  ask: string;
  who: string;
  /** pagamento pelo serviço (sem contar o capim) */
  pay: number;
  /** precisa de quantas casas prontas para aparecer */
  need: number;
  /** o que vale nota além de aparar */
  want: ('listras' | 'limpo' | 'desenho')[];
  build(b: LotBuilder): void;
  w: number;
  d: number;
  seed: number;
  color: string;
}

const hash = (x: number, y: number, s: number): number => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export const vnoise = (x: number, y: number, s: number): number => {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let fx = x - xi;
  let fy = y - yi;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, s) * (1 - fx) + hash(xi + 1, yi, s) * fx;
  const b = hash(xi, yi + 1, s) * (1 - fx) + hash(xi + 1, yi + 1, s) * fx;
  return a * (1 - fy) + b * fy;
};
const sat = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** resolução do mapa de altura do chão (m) */
export const GY = 1;

export class LotBuilder {
  readonly lot: Lot;
  readonly f: Field;
  private s: number;
  constructor(def: LotDef) {
    this.s = def.seed;
    const f = (this.f = new Field(def.w, def.d));
    const gw = Math.round(f.w / GY) + 1;
    const gd = Math.round(f.d / GY) + 1;
    const gm = new Float32Array(gw * gd);
    const gy = (x: number, z: number): number => {
      const u = Math.max(0, Math.min(gw - 1.001, (x - f.x0) / GY));
      const v = Math.max(0, Math.min(gd - 1.001, (z - f.z0) / GY));
      const i = Math.floor(u);
      const j = Math.floor(v);
      const a = u - i;
      const b = v - j;
      const k = j * gw + i;
      return (gm[k] * (1 - a) + gm[k + 1] * a) * (1 - b) + (gm[k + gw] * (1 - a) + gm[k + gw + 1] * a) * b;
    };
    this.lot = {
      id: def.id,
      f,
      zones: [{ key: '', name: '', coins: 0 }],
      props: [],
      secrets: [],
      solids: [],
      spawn: { x: 0, z: 0, yaw: Math.PI },
      bin: { x: 0, z: 0 },
      park: [],
      gy,
      gyMap: gm,
      sky: { hour: 15.9, weather: 'fair' },
      ground: 'terra',
    };
  }
  rnd(i: number): number {
    return hash(i, 77, this.s);
  }
  /** morrinhos: amp em metros, zero perto das bordas e onde `flat` diz */
  hills(amp: number, flat: [x: number, z: number, hw: number, hd: number][]): void {
    const f = this.f;
    const gw = Math.round(f.w / GY) + 1;
    const gd = Math.round(f.d / GY) + 1;
    for (let j = 0; j < gd; j++)
      for (let i = 0; i < gw; i++) {
        const x = f.x0 + i * GY;
        const z = f.z0 + j * GY;
        let k = sat(Math.min(x - f.x0, f.x0 + f.w - x, z - f.z0, f.z0 + f.d - z) / 4 - 0.25);
        for (const [cx, cz, hw, hd] of flat) k = Math.min(k, sat((Math.max(Math.abs(x - cx) - hw, Math.abs(z - cz) - hd) - 0.5) / 4));
        this.lot.gyMap[j * gw + i] = (vnoise(x / 9 + 3, z / 9 + 5, this.s) * 0.75 + vnoise(x / 4, z / 4, this.s + 1) * 0.25 - 0.35) * amp * k * k * (3 - 2 * k);
      }
  }
  zone(key: string, name: string, coins: number): number {
    this.lot.zones.push({ key, name, coins });
    return this.lot.zones.length - 1;
  }
  /** capim onde `inside` for verdade: altura média (cm) com ondas, tipo opcional */
  grass(z: number, h: number, inside: (x: number, z: number) => boolean, kind: number = KIND.macio, vary = 0.35): void {
    const f = this.f;
    for (let j = 0; j < f.nz; j++)
      for (let i = 0; i < f.nx; i++) {
        const x = f.x0 + (i + 0.5) * CELL;
        const zz = f.z0 + (j + 0.5) * CELL;
        if (!inside(x, zz)) continue;
        const k = j * f.nx + i;
        const n = vnoise(x / 3.2, zz / 3.2, this.s + 9) * 0.65 + vnoise(x / 0.9, zz / 0.9, this.s + 4) * 0.35;
        f.nat[k] = Math.max(22, Math.min(235, Math.round(h * (1 + (n - 0.5) * 2 * vary))));
        f.zone[k] = z;
        f.kind[k] = kind;
      }
  }
  /** troca o tipo do capim num disco (manchas de brilho, flor, seco) */
  patch(x: number, z: number, r: number, kind: number, h = 0): void {
    this.disc(x, z, r, (k, d) => {
      if (!this.f.nat[k] || this.rnd(k) < d * d * 0.7) return;
      this.f.kind[k] = kind;
      if (h) this.f.nat[k] = Math.max(25, Math.min(235, h * (0.85 + this.rnd(k + 5) * 0.3)));
    });
  }
  disc(x: number, z: number, r: number, g: (k: number, d: number) => void): void {
    const f = this.f;
    for (let j = Math.max(0, f.iz(z - r)); j <= Math.min(f.nz - 1, f.iz(z + r)); j++)
      for (let i = Math.max(0, f.ix(x - r)); i <= Math.min(f.nx - 1, f.ix(x + r)); i++) {
        const d = Math.hypot(f.x0 + (i + 0.5) * CELL - x, f.z0 + (j + 0.5) * CELL - z) / r;
        if (d <= 1) g(j * f.nx + i, d);
      }
  }
  /** tira o capim (chão firme); `solid` = nem pilha entra */
  clear(x: number, z: number, hw: number, hd: number, solid = false): void {
    const f = this.f;
    for (let j = Math.max(0, f.iz(z - hd)); j <= Math.min(f.nz - 1, f.iz(z + hd)); j++)
      for (let i = Math.max(0, f.ix(x - hw)); i <= Math.min(f.nx - 1, f.ix(x + hw)); i++) {
        const k = j * f.nx + i;
        f.nat[k] = 0;
        f.zone[k] = 0;
        if (solid) f.solid[k] = 1;
      }
  }
  clearDisc(x: number, z: number, r: number, solid = false): void {
    this.disc(x, z, r, (k) => {
      this.f.nat[k] = 0;
      this.f.zone[k] = 0;
      if (solid) this.f.solid[k] = 1;
    });
  }
  prop(p: Prop): void {
    this.lot.props.push(p);
  }
  /** parede/objeto que barra: caixa (hd > 0) ou poste (hd = 0) */
  solid(x: number, z: number, hw: number, hd: number, h: number, sec?: number): void {
    this.lot.solids.push({ x, z, hw, hd, h, sec });
    if (sec === undefined) {
      if (hd) this.clear(x, z, hw, hd, true);
      else this.clearDisc(x, z, hw, true);
    }
  }
  tree(kind: string, x: number, z: number, s = 1, r = 0.35): void {
    this.prop({ k: 'tree', x, z, s, c: kind, ry: this.rnd(Math.round(x * 7 + z * 13)) * 6.28 });
    this.solid(x, z, r * s, 0, 4);
  }
  secret(k: SecretKind, x: number, z: number, r: number, coins: number, ry = 0, solids: [number, number, number, number, number][] = []): void {
    const id = this.lot.secrets.length;
    this.lot.secrets.push({ id, k, x, z, ry, r, coins });
    for (const [sx, sz, hw, hd, h] of solids) this.solid(x + sx, z + sz, hw, hd, h, id);
  }
  /** cerca em volta com vãos na frente */
  fence(kind: string, gaps: [number, number][], front = true): void {
    const f = this.f;
    const m = 0.5;
    const x0 = f.x0 + m;
    const x1 = f.x0 + f.w - m;
    const z0 = f.z0 + m;
    const z1 = f.z0 + f.d - 3.2;
    const seg = (ax: number, az: number, bx: number, bz: number) => {
      this.prop({ k: kind, x: (ax + bx) / 2, z: (az + bz) / 2, w: Math.hypot(bx - ax, bz - az), ry: Math.abs(bz - az) > Math.abs(bx - ax) ? Math.PI / 2 : 0 });
      this.solid((ax + bx) / 2, (az + bz) / 2, Math.abs(bx - ax) / 2 + 0.08, Math.abs(bz - az) / 2 + 0.08, 1.2);
    };
    seg(x0, z0, x1, z0);
    seg(x0, z0, x0, z1);
    seg(x1, z0, x1, z1);
    if (!front) return;
    let a = x0;
    for (const [g0, g1] of [...gaps].sort((p, q) => p[0] - q[0])) {
      if (g0 - a > 0.3) seg(a, z1, g0, z1);
      a = g1;
    }
    if (x1 - a > 0.3) seg(a, z1, x1, z1);
  }
  done(): Lot {
    this.f.reset(this.lot.zones.length);
    return this.lot;
  }
}
const rect = (x0: number, z0: number, x1: number, z1: number) => (x: number, z: number) => x > x0 && x < x1 && z > z0 && z < z1;

/* ------------------------------ os lotes ------------------------------ */
export const LOTS: LotDef[] = [
  {
    id: 'casa',
    name: 'Minha casa',
    ask: 'Cadê o quintal? O capim engoliu tudo!',
    who: 'bloop',
    pay: 0,
    need: 0,
    want: ['limpo'],
    w: 48,
    d: 40,
    seed: 11,
    color: '#8fd14a',
    build(b) {
      b.hills(0.9, [
        [-2, -3, 7, 6],
        [9, 6, 3, 14],
        [-2, 10, 1, 8],
      ]);
      const z1 = b.zone('entrada', 'Entrada', 40);
      const z2 = b.zone('frente', 'Jardim da frente', 150);
      const z3 = b.zone('parque', 'Parquinho', 260);
      const z4 = b.zone('lago', 'Quintal do lago', 420);
      const z5 = b.zone('bambu', 'Canto do bambuzal', 600);
      b.grass(z2, 82, rect(-23.5, 3, -1.6, 16.6));
      b.grass(z1, 58, rect(-1.6, 3, 6.4, 16.6), KIND.macio, 0.25);
      b.grass(z3, 96, rect(11.6, -8.4, 23.5, 16.6));
      b.grass(z4, 112, rect(-23.5, -19.5, 23.5, -8.4));
      b.grass(z5, 175, rect(-23.5, -8.4, -8.8, 3), KIND.macio, 0.2);
      // a casa e a garagem
      b.prop({ k: 'casa', x: -2, z: -3, c: '#e9dcc3', c2: '#b8503a' });
      b.solid(-2, -3, 6, 4, 4);
      b.solid(-2, 2, 3.4, 1, 0.3);
      b.lot.solids.pop(); // a varanda é baixa: dá para subir
      b.prop({ k: 'garagem', x: 9, z: -5, c: '#e9dcc3', c2: '#b8503a' });
      b.solid(9, -5, 3, 3, 3.4);
      b.clear(9, 7.4, 2.6, 9.4);
      b.prop({ k: 'entrada', x: 9, z: 7.4, w: 5.2, d: 18.8 });
      b.prop({ k: 'calcada', x: 0, z: 17.6, w: 48, d: 1.6 });
      b.clear(0, 18.4, 24, 1.8);
      b.fence('cerca', [
        [6.2, 11.8],
        [-3, -1],
      ]);
      // mato rasteiro em cima do caminho: cortar mostra as pedras
      b.patch(3, 13.2, 1.1, KIND.flor);
      b.patch(-15, 7, 1.6, KIND.flor);
      b.patch(-6, 13, 1.2, KIND.brilho);
      b.patch(17, 12, 1.4, KIND.flor);
      b.patch(20, 0, 1.2, KIND.brilho);
      b.patch(-14, -15, 1.8, KIND.brilho);
      b.patch(3, -11, 1.5, KIND.flor);
      b.patch(-20, 14, 2, KIND.seco);
      b.patch(14, -16, 2.2, KIND.seco);
      b.patch(-16, -3, 5.2, KIND.cana, 215);
      b.patch(-21, 0, 1.2, KIND.brilho);
      b.tree('carvalho', -17.5, 11.5, 1.25);
      b.tree('bordo', 21.5, 13.6, 1);
      b.tree('bordo', -21.5, -17.2, 1.1);
      b.tree('carvalho', 20.6, -17, 1.15);
      b.tree('ipe', -9.8, 15, 0.8);
      b.secret('gnomo', 4.6, 10.6, 0.9, 25, 0.5, [[0, 0, 0.2, 0, 0.7]]);
      b.secret('pedras', -2, 9.6, 1.5, 40);
      b.secret('fonte', -11.5, 8, 1.3, 80, 0, [[0, 0, 0.42, 0, 1]]);
      b.secret('parquinho', 17.4, 5.6, 2.4, 150, -0.3, []);
      b.secret('carro', 18, -4, 2.3, 220, 0.5, [[0, 0, 1.2, 0, 1.4], [0.55, 1, 0.85, 0, 1.2], [-0.55, -1, 0.85, 0, 1.2]]);
      b.secret('trampolim', 2, -14.6, 1.9, 180);
      b.secret('lago', 11.5, -13.8, 2.6, 240, 0, [[0, 0, 1.75, 0, 0.3]]);
      b.secret('cachorro', -10.4, -12, 1.3, 160, 0.9, [[0, 0, 0.55, 0, 1]]);
      b.secret('coreto', -15.4, -14, 2.2, 260, 0.4, []);
      b.secret('tesouro', -19.6, -4.6, 1, 500, 1.2, [[0, 0, 0.4, 0, 0.6]]);
      b.lot.bin = { x: 5.2, z: 1.9 };
      b.clearDisc(5.2, 1.9, 1.3);
      b.lot.spawn = { x: 8.2, z: 13.6, yaw: Math.PI + 0.75 };
      b.lot.park = [
        { x: 7.6, z: -0.6, yaw: 0 },
        { x: 10.4, z: -0.4, yaw: 0 },
        { x: 9, z: 4.4, yaw: 0 },
        { x: 9, z: 8, yaw: 0 },
      ];
    },
  },
  {
    id: 'flora',
    name: 'Jardim da Dona Flora',
    ask: 'Quero listras bem retinhas. E cuidado com as minhas flores!',
    who: 'flora',
    pay: 1400,
    need: 1,
    want: ['listras', 'limpo'],
    w: 40,
    d: 34,
    seed: 23,
    color: '#ff9ec4',
    build(b) {
      b.lot.sky = { hour: 9.4, weather: 'fair' };
      b.hills(0.5, [
        [0, -5, 7, 6],
        [0, 6, 1.4, 9],
      ]);
      const a = b.zone('esq', 'Lado das rosas', 160);
      const c = b.zone('dir', 'Lado do bebedouro', 160);
      const e = b.zone('fundo', 'Pomar', 240);
      b.grass(a, 66, rect(-19.5, -1, -1, 13.6));
      b.grass(c, 72, rect(1, -1, 19.5, 13.6));
      b.grass(e, 98, rect(-19.5, -16.5, 19.5, -1));
      b.prop({ k: 'casa', x: 0, z: -4.5, c: '#f2b8cf', c2: '#7a5a8c' });
      b.solid(0, -4.5, 6, 4, 4);
      b.clear(0, 0.6, 3.4, 1);
      b.prop({ k: 'caminho', x: 0, z: 7.8, w: 1.8, d: 12.6 });
      b.clear(0, 7.8, 1, 6.4);
      b.prop({ k: 'calcada', x: 0, z: 14.6, w: 40, d: 1.6 });
      b.clear(0, 15.4, 20, 1.8);
      b.fence('cerquinha', [[-1.2, 1.2], [13, 16.6]]);
      for (const [x, z] of [[-8, 8], [8, 8], [-8, 3], [8, 3], [-14, 6], [14, 6]] as const) {
        b.prop({ k: 'canteiro', x, z, s: 1, n: Math.round(x + z) });
        b.solid(x, z, 0.95, 0, 0.35);
      }
      b.tree('ipe', -14, -9, 0.9);
      b.tree('laranja', 6, -13, 0.75);
      b.tree('laranja', 11, -11.5, 0.75);
      b.tree('laranja', 15, -13.6, 0.75);
      b.tree('bordo', -17.6, 11.4, 0.8);
      b.patch(-11, -13, 1.5, KIND.flor);
      b.patch(16, 1, 1.3, KIND.brilho);
      b.patch(-16, 1, 1.4, KIND.brilho);
      b.secret('fonte', 11, 10.4, 1.3, 120, 0, [[0, 0, 0.42, 0, 1]]);
      b.secret('gnomo', -12, 10.6, 0.9, 60, 0.4, [[0, 0, 0.2, 0, 0.7]]);
      b.secret('pato', -6.5, -12.6, 1.1, 120, 0.8, [[0, 0, 0.45, 0, 0.9]]);
      b.secret('coreto', 0, -13, 2.2, 260, 0, []);
      b.lot.bin = { x: 14.8, z: 12.2 };
      b.clearDisc(14.8, 12.2, 1.4);
      b.lot.spawn = { x: 0, z: 13, yaw: Math.PI };
      b.lot.park = [{ x: 14.8, z: 14.9, yaw: Math.PI }, { x: 11.4, z: 14.9, yaw: Math.PI }, { x: 8, z: 14.9, yaw: Math.PI }, { x: 4.4, z: 14.9, yaw: Math.PI }];
    },
  },
  {
    id: 'campo',
    name: 'Campinho do bairro',
    ask: 'O jogo é hoje! Ninguém acha mais a bola nesse matagal.',
    who: 'juiz',
    pay: 3200,
    need: 2,
    want: ['listras'],
    w: 56,
    d: 40,
    seed: 31,
    color: '#59c24a',
    build(b) {
      b.lot.sky = { hour: 16.4, weather: 'clear' };
      const a = b.zone('esq', 'Meio campo de cá', 300);
      const c = b.zone('dir', 'Meio campo de lá', 300);
      const e = b.zone('volta', 'Em volta do campo', 360);
      b.grass(e, 118, rect(-27.5, -19.5, 27.5, 16.6));
      b.grass(a, 88, rect(-20, -13, 0, 11), KIND.macio, 0.2);
      b.grass(c, 88, rect(0, -13, 20, 11), KIND.macio, 0.2);
      b.prop({ k: 'campo', x: 0, z: -1, w: 40, d: 24 });
      for (const s of [-1, 1]) {
        b.prop({ k: 'gol', x: s * 18.4, z: -1, ry: s > 0 ? -Math.PI / 2 : Math.PI / 2 });
        for (const e of [-1, 1]) b.solid(s * 18.4, -1 + e * 1.85, 0.12, 0, 1.6);
        b.solid(s * 19.4, -1, 0.12, 1.8, 1.4);
      }
      b.prop({ k: 'arquibancada', x: 0, z: -16.6, w: 16 });
      b.solid(0, -16.7, 8, 1.4, 1.6);
      for (const [x, z] of [[-23.5, -15.5], [23.5, -15.5], [-23.5, 13.6], [23.5, 13.6]] as const) {
        b.prop({ k: 'refletor', x, z, ry: Math.atan2(-x, -z) });
        b.solid(x, z, 0.25, 0, 5);
      }
      b.prop({ k: 'calcada', x: 0, z: 17.6, w: 56, d: 1.6 });
      b.clear(0, 18.4, 28, 1.8);
      b.fence('tela', [[-2.4, 2.4]]);
      b.tree('carvalho', -25.4, 4, 0.9);
      b.tree('bordo', 25.4, 2, 0.9);
      b.patch(-10, -6, 1.6, KIND.brilho);
      b.patch(12, 5, 1.6, KIND.brilho);
      b.patch(0, 14, 1.6, KIND.flor);
      b.patch(-24, -4, 3, KIND.cana, 210);
      b.secret('bola', 7.5, 3.4, 1, 180);
      b.secret('placar', 23, -5, 1.8, 300, -Math.PI / 2, [[0, 0, 0.2, 1.2, 2]]);
      b.secret('trampolim', -23, 8.5, 1.9, 200);
      b.secret('tesouro', 24.4, -11.4, 1, 500, 1, [[0, 0, 0.4, 0, 0.6]]);
      b.lot.bin = { x: -5.4, z: 15 };
      b.clearDisc(-5.4, 15, 1.5);
      b.clear(0, 14.4, 2.2, 2.4);
      b.lot.spawn = { x: 0, z: 15.6, yaw: Math.PI };
      b.lot.park = [{ x: 4.6, z: 17.6, yaw: Math.PI }, { x: 8, z: 17.6, yaw: Math.PI }, { x: 12, z: 17.6, yaw: Math.PI }, { x: 16.4, z: 17.6, yaw: Math.PI }];
      b.clear(9, 15.8, 9, 1);
    },
  },
  {
    id: 'praia',
    name: 'Cabana da praia',
    ask: 'O capim da duna tomou a cabana. Cadê a areia?',
    who: 'surfista',
    pay: 4200,
    need: 3,
    want: ['limpo'],
    w: 48,
    d: 40,
    seed: 47,
    color: '#ffd98a',
    build(b) {
      b.lot.sky = { hour: 16.9, weather: 'clear' };
      b.lot.ground = 'areia';
      b.hills(1.5, [
        [-9, -6, 5, 4],
        [0, 17, 24, 3],
      ]);
      const a = b.zone('duna', 'Duna grande', 320);
      const c = b.zone('cabana', 'Volta da cabana', 320);
      const e = b.zone('fundo', 'Beira do mar', 420);
      b.grass(a, 104, (x, z) => x > 2 && x < 23.5 && z > -8 && z < 16 && vnoise(x / 4, z / 4, 5) > 0.24, KIND.seco);
      b.grass(c, 88, (x, z) => x < 2 && x > -23.5 && z > -12 && z < 16 && vnoise(x / 4, z / 4, 6) > 0.2);
      b.grass(e, 126, (x, z) => Math.abs(x) < 23.5 && z < (x < 2 ? -12 : -8) && z > -17.5 + vnoise(x / 3, 1, 3) * 2, KIND.seco);
      b.prop({ k: 'cabana', x: -9, z: -6 });
      b.solid(-9, -6.4, 3, 2.4, 3.6);
      b.clear(-9, -2.9, 3.2, 1.3);
      b.prop({ k: 'mar', x: 0, z: -42, w: 160, d: 46 });
      b.prop({ k: 'calcada', x: 0, z: 17.6, w: 48, d: 1.6 });
      b.clear(0, 18.4, 24, 1.8);
      b.fence('cordas', [[-2.4, 2.4], [10, 15]]);
      for (const [x, z, s] of [[-19, 9, 1], [-3, -14, 1.1], [19.6, 12, 1.05], [16, -13, 0.95], [-20, -12, 1]] as const) b.tree('coqueiro', x, z, s, 0.24);
      b.patch(12, 6, 1.6, KIND.brilho);
      b.patch(-16, 2, 1.5, KIND.brilho);
      b.patch(8, -12, 1.5, KIND.flor);
      b.patch(20, -2, 3, KIND.cana, 200);
      b.secret('prancha', -14.6, -1.4, 1.2, 160, 0.4, [[0, 0, 0.3, 0, 1.6]]);
      b.secret('barco', 13, -4, 2.3, 300, 0.7, [[0, 0, 1.1, 0, 0.9], [0.9, 0.9, 0.7, 0, 0.9], [-0.9, -0.9, 0.7, 0, 0.9]]);
      b.secret('pato', 6, 11, 1.2, 160, -0.4, [[0, 0, 0.45, 0, 0.9]]);
      b.secret('tesouro', -6, -15, 1, 600, 0.2, [[0, 0, 0.4, 0, 0.6]]);
      b.lot.bin = { x: 5.4, z: 14.8 };
      b.clearDisc(5.4, 14.8, 1.5);
      b.clear(0, 14.6, 2.4, 2.2);
      b.lot.spawn = { x: 0, z: 15.8, yaw: Math.PI };
      b.lot.park = [{ x: 12.4, z: 17.6, yaw: Math.PI }, { x: 9, z: 17.6, yaw: Math.PI }, { x: -5, z: 17.6, yaw: Math.PI }, { x: -10, z: 17.6, yaw: Math.PI }];
    },
  },
  {
    id: 'castelo',
    name: 'Castelo do Rei Bocejo',
    ask: 'Dormi cem anos e o mato cresceu. Acorda meu castelo!',
    who: 'rei',
    pay: 6500,
    need: 4,
    want: ['listras', 'limpo'],
    w: 64,
    d: 48,
    seed: 59,
    color: '#b9a3ff',
    build(b) {
      b.lot.sky = { hour: 17.1, weather: 'fair' };
      b.hills(1.1, [
        [0, -13, 13, 8],
        [0, 8, 2.4, 16],
      ]);
      const a = b.zone('esq', 'Jardim do dragão', 520);
      const c = b.zone('dir', 'Jardim da princesa', 520);
      const e = b.zone('fundo', 'Atrás da torre', 640);
      b.grass(a, 118, rect(-31.5, -6, -2, 20.4));
      b.grass(c, 118, rect(2, -6, 31.5, 20.4));
      b.grass(e, 158, (x, z) => Math.abs(x) < 31.5 && z > -23.5 && z < -6);
      b.prop({ k: 'castelo', x: 0, z: -13 });
      b.solid(0, -13, 11, 6, 9);
      for (const [x, z] of [[-11, -7], [11, -7], [-11, -19], [11, -19]] as const) b.solid(x, z, 2.1, 0, 12);
      b.clear(0, -5.6, 3, 1.6);
      b.prop({ k: 'caminho', x: 0, z: 8, w: 3.4, d: 25 });
      b.clear(0, 8, 1.9, 12.6);
      b.prop({ k: 'calcada', x: 0, z: 21.6, w: 64, d: 1.6 });
      b.clear(0, 22.4, 32, 1.8);
      b.fence('muro', [[-2, 2], [18, 24]]);
      for (const s of [-1, 1])
        for (const z of [2, 9, 16]) {
          b.prop({ k: 'topiaria', x: s * 4.4, z, n: z });
          b.solid(s * 4.4, z, 0.6, 0, 1.8);
        }
      b.tree('carvalho', -27, 15, 1.2);
      b.tree('ipe', 27, 14, 1);
      b.tree('bordo', -27, -18, 1.1);
      b.tree('ipe', 27.4, -18.6, 1);
      b.patch(-20, 4, 4, KIND.cana, 220);
      b.patch(21, -13, 4.4, KIND.cana, 225);
      b.patch(14, 6, 1.8, KIND.brilho);
      b.patch(-12, 16, 1.8, KIND.brilho);
      b.patch(-21, -13, 1.8, KIND.brilho);
      b.patch(9, 14, 1.8, KIND.flor);
      b.secret('espada', -10, 8, 1.4, 340, 0.3, [[0, 0, 0.6, 0, 0.8]]);
      b.secret('canhao', 12, 11, 1.6, 300, -0.6, [[0, 0, 0.7, 0, 0.9]]);
      b.secret('fonte', 22, 5, 1.4, 220, 0, [[0, 0, 0.42, 0, 1]]);
      b.secret('lago', -23, -5, 2.6, 320, 0, [[0, 0, 1.75, 0, 0.3]]);
      b.secret('coreto', 24, -8, 2.2, 320, 0.4, []);
      b.secret('tesouro', -29, -21, 1, 900, 0.8, [[0, 0, 0.4, 0, 0.6]]);
      b.lot.bin = { x: 21, z: 18.6 };
      b.clearDisc(21, 18.6, 1.6);
      b.lot.spawn = { x: 0, z: 20, yaw: Math.PI };
      b.lot.park = [{ x: 21, z: 21.6, yaw: Math.PI }, { x: 16.6, z: 21.6, yaw: Math.PI }, { x: 12, z: 21.6, yaw: Math.PI }, { x: 7, z: 21.6, yaw: Math.PI }];
    },
  },
  {
    id: 'desenho',
    name: 'Desenho gigante',
    ask: 'Apare só dentro da linha. Lá do balão vai aparecer um desenho!',
    who: 'artista',
    pay: 2600,
    need: 2,
    want: ['desenho'],
    w: 40,
    d: 40,
    seed: 71,
    color: '#7fd8ff',
    build(b) {
      b.lot.sky = { hour: 10.4, weather: 'fair' };
      const a = b.zone('arte', 'Dentro do desenho', 500);
      const keep = (b.lot.keep = new Uint8Array(b.f.nx * b.f.nz));
      // carinha de Bloop: bolha com olhos e sorriso de capim alto (o que fica em pé é o traço)
      const cx = 0;
      const cz = -2.4;
      const art = (x: number, z: number) => {
        const r = Math.hypot(x - cx, z - cz);
        if (r > 14) return false;
        const eye = Math.hypot(Math.abs(x) - 5, (z - cz + 3.6) * 0.8);
        if (eye < 2.5 && eye > 0.9) return false;
        const s = Math.hypot(x - cx, z - cz - 1);
        if (s > 6.6 && s < 8.6 && z - cz > 2.6) return false;
        if (Math.hypot(Math.abs(x) - 9.4, z - cz - 1.6) < 1.3) return false;
        return true;
      };
      b.grass(a, 74, (x, z) => Math.abs(x) < 18.5 && z > -18.5 && z < 14.8, KIND.macio, 0.18);
      const f = b.f;
      for (let i = 0; i < f.nat.length; i++) {
        if (!f.nat[i]) continue;
        const x = f.x0 + ((i % f.nx) + 0.5) * CELL;
        const z = f.z0 + (((i / f.nx) | 0) + 0.5) * CELL;
        if (art(x, z)) continue;
        f.zone[i] = 0;
        keep[i] = 1;
      }
      b.prop({ k: 'linha', x: 0, z: 0 });
      b.prop({ k: 'balao', x: 12, z: -24 });
      b.prop({ k: 'calcada', x: 0, z: 17.6, w: 40, d: 1.6 });
      b.clear(0, 18.4, 20, 1.8);
      b.fence('cerquinha', [[-2.4, 2.4]]);
      b.clear(0, 14.6, 2.4, 2.2);
      b.lot.bin = { x: -4.6, z: 15.2 };
      b.clearDisc(-4.6, 15.2, 1.4);
      b.clear(8, 15.6, 9, 1);
      b.secret('gnomo', 0, -14.8, 0.9, 120, 0, [[0, 0, 0.2, 0, 0.7]]);
      b.lot.spawn = { x: 0, z: 15.8, yaw: Math.PI };
      b.lot.park = [{ x: 5, z: 17.4, yaw: Math.PI }, { x: 8.4, z: 17.4, yaw: Math.PI }, { x: 12, z: 17.4, yaw: Math.PI }, { x: 16, z: 17.4, yaw: Math.PI }];
    },
  },
];
export const lotDef = (id: string): LotDef => LOTS.find((l) => l.id === id) ?? LOTS[0];
const cache = new Map<string, Lot>();
/** monta (ou devolve zerado) o lote */
export function makeLot(id: string): Lot {
  let l = cache.get(id);
  if (!l) {
    const d = lotDef(id);
    const b = new LotBuilder(d);
    d.build(b);
    l = b.done();
    if (cache.size > 1) cache.clear();
    cache.set(id, l);
  } else l.f.reset(l.zones.length);
  return l;
}
/** empurra um círculo (x,z,r) para fora das paredes; `open` diz quais objetos escondidos já apareceram */
export function pushOut(l: Lot, x: number, z: number, r: number, open: (sec: number) => boolean, out: { x: number; z: number; hit: boolean }): void {
  out.hit = false;
  for (let it = 0; it < 2; it++)
    for (const s of l.solids) {
      if (s.sec !== undefined && !open(s.sec)) continue;
      if (s.hd) {
        const dx = x - s.x;
        const dz = z - s.z;
        const ox = s.hw + r - Math.abs(dx);
        const oz = s.hd + r - Math.abs(dz);
        if (ox <= 0 || oz <= 0) continue;
        // quina: círculo contra o canto
        const cx = Math.max(0, Math.abs(dx) - s.hw);
        const cz = Math.max(0, Math.abs(dz) - s.hd);
        if (cx > 0 && cz > 0) {
          const d = Math.hypot(cx, cz);
          if (d >= r) continue;
          x += (Math.sign(dx) * cx * (r - d)) / d;
          z += (Math.sign(dz) * cz * (r - d)) / d;
        } else if (ox < oz) x += Math.sign(dx || 1) * ox;
        else z += Math.sign(dz || 1) * oz;
        out.hit = true;
      } else {
        const dx = x - s.x;
        const dz = z - s.z;
        const R = s.hw + r;
        const d2 = dx * dx + dz * dz;
        if (d2 >= R * R) continue;
        const d = Math.sqrt(d2) || 1e-4;
        x += (dx / d) * (R - d);
        z += (dz / d) * (R - d);
        out.hit = true;
      }
    }
  const f = l.f;
  const m = 0.8 + r;
  x = Math.max(f.x0 + m, Math.min(f.x0 + f.w - m, x));
  z = Math.max(f.z0 + m, Math.min(f.z0 + f.d - 0.4 - r, z));
  out.x = x;
  out.z = z;
}

/* ============================================================
 *  NOITE — HOSPITAL BOA NOITE, ala infantil. Um corredor comprido, seis salas, uma lua pintada que dorme.
 *  Cada sala tem um bicho na placa (urso, coruja, coelho): dá para lembrar sem ler.
 *  Anomalias = trocas neste cenário (ver `ANOS`): nada pisca nem treme como defeito; é uma coisa ERRADA.
 * ============================================================ */
import * as THREE from 'three';
import { t } from '../../../i18n';
import * as D from './desenhos';
import { Lugar, sf, type Hole, type Obj, type Room } from './lugar';
import * as P from './pecas';

export interface Ano {
  id: string;
  /** sala */
  r: string;
  /** onde mirar */
  p: [number, number, number];
  /** 1 na cara · 2 sutil · 3 assustadora */
  k: 1 | 2 | 3;
  on(v: boolean): void;
  /** se mexe enquanto ligada */
  tick?(dt: number, cam: THREE.Vector3): void;
  /** raio do alvo (m) */
  s?: number;
}
export interface Porta {
  id: string;
  room: string;
  o: Obj;
  /** 0 fechada … 1 aberta */
  a: number;
  want: number;
  /** centro do vão e lado do corredor */
  x: number;
  z: number;
  side: 1 | -1;
  open: number;
  box: ReturnType<Lugar['solid']>;
}
export interface Cena {
  L: Lugar;
  anos: Ano[];
  portas: Porta[];
  /** onde começa e para onde olha */
  start: { x: number; z: number; yaw: number };
  /** quadro de luz */
  fuse: { x: number; z: number };
  /** pontos de caminhada das criaturas: corredor de ponta a ponta e o miolo de cada sala */
  hall: { x: number; z0: number; z1: number };
  /** nomes falados das salas */
  name(room: string): string;
  update(dt: number, cam: THREE.Vector3): void;
  /** lâmpada do raio / lua */
  sky: number[];
  /** som da sala: eco 0..1 */
  drip: THREE.Vector3;
  radio: THREE.Vector3;
}

const W1 = sf('parede', 0.55, 0.85);
const TILE = sf('azulejo', 0.42, 0.8);
const H = 2.9;
const DW = 0.98;

export async function hospital(tier: number, step?: (k: number) => void): Promise<Cena> {
  const L = new Lugar(tier);
  const A = L.atlas;
  D.base(A);
  const cv = (id: string, w: number, h: number, f: (x: CanvasRenderingContext2D, w: number, h: number) => void) => A.add(id, w, h, f);
  cv('mural', 800, 428, (x, w, h) => D.mural(x, w, h, 'normal'));
  cv('mural!', 800, 428, (x, w, h) => D.mural(x, w, h, 'olhos'));
  const sinal = (id: string, n: string, bg: string, d: typeof D.bichoUrso) => {
    for (const k of ['normal', 'sorriso'] as const) cv(id + (k === 'normal' ? '' : '!'), 200, 240, (x, w, h) => D.placa(x, w, h, n, bg, (q) => d(q, w / 2, h * (d === D.bichoCoelho ? 0.5 : 0.4), w * 0.24, k)));
  };
  sinal('p1', '1', '#5c7f4c', D.bichoUrso);
  sinal('p2', '2', '#4a6b93', D.bichoCoruja);
  sinal('p3', '3', '#a86a4e', D.bichoCoelho);
  cv('relogio', 170, 170, (x, w) => D.relogio(x, w, 'normal'));
  cv('relogio!', 170, 170, (x, w) => D.relogio(x, w, 'torto'));
  cv('saida', 300, 110, (x, w, h) => D.placa(x, w, h, t('ano3.d.saida', 'SAÍDA'), '#1f8a4c'));
  cv('saida!', 300, 110, (x, w, h) => D.placa(x, w, h, t('ano3.d.fica', 'FIQUE'), '#a3231d'));
  cv('chapa1', 230, 290, (x, w, h) => D.chapa(x, w, h, 'peito'));
  cv('chapa2', 230, 290, (x, w, h) => D.chapa(x, w, h, 'mao'));
  cv('chapa!', 230, 290, (x, w, h) => D.chapa(x, w, h, 'errada'));
  cv('jan', 400, 340, (x, w, h) => D.janela(x, w, h, false));
  cv('jan!', 400, 340, (x, w, h) => D.janela(x, w, h, true));
  for (let i = 0; i < 3; i++) cv('des' + i, 200, 150, (x, w, h) => D.desenhoCrianca(x, w, h, i));
  cv('shh', 200, 270, (x, w, h) => D.cartaz(x, w, h, 'silencio'));
  cv('maos', 200, 270, (x, w, h) => D.cartaz(x, w, h, 'maos'));
  cv('mao', 90, 130, (x, w, h) => D.mao(x, w, h, 'rgba(18,20,24,.85)'));
  cv('urso', 380, 380, (x, w, h) => (D.bichoUrso(x, w / 2, h * 0.56, w * 0.36), D.gasta(x, w, h, 170, 2)));
  cv('coruja', 380, 400, (x, w, h) => (D.bichoCoruja(x, w / 2, h * 0.42, w * 0.32), D.gasta(x, w, h, 170, 4)));
  cv('coruja!', 380, 400, (x, w, h) => (D.bichoCoruja(x, w / 2, h * 0.42, w * 0.32, 'olhos'), D.gasta(x, w, h, 170, 4)));
  cv('esp', 380, 160, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#3c5050');
    g.addColorStop(0.5, '#62787a');
    g.addColorStop(1, '#2b3a3c');
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
    x.fillStyle = 'rgba(210,230,230,.13)';
    x.beginPath();
    x.moveTo(w * 0.2, 0);
    x.lineTo(w * 0.42, 0);
    x.lineTo(w * 0.18, h);
    x.lineTo(0, h);
    x.fill();
  });
  cv('esp!', 380, 160, (x, w, h) => {
    x.fillStyle = 'rgba(190,206,206,.72)';
    x.fillRect(0, 0, w, h);
    x.fillStyle = '#1c2627';
    x.font = "700 84px 'Fredoka',sans-serif";
    x.textAlign = 'center';
    x.fillText(t('ano3.d.oi', 'TE VI'), w / 2, h * 0.6);
    x.strokeStyle = 'rgba(28,38,39,.5)';
    x.lineWidth = 5;
    for (let i = 0; i < 9; i++) (x.beginPath(), x.moveTo(w * (0.2 + i * 0.075), h * 0.62), x.lineTo(w * (0.2 + i * 0.075), h * (0.7 + ((i * 7) % 5) * 0.05)), x.stroke());
  });
  const letra = (id: string, s: string) => cv(id, 60, 60, (x) => {
    x.fillStyle = '#f6efd8';
    x.font = "700 50px 'Fredoka',sans-serif";
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(s, 30, 32);
  });
  [...'BLOOP'].forEach((c, i) => letra('l' + i, c));
  [...t('ano3.d.corre', 'CORRE').slice(0, 5)].forEach((c, i) => letra('m' + i, c));
  cv('elev', 90, 90, (x) => {
    x.fillStyle = '#ff9d3c';
    x.beginPath();
    x.moveTo(45, 12);
    x.lineTo(76, 58);
    x.lineTo(14, 58);
    x.fill();
  });

  /* ---------------- salas ---------------- */
  const po = L.room('posto', -3.6, 0.2, 3.6, 5.2, H);
  const c1 = L.room('corA', -1.4, -12, 1.4, 0, H);
  const c2 = L.room('corB', -1.4, -24, 1.4, -12, H);
  const s1 = L.room('q1', -6.4, -6.6, -1.6, -1.8, H);
  const s2 = L.room('q2', 1.6, -8.4, 6.4, -3.6, H);
  const rx = L.room('raio', -6.4, -13.6, -1.6, -8.6, H);
  const br = L.room('brinca', 1.6, -15.6, 6.8, -10.4, H);
  const ba = L.room('banho', -5.8, -20.6, -1.6, -16, H);
  const lz = L.room('luz', 1.6, -22, 5.4, -18, H);

  /* ---------------- lâmpadas (até 4 por sala; a 1ª é a do forro) ---------------- */
  const cold = '#cfe2ff',
    warm = '#ffc887';
  const tubo = (r: string, x: number, z: number, k: number, also: string[] = [], c = cold) => L.lamp(r, x, H - 0.06, z, c, k, { h: [0.13, 0.6], down: 0.75, also });
  const lC = [tubo('corA', 0, -2.6, 2.5, ['posto', 'q1']), tubo('corA', 0, -8.6, 2.5, ['q2', 'raio']), tubo('corB', 0, -14.6, 2.5, ['corA', 'brinca']), tubo('corB', 0, -20.4, 2.5, ['banho', 'luz'])];
  const lSai = L.lamp('corB', 0, 2.52, -23.7, '#3dff9a', 0.55, { h: [0.3, 0.11], face: 1 });
  const lFim = L.lamp('corB', 0, 1.6, -23.8, '#8fb4e8', 0.9, { h: [0.55, 0.55], face: 1 });
  const lP = [tubo('posto', -1.6, 2.6, 2.4, ['corA']), L.lamp('posto', 1.05, 1.36, 3.55, warm, 0.55, { h: [0.1, 0.1] }), L.lamp('posto', 0, 2.55, 5.05, '#ff9d3c', 0.35, { h: [0.1, 0.1], face: 1 })];
  const quarto = (r: string, x: number, z: number, ax: number, az: number, wx: number, wz: number) => [tubo(r, x, z, 2.3), L.lamp(r, ax, 1.05, az, warm, 0.5, { h: [0.1, 0.1] }), L.lamp(r, wx, 1.6, wz, '#8fb4e8', 0.8, { h: [0.6, 0.6], face: 2 })];
  const lQ1 = quarto('q1', -4, -4.2, -4.0, -6.1, -6.25, -4.2);
  const lQ2 = quarto('q2', 4, -6, 4.2, -7.95, 6.25, -6);
  const lRx = [tubo('raio', -4, -11, 2.1), L.lamp('raio', -4, 1.62, -13.35, '#dff0ff', 1.0, { h: [0.7, 0.27], face: 1 })];
  const lBr = [tubo('brinca', 4.2, -13, 2.3), L.lamp('brinca', 6.3, 1.5, -10.8, '#ffb070', 0.6, { h: [0.12, 0.12] }), L.lamp('brinca', 6.65, 1.6, -13, '#8fb4e8', 0.8, { h: [0.6, 0.6], face: 2 })];
  const lBa = [tubo('banho', -3.7, -18.2, 2.0), L.lamp('banho', -3.8, 2.05, -20.45, '#e6f1ff', 0.6, { h: [0.4, 0.04], face: 1 })];
  const lLz = [L.lamp('luz', 3.5, 2.3, -20, '#ffbf73', 1.2, { h: [0.05, 0.05] }), L.lamp('luz', 5.1, 1.9, -20, '#ff4a2a', 0.25, { h: [0.03, 0.03], face: 2 })];

  /* ---------------- casca ---------------- */
  const door = (z: number): Hole => ({ a: z - DW / 2, b: z + DW / 2, y1: 2.1 });
  const d1 = -5.4,
    d2 = -7.2,
    d3 = -9.8,
    d4 = -11.6,
    d5 = -17.2,
    d6 = -20.8;
  const win = (z: number): Hole => ({ a: z - 0.8, b: z + 0.8, y0: 0.95, y1: 2.3 });
  const bands = (lo: number, hi: number, tile = false) => [
    { y0: 0, y1: 1.12, s: tile ? TILE : W1, c: lo },
    { y0: 1.12, y1: 1.2, s: sf('madeira', 0.45, 0.4), c: 0x6d5a44 },
    { y0: 1.2, y1: H, s: W1, c: hi },
  ];
  const lino = sf('lino', 0.5, 0.5);
  const forro = sf('forro', 0.5, 0.35);
  const shell = (r: Room, hs: Parameters<Lugar['walls']>[1], b: ReturnType<typeof bands>, fl = lino, fc = 0xffffff, o: Parameters<Lugar['walls']>[3] = { skirt: 0x2c3533 }) => {
    L.walls(r, hs, b, o);
    L.floor(r, fl, fc);
    L.ceil(r, forro, 0xd9d8cf);
    r.u.uWet.value = 0.3;
  };
  const mid: Hole = { a: -1.4, b: 1.4, y1: H, open: true };
  shell(po, { n: [mid], s: [{ a: -0.75, b: 0.75, y1: 2.25 }] }, bands(0x4f7a72, 0xc9c6b2));
  shell(c1, { s: [mid], n: [mid], w: [door(d1), door(d3)], e: [door(d2), door(d4)] }, bands(0x4f7a72, 0xc9c6b2), lino, 0xffffff, { skirt: 0x2c3533, rail: 0x8a6d4c });
  shell(c2, { s: [mid], n: [{ a: -0.85, b: 0.85, y1: 2.2 }], w: [door(d5)], e: [door(d6)] }, bands(0x4f7a72, 0xc9c6b2), lino, 0xffffff, { skirt: 0x2c3533, rail: 0x8a6d4c });
  c1.u.uWet.value = 0.5;
  c2.u.uWet.value = 0.75;
  shell(s1, { e: [door(d1)], w: [win(-4.2)] }, bands(0x71885c, 0xcbc7ad));
  shell(s2, { w: [door(d2)], e: [win(-6)] }, bands(0x4f6d8f, 0xc3c8c6));
  shell(rx, { e: [door(d3)] }, bands(0x5b6a70, 0x9fa9a8));
  shell(br, { w: [door(d4)], e: [win(-13)] }, bands(0xa8714e, 0xd6c79c), sf('madeira', 0.45, 0.4), 0xb79268);
  shell(ba, { e: [door(d5)] }, [{ y0: 0, y1: 1.7, s: TILE, c: 0xa9beb8 }, { y0: 1.7, y1: 1.76, s: TILE, c: 0x3f6b66 }, { y0: 1.76, y1: H, s: W1, c: 0xb4bbb2 }], sf('azulejo', 0.45, 0.9), 0x7f918d);
  ba.u.uWet.value = 0.9;
  shell(lz, { w: [door(d6)] }, [{ y0: 0, y1: H, s: sf('tijolo', 0.5, 0.7), c: 0x9a8f86 }], sf('cimento', 0.5, 0.9), 0x8d8a84);
  lz.u.uWet.value = 0.6;

  /* ---------------- iluminação modelada ---------------- */
  const g = Lugar.glow;
  const cal = (r: Room, i: number, ry = 0) => P.calha(r.b, L.lamps[i].p.x, H, L.lamps[i].p.z, g(i), 0xdfeeff, ry);
  cal(c1, lC[0].i);
  cal(c1, lC[1].i);
  cal(c2, lC[2].i);
  cal(c2, lC[3].i);
  cal(po, lP[0].i);
  cal(s1, lQ1[0].i);
  cal(s2, lQ2[0].i);
  cal(rx, lRx[0].i);
  cal(br, lBr[0].i);
  cal(ba, lBa[0].i);
  lz.b.at(3.5, H, -20, (b) => {
    b.use(P.M.borracha, 0x14100d).cyl(0.004, 0.5, 'y', 0, -0.25, 0, 6).cyl(0.022, 0.06, 'y', 0, -0.52, 0, 12);
    b.use(P.M.louca, 0xffdca0, g(lLz[0].i)).ball(0.035, 0, -0.585, 0, 14, 1, 1.25, 1);
  });

  /* ---------------- janelas ---------------- */
  const jan = (r: Room, id: string, x: number, z: number, ry: number, w: number, y0: number, y1: number, lamp: number) => {
    const s = Math.sign(Math.sin(ry)) || 1;
    const h = y1 - y0;
    L.decal(r, 'jan', x, (y0 + y1) / 2, z, ry, w, h, { e: 0.9, solo: id });
    L.decal(r, 'jan!', x, (y0 + y1) / 2, z, ry, w, h, { e: 0.9, solo: id + '!', hidden: true });
    r.b.use(P.M.esmalte, 0xb9beb4);
    const q = x + s * 0.03;
    r.b.box(0.05, h, 0.045, q, (y0 + y1) / 2, z, 0.008).box(0.05, 0.045, w, q, y0 + h * 0.6, z, 0.008);
    void lamp;
  };
  jan(s1, 'jan1', -6.5, -4.2, Math.PI / 2, 1.6, 0.95, 2.3, lQ1[2].i);
  jan(s2, 'jan2', 6.5, -6, -Math.PI / 2, 1.6, 0.95, 2.3, lQ2[2].i);
  jan(br, 'jan3', 6.9, -13, -Math.PI / 2, 1.6, 0.95, 2.3, lBr[2].i);

  /* ---------------- fim do corredor: porta dupla com vidro para a chuva ---------------- */
  L.decal(c2, 'jan', 0, 1.45, -24.07, 0, 1.7, 1.5, { e: 0.8 });
  c2.b.at(0, 0, -24.02, (b) => {
    for (const s of [-1, 1]) {
      b.use(sf('parede', 0.45, 0.8), 0x3c5a55).face([[s * 0.42 - 0.415, 0.01], [s * 0.42 + 0.415, 0.01], [s * 0.42 + 0.415, 2.19], [s * 0.42 - 0.415, 2.19]], 0.05, 0, 0, 0, 0.006, [[[s * 0.42 - 0.27, 0.95], [s * 0.42 + 0.27, 0.95], [s * 0.42 + 0.27, 2.02], [s * 0.42 - 0.27, 2.02]]]);
      b.use(P.M.aco, 0x9aa09e).bar([s * 0.1, 1.0, 0.075], [s * 0.76, 1.0, 0.075], 0.017, 10).bar([s * 0.1, 1.0, 0.02], [s * 0.1, 1.0, 0.075], 0.014).bar([s * 0.76, 1.0, 0.02], [s * 0.76, 1.0, 0.075], 0.014);
      for (let i = 1; i < 3; i++) b.box(0.012, 1.07, 0.012, s * 0.42 - 0.27 + i * 0.18, 1.485, 0, 0.002);
    }
    // corrente com cadeado: por aqui não se sai
    b.use(P.M.oxido, 0x8a8078);
    for (let i = 0; i < 9; i++) b.at(-0.2 + i * 0.05, 1.0 - Math.sin((i / 8) * Math.PI) * 0.09, 0.1, () => b.lathe([[0.016, -0.005], [0.026, -0.005], [0.026, 0.005], [0.016, 0.005], [0.016, -0.005]], i % 2 ? 'z' : 'y', 0, 0, 0, 10), 0, 0, 0.2 * i);
    b.use(P.M.aco, 0xb08c3a).box(0.07, 0.08, 0.03, 0, 0.86, 0.11, 0.01);
  });
  L.solid(-0.85, 0, -24.1, 0.85, 2.2, -23.98);
  c2.b.use(P.M.esmalte, 0xd6d8d0).box(0.66, 0.26, 0.05, 0, 2.52, -23.92, 0.012);
  L.decal(c2, 'saida', 0, 2.52, -23.89, 0, 0.6, 0.22, { e: 1.6, solo: 'saida' });
  L.decal(c2, 'saida!', 0, 2.52, -23.89, 0, 0.6, 0.22, { e: 1.9, solo: 'saida!', hidden: true });

  /* ---------------- posto ---------------- */
  L.decal(po, 'sombra', 1.0, 0.012, 3.5, 0, 3.4, 1.3, { rx: -Math.PI / 2 });
  po.b.at(1.95, 0, 3.6, (b) => P.mesaPosto(b), 0, Math.PI, 0);
  L.solid(0.4, 0, 3.3, 3.5, 1.05, 3.98);
  po.b.at(1.05, 1.065, 3.55, (b) => P.abajur(b, g(lP[1].i)), 0, 0, 0);
  po.b.at(2.0, 1.065, 3.62, (b) => P.monitor(b, 0.03), 0, Math.PI, 0);
  po.b.at(2.95, 1.065, 3.55, (b) => P.radio(b, g(lP[1].i)), 0, Math.PI + 0.3, 0);
  po.b.at(0.65, 1.065, 3.7, (b) => P.telefone(b), 0, Math.PI, 0);
  const fone = L.obj('fone', 'posto', 0.65, 1.175, 3.72, 0, (b) => P.gancho(b));
  po.b.at(-3.35, 0, 1.6, (b) => P.armario(b), 0, Math.PI / 2, 0);
  L.solid(-3.6, 0, 1.1, -3.1, 1.95, 2.1);
  po.b.at(-3.3, 0, 3.6, (b) => P.banco(b, 3), 0, Math.PI / 2, 0);
  L.solid(-3.6, 0, 2.75, -2.95, 0.9, 4.45, { thin: true });
  po.b.at(3.35, 0, 0.75, (b) => P.bebedouro(b), 0, -Math.PI / 2, 0);
  L.solid(3.1, 0, 0.55, 3.6, 1.4, 0.95);
  L.decal(po, 'shh', -2.3, 1.75, 0.21, 0, 0.5, 0.68);
  L.decal(po, 'maos', 2.3, 1.75, 0.21, 0, 0.5, 0.68);
  [0, 1, 2].forEach((i) => L.decal(po, 'des' + i, -3.59, 1.72 + (i % 2) * 0.1, 3.05 + i * 0.52, Math.PI / 2, 0.42, 0.32, { rz: (i - 1) * 0.06 }));
  // elevador: portas de aço, moldura e seta acesa
  po.b.at(0, 0, 5.28, (b) => {
    for (const s of [-1, 1]) {
      b.use(sf('metal', 0.42, 0.5), 0xa8aeac).box(0.74, 2.24, 0.04, s * 0.373, 1.12, 0, 0.004);
      for (let i = 0; i < 3; i++) b.box(0.5, 0.008, 0.006, s * 0.373, 0.5 + i * 0.06, -0.022, 0.002);
    }
    b.use(P.M.aco, 0x6f7675).box(1.9, 0.12, 0.06, 0, 2.32, -0.1, 0.01).box(0.12, 2.3, 0.06, -0.83, 1.15, -0.1, 0.01).box(0.12, 2.3, 0.06, 0.83, 1.15, -0.1, 0.01);
    b.use(P.M.borracha, 0x111314).box(0.24, 0.16, 0.03, 0, 2.55, -0.09, 0.006);
  });
  L.solid(-0.75, 0, 5.2, 0.75, 2.25, 5.4);
  L.decal(po, 'elev', 0, 2.55, 5.17, Math.PI, 0.12, 0.12, { e: 2 });

  // pórtico entre a entrada e o corredor
  for (const s of [-1, 1]) po.b.use(sf('madeira', 0.5, 0.5), 0x6d5a44).box(0.16, H, 0.34, s * 1.45, H / 2, 0.1, 0.014);
  po.b.box(2.76, 0.16, 0.34, 0, H - 0.08, 0.1, 0.014);

  /* ---------------- corredor ---------------- */
  L.decal(c1, 'mural', -1.39, 1.86, -2.55, Math.PI / 2, 2.35, 1.26, { solo: 'mural' });
  L.decal(c1, 'mural!', -1.39, 1.86, -2.55, Math.PI / 2, 2.35, 1.26, { solo: 'mural!', hidden: true });
  const plac = (r: Room, id: string, side: 1 | -1, z: number, y = 1.72) => {
    L.decal(r, id, side * 1.385, y, z, side > 0 ? -Math.PI / 2 : Math.PI / 2, 0.36, 0.43, { solo: id });
    L.decal(r, id + '!', side * 1.385, y, z, side > 0 ? -Math.PI / 2 : Math.PI / 2, 0.36, 0.43, { solo: id + '!', hidden: true });
  };
  plac(c1, 'p1', -1, d1 + 0.78);
  plac(c1, 'p2', 1, d2 + 0.78);
  plac(c1, 'p3', 1, d4 + 0.78);
  c1.b.at(1.37, 2.15, -4.6, (b) => b.use(P.M.borracha, 0x202427).cyl(0.2, 0.05, 'x', 0, 0, 0, 28, 0.012));
  for (const k of ['relogio', 'relogio!']) L.decal(c1, k, 1.34, 2.15, -4.6, -Math.PI / 2, 0.38, 0.38, { solo: k, hidden: k.endsWith('!') });
  const sombra = (r: Room, x: number, z: number, w: number, d: number) => L.decal(r, 'sombra', x, 0.012, z, 0, w, d, { rx: -Math.PI / 2 });
  c1.b.at(1.1, 0, -2.3, (b) => P.banco(b, 3), 0, -Math.PI / 2, 0);
  sombra(c1, 1.05, -2.3, 0.9, 1.9);
  L.solid(0.85, 0, -3.15, 1.4, 0.9, -1.45, { thin: true });
  const ext = (id: string, c: number) => L.obj(id, 'corA', -1.27, 0.75, -7.6, Math.PI / 2, (b) => P.extintor(b, c));
  ext('ext', 0xb3201c);
  const extA = ext('ext!', 0x2456b8);
  extA.o.visible = false;
  const roda = L.obj('roda', 'corA', -0.95, 0, -7.0 + 0.2, 0.55, (b) => P.cadeiraRodas(b));
  sombra(c1, -0.95, -6.8, 1.1, 1.2);
  const vaso = L.obj('vaso', 'corA', 1.12, 0, -9.7, 0.4, (b) => P.vaso(b));
  const vasoA = L.obj('vaso!', 'corA', 1.12, 0, -9.7, 0.4, (b) => P.vaso(b, true));
  vasoA.o.visible = false;
  sombra(c1, 1.1, -9.7, 0.7, 0.7);
  c2.b.at(1.02, 0, -16.6, (b) => P.maca(b));
  sombra(c2, 1.02, -16.6, 0.95, 2.3);
  L.solid(0.66, 0, -17.6, 1.4, 0.9, -15.6, { thin: true });
  // lençol dobrado em cima da maca → alguém de pé embaixo do lençol
  const lenA = L.obj('lencol', 'corB', 0.3, 0, -18.7, -0.2, (b) => {
    b.use(P.M.lencol, 0xe4e6de);
    b.surf((u, v) => {
      const a = u * TAU;
      const y = 1.82 * (1 - v) ** 0.92;
      const r = v < 0.12 ? 0.135 * Math.sqrt(1 - (1 - v / 0.12) ** 2) : v < 0.26 ? 0.13 + (v - 0.12) * 0.75 : 0.235 + (v - 0.26) * 0.17;
      const f = Math.max(0, v - 0.2);
      const w = 1 + Math.sin(a * 7 + v * 2) * 0.13 * f + Math.sin(a * 4 + 1) * 0.12 * f;
      return [Math.cos(a) * r * w * 1.08, y + (v > 0.93 ? Math.sin(a * 5) * 0.03 + 0.04 : 0), Math.sin(a) * r * w * 0.86];
    }, 44, 30, { two: 0.006 });
    b.use(sf('liso', 0.9, 0), 0x050506).ball(0.02, -0.045, 1.67, 0.105, 10, 1, 1.5, 0.5).ball(0.02, 0.045, 1.67, 0.105, 10, 1, 1.5, 0.5);
  });
  lenA.o.visible = false;
  c2.b.at(-1.12, 0, -14.2, (b) => P.carrinho(b));
  sombra(c2, -1.12, -14.2, 0.7, 0.95);
  L.solid(-1.4, 0, -14.6, -0.85, 0.95, -13.8);
  c2.b.at(-0.55, 0, -21.6, (b) => P.placaMolhado(b), 0, 0.4, 0);
  for (let i = 0; i < 6; i++) L.decal(c1, 'mao', -1.39, 1.35 + i * 0.26, -10.95 + (i % 2) * 0.24, Math.PI / 2, 0.17, 0.25, { solo: 'maos', hidden: true, rz: (i % 2 ? 1 : -1) * 0.25 });
  // porta a mais: aparece uma igualzinha onde só tinha parede
  const extra = L.obj('extra', 'corB', 1.4, 0, -13.2, Math.PI / 2, (b) => {
    b.use(sf('madeira', 0.5, 0.5), 0x9aa39c).box(0.09, 2.18, 0.1, -0.05, 1.09, 0, 0.012).box(0.09, 2.18, 0.1, 1.03, 1.09, 0, 0.012).box(1.17, 0.09, 0.1, 0.49, 2.14, 0, 0.012);
    b.at(0, 0, 0.02, () => P.porta(b, 0.98, 2.09, 0x20262a));
  });
  extra.o.visible = false;

  /* ---------------- quarto 1 (urso) ---------------- */
  L.decal(s1, 'urso', -4.9, 1.95, -1.81, Math.PI, 1.3, 1.3);
  const cam1 = L.obj('cama1', 'q1', -5.0, 0, -5.45, 0, (b) => P.cama(b, 0x8aa06a));
  cam1.o.rotation.y = cam1.r0 = 0;
  sombra(s1, -5.0, -5.45, 1.35, 2.5);
  L.solid(-5.5, 0, -6.5, -4.5, 0.75, -4.45);
  s1.b.at(-4.0, 0, -6.3, (b) => P.criado(b));
  s1.b.at(-4.0, 0.735, -6.3, (b) => P.abajur(b, g(lQ1[1].i)));
  L.solid(-4.25, 0, -6.55, -3.75, 0.74, -6.05);
  s1.b.at(-2.6, 0, -6.25, (b) => P.armario(b, 0.9, 1.85, 0xa9b494));
  L.solid(-3.1, 0, -6.6, -2.1, 1.95, -6.0);
  const poltrona = (b: import('../../../3d/model/mb').Mb, c: number) => {
    b.use(P.M.couro, c).box(0.66, 0.2, 0.6, 0, 0.34, 0.02, 0.07).box(0.66, 0.62, 0.17, 0, 0.72, -0.28, 0.07, -0.18).box(0.14, 0.34, 0.66, -0.36, 0.44, 0, 0.055).box(0.14, 0.34, 0.66, 0.36, 0.44, 0, 0.055);
    b.use(P.M.pau, 0x3b2c20);
    for (const x of [-0.3, 0.3]) for (const z of [-0.26, 0.26]) b.cyl(0.022, 0.2, 'y', x, 0.1, z, 8, 0.004);
  };
  s1.b.at(-5.75, 0, -2.45, (b) => poltrona(b, 0x596b46), 0, 2.2, 0);
  sombra(s1, -5.75, -2.45, 1.1, 1.1);
  L.solid(-6.15, 0, -2.85, -5.35, 1, -2.05);
  const ur = L.obj('urso', 'q1', -5.72, 0.43, -2.48, 2.2, (b) => P.urso(b));
  const urA = L.obj('urso!', 'q1', -3.3, 0, -3.0, 0.9, (b) => b.at(0, 0, 0, () => P.urso(b)));
  urA.o.scale.setScalar(2.9);
  urA.o.visible = false;
  // olhos embaixo da cama
  const olho = L.obj('olhos', 'q1', -4.6, 0.2, -4.75, 0.6, (b) => b.use(sf('liso', 0.1, 0), 0xfff2c8, Lugar.ALWAYS).ball(0.021, -0.045, 0, 0, 12, 1, 1.15, 0.6).ball(0.021, 0.045, 0, 0, 12, 1, 1.15, 0.6));
  olho.o.visible = false;

  /* ---------------- quarto 2 (coruja) ---------------- */
  L.decal(s2, 'coruja', 5.0, 1.92, -3.61, Math.PI, 1.3, 1.36, { solo: 'coruja' });
  L.decal(s2, 'coruja!', 5.0, 1.92, -3.61, Math.PI, 1.3, 1.36, { solo: 'coruja!', hidden: true });
  const cam2 = L.obj('cama2', 'q2', 5.3, 0, -7.25, 0, (b) => P.cama(b, 0x6b8bb0));
  sombra(s2, 5.3, -7.25, 1.35, 2.5);
  const boxC2 = L.solid(4.8, 0, -8.3, 5.8, 0.75, -6.25);
  s2.b.at(4.2, 0, -8.12, (b) => P.criado(b));
  s2.b.at(4.2, 0.735, -8.12, (b) => P.abajur(b, g(lQ2[1].i), 0xffd0a0));
  L.solid(3.95, 0, -8.4, 4.45, 0.74, -7.88);
  const so = L.obj('soro', 'q2', 4.3, 0, -6.9, 0.3, (b) => P.soro(b));
  s2.b.at(3.0, 2.3, -5.7, (b) => P.cortina(b, 2.2, 0x88a2ac), 0, 0, 0);
  L.solid(1.95, 0.6, -5.76, 4.1, 2.3, -5.64);
  s2.b.at(5.85, 0, -4.2, (b) => poltrona(b, 0x3f5876), 0, -2.3, 0);
  L.solid(5.45, 0, -4.6, 6.25, 1, -3.8);
  sombra(s2, 5.85, -4.2, 1.1, 1.1);

  /* ---------------- raio-x ---------------- */
  rx.b.at(-4.4, 0, -10.9, (b) => P.raioX(b));
  sombra(rx, -4.4, -10.9, 1.3, 2.4);
  L.solid(-5.3, 0, -11.9, -4.05, 0.86, -9.9);
  rx.b.at(-4, 1.62, -13.6, (b) => P.negatoscopio(b, g(lRx[1].i)));
  L.decal(rx, 'chapa1', -4.36, 1.62, -13.475, 0, 0.4, 0.5, { e: 0.55, solo: 'chapa' });
  L.decal(rx, 'chapa!', -4.36, 1.62, -13.475, 0, 0.4, 0.5, { e: 0.75, solo: 'chapa!', hidden: true });
  L.decal(rx, 'chapa2', -3.86, 1.62, -13.475, 0, 0.4, 0.5, { e: 0.55 });
  rx.b.at(-2.0, 0, -13.2, (b) => P.lixeira(b));
  L.solid(-2.25, 0, -13.5, -1.75, 0.6, -13);
  const avental = L.obj('avental', 'raio', -6.33, 1.95, -9.6, Math.PI / 2, (b) => {
    b.use(P.M.aco, 0x8a9090).box(0.5, 0.05, 0.03, 0, 0.02, 0, 0.008);
    b.use(P.M.couro, 0x34505a);
    P.cloth(b, 0.52, 1.15, 0, 0, 0.05, { fold: 0.02, n: 3 });
  });

  /* ---------------- brinquedoteca ---------------- */
  br.b.use(P.M.pano, 0x7c3f3a).box(2.3, 0.014, 1.7, 4.0, 0.008, -13.2, 0.006);
  br.b.use(P.M.pano, 0xc9a35a).box(2.0, 0.006, 1.4, 4.0, 0.016, -13.2, 0.002);
  br.b.use(P.M.pano, 0x5c2f2d).box(1.8, 0.006, 1.2, 4.0, 0.019, -13.2, 0.002);
  br.b.at(4.6, 0, -15.4, (b) => P.estante(b, 1.9, 1.1));
  L.solid(3.6, 0, -15.6, 5.6, 1.1, -15.2);
  const cores = [0xc0473a, 0xd9a02e, 0x3f8a5a, 0x3a6ea8, 0x8a4a8f];
  for (let i = 0; i < 5; i++) {
    P.cubo(br.b, 3.9 + i * 0.185 + 0.35, 1.115, -15.38, cores[i], (i % 2 ? 1 : -1) * 0.05);
    L.decal(br, 'l' + i, 3.9 + i * 0.185 + 0.35, 1.195, -15.292, 0, 0.12, 0.12, { solo: 'letras' });
    L.decal(br, 'm' + i, 3.9 + i * 0.185 + 0.35, 1.195, -15.292, 0, 0.12, 0.12, { solo: 'letras!', hidden: true });
  }
  for (let i = 0; i < 11; i++) br.b.use(sf('tecido', 0.6, 0.3), [0x8a4038, 0x35607a, 0xb08a3a, 0x4d6e46][i % 4]).box(0.035 + (i % 3) * 0.012, 0.22 + (i % 4) * 0.02, 0.18, 3.85 + i * 0.058, 0.55, -15.42, 0.004, 0, 0, i === 7 ? 0.16 : 0);
  const bon = [0, 1, 2].map((i) => L.obj('bon' + i, 'brinca', 4.75 + i * 0.3, 0.425, -15.36, 0, (b) => P.boneca(b, [0x8f3f55, 0x3f6a7c, 0xa8792e][i], [0x2b1c14, 0xb98a3c, 0x5a2416][i])));
  const cav = L.obj('cavalo', 'brinca', 2.9, 0, -14.6, 0.8, (b) => P.cavalinho(b));
  sombra(br, 2.9, -14.6, 0.9, 1.2);
  br.b.at(6.3, 0, -10.8, (b) => (b.use(P.M.pau, 0x4a3626).cyl(0.014, 1.3, 'y', 0, 0.65, 0, 10).cyl(0.14, 0.03, 'y', 0, 0.015, 0, 20), b.at(0, 1.18, 0, () => P.abajur(b, g(lBr[1].i), 0xffb070))));
  br.b.at(5.4, 0, -11.2, (b) => {
    b.use(sf('madeira', 0.4, 0.3), 0xc79a5e).cyl(0.42, 0.035, 'y', 0, 0.5, 0, 28, 0.01);
    for (let i = 0; i < 4; i++) b.bar([Math.cos(i * 1.57 + 0.78) * 0.26, 0.5, Math.sin(i * 1.57 + 0.78) * 0.26], [Math.cos(i * 1.57 + 0.78) * 0.36, 0, Math.sin(i * 1.57 + 0.78) * 0.36], 0.022);
    b.use(P.M.lencol, 0xe8e4d4).box(0.3, 0.004, 0.21, -0.05, 0.52, 0.05, 0.001, 0, 0.3);
  });
  L.decal(br, 'des2', 5.35, 0.545, -11.15, 0.3, 0.29, 0.2, { rx: -Math.PI / 2 });
  sombra(br, 5.4, -11.2, 1.1, 1.1);
  L.solid(5.05, 0, -11.55, 5.75, 0.52, -10.85, { thin: true });
  for (const [x, z, c] of [[4.75, -11.5, 0xc0473a], [5.5, -12.0, 0x3a6ea8]] as const) br.b.at(x, 0, z, (b) => (b.use(sf('madeira', 0.4, 0.3), c).cyl(0.16, 0.035, 'y', 0, 0.29, 0, 20, 0.01), [0, 1, 2].forEach((i) => b.bar([Math.cos(i * 2.09) * 0.1, 0.28, Math.sin(i * 2.09) * 0.1], [Math.cos(i * 2.09) * 0.15, 0, Math.sin(i * 2.09) * 0.15], 0.015))));
  [0, 1].forEach((i) => L.decal(br, 'des' + i, 2.4 + i * 0.6, 1.75, -10.41, Math.PI, 0.46, 0.35, { rz: i ? 0.05 : -0.07 }));

  /* ---------------- banheiro ---------------- */
  for (const x of [-4.4, -3.2]) {
    ba.b.at(x, 0, -20.6, (b) => P.pia(b));
    L.solid(x - 0.3, 0, -20.6, x + 0.3, 0.88, -20.15);
  }
  ba.b.use(P.M.aco, 0x8b9290).box(2.3, 1.0, 0.02, -3.8, 1.55, -20.585, 0.004);
  L.decal(ba, 'esp', -3.8, 1.55, -20.57, 0, 2.22, 0.92, { e: 0.03 });
  L.decal(ba, 'esp!', -3.8, 1.55, -20.565, 0, 2.22, 0.92, { e: 0.05, solo: 'espelho!', hidden: true });
  ba.b.use(P.M.plast, 0xeaf4ff, g(lBa[1].i)).box(0.9, 0.07, 0.05, -3.8, 2.15, -20.55, 0.01);
  for (let i = 0; i < 2; i++) {
    const z = -16.75 - i * 1.15;
    ba.b.use(sf('parede', 0.45, 0.6), 0x5e7f7a).box(1.5, 1.85, 0.03, -5.05, 1.1, z - 0.57, 0.006);
    L.solid(-5.8, 0.15, z - 0.6, -4.3, 2.0, z - 0.54);
    ba.b.at(-5.75, 0, z, (b) => P.privada(b), 0, Math.PI / 2, 0);
    L.solid(-5.8, 0, z - 0.25, -5.2, 0.8, z + 0.25);
  }
  const box1 = L.obj('box1', 'banho', -4.3, 0.15, -17.3, 0, (b) => b.at(0, 0, 0, () => b.use(sf('parede', 0.45, 0.6), 0x5e7f7a).box(0.03, 1.8, 1.0, 0, 0.95, 0.5, 0.006).use(P.M.aco, 0x9ba19f).cyl(0.02, 0.03, 'x', 0.025, 0.95, 0.9, 12)));
  box1.o.rotation.y = box1.r0 = 0.35;
  ba.b.at(-2.0, 0, -20.2, (b) => P.lixeira(b, 0x9fb0a9));
  // torneira que enche: água preta na pia vira mão molhada subindo o azulejo
  for (let i = 0; i < 4; i++) L.decal(ba, 'mao', -5.79, 0.95 + i * 0.32, -19.4 + (i % 2) * 0.26, Math.PI / 2, 0.2, 0.3, { solo: 'maosB', hidden: true });

  /* ---------------- casa de luz ---------------- */
  lz.b.at(5.4, 0, -20, (b) => P.quadroLuz(b, g(lLz[1].i)), 0, -Math.PI / 2, 0);
  lz.b.at(2.4, 0, -21.6, (b) => P.armario(b, 1.0, 1.9, 0x5f6b63), 0, 0, 0);
  L.solid(1.85, 0, -21.95, 2.95, 1.95, -21.35);
  lz.b.use(P.M.oxido, 0x8d7f72);
  for (let i = 0; i < 3; i++) lz.b.tube([[1.65, 2.5 - i * 0.14, -18.12 - i * 0.02], [3.4, 2.5 - i * 0.14, -18.12], [5.2, 2.5 - i * 0.14, -18.14], [5.26, 2.4 - i * 0.14, -18.3], [5.26, 0.1, -18.3 - i * 0.12]], 0.045, 10, 5);
  for (let i = 0; i < 5; i++) lz.b.use(sf('papel', 0.6, 0.7), 0xa98a62).box(0.42, 0.32, 0.36, 4.2 + (i % 2) * 0.47, 0.16 + Math.floor(i / 2) * 0.32, -21.75 + (i % 3) * 0.03, 0.006, 0, (i % 3) * 0.12 - 0.1);
  L.solid(3.95, 0, -21.95, 4.95, 0.95, -21.5);
  const vul = L.obj('vassoura', 'luz', 1.9, 0, -18.35, 0.4, (b) => b.at(0, 0, 0, () => (b.use(P.M.pau, 0xb08a58).cyl(0.013, 1.35, 'y', 0, 0.82, 0, 10), b.use(P.M.pano, 0xc7a55a).lathe([[0.02, 0.2], [0.06, 0.15], [0.12, 0.0], [0, 0]], 'y', 0, 0, 0, 14)), -0.09));

  /* ---------------- portas ---------------- */
  const portas: Porta[] = [];
  const mk = (id: string, room: string, side: 1 | -1, z: number, cor: number, a = 1) => {
    // dobradiça na ponta de trás (z menor), abre para dentro da sala
    const o = L.obj('porta_' + id, room, side * 1.5, 0, z - DW / 2 + 0.01, -Math.PI / 2, (b) => P.porta(b, DW - 0.02, 2.09, cor));
    const box = L.solid(side * 1.46, 0, z - DW / 2, side * 1.54, 2.1, z + DW / 2);
    const p: Porta = { id, room, o, a, want: a, x: side * 1.5, z, side, open: 1.45, box };
    box.off = a > 0.3;
    portas.push(p);
  };
  mk('q1', 'q1', -1, d1, 0x6b8a55);
  mk('q2', 'q2', 1, d2, 0x4a6f96);
  mk('raio', 'raio', -1, d3, 0x56676c);
  mk('brinca', 'brinca', 1, d4, 0xa86e49);
  mk('banho', 'banho', -1, d5, 0x4d7d77);
  mk('luz', 'luz', 1, d6, 0x5a5f58);

  await L.finish(step);

  /* ---------------- anomalias ---------------- */
  const sw = (id: string) => (v: boolean) => {
    const a = L.solo.get(id),
      b = L.solo.get(id + '!');
    if (a) a.visible = !v;
    if (b) b.visible = v;
  };
  const ob = (o: Obj, f: (o: Obj, v: boolean) => void) => (v: boolean) => {
    o.o.position.copy(o.p0);
    o.o.rotation.set(0, o.r0, 0);
    f(o, v);
  };
  let tt = 0;
  const face = (o: Obj, cam: THREE.Vector3, k = 1) => {
    const q = Math.atan2(cam.x - o.o.position.x, cam.z - o.o.position.z);
    o.o.rotation.y += Math.atan2(Math.sin(q - o.o.rotation.y), Math.cos(q - o.o.rotation.y)) * k;
  };
  const luzRed = (i: number, c: string) => (v: boolean) => void L.lamps[i].col.set(v ? c : cold);
  const anos: Ano[] = [
    { id: 'roda', r: 'corA', p: [-0.4, 2.2, -6.8], k: 1, s: 0.8, on: ob(roda, (o, v) => v && (o.o.position.set(-0.35, 2.86, -6.8), (o.o.rotation.z = Math.PI))) },
    { id: 'mural', r: 'corA', p: [-1.39, 1.9, -2.55], k: 3, s: 0.9, on: sw('mural') },
    { id: 'placa1', r: 'corA', p: [-1.39, 1.72, d1 + 0.78], k: 2, on: sw('p1') },
    { id: 'placa2', r: 'corA', p: [1.39, 1.72, d2 + 0.78], k: 2, on: sw('p2') },
    { id: 'placa3', r: 'corA', p: [1.39, 1.72, d4 + 0.78], k: 2, on: sw('p3') },
    { id: 'relogio', r: 'corA', p: [1.34, 2.15, -4.6], k: 2, on: sw('relogio') },
    { id: 'extintor', r: 'corA', p: [-1.27, 1.0, -7.6], k: 2, on: (v) => ((L.objs.get('ext')!.o.visible = !v), (extA.o.visible = v)) },
    { id: 'vaso', r: 'corA', p: [1.12, 0.6, -9.7], k: 2, s: 0.5, on: (v) => ((vaso.o.visible = !v), (vasoA.o.visible = v)) },
    { id: 'maos', r: 'corA', p: [-1.39, 1.9, -10.85], k: 3, s: 0.7, on: (v) => void (L.solo.get('maos')!.visible = v) },
    { id: 'saida', r: 'corB', p: [0, 2.52, -23.9], k: 1, s: 0.6, on: (v) => (sw('saida')(v), void L.lamps[lSai.i].col.set(v ? '#ff3a2a' : '#3dff9a')) },
    { id: 'lencol', r: 'corB', p: [0.3, 1.2, -18.7], k: 3, s: 0.7, on: (v) => ((lenA.o.visible = v), void 0), tick: (_, c) => face(lenA, c, 0.02) },
    { id: 'extra', r: 'corB', p: [1.4, 1.1, -13.7], k: 1, s: 0.8, on: (v) => void (extra.o.visible = v) },
    { id: 'vermelha', r: 'corB', p: [0, 2.85, -14.6], k: 1, s: 0.9, on: luzRed(lC[2].i, '#ff2a18') },
    { id: 'urso', r: 'q1', p: [-3.3, 0.9, -3.0], k: 1, s: 0.9, on: (v) => ((ur.o.visible = !v), (urA.o.visible = v)), tick: (_, c) => face(urA, c, 0.01) },
    { id: 'cama1', r: 'q1', p: [-5, 1.7, -5.4], k: 1, s: 0.9, on: ob(cam1, () => undefined), tick: () => void cam1.o.position.set(-5, 1.15 + Math.sin(tt * 1.1) * 0.06, -5.45) },
    { id: 'olhos', r: 'q1', p: [-4.6, 0.2, -4.75], k: 3, s: 0.45, on: (v) => void (olho.o.visible = v), tick: (_, c) => (face(olho, c), void (olho.o.visible = tt % 4.2 > 0.16)) },
    { id: 'janela1', r: 'q1', p: [-6.5, 1.6, -4.2], k: 3, s: 0.8, on: sw('jan1') },
    { id: 'coruja', r: 'q2', p: [5, 1.95, -3.61], k: 2, s: 0.7, on: sw('coruja') },
    { id: 'soro', r: 'q2', p: [4.3, 1.4, -6.9], k: 1, s: 0.6, on: (v) => void so.o.scale.set(1, v ? 1.52 : 1, 1) },
    { id: 'cama2', r: 'q2', p: [5.3, 0.7, -7], k: 1, s: 0.9, on: ob(cam2, (o, v) => ((boxC2.off = v), v && (o.o.position.set(5.75, 1.0, -7.1), (o.o.rotation.x = -Math.PI / 2 + 0.12), o.o.position.setY(1.02)))) },
    { id: 'janela2', r: 'q2', p: [6.5, 1.6, -6], k: 3, s: 0.8, on: sw('jan2') },
    { id: 'chapa', r: 'raio', p: [-4.36, 1.62, -13.45], k: 3, s: 0.5, on: sw('chapa') },
    { id: 'avental', r: 'raio', p: [-5.6, 1.5, -9.7], k: 1, s: 0.7, on: ob(avental, (o, v) => v && o.o.position.set(-5.3, 1.95, -9.6)), tick: (_, c) => (face(avental, c, 0.03), void (avental.o.position.y = 1.95 + Math.sin(tt * 1.7) * 0.04)) },
    { id: 'letras', r: 'brinca', p: [4.62, 1.2, -15.3], k: 3, s: 0.6, on: sw('letras') },
    { id: 'bonecas', r: 'brinca', p: [5.05, 0.75, -15.36], k: 3, s: 0.6, on: (v) => bon.forEach((o) => (o.o.position.copy(o.p0), (o.o.rotation.y = 0), v && o.o.position.set(o.p0.x - 1.2 + bon.indexOf(o) * 0.25, 0.02, -13.9))), tick: (_, c) => bon.forEach((o) => face(o, c, 1)) },
    { id: 'cavalo', r: 'brinca', p: [2.9, 0.7, -14.6], k: 3, s: 0.6, on: ob(cav, () => undefined), tick: () => void (cav.o.rotation.x = Math.sin(tt * 2.6) * 0.2) },
    { id: 'janela3', r: 'brinca', p: [6.9, 1.6, -13], k: 3, s: 0.8, on: sw('jan3') },
    { id: 'espelho', r: 'banho', p: [-3.8, 1.55, -20.56], k: 3, s: 0.8, on: (v) => void (L.solo.get('espelho!')!.visible = v) },
    { id: 'maosB', r: 'banho', p: [-5.79, 1.45, -19.3], k: 3, s: 0.7, on: (v) => void (L.solo.get('maosB')!.visible = v) },
    { id: 'fone', r: 'posto', p: [0.65, 1.6, 3.7], k: 1, s: 0.45, on: ob(fone, () => undefined), tick: () => (fone.o.position.set(0.65, 1.62 + Math.sin(tt * 1.4) * 0.05, 3.7), void (fone.o.rotation.z = Math.sin(tt) * 0.4)) },
    { id: 'vassoura', r: 'luz', p: [3, 1.0, -19.6], k: 1, s: 0.6, on: ob(vul, (o, v) => v && o.o.position.set(3, 0.35, -19.6)), tick: () => void (vul.o.rotation.y = tt * 0.7) },
  ];
  void box1;
  const names: Record<string, () => string> = {
    posto: () => t('ano3.r.posto', 'Entrada'),
    corA: () => t('ano3.r.cor', 'Corredor'),
    corB: () => t('ano3.r.corB', 'Fim do corredor'),
    q1: () => t('ano3.r.q1', 'Quarto do urso'),
    q2: () => t('ano3.r.q2', 'Quarto da coruja'),
    raio: () => t('ano3.r.raio', 'Raio-X'),
    brinca: () => t('ano3.r.brinca', 'Sala de brincar'),
    banho: () => t('ano3.r.banho', 'Banheiro'),
    luz: () => t('ano3.r.luz', 'Quadro de luz'),
  };
  return {
    L,
    anos,
    portas,
    start: { x: 0, z: 4.0, yaw: 0 },
    fuse: { x: 4.75, z: -20 },
    hall: { x: 0, z0: -23, z1: 1.2 },
    name: (r) => names[r]?.() ?? '',
    update: (dt) => void (tt += dt),
    sky: [lFim.i, lQ1[2].i, lQ2[2].i, lBr[2].i],
    drip: new THREE.Vector3(-3.2, 0.9, -20.3),
    radio: new THREE.Vector3(2.95, 1.2, 3.55),
  };
}
const TAU = Math.PI * 2;

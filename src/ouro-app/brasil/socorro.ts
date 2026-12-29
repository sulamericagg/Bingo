/* ============================================================
 *  SOCORRO NA ESTRADA — viatura da polícia rodoviária, ambulância de resgate e moto, com faixa refletiva própria.
 *  O desenho é nosso (brasão, letras e cores): nenhuma sigla nem escudo de órgão de verdade, nenhuma marca de carro.
 *  A faixa é uma textura só para os dois lados e a traseira: um desenho por veículo, colado na curva da lataria.
 * ============================================================ */
import * as THREE from 'three';
import { S, solidMat } from '../../3d/model/mats';
import { geom, type Mb, part } from '../../3d/model/mb';
import { buildRoadCar, type Car, lateral } from '../../3d/road/cars';
import type { Lamps } from '../../3d/road/lamps';
import { retro } from '../../3d/road/retro';
import { t as fala } from '../../i18n';

export const AZUL = 0x14264a;
const AMARELO = '#f0b41c';
const BRANCO = '#f2f1ea';
const FONTE = 'Fredoka, "Highway Gothic", system-ui, sans-serif';
const TW = 1024;
const LADO = 400;
const TRAS = 224;
type X = CanvasRenderingContext2D;
interface Lado {
  /** metros → pixel; d = distância da frente do carro */
  px: (d: number) => number;
  py: (y: number) => number;
  /** px por metro */
  k: number;
  /** frente à direita (lado −x) */
  dir: boolean;
  L: number;
}
const texto = (x: X, s: string, a: number, b: number, h: number, w: number, cor: string) => {
  x.fillStyle = cor;
  x.font = `700 ${h}px ${FONTE}`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(s, a, b, w);
};
const poli = (x: X, p: [number, number][], cor: string) => {
  x.fillStyle = cor;
  x.beginPath();
  for (const [a, b] of p) x.lineTo(a, b);
  x.fill();
};
/** escudo nosso: serra, sol nascendo e a estrada que some no meio */
function brasao(x: X, a: number, b: number, r: number): void {
  x.save();
  x.translate(a, b);
  x.scale(r, r);
  const forma = (k: number) => {
    x.beginPath();
    x.moveTo(0, -1.08 * k);
    x.quadraticCurveTo(0.5 * k, -0.86 * k, 0.9 * k, -0.9 * k);
    x.quadraticCurveTo(1 * k, 0.45 * k, 0, 1.12 * k);
    x.quadraticCurveTo(-1 * k, 0.45 * k, -0.9 * k, -0.9 * k);
    x.quadraticCurveTo(-0.5 * k, -0.86 * k, 0, -1.08 * k);
  };
  forma(1);
  x.fillStyle = AMARELO;
  x.fill();
  forma(0.84);
  x.save();
  x.clip();
  x.fillStyle = '#2d5f8f';
  x.fillRect(-1, -1.2, 2, 2.4);
  x.fillStyle = '#f5d36a';
  x.beginPath();
  x.arc(0, 0.02, 0.36, 0, 7);
  x.fill();
  poli(x, [[-1, 0.2], [-0.45, -0.22], [-0.1, 0.1], [0.35, -0.3], [1, 0.2], [1, 1.3], [-1, 1.3]], '#2f6b45');
  poli(x, [[-0.06, 0.1], [0.06, 0.1], [0.5, 1.2], [-0.5, 1.2]], '#23262b');
  poli(x, [[-0.02, 0.2], [0.02, 0.2], [0.06, 1.2], [-0.06, 1.2]], BRANCO);
  x.restore();
  x.restore();
}
function viaturaLado(x: X, q: Lado): void {
  const { px, py, k } = q;
  const e = q.dir ? -1 : 1;
  const faixa = (d0: number, d1: number, a0: number, a1: number, b0: number, b1: number, c: string) => poli(x, [[px(d0), py(a0)], [px(d1), py(a1)], [px(d1), py(b1)], [px(d0), py(b0)]], c);
  const F = q.L - 1.18;
  faixa(0.12, F, 0.87, 1.05, 0.78, 0.9, AMARELO);
  faixa(0.12, F, 0.755, 0.875, 0.73, 0.85, BRANCO);
  // tracejado inclinado até a traseira
  for (let i = 0; i < 4; i++) {
    const d = F + 0.08 + i * 0.22;
    poli(x, [[px(d), py(1.055)], [px(d + 0.1), py(1.055)], [px(d + 0.2), py(0.9)], [px(d + 0.1), py(0.9)]], i % 2 ? BRANCO : AMARELO);
  }
  faixa(1.42, 2.7, 0.47, 0.47, 0.445, 0.445, BRANCO);
  for (let i = 0; i < 4; i++) faixa(2.78 + i * 0.13, 2.85 + i * 0.13, 0.47, 0.47, 0.445, 0.445, BRANCO);
  brasao(x, px(1.72), py(0.655), 0.105 * k);
  texto(x, fala('otapp.policia', 'POLÍCIA'), px(2.55), py(0.735), 0.15 * k, 1.16 * k, AMARELO);
  texto(x, fala('otapp.rodoviaria', 'RODOVIÁRIA'), px(2.55), py(0.585), 0.15 * k, 1.2 * k, BRANCO);
  void e;
}
function viaturaTras(x: X, w: number, h: number): void {
  for (let i = -1; i < 9; i++) poli(x, [[i * w * 0.125, h], [(i + 0.5) * w * 0.125, h], [(i + 1) * w * 0.125, h * 0.62], [(i + 0.5) * w * 0.125, h * 0.62]], i % 2 ? BRANCO : AMARELO);
  texto(x, fala('otapp.policia', 'POLÍCIA'), w / 2, h * 0.31, h * 0.52, w * 0.8, AMARELO);
}
const AGUA = '#2fb5a4';
const AZ = '#1f62b0';
const pulso = (x: X, a: number, b: number, r: number) => {
  // cruz azul com o traço do coração
  x.fillStyle = AZ;
  x.fillRect(a - r * 0.34, b - r, r * 0.68, r * 2);
  x.fillRect(a - r, b - r * 0.34, r * 2, r * 0.68);
  x.strokeStyle = BRANCO;
  x.lineWidth = r * 0.13;
  x.lineJoin = 'round';
  x.beginPath();
  for (const [p, q] of [[-0.9, 0], [-0.4, 0], [-0.2, -0.45], [0.08, 0.5], [0.28, 0], [0.9, 0]]) x.lineTo(a + p * r, b + q * r);
  x.stroke();
};
function resgateLado(x: X, q: Lado, porta: boolean): void {
  const { px, py, k, L } = q;
  const ret = (d0: number, d1: number, a: number, b: number, c: string) => poli(x, [[px(d0), py(a)], [px(d1), py(a)], [px(d1), py(b)], [px(d0), py(b)]], c);
  ret(0.06, L, 0.86, 0.5, AZ);
  ret(0.06, L, 0.92, 0.885, AGUA);
  // faixa verde-água que sobe na diagonal
  poli(x, [[px(3.5), py(0.92)], [px(3.86), py(0.92)], [px(4.22), py(2.4)], [px(3.86), py(2.4)]], AGUA);
  for (let i = 0; i < 12; i++) ret(0.2 + i * 0.46, 0.43 + i * 0.46, 0.47, 0.41, i % 2 ? BRANCO : '#c22e26');
  pulso(x, px(4.98), py(1.45), 0.2 * k);
  texto(x, fala('otapp.resgate', 'RESGATE'), px(4.98), py(1.98), 0.18 * k, 0.8 * k, AZ);
  ret(5.42, 5.6, 2.38, 2.24, '#c22e26');
  ret(1.95, 2.13, 2.3, 2.18, '#c22e26');
  if (!porta) return void texto(x, fala('otapp.resgate', 'RESGATE'), px(2.95), py(1.62), 0.22 * k, 1.05 * k, AZ);
  // porta lateral aberta: o salão visto de fora, com luz, armário, banco e maca
  const g = x.createLinearGradient(0, py(2.22), 0, py(0.5));
  g.addColorStop(0, '#e9eeea');
  g.addColorStop(0.35, '#b9c3c2');
  g.addColorStop(1, '#4b5558');
  x.fillStyle = g;
  const [a, b] = [Math.min(px(2.42), px(3.44)), Math.abs(px(3.44) - px(2.42))];
  x.fillRect(a, py(2.22), b, py(0.5) - py(2.22));
  x.lineWidth = 0.05 * k;
  x.strokeStyle = '#23282b';
  x.strokeRect(a, py(2.22), b, py(0.5) - py(2.22));
  ret(2.5, 3.36, 2.17, 2.12, '#ffffff');
  for (const y of [2.02, 1.72]) for (let i = 0; i < 3; i++) (ret(2.5 + i * 0.29, 2.76 + i * 0.29, y, y - 0.25, '#8fa3a8'), ret(2.53 + i * 0.29, 2.73 + i * 0.29, y - 0.03, y - 0.2, i === 1 ? '#cfe3e0' : '#dfe6e4'));
  ret(2.52, 2.62, 1.44, 1.0, '#2f8f5a');
  ret(2.5, 3.36, 0.86, 0.74, '#c8742c');
  ret(2.5, 3.36, 0.96, 0.87, '#e8e6dc');
  ret(3.1, 3.34, 1.08, 0.94, '#f2f1ea');
  ret(2.5, 3.36, 0.72, 0.69, '#8d9598');
  ret(2.48, 3.38, 0.58, 0.5, '#2a2f32');
}
function resgateTras(x: X, w: number, h: number): void {
  texto(x, fala('otapp.resgate', 'RESGATE'), w / 2, h * 0.55, h * 0.85, w * 0.86, AZ);
}
const feitas = new Map<string, THREE.Material>();
function folha(chave: string, L: number, y0: number, y1: number, arcos: [number, number, number][], lado: (x: X, q: Lado) => void, tras: (x: X, w: number, h: number) => void): THREE.Material {
  const m0 = feitas.get(chave);
  if (m0) return m0;
  const c = document.createElement('canvas');
  c.width = TW;
  c.height = LADO * 2 + TRAS;
  const x = c.getContext('2d')!;
  for (const dir of [false, true]) {
    x.save();
    x.beginPath();
    x.rect(0, dir ? LADO : 0, TW, LADO);
    x.clip();
    const k = TW / L;
    const ky = LADO / (y1 - y0);
    // o desenho é feito em escala certa e depois espremido para caber na folha
    x.translate(0, dir ? LADO : 0);
    x.scale(1, ky / k);
    const q: Lado = { px: (d) => (dir ? L - d : d) * k, py: (y) => (y1 - y) * k, k, dir, L };
    lado(x, q);
    x.globalCompositeOperation = 'destination-out';
    for (const [d, y, r] of arcos) (x.beginPath(), x.arc(q.px(d), q.py(y), r * k, 0, 7), x.fill());
    x.restore();
  }
  x.save();
  x.translate(0, LADO * 2);
  tras(x, TW, TRAS);
  x.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const m = retro(new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.45 }));
  feitas.set(chave, m);
  return m;
}
/** veste a lataria: duas laterais que seguem a curva e um painel atrás */
function veste(kind: 'suv' | 'furgao', y0: number, y1: number, tras: { y0: number; y1: number; w: number; fundo: number }, mat: (L: number, arcos: [number, number, number][]) => THREE.Material): THREE.Mesh {
  const C = lateral(kind);
  const [zf, zr] = [C.zf - 0.06, C.zr + 0.05];
  const L = zf - zr;
  const P: number[] = [];
  const U: number[] = [];
  const I: number[] = [];
  const H = LADO * 2 + TRAS;
  const [nu, nv] = [26, 16];
  for (const q of [1, -1]) {
    const o = P.length / 3;
    for (let i = 0; i <= nu; i++)
      for (let j = 0; j <= nv; j++) {
        const z = zf - (i / nu) * L;
        const y = y0 + (j / nv) * (y1 - y0);
        P.push(q * (C.x(z, y) + 0.007), y, z);
        const u = q > 0 ? i / nu : 1 - i / nu;
        U.push(u, 1 - ((q > 0 ? 0 : LADO) + (1 - j / nv) * LADO) / H);
        if (i < nu && j < nv) {
          const a = o + i * (nv + 1) + j;
          const b = a + nv + 1;
          I.push(...(q > 0 ? [a, b, b + 1, a, b + 1, a + 1] : [a, b + 1, b, a, a + 1, b + 1]));
        }
      }
  }
  const o = P.length / 3;
  for (let i = 0; i <= 8; i++)
    for (const j of [0, 1]) {
      const s = (i / 8) * 2 - 1;
      P.push(-s * tras.w, tras.y0 + j * (tras.y1 - tras.y0), C.zr - tras.fundo - 0.09 * (1 - Math.abs((s * tras.w) / 0.95) ** 3) * (kind === 'suv' ? 1 : 0));
      U.push(i / 8, (j * TRAS) / H);
      if (i < 8) I.push(o + i * 2, o + i * 2 + 2, o + i * 2 + 3, o + i * 2, o + i * 2 + 3, o + i * 2 + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat(L, [[zf - C.af, C.r, C.r + 0.11], [zf - C.ar, C.r, C.r + 0.11]]));
}
export interface Socorro {
  car: Car;
  /** acende o giroflex; `o` = onde o carro está no mundo */
  pisca(t: number, o: THREE.Object3D, lamps: Lamps, cam: THREE.Vector3): void;
}
/** barra de luz no teto: duas metades que se alternam, com o clarão girando por cima */
function barra(car: Car, y: number, z: number, w: number, cores: [number, number], halos: [number, number]): Socorro['pisca'] {
  car.root.add(part((b) => {
    b.use(S.plastic, 0x1f2124).box(w, 0.05, 0.3, 0, y + 0.025, z, 0.02);
    b.use(S.plastic, 0xdfe1de).box(0.22, 0.12, 0.27, 0, y + 0.1, z, 0.03);
    b.both(() => b.use(S.plastic, 0x26282b).box(0.05, 0.05, 0.2, w / 2 - 0.12, y - 0.01, z, 0.01));
  }, 30));
  const gir = [0, 1].map((k) => {
    const m = new THREE.Mesh(geom((b) => {
      for (const s of [0, 1]) {
        const on = s === k;
        const c = cores[s];
        if (on) b.light(c, 3);
        else b.use([0.2, 0, 0, 0], c);
        b.box((w - 0.26) / 2, 0.125, 0.25, (s ? -1 : 1) * (w + 0.22) / 4, y + 0.11, z, 0.045);
      }
    }), solidMat());
    car.root.add(m);
    return m;
  });
  return (t, o, lamps, cam) => {
    // alterna devagar (1,7 vez por segundo) e só as lâmpadas acendem: não pisca a tela
    const k = Math.floor(t * 3.4) % 2;
    gir.forEach((m, i) => (m.visible = i === k));
    const x = (k ? -1 : 1) * (w + 0.22) / 4;
    const g = 0.75 + 0.35 * Math.sin(t * 21);
    for (const v of [true, false]) lamps.put(o, x, y + 0.13, z + (v ? -0.15 : 0.15), 1.5 * g, halos[k], 0.95, v, cam);
  };
}
export function viatura(id: number): Socorro {
  const car = buildRoadCar('suv', AZUL, id, false, true);
  car.root.add(veste('suv', 0.4, 1.09, { y0: 0.72, y1: 1.06, w: 0.62, fundo: 0.03 }, (L, a) => folha('viatura', L, 0.4, 1.09, a, viaturaLado, viaturaTras)));
  // faixa também no capô, antena e farol de busca no teto
  car.root.add(part((b) => {
    b.use(S.plastic, 0x1b1d20).bar([0.5, 1.78, -1.5], [0.62, 2.3, -1.95], 0.006, 5).bar([-0.5, 1.78, -1.5], [-0.62, 2.2, -1.9], 0.006, 5);
    b.use(S.plastic, 0xe4e4df).cyl(0.09, 0.13, 'z', 0.42, 1.93, -0.75, 14, 0.02).use(S.rubber, 0x222326).cyl(0.02, 0.1, 'y', 0.42, 1.82, -0.75, 8);
  }, 22));
  return { car, pisca: barra(car, 1.8, -0.35, 1.24, [0xe0322a, 0x2f6ff0], [0xff3a2a, 0x4f86ff]) };
}
/** `porta` = lado da porta aberta: 1 esquerda, −1 direita */
export function ambulancia(porta: 1 | -1): Socorro {
  const car = buildRoadCar('furgao', 0xe9e8e2, 41, false, true);
  car.root.add(veste('furgao', 0.4, 2.42, { y0: 1.94, y1: 2.18, w: 0.72, fundo: 0.0 }, (L, a) => folha('resgate' + porta, L, 0.4, 2.42, a, (x, q) => resgateLado(x, q, q.dir === porta < 0), resgateTras)));
  car.root.add(part((b) => {
    // folha da porta corrida para trás, com a faixa dela, trilho e degrau
    const p = porta;
    const z = 2.69 - 3.98;
    b.use(S.paint, 0xe9e8e2).box(0.05, 0.98, 1.02, p * 1.045, 1.66, z, 0.03).use(S.paint, 0x1f62b0).box(0.05, 0.42, 1.02, p * 1.05, 0.7, z, 0.03).use(S.paint, 0xe9e8e2).box(0.05, 0.3, 1.02, p * 1.05, 1.04, z, 0.02);
    b.use([0.08, 0.6, 0, 0], 0x55707a).box(0.012, 0.44, 0.6, p * 1.074, 1.78, z, 0.02);
    b.use(S.steel, 0x9aa0a4).box(0.03, 0.03, 2.2, p * 1.02, 1.16, z + 0.4, 0.006);
    b.use(S.plastic, 0x25282b).box(0.26, 0.05, 0.94, p * 1.1, 0.4, 2.69 - 2.93, 0.01);
    b.use(S.refl, 0xe0a81e).box(0.27, 0.052, 0.05, p * 1.1, 0.4, 2.69 - 2.5, 0);
  }, 30));
  const pisca = barra(car, 2.46, 0.5, 1.4, [0xe0322a, 0xe0322a], [0xff3a2a, 0xff3a2a]);
  return { car, pisca };
}
/** moto de patrulha parada no descanso */
export function moto(b: Mb): void {
  b.at(0, 0, 0, () => {
    const R = 0.33;
    for (const z of [0.78, -0.72]) {
      b.use(S.rubber, 0x17181a).lathe([[R - 0.075, -0.05], [R - 0.02, -0.055], [R, -0.025], [R, 0.025], [R - 0.02, 0.055], [R - 0.075, 0.05], [R - 0.075, -0.05]], 'x', 0, R, z, b.lo ? 14 : 28);
      b.use(S.steel, 0xa6abaf).pipe(R - 0.07, R - 0.09, 0.07, 'x', 0, R, z, 24).cyl(0.05, 0.14, 'x', 0, R, z, 12);
      b.fine(() => { for (let i = 0; i < 12; i++) { const a = i * 0.5236; b.bar([0, R, z], [0, R + Math.sin(a) * (R - 0.08), z + Math.cos(a) * (R - 0.08)], 0.005, 4); } b.use(S.chrome, 0xb9bfc5).cyl(0.13, 0.008, 'x', 0.07, R, z, 18); });
    }
    b.use(S.chrome, 0xaab0b5);
    b.both(() => b.bar([0.1, R, 0.78], [0.1, 0.92, 0.5], 0.026, 8).bar([0.1, R, -0.72], [0.12, 0.5, -0.16], 0.024, 8));
    b.use([0.5, 0.6, 0.1, 0.2], 0x4c5054).box(0.3, 0.32, 0.42, 0, 0.42, 0.06, 0.06).cyl(0.12, 0.34, 'x', 0, 0.36, -0.06, 14, 0.03);
    b.use([0.4, 0.8, 0.1, 0.1], 0x8a8f94).tube([[0.14, 0.5, 0.24], [0.17, 0.26, 0.2], [0.18, 0.26, -0.3], [0.2, 0.36, -0.95]], 0.034, 8, 6);
    // tanque, rabeta, banco, para-lamas e baús
    b.use(S.paint, AZUL).ball(0.24, 0, 0.82, 0.2, 14, 0.72, 0.68, 1.35).box(0.22, 0.12, 0.5, 0, 0.78, -0.62, 0.05);
    b.use(S.refl, 0xf0b41c).box(0.352, 0.045, 0.3, 0, 0.83, 0.2, 0.02);
    b.use(S.leather, 0x1a1a1c).box(0.27, 0.1, 0.66, 0, 0.84, -0.32, 0.045);
    b.use(S.paint, AZUL).surf((u, v) => { const a = 0.5 + u * 1.9; return [(v - 0.5) * 0.15, R + Math.sin(a) * 0.38, 0.78 + Math.cos(a) * 0.38]; }, 8, 2, { two: 0.01 });
    b.both(() => b.use(S.paint, AZUL).box(0.2, 0.32, 0.42, 0.27, 0.64, -0.74, 0.05).use(S.refl, 0xf0b41c).box(0.012, 0.05, 0.36, 0.372, 0.66, -0.74, 0).use(S.refl, 0xf2f1ea).box(0.012, 0.03, 0.36, 0.372, 0.6, -0.74, 0));
    b.use(S.plastic, 0x1c1e20).bar([-0.36, 1.06, 0.34], [0.36, 1.06, 0.34], 0.017, 8).box(0.3, 0.2, 0.12, 0, 0.98, 0.56, 0.05);
    b.light(0xfff0d0, 0.8).cyl(0.09, 0.03, 'z', 0, 0.97, 0.63, 14, 0.01);
    b.use([0.1, 0.2, 0, 0], 0x7f979f).surf((u, v) => [(v - 0.5) * (0.36 - u * 0.1), 1.05 + u * 0.34, 0.6 - u * 0.16 - 0.1 * (v * 2 - 1) ** 2], 4, 6, { two: 0.006 });
    b.light(0xd8332a, 1).box(0.12, 0.05, 0.03, 0, 0.8, -0.9, 0.01).light(0x3f6fd8, 2).cyl(0.045, 0.09, 'y', 0.1, 1.22, -0.92, 10, 0.02);
    b.use(S.steel, 0x9aa0a4).bar([0.1, 0.92, -0.9], [0.1, 1.18, -0.92], 0.01, 5).bar([-0.1, 0.32, -0.1], [-0.3, 0.04, -0.02], 0.014, 6);
  }, 0, 0, 0.13);
}

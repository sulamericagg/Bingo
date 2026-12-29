/* ============================================================
 *  GALPÃO DE DESCARGA — aberto nas duas pontas: o conjunto entra de frente, para em cima da vaga pintada e sai
 *  do outro lado. Pilares de aço, telha ondulada, plataforma com borrachas, tubos de luz, faixa zebrada.
 *  Origem no chão, no meio; o corredor corre em z.
 * ============================================================ */
import * as THREE from 'three';
import { S } from '../model/mats';
import { type Mb, part } from '../model/mb';

const W = 5.2;
const L = 17;
const H = 6.3;
/** pilares e paredes seguram; o corredor é livre. `lat` além do asfalto e `along` a partir da parada */
export const BAY = {
  lat: 14,
  along: 18,
  /** meia-largura e meio-comprimento da vaga pintada */
  slotW: 1.95,
  slotL: 11,
  solid: [[W + 0.12, 0, 0.25, L], [-(W + 1.3), 0, 1.42, L]] as [number, number, number, number][],
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export function buildBay(name: string): THREE.Group {
  const g = part((b: Mb) => {
    b.mud = { y0: -0.1, y1: 1.1, k: 0.45 };
    // piso de concreto liso, um dedo acima do pátio
    b.use(S.concrete, 0x9d998f).box(W * 2 + 0.4, 0.3, L * 2 + 1, 0, -0.12, 0, 0.03);
    // telha ondulada: parede do fundo (lado −) inteira; do lado da pista, só a parte de cima
    const wave = (x: number, y0: number, y1: number, ry: number, col: number, hw = L) =>
      b.at(0, 0, 0, () => {
        const n = b.lo ? 24 : hw * 9;
        b.use([0.5, 0.35, 0.3, 0.2], col);
        b.surf((u, v) => [mix(-hw, hw, u), mix(y0, y1, v), x + (b.lo ? 0 : Math.sin(u * hw * 14) * 0.035)], n * 2, 1, { crease: 60, two: 0.02 });
      }, 0, ry, 0);
    wave(W + 0.15, 1.1, H, Math.PI / 2, 0xd9d4c4);
    wave(W + 2.7, 1.1, H, -Math.PI / 2, 0xd9d4c4);
    b.use(S.concrete, 0xb0a99b).box(0.3, 1.15, L * 2, W + 0.15, 0.56, 0, 0.03).box(0.3, 1.15, L * 2, -W - 2.6, 0.56, 0, 0.03);
    // plataforma de carga no fundo, com quina de aço amarela e batentes de borracha
    b.use(S.concrete, 0xa8a297).box(2.5, 1.2, L * 2, -W - 1.35, 0.6, 0, 0.03);
    b.use(S.paint, 0xe8b21c).box(0.1, 0.12, L * 2, -W - 0.1, 1.17, 0, 0.02);
    b.use(S.rubber, 0x17181a);
    for (let z = -L + 2; z < L; z += 4) b.box(0.16, 0.5, 0.34, -W - 0.04, 0.8, z, 0.04);
    // pilares com sapata e proteção zebrada; tesouras de aço
    for (let i = 0; i <= 6; i++) {
      const z = mix(-L + 0.2, L - 0.2, i / 6);
      b.use(S.iron, 0x46606e);
      for (const x of [W, -W - 2.55]) b.box(0.26, H, 0.14, x, H / 2, z, 0.015).box(0.06, H, 0.28, x, H / 2, z, 0.01);
      b.use(S.iron, 0x46606e).bar([W, H, z], [-1.3, H + 1.7, z], 0.07, 6).bar([-W - 2.55, H, z], [-1.3, H + 1.7, z], 0.07, 6).bar([W, H - 0.05, z], [-W - 2.55, H - 0.05, z], 0.06, 6);
      b.fine(() => {
        for (const x of [-5, -3.2, 0.6, 2.6]) b.bar([x, H - 0.05, z], [x + (x < -1.3 ? 0.9 : -0.9), H + 1.7 - Math.abs(x + 1.3) * 0.26, z], 0.035, 5);
      });
      b.use(S.paint, 0xe8b21c).box(0.34, 1.1, 0.34, W, 0.65, z, 0.03);
      b.use(S.paint, 0x17181a);
      for (const y of [0.35, 0.75, 1.1]) b.box(0.35, 0.14, 0.35, W, y, z, 0.03);
    }
    // telhado de duas águas com beiral e calha
    b.use([0.5, 0.45, 0.25, 0.2], 0xa7b0b4);
    for (const s of [1, -1])
      b.surf((u, v) => [-1.3 + s * v * 7.2, H + 1.86 - v * 1.86 + (b.lo ? 0 : Math.abs(Math.sin(u * L * 7)) * 0.05), (u * 2 - 1) * (L + 0.9)], b.lo ? 10 : L * 28, 1, { two: 0.02, crease: 50, flip: s > 0 });
    b.use(S.steel, 0x8f979c).cyl(0.14, L * 2 + 2, 'z', -1.3, H + 1.88, 0, 8, 0.01);
    // testeira das duas bocas: chapa azul, filete dourado, zebrado na altura do para-brisa
    for (const s of [1, -1]) {
      b.use(S.paint, 0x1f4f86).box(W * 2 + 3, 1.5, 0.16, -1.3, H + 0.35, s * (L + 0.3), 0.03);
      b.use(S.paint, 0xe8b21c).box(W * 2 + 3.04, 0.12, 0.18, -1.3, H - 0.42, s * (L + 0.3), 0.02);
      b.decal('hazard', 10, 0.3, 0, H - 0.65, s * (L + 0.39), s > 0 ? 0 : Math.PI);
    }
    // luz: tubos compridos no teto
    for (const z of [-12, -4, 4, 12]) for (const x of [-2.6, 2.6]) {
      b.use(S.steel, 0xb4b9bc).box(0.22, 0.09, 2.6, x, H - 0.22, z, 0.02);
      b.light(0xfff6dc, 0.9).box(0.14, 0.03, 2.5, x, H - 0.28, z, 0.01);
    }
    // vaga: linhas, seta e linha de parar
    b.use(S.paintMatte, 0xf2ecd6);
    for (const s of [1, -1]) b.box(0.14, 0.012, BAY.slotL * 2, s * BAY.slotW, 0.036, 0, 0);
    b.box(BAY.slotW * 2 + 0.14, 0.012, 0.3, 0, 0.036, BAY.slotL, 0).box(BAY.slotW * 2 + 0.14, 0.012, 0.14, 0, 0.036, -BAY.slotL, 0);
    b.use(S.paintMatte, 0xe8b21c);
    for (const z of [-15.6, -14.2, -12.8]) b.at(0, 0.036, z, (q) => q.plate([[-0.9, -0.4], [0, 0.4], [0.9, -0.4], [0.9, 0], [0, 0.8], [-0.9, 0]], 0.012), Math.PI / 2);
    // carga na plataforma: paletes e sacos
    b.fine(() => {
      for (let i = 0; i < 6; i++) {
        const z = -13 + i * 5.1;
        b.use(S.wood, 0x9a7446).box(1.1, 0.12, 1.1, -W - 1.5, 1.28, z, 0.01);
        b.use(S.plastic, [0xe6dcc2, 0xcfc4a4, 0xd9cfae][i % 3]);
        for (let k = 0; k < 2 + (i % 3); k++) for (const q of [-0.27, 0.27]) b.box(1.0, 0.2, 0.5, -W - 1.5, 1.45 + k * 0.21, z + q, 0.09);
      }
    });
  }, 90, 0.14);
  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 128;
  const x = cv.getContext('2d')!;
  x.fillStyle = '#1f4f86';
  x.fillRect(0, 0, 1024, 128);
  x.fillStyle = '#fff6dc';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = '700 92px Fredoka, system-ui, sans-serif';
  x.fillText(name.toUpperCase(), 512, 70, 960);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.3 });
  for (const s of [1, -1]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 1.1), mat);
    m.position.set(-1.3, H + 0.38, s * (L + 0.392));
    if (s < 0) m.rotation.y = Math.PI;
    g.add(m);
  }
  return g;
}

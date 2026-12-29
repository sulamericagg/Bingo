/* ============================================================
 *  PÓRTICO — a placa que passa por cima da pista: treliça de aço galvanizado sobre duas colunas, passarela de
 *  manutenção e um painel para cada caminho (segue reto · entra na cidade). Vão livre de 5,9 m: nenhuma carga encosta.
 *  Uma malha para o aço e uma por painel; nada se mexe.
 * ============================================================ */
import * as THREE from 'three';
import { geom } from '../../3d/model/mb';
import { S, solidMat } from '../../3d/model/mats';
import { HALF } from '../../3d/road/road';
import { pinta, type Placa } from './placas';

/** coluna a esta distância do eixo da pista */
export const COLUNA = HALF + 2.7;
const VAO = 5.9;
const ALT = 1.15;

/** frente em +z, pé no chão, centro no eixo da pista. `paineis` da esquerda de quem chega para a direita */
export function portico(paineis: Placa[]): THREE.Group {
  const G = new THREE.Group();
  const f = paineis.map(pinta);
  // os painéis cabem no vão, todos com a mesma altura de letra
  const soma = f.reduce((n, q) => n + q.w, 0) + 0.5 * (f.length - 1);
  const k = Math.min(1.7, (COLUNA * 2 - 1) / soma);
  // pé dos painéis no vão livre; a treliça corre no meio deles
  const y = VAO + Math.max(...f.map((q) => q.h)) * k * 0.5;
  let x = (-soma * k) / 2;
  const lugar = f.map((q) => {
    const c = x + (q.w * k) / 2;
    x += (q.w + 0.5) * k;
    return c;
  });
  f.forEach((q, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(q.w * k, q.h * k), q.mat);
    m.position.set(lugar[i], y, 0.46);
    m.userData.own = true;
    G.add(m);
  });
  const aco = new THREE.Mesh(
    geom((b) => {
      const y0 = y - ALT / 2;
      const y1 = y + ALT / 2;
      // sapata de concreto e coluna com chapa de base e nervura
      for (const s of [1, -1]) {
        b.use(S.concrete, 0x9a978f).box(1.1, 0.95, 1.1, s * COLUNA, 0.0, 0, 0.05);
        b.use(S.steel, 0x9aa1a5);
        b.box(0.62, 0.05, 0.62, s * COLUNA, 0.5, 0, 0.01);
        b.box(0.34, y1 + 0.1 - 0.5, 0.34, s * COLUNA, (y1 + 0.1 + 0.5) / 2, 0, 0.03);
        for (const e of [1, -1]) b.box(0.03, 0.45, 0.13, s * COLUNA, 0.74, e * 0.23, 0.005);
      }
      // treliça: quatro banzos, montantes e diagonais
      b.use(S.steel, 0x8f979c);
      for (const yy of [y0, y1]) for (const z of [0.3, -0.3]) b.box(COLUNA * 2 + 0.3, 0.12, 0.12, 0, yy, z, 0.01);
      const n = Math.round((COLUNA * 2) / 1.25);
      const passo = (COLUNA * 2) / n;
      for (let i = 0; i <= n; i++) {
        const px = -COLUNA + i * passo;
        for (const z of [0.3, -0.3]) b.box(0.07, ALT, 0.07, px, y, z);
        for (const yy of [y0, y1]) b.box(0.06, 0.06, 0.6, px, yy, 0);
        if (i === n) continue;
        const d = Math.hypot(passo, ALT);
        const a = Math.atan2(ALT, passo) * (i % 2 ? 1 : -1);
        for (const z of [0.3, -0.3]) b.box(d, 0.055, 0.055, px + passo / 2, y, z, 0.005, 0, 0, a);
      }
      // costas e grampos dos painéis
      f.forEach((q, i) => {
        b.use([0.5, 0.6, 0.12, 0.08], 0x8b9195).box(q.w * k + 0.03, q.h * k + 0.03, 0.04, lugar[i], y, 0.42, 0.01);
      });
      // passarela atrás, com guarda-corpo
      b.use(S.steel, 0x7f868a);
      b.box(COLUNA * 2 - 0.5, 0.04, 0.6, 0, y0 - 0.04, -0.66);
      for (const h of [0.5, 0.95]) b.box(COLUNA * 2 - 0.5, 0.04, 0.04, 0, y0 + h, -0.94);
      for (let i = 0; i <= 6; i++) b.box(0.04, 0.97, 0.04, -COLUNA + 0.3 + (i * (COLUNA * 2 - 0.6)) / 6, y0 + 0.46, -0.94);
    }),
    solidMat(),
  );
  aco.userData.own = true;
  G.add(aco);
  return G;
}

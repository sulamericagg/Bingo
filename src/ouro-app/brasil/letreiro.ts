/* ============================================================
 *  LETREIROS DE BEIRA DE ESTRADA — o painel do posto e da lancheria, e o fim do que está aberto: a pista
 *  fechada com tapume e a placa "Em obras, em breve".
 * ============================================================ */
import * as THREE from 'three';
import { t } from '../../i18n';
import { geom } from '../../3d/model/mb';
import { S, solidMat } from '../../3d/model/mats';
import { retro } from '../../3d/road/retro';
import { HALF } from '../../3d/road/road';
import type { RoadWorld } from '../../3d/road/world';
import type { Estrada } from './estrada';

const O = [0, 0, 0, 0, 0];
const FONTE = 'Fredoka, "Baloo 2", system-ui, sans-serif';
const feitas = new Map<string, THREE.MeshLambertMaterial>();
/** poucas texturas vivas: só as paradas por perto usam */
function face(key: string, w: number, h: number, pinta: (x: CanvasRenderingContext2D) => void): THREE.MeshLambertMaterial {
  let m = feitas.get(key);
  if (m) return m;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  pinta(c.getContext('2d')!);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  m = retro(new THREE.MeshLambertMaterial({ map: tex }), '0.35') as THREE.MeshLambertMaterial;
  feitas.set(key, m);
  if (feitas.size > 14) {
    const [k, v] = feitas.entries().next().value!;
    v.map?.dispose();
    v.dispose();
    feitas.delete(k);
  }
  return m;
}
/** escreve cabendo na largura, em até duas linhas */
function texto(x: CanvasRenderingContext2D, s: string, cx: number, cy: number, larg: number, alt: number, peso = 700): void {
  const p = s.split(' ');
  let l = [s];
  const fit = (q: string[]) => {
    x.font = `${peso} 100px ${FONTE}`;
    return Math.min(alt / (q.length * 1.08), (larg / Math.max(...q.map((k) => x.measureText(k).width))) * 100);
  };
  let px = fit(l);
  for (let i = 1; i < p.length; i++) {
    const q = [p.slice(0, i).join(' '), p.slice(i).join(' ')];
    const f = fit(q);
    if (f > px * 1.05) ((px = f), (l = q));
  }
  x.font = `${peso} ${px}px ${FONTE}`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  l.forEach((q, i) => x.fillText(q, cx, cy + (i - (l.length - 1) / 2) * px * 1.06));
}
/** sol, chuva e poeira de anos: desbota de cima e suja embaixo */
function gasto(x: CanvasRenderingContext2D, w: number, h: number): void {
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(255,246,225,.13)');
  g.addColorStop(0.55, 'rgba(255,246,225,0)');
  g.addColorStop(1, 'rgba(88,48,22,.3)');
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) {
    const a = Math.sin(i * 91.7) * 43758.5;
    const r = a - Math.floor(a);
    x.fillStyle = `rgba(60,36,20,${0.03 + r * 0.05})`;
    x.fillRect(((i * 137) % w) + r * 9, 0, 1 + r * 2, h * (0.3 + r * 0.7));
  }
}
/** painel de posto: nome grande, faixa com o recado; dois pés de aço */
export function painel(nome: string, fala: string, cor: [string, string], lo: boolean): THREE.Group {
  const g = new THREE.Group();
  const m = face(`p|${nome}|${fala}`, 1024, 640, (x) => {
    x.fillStyle = cor[0];
    x.fillRect(0, 0, 1024, 640);
    x.strokeStyle = cor[1];
    x.lineWidth = 14;
    x.strokeRect(22, 22, 980, 596);
    x.fillStyle = cor[1];
    texto(x, nome, 512, 218, 880, 320);
    x.fillRect(22, 418, 980, 200);
    x.fillStyle = cor[0];
    texto(x, fala, 512, 518, 900, 150, 600);
    gasto(x, 1024, 640);
  });
  const W = 5.4;
  const H = 3.375;
  const q = new THREE.Mesh(new THREE.PlaneGeometry(W, H), m);
  q.position.set(0, 4.2, 0.13);
  q.userData.own = true;
  const e = new THREE.Mesh(geom((b) => {
    b.use(S.paintMatte, 0x4b4f52).box(W + 0.16, H + 0.16, 0.2, 0, 4.2, 0, 0.04);
    for (const s of [1, -1]) {
      b.use(S.steel, 0x878c8f).cyl(0.11, 6, 'y', s * 1.75, 2.7, -0.14, 12, 0.02);
      b.use(S.concrete, 0xa49d90).box(0.6, 0.5, 0.6, s * 1.75, 0.02, -0.14, 0.05);
      // refletor que ilumina o painel
      b.use(S.steel, 0x5c6063).bar([s * 1.75, 5.95, 0], [s * 1.75, 6.25, 0.95], 0.03, 6);
      b.light(0xffe2ad, 0.7).box(0.34, 0.1, 0.2, s * 1.75, 6.24, 1, 0.02, 0.5);
    }
  }, lo ? 1 : 0), solidMat());
  e.userData.own = true;
  g.add(q, e);
  return g;
}
/** fim do que está aberto: blocos de concreto, tapume de lado a lado, monte de terra e a placa grande */
export function emObras(road: Estrada, land: RoadWorld, s: number, dir: 1 | -1, grp: THREE.Group): void {
  road.sample(s, O);
  const lo = land.tier < 2;
  const y = (lat: number, ds = 0) => road.ground(s + ds, lat, O[1]) - O[1];
  // no desenho: x = −lado, z aponta para quem chega
  const lado = (x: number) => -x * dir;
  const g = geom((b) => {
    for (let i = -4; i <= 4; i++) {
      const x = i * 1.62;
      b.use(S.concrete, i % 2 ? 0xd8d3c6 : 0xd9641c);
      b.at(x, y(lado(x)), 1.5 + (i % 2) * 0.05, (q) => q.box(1.54, 0.3, 0.62, 0, 0.14, 0, 0.05).box(1.5, 0.62, 0.26, 0, 0.55, 0, 0.06));
    }
    // tapume: chapa ondulada em módulos, até entrar no mato
    for (let i = -11; i <= 11; i++) {
      const x = i * 2.42;
      const h = y(lado(x));
      b.use(S.paintMatte, i % 2 ? 0xdedacd : 0xe07a2a).at(x, h, 0, (q) => {
        q.box(2.38, 2.1, 0.05, 0, 1.12, 0, 0.01);
        if (!lo) for (let k = -5; k <= 5; k++) q.box(0.07, 2.08, 0.05, k * 0.215, 1.12, 0.035, 0.015);
      });
      b.use(S.wood, 0x7a5f44).box(0.09, 2.5, 0.09, x - 1.2, h + 1.1, -0.08, 0.01);
    }
    // terra solta atrás e brita
    b.use(S.soil, 0x8d5232);
    for (const [x, z, r] of [[-3.6, -5, 2.6], [1.6, -6.2, 3.4], [6.4, -4.8, 2.2], [-9, -6, 3]]) b.lathe([[r * 1.35, -0.3], [r * 1.05, 0.55], [r * 0.6, 1.5], [r * 0.2, 2.35], [0, 2.5]].map(([a, c]) => [a, c * (r / 2.7)] as [number, number]), 'y', x, y(lado(x)), z, lo ? 9 : 16);
    // pés da placa grande
    for (const x of [-4.1, 4.1]) {
      b.use(S.steel, 0x8b9093).cyl(0.13, 7.4, 'y', x, 3.3, -0.5, 12, 0.02);
      b.bar([x, 4.6, -0.6], [x, 0, -2.6], 0.06, 7);
    }
    b.use(S.paintMatte, 0x3c3f41).box(9.5, 3.5, 0.16, 0, 5.05, -0.36, 0.04);
    for (const x of [-3.2, 0, 3.2]) b.light(0xffa42e, 1.4).ball(0.13, x, 7.0, -0.3, 10);
  }, lo ? 1 : 0);
  const e = new THREE.Mesh(g, solidMat());
  const m = face('obras', 1024, 368, (x) => {
    x.fillStyle = '#f2a81d';
    x.fillRect(0, 0, 1024, 368);
    x.fillStyle = '#1b1a18';
    for (const yy of [0, 324]) for (let i = -1; i < 14; i++) {
      x.beginPath();
      x.moveTo(i * 88, yy + 44);
      x.lineTo(i * 88 + 44, yy);
      x.lineTo(i * 88 + 88, yy);
      x.lineTo(i * 88 + 44, yy + 44);
      x.fill();
    }
    texto(x, t('otapp.obras', 'EM OBRAS'), 512, 142, 900, 150);
    texto(x, t('otapp.breve', 'Em breve, mais estrada'), 512, 262, 860, 76, 600);
    gasto(x, 1024, 368);
  });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(9.3, 3.34), m);
  p.position.set(0, 5.05, -0.26);
  const o = new THREE.Group();
  o.add(e, p);
  e.userData.own = p.userData.own = true;
  o.position.set(O[0], O[1], O[2]);
  o.rotation.y = O[3] + (dir > 0 ? Math.PI : 0);
  grp.add(o);
}
/** onde fica o painel de cada parada: na chegada, fora do piso do pátio */
export const PAINEL = { antes: 16, lat: HALF + 6.6 };

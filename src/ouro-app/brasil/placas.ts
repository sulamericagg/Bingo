/* ============================================================
 *  PLACAS DE RODOVIA — padrão brasileiro: fundo verde, letra e tarja brancas, escudo da BR, seta e a
 *  distância de verdade; amarela de advertência com texto. Refletem o farol. Texturas poucas e reaproveitadas.
 * ============================================================ */
import * as THREE from 'three';
import { geom } from '../../3d/model/mb';
import { S, solidMat } from '../../3d/model/mats';
import { retro } from '../../3d/road/retro';

export interface Linha {
  t: string;
  /** à direita: "142 km" */
  km?: string;
  seta?: '↑' | '→' | '←';
}
export interface Placa {
  linhas: Linha[];
  br?: string;
  /** azul = serviço; marrom = atrativo; amarela = advertência */
  cor?: 'verde' | 'azul' | 'marrom' | 'amarela';
}
const COR = { verde: '#0c5a35', azul: '#24497f', marrom: '#5f3b22', amarela: '#d9a21c' };
const PX = 112;
const FONTE = '"Highway Gothic", Fredoka, system-ui, sans-serif';
interface Feita {
  mat: THREE.Material;
  tex: THREE.Texture;
  w: number;
  h: number;
  t: number;
}
const feitas = new Map<string, Feita>();
let vez = 0;
/** escudo de rodovia: borda preta, fundo branco */
function escudo(x: CanvasRenderingContext2D, cx: number, cy: number, br: string): void {
  x.save();
  x.translate(cx, cy);
  x.beginPath();
  x.moveTo(-46, -46);
  x.quadraticCurveTo(0, -60, 46, -46);
  x.quadraticCurveTo(58, 8, 0, 56);
  x.quadraticCurveTo(-58, 8, -46, -46);
  x.closePath();
  x.fillStyle = '#f2f1ec';
  x.fill();
  x.lineWidth = 6;
  x.strokeStyle = '#111';
  x.stroke();
  const [a, b] = br.split('-');
  x.fillStyle = '#111';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = `700 25px ${FONTE}`;
  x.fillText(a, 0, -30);
  x.fillRect(-40, -15, 80, 4);
  x.font = `700 42px ${FONTE}`;
  x.fillText(b ?? '', 0, 11);
  x.restore();
}
function seta(x: CanvasRenderingContext2D, cx: number, cy: number, d: string): void {
  x.save();
  x.translate(cx, cy);
  x.rotate(d === '→' ? Math.PI / 2 : d === '←' ? -Math.PI / 2 : 0);
  x.beginPath();
  for (const [a, b] of [[0, -38], [30, -4], [10, -4], [10, 38], [-10, 38], [-10, -4], [-30, -4]]) x.lineTo(a, b);
  x.closePath();
  x.fill();
  x.restore();
}
function pinta(p: Placa): Feita {
  const key = JSON.stringify(p);
  let f = feitas.get(key);
  if (f) {
    f.t = ++vez;
    return f;
  }
  const c = document.createElement('canvas');
  const x = c.getContext('2d')!;
  const fonte = `600 74px ${FONTE}`;
  x.font = fonte;
  const eb = p.br ? 128 : 0;
  let W = 0;
  for (const l of p.linhas) W = Math.max(W, x.measureText(l.t).width + (l.km ? x.measureText(l.km).width + 60 : 0) + (l.seta ? 90 : 0));
  c.width = Math.ceil(W + eb + 90);
  c.height = Math.max(p.br ? 176 : 0, p.linhas.length * PX + 44);
  const tinta = p.cor === 'amarela' ? '#17171a' : '#f2f1ec';
  x.fillStyle = COR[p.cor ?? 'verde'];
  x.fillRect(0, 0, c.width, c.height);
  x.strokeStyle = tinta;
  x.lineWidth = 7;
  x.beginPath();
  x.roundRect(13, 13, c.width - 26, c.height - 26, 24);
  x.stroke();
  if (p.br) escudo(x, 92, c.height / 2, p.br);
  x.textBaseline = 'middle';
  p.linhas.forEach((l, i) => {
    const y = c.height / 2 + (i - (p.linhas.length - 1) / 2) * PX + 4;
    let x0 = eb + 44;
    x.font = fonte;
    x.fillStyle = tinta;
    if (l.seta && l.seta !== '→') (seta(x, x0 + 30, y - 2, l.seta), (x0 += 84));
    x.textAlign = 'left';
    x.fillText(l.t, x0, y);
    x.textAlign = 'right';
    if (l.km) x.fillText(l.km, c.width - 44, y);
    if (l.seta === '→') seta(x, c.width - 80, y - 2, l.seta);
  });
  // poeira de beira de estrada, escorrida
  for (let i = 0; i < 26; i++) {
    const q = x.createLinearGradient(0, 0, 0, c.height);
    q.addColorStop(0, 'rgba(110,80,52,.13)');
    q.addColorStop(1, 'rgba(110,80,52,.02)');
    x.fillStyle = q;
    x.fillRect((((i * 137.5) % 100) / 100) * c.width, 0, 5 + (i % 5) * 7, c.height);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  f = { mat: retro(new THREE.MeshLambertMaterial({ map: tex })), tex, w: c.width / 176, h: c.height / 176, t: ++vez };
  feitas.set(key, f);
  // as mais velhas já ficaram para trás na estrada
  if (feitas.size > 40) {
    const [k, v] = [...feitas].reduce((a, b) => (b[1].t < a[1].t ? b : a));
    feitas.delete(k);
    v.tex.dispose();
    v.mat.dispose();
  }
  return f;
}
/** placa em pé: painel, costas de alumínio e dois postes. Frente em +z, pé no chão */
export function placa(p: Placa, escala = 1): THREE.Group {
  const f = pinta(p);
  const w = f.w * escala;
  const h = f.h * escala;
  const y = 2.1 + h / 2;
  const G = new THREE.Group();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), f.mat);
  m.position.set(0, y, 0.03);
  const v = new THREE.Mesh(
    geom((b) => {
      b.use([0.5, 0.6, 0.12, 0.08], 0x8b9195).box(w + 0.02, h + 0.02, 0.03, 0, y, 0.005, 0.01);
      b.use(S.steel, 0x7f868a);
      for (const q of [0.28, -0.28]) b.box(w - 0.1, 0.08, 0.05, 0, y + q * h, -0.04, 0.01);
      const alto = y + h * 0.42;
      b.use(S.wood, 0x77716a);
      for (const s of [1, -1]) b.box(0.13, alto + 0.6, 0.13, s * Math.max(0.5, w * 0.32), (alto - 0.6) / 2, -0.12, 0.015);
    }),
    solidMat(),
  );
  m.userData.own = v.userData.own = true;
  G.add(m, v);
  return G;
}

/* ============================================================
 *  LETRAS DE CIDADE — o nome em letras grandes de concreto pintado, no meio do trevo.
 *  Cada letra é o contorno da fonte do jogo virando relevo (src/games/pink/letras.ts), modelada uma vez só.
 * ============================================================ */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { relief } from '../../games/pink/letras';

const PX = 150;
const W = 190;
const H = 230;
const FONTE = `700 ${PX}px Fredoka, system-ui, sans-serif`;
interface Letra {
  geo: THREE.BufferGeometry;
  /** avanço, em altura de letra maiúscula */
  w: number;
}
const feitas = new Map<string, Letra>();
let regua: CanvasRenderingContext2D | null = null;
/** altura da maiúscula em pixels da fonte (o resto é acento e cedilha) */
const CAP = PX * 0.7;
export function letra(ch: string): Letra {
  let l = feitas.get(ch);
  if (l) return l;
  regua ??= document.createElement('canvas').getContext('2d')!;
  regua.font = FONTE;
  const adv = regua.measureText(ch).width / CAP;
  const r = relief(
    (x) => {
      x.font = FONTE;
      x.textAlign = 'center';
      x.textBaseline = 'alphabetic';
      x.fillStyle = '#fff';
      x.strokeStyle = '#fff';
      // um pouco mais gorda: letra de praça é grossa
      x.lineWidth = 7;
      x.lineJoin = 'round';
      x.fillText(ch, W / 2, H - 50);
      x.strokeText(ch, W / 2, H - 50);
    },
    W, H, W / CAP, 0.3, { bevel: 0.035, eps: 0.5 },
  );
  // costas: o mesmo contorno, chapado, para a letra não ser oca vista de trás
  const tras = r.front.clone();
  const p = tras.attributes.position;
  const n = tras.attributes.normal;
  const v = new THREE.Vector3();
  const u = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    v.fromBufferAttribute(p, i + 1);
    u.fromBufferAttribute(p, i + 2);
    p.setXYZ(i, p.getX(i), p.getY(i), 0);
    p.setXYZ(i + 1, u.x, u.y, 0);
    p.setXYZ(i + 2, v.x, v.y, 0);
    for (let k = 0; k < 3; k++) n.setXYZ(i + k, 0, 0, -1);
  }
  const geo = mergeGeometries([r.front, r.side, tras])!;
  geo.deleteAttribute('uv');
  // pé da letra em y = 0
  geo.translate(0, (H / 2 - 50) / CAP, 0);
  feitas.set(ch, (l = { geo, w: adv + 0.07 }));
  return l;
}
/** quebra o nome em até duas linhas de tamanho parecido */
export function linhas(nome: string): string[] {
  const t = nome.toLocaleUpperCase('pt-BR').split(' ');
  if (nome.length < 13 || t.length < 2) return [t.join(' ')];
  let best = [t.join(' ')];
  let d = 1e9;
  for (let i = 1; i < t.length; i++) {
    const a = t.slice(0, i).join(' ');
    const b = t.slice(i).join(' ');
    const m = Math.max(a.length, b.length);
    if (m < d) ((d = m), (best = [a, b]));
  }
  return best;
}
/** largura do texto em alturas de letra */
export const largura = (l: string): number => [...l].reduce((s, c) => s + (c === ' ' ? 0.42 : letra(c).w), 0);
/** o nome montado, frente em +z, centrado em x, pé em y = 0. `h` = altura da letra (m) */
export function nome3d(l: string, h: number, cor: number, lado: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  let x = -largura(l) / 2;
  const a = new THREE.Color(cor);
  const b = new THREE.Color(lado);
  for (const c of l) {
    if (c === ' ') {
      x += 0.42;
      continue;
    }
    const q = letra(c);
    const g = q.geo.clone();
    g.translate(x + q.w / 2, 0, 0);
    g.scale(h, h, h);
    parts.push(g);
    x += q.w;
  }
  const g = mergeGeometries(parts)!;
  const n = g.attributes.normal;
  const p = g.attributes.position;
  const col = new Float32Array(n.count * 4);
  const m = new Uint8Array(n.count * 4);
  for (let i = 0; i < n.count; i++) {
    const f = n.getZ(i) > 0.9;
    // chuva escorre: a base da letra é mais encardida
    const s = 1 - 0.22 * Math.max(0, 1 - p.getY(i) / (h * 0.35));
    const k = f ? a : b;
    col.set([k.r * s, k.g * s, k.b * s, 0], i * 4);
    m.set([140, 0, 18, 10], i * 4);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  g.setAttribute('aM', new THREE.BufferAttribute(m, 4, true));
  return g;
}

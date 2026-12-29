/* ============================================================
 *  GENTE — PINTURA: junta pele, olho, dente, roupa e boné num desenho só (cor + relevo) e os fios em outro.
 *  A pele mistura idades e tons das fotos livres; barba rala, xadrez, listra e o bordado do boné saem daqui.
 * ============================================================ */
import * as THREE from 'three';
import { zone, type Zone } from './beard';
import { pic, type Pack } from './data';
import type { Cloth, Look } from './look';
import { fiosTile, penteado } from './fios';
import { brasao, tela } from './kit';
import { limb } from './limb';
import { canvas, cloud, ink } from './tinta';
import type { Shape } from './shape';

export interface Rect { x: number; y: number; w: number; h: number }
export interface Paint {
  map: THREE.CanvasTexture;
  nrm: THREE.CanvasTexture | null;
  hair: THREE.CanvasTexture;
  /** lugar de cada desenho, de 0 a 1 */
  at: Map<string, Rect>;
}
type Ctx = CanvasRenderingContext2D;
const rgb = (h: string): [number, number, number] => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const clamp = (v: number): number => Math.min(1, Math.max(0, v));

/** arruma os retângulos num quadrado; devolve a maior escala que cabe */
function arrange(list: { id: string; w: number; h: number }[], S: number, gap: number): Map<string, Rect> {
  const L = [...list].sort((a, b) => b.h - a.h);
  const tryIt = (k: number): Map<string, Rect> | null => {
    const o = new Map<string, Rect>();
    // colunas livres: [x, y, largura] do mais baixo ao mais alto
    const sky: [number, number, number][] = [[0, 0, S]];
    for (const r of L) {
      const w = Math.round(r.w * k) + gap, h = Math.round(r.h * k) + gap;
      let best: [number, number] | null = null;
      for (let i = 0; i < sky.length; i++) {
        const x = sky[i][0];
        if (x + w > S) break;
        let y = 0;
        for (let j = i, left = w; left > 0 && j < sky.length; j++) { y = Math.max(y, sky[j][1]); left -= sky[j][2]; }
        if (y + h <= S && (!best || y < best[1])) best = [x, y];
      }
      if (!best) return null;
      const [x, y] = best;
      o.set(r.id, { x, y, w: w - gap, h: h - gap });
      const n: [number, number, number][] = [];
      for (const s of sky) {
        const a = s[0], b = s[0] + s[2];
        if (b <= x || a >= x + w) { n.push(s); continue; }
        if (a < x) n.push([a, s[1], x - a]);
        if (b > x + w) n.push([x + w, s[1], b - x - w]);
      }
      n.push([x, y + h, w]);
      n.sort((p, q) => p[0] - q[0]);
      sky.length = 0;
      sky.push(...n);
    }
    return o;
  };
  let lo = 0.05, hi = 3;
  let ok = tryIt(lo)!;
  for (let i = 0; i < 14; i++) {
    const m = (lo + hi) / 2;
    const r = tryIt(m);
    if (r) { ok = r; lo = m; } else hi = m;
  }
  return ok;
}

/** camada de pele: idades e tons misturados na mesma foto */
async function skin(l: Look, part: string, w: number, h: number): Promise<HTMLCanvasElement> {
  const [c, x] = canvas(w, h, true);
  const s = l.sex;
  const old = clamp((l.age - 42) / 26);
  const young = clamp((38 - l.age) / 14);
  const put = async (n: string, a: number): Promise<void> => {
    if (a < 0.02) return;
    const b = await pic(`pele-${part}-${n}`);
    if (!b) return;
    x.globalAlpha = a;
    x.drawImage(b, 0, 0, w, h);
    x.globalAlpha = 1;
  };
  await put(`${s}-mid`, 1);
  await put(`${s}-young`, young);
  await put(`${s}-old`, old * 0.92);
  const dark = clamp(l.tone * 1.08);
  await put(`${s}-mid-d`, dark);
  await put(`${s}-old-d`, dark * old * 0.8);
  // as fotos puxam para o laranja: menos cor e um pouco de sangue
  x.globalCompositeOperation = 'saturation';
  x.globalAlpha = 0.32;
  x.fillStyle = '#808080';
  x.fillRect(0, 0, w, h);
  x.globalCompositeOperation = 'soft-light';
  x.globalAlpha = 0.3;
  x.fillStyle = '#b98f98';
  x.fillRect(0, 0, w, h);
  x.globalCompositeOperation = 'source-over';
  x.globalAlpha = 1;
  return c;
}
const grain = (() => {
  let g: Float32Array | null = null;
  return (): Float32Array => {
    if (g) return g;
    g = new Float32Array(65536);
    let s = 9;
    for (let i = 0; i < g.length; i++) g[i] = (s = (s * 16807) % 2147483647) / 2147483647;
    return g;
  };
})();
/** barba rala e sombra do bigode na pele */
function stubble(c: HTMLCanvasElement, l: Look): void {
  const b = l.beard;
  if (!b) return;
  const x = c.getContext('2d')!;
  const kx = 744 / c.width, ky = 1392 / c.height;
  const x0 = Math.floor(400 / kx);
  const im = x.getImageData(x0, 0, c.width - x0, c.height);
  const d = im.data;
  const g = grain();
  const col = rgb(b.color);
  const zs: Zone[] = ['mous', 'chin', 'side'];
  for (let y = 0; y < im.height; y++) {
    const t = Math.abs(y * ky - 695.5);
    if (t > 265) continue;
    for (let i = 0; i < im.width; i++) {
      const px = (i + x0) * kx;
      let a = 0;
      for (const z of zs) {
        const k = zone(z, px, t);
        if (k > 0) a = Math.max(a, k * Math.max(b.stubble ?? 0, (b[z] ?? 0) * 0.75));
      }
      if (a < 0.01) continue;
      const n = g[(y * 199 + i) & 65535], m = g[((y >> 1) * 87 + (i >> 1) * 3) & 65535];
      const q = (y * im.width + i) * 4;
      const f = a * (0.2 + 0.62 * (n * 0.6 + m * 0.4 > 0.52 ? 1 : 0.12));
      const gr = n < (b.grey ?? 0) * 0.45 ? 118 : 0;
      for (let k = 0; k < 3; k++) d[q + k] += (Math.max(col[k] * 0.72, gr) - d[q + k]) * f * 0.62;
    }
  }
  x.putImageData(im, x0, 0);
}

/** raiz do cabelo e sombra da sobrancelha na pele: por baixo dos fios nunca aparece careca */
function roots(c: HTMLCanvasElement, l: Look, sh: Shape): void {
  const p = sh.parts.find((q) => q.id === 'head'), f = sh.raiz;
  if (!p || !f) return;
  const H = rgb(l.hair?.color ?? '#201a16'), B = rgb(l.brow.color), g = grain(), gy = l.hair?.grey ?? 0;
  const id = l.hair && penteado(l.hair.id), full = id === 'raspado' ? 0.55 : id === 'calvo' ? 0.6 : 0.86;
  let n = 0;
  ink(p, c, (q, _n, d) => {
    const [h, b] = f(q);
    n = (n * 5 + 7919) & 65535;
    if (h < 0.01 && b < 0.02) return;
    const r = g[n], k = h * full * (id === 'raspado' ? 0.45 + 0.75 * (r > 0.45 ? 1 : 0) * (0.8 + 0.3 * cloud(q[0], q[1], q[2], 300)) : 0.82 + 0.25 * r), e = b * 0.5 * (0.75 + 0.5 * r);
    for (let i = 0; i < 3; i++) { d[i] += (H[i] * 0.5 + 60 * gy - d[i]) * Math.min(1, k); d[i] += (B[i] * 0.8 - d[i]) * e; }
  });
}
/** olho; o castanho nasce do mel escurecido (o da fonte é um disco quase preto na sombra do boné) */
async function eye(c: string): Promise<CanvasImageSource | null> {
  const b = await pic('olho-' + c);
  const m = c === 'castanho' ? await pic('olho-mel') : null;
  if (!b) return null;
  const [k, x] = canvas(b.width, b.height);
  if (m) { x.drawImage(m, 0, 0, k.width, k.height); x.globalAlpha = 0.55; }
  x.drawImage(b, 0, 0, k.width, k.height);
  x.globalCompositeOperation = 'saturation';
  x.globalAlpha = m ? 0.4 : 0.5;
  x.fillStyle = '#808080';
  x.fillRect(0, 0, k.width, k.height);
  return k;
}
/** pano pintado: cor, desenho e trama em cima da sombra das dobras */
function fabric(shade: ImageBitmap, w: number, h: number, p: Cloth): HTMLCanvasElement {
  const [c, x] = canvas(w, h, true);
  x.drawImage(shade, 0, 0, w, h);
  const im = x.getImageData(0, 0, c.width, c.height);
  const d = im.data;
  const A = rgb(p.a), B = rgb(p.b ?? p.a), C = rgb(p.c ?? '#ffffff');
  const k = 1024 / w;
  const g = grain();
  const per = 46;
  const band = (v: number): [number, number] => {
    const q = (((v % per) + per) % per) / per;
    // faixa larga escura, filete claro e filete fino
    const e = 0.02;
    const b = clamp((q - 0.08) / e) * clamp((0.44 - q) / e);
    const f = clamp((q - 0.7) / e) * clamp((0.75 - q) / e);
    return [b, f];
  };
  const bx = Array.from({ length: im.width }, (_, i) => band(i * k));
  const by = Array.from({ length: im.height }, (_, i) => band(i * k));
  const o = [0, 0, 0];
  for (let y = 0; y < im.height; y++)
    for (let i = 0; i < im.width; i++) {
      const q = (y * im.width + i) * 4;
      const ao = d[q] / 255, bt = clamp((1 - d[q + 1] / 255 - 0.3) / 0.5);
      o[0] = A[0]; o[1] = A[1]; o[2] = A[2];
      if (p.print === 'xadrez') {
        const m = (bx[i][0] + by[y][0]) * 0.46, f = Math.max(bx[i][1], by[y][1]) * 0.42;
        for (let n = 0; n < 3; n++) { o[n] += (B[n] - o[n]) * m; o[n] += (C[n] - o[n]) * f; }
      } else if (p.print === 'listra') for (let n = 0; n < 3; n++) o[n] += (B[n] - o[n]) * bx[i][1] * 0.9;
      const tr = 0.93 + 0.1 * g[(y * 131 + i * 7) & 65535] + 0.05 * ((i + y) & 1);
      for (let n = 0; n < 3; n++) d[q + n] = o[n] * ao * tr * (1 - bt) + 190 * bt * ao;
      d[q + 3] = 255;
    }
  x.putImageData(im, 0, 0);
  return c;
}

/** bordado do boné: estrada subindo para o sol, dentro de um escudo dourado (desenho nosso) */
function bordado(x: Ctx, crown: number): void {
  x.save();
  x.translate(256, crown * 0.6);
  x.scale(0.62, 1.12); // a copa estica para os lados
  x.beginPath();
  x.moveTo(-40, -30); x.quadraticCurveTo(0, -44, 40, -30); x.quadraticCurveTo(44, 14, 0, 42); x.quadraticCurveTo(-44, 14, -40, -30);
  x.closePath();
  x.fillStyle = '#8c5a44';
  x.fill();
  x.lineWidth = 5;
  x.strokeStyle = '#a98a50';
  x.stroke();
  x.save();
  x.clip();
  x.fillStyle = '#c39a4e';
  x.beginPath(); x.arc(0, -8, 15, 0, 7); x.fill();
  x.fillStyle = '#23303d';
  x.beginPath(); x.moveTo(-46, 50); x.lineTo(-46, -2); x.lineTo(-22, -16); x.lineTo(0, 2); x.lineTo(20, -18); x.lineTo(46, 0); x.lineTo(46, 50); x.fill();
  x.fillStyle = '#e9e2d2';
  x.beginPath(); x.moveTo(-15, 46); x.lineTo(-2.5, 0); x.lineTo(2.5, 0); x.lineTo(15, 46); x.fill();
  x.strokeStyle = '#23303d'; x.lineWidth = 2.4; x.setLineDash([7, 5]);
  x.beginPath(); x.moveTo(0, 44); x.lineTo(0, 2); x.stroke();
  x.restore();
  x.restore();
}
/** boné: frente de espuma com bordado nosso, laterais lisas, tela atrás */
function capPaint(w: number, h: number, c: NonNullable<Look['cap']>): HTMLCanvasElement {
  const [e, x] = canvas(512, 512);
  const crown = 512 * 0.62;
  x.fillStyle = c.a;
  x.fillRect(0, 0, 512, 512);
  // tela
  x.fillStyle = c.c;
  x.fillRect(0, 0, 118, crown);
  x.fillRect(394, 0, 118, crown);
  x.fillStyle = 'rgba(0,0,0,.42)';
  for (let y = 0; y < crown; y += 5) for (let i = 0; i < 118; i += 5) for (const s of [0, 394]) { x.beginPath(); x.arc(s + i + ((y / 5) % 2) * 2.5, y + 2, 1.55, 0, 7); x.fill(); }
  // frente
  x.fillStyle = c.b;
  x.fillRect(192, 0, 128, crown);
  // costuras dos gomos
  x.strokeStyle = 'rgba(0,0,0,.35)';
  x.lineWidth = 1.6;
  for (const u of [64, 118, 192, 256, 320, 394, 448]) { x.beginPath(); x.moveTo(u, 0); x.lineTo(u, crown); x.stroke(); }
  x.setLineDash([4, 3]);
  x.strokeStyle = 'rgba(255,255,255,.4)';
  x.lineWidth = 1.1;
  for (const u of [122, 188, 196, 316, 324, 390]) { x.beginPath(); x.moveTo(u, 0); x.lineTo(u, crown); x.stroke(); }
  x.setLineDash([]);
  if (c.escudo) { x.save(); x.translate(256, crown * 0.6); x.scale(0.62, 1.12); brasao(x, 0, 0, 40); x.restore(); }
  else bordado(x, crown);

  // aba: cor da copa com pespontos
  x.fillStyle = c.a;
  x.fillRect(0, crown, 512, 512 - crown);
  x.fillStyle = 'rgba(20,20,20,.2)';
  x.fillRect(256, crown, 256, 512 - crown);
  x.strokeStyle = 'rgba(255,255,255,.3)';
  x.setLineDash([4, 3]);
  x.lineWidth = 1.2;
  for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(8, 512 * (0.7 + i * 0.058)); x.lineTo(248, 512 * (0.7 + i * 0.058)); x.stroke(); }
  x.setLineDash([]);
  // pano: trama e suor na testa
  const im = x.getImageData(0, 0, 512, 512);
  const g = grain();
  for (let i = 0; i < 512 * 512; i++) { const k = 0.9 + 0.13 * g[(i * 7) & 65535] + 0.05 * ((i + (i >> 9)) & 1); for (let n = 0; n < 3; n++) im.data[i * 4 + n] *= k; }
  x.putImageData(im, 0, 0);
  const [o, y] = canvas(w, h);
  y.drawImage(e, 0, 0, o.width, o.height);
  return o;
}

/** mechas de barba: quatro tufos de fio que afinam na ponta */
function tufts(x: Ctx, r: Rect): void {
  let s = 31;
  const rnd = (): number => (s = (s * 16807) % 2147483647) / 2147483647;
  const cw = r.w / 4;
  for (let c = 0; c < 4; c++)
    for (let i = 0; i < 38; i++) {
      const x0 = r.x + cw * (c + 0.1 + rnd() * 0.8), x1 = x0 + (rnd() - 0.5) * cw * 0.3;
      const xe = Math.min(r.x + cw * (c + 0.94), Math.max(r.x + cw * (c + 0.06), x1));
      const L = r.h * (0.7 + rnd() * 0.28);
      const w = cw * (0.014 + rnd() * 0.016);
      const v = Math.round(60 + rnd() * 165), y0 = r.y + r.h * rnd() * 0.16;
      x.fillStyle = `rgb(${v},${v},${v})`;
      x.beginPath();
      x.moveTo(x0 - w * 0.35, y0); // a raiz nasce fina, misturada na pele
      x.quadraticCurveTo((x0 + xe) / 2 - w * 0.8 + (rnd() - 0.5) * cw * 0.12, r.y + L * 0.55, xe, r.y + L);
      x.quadraticCurveTo((x0 + xe) / 2 + w * 0.8, r.y + L * 0.55, x0 + w * 0.35, y0);
      x.fill();
    }
}

const FOTO: Record<string, string> = { mouth: 'boca', teeth: 'dentes', shirt: 'camisa', jeans: 'jeans', jeansf: 'jeans', shoes: 'sapato', short04: 'cab-curto', short02: 'cab-macio', lashes: 'cilios', tee: 'camiseta', teef: 'camisetaf', work: 'trabalho', ...Object.fromEntries(['short01', 'short03', 'bob01', 'bob02', 'ponytail', 'afro', 'long01', 'coque'].map((h) => [h, 'cab-' + h])) };
const foto = (id: string): string => FOTO[id] ?? (id.startsWith('brow') ? 'sobr' + id.slice(4) : id);
/** quanto de detalhe cada parte merece */
const NEED: Record<string, number> = { head: 1, hands: 0.62, arms: 0.9, trunk: 0.4, mouth: 0.7, eyes: 0.55, teeth: 0.6, shirt: 0.8, jeans: 0.62, shoes: 0.6, bone: 1, 'k-colete': 0.95, 'k-alca': 0.6, 'k-cinto': 0.9, 'k-capacete': 0.9 };

/** `S`: lado do desenho (2048 no menu, 1024 na cena, 512 ao longe) */
export async function paint(P: Pack, l: Look, sh: Shape, S: number, relief: boolean): Promise<Paint> {
  const kt = new Map((sh.kit?.tiles ?? []).map((t) => [t.id, t]));
  const size = (id: string): [number, number] => (id === 'bone' ? [512, 512] : id === 'mecha' ? [320, 256] : id === 'fios' ? [832, 704] : kt.has(id) ? [kt.get(id)!.w, kt.get(id)!.h] : P.piece.get(id)!.tex);
  const solid = [...new Set(sh.parts.filter((p) => !p.hair).map((p) => p.tile))];
  const strand = [...new Set(sh.parts.filter((p) => p.hair).map((p) => p.tile))];
  const px = new Map([
    ...arrange(solid.map((id) => ({ id, w: size(id)[0] * (NEED[id] ?? 0.7), h: size(id)[1] * (NEED[id] ?? 0.7) })), S, 4),
    ...arrange(strand.map((id) => ({ id, w: size(id)[0], h: size(id)[1] })), S / 2, 4),
  ]);
  const [c, x] = canvas(S, S);
  x.fillStyle = '#8a6a55';
  x.fillRect(0, 0, S, S);
  const wear = new Map(l.wear.map((w) => [w.id, w]));
  const old = clamp((l.age - 42) / 26);
  /** relevo de uma parte da pele, com as idades misturadas */
  const bumps = async (id: string, w: number, h: number): Promise<HTMLCanvasElement> => {
    const [q, y] = canvas(w, h, true);
    y.fillStyle = 'rgb(128,128,255)';
    y.fillRect(0, 0, q.width, q.height);
    const put = (b: ImageBitmap | null, a: number): void => { if (!b || a < 0.02) return; y.globalAlpha = a; y.drawImage(b, 0, 0, q.width, q.height); y.globalAlpha = 1; };
    if (id === 'trunk') return q;
    put(await pic(`rel-${id}-${l.sex}-mid`), 1);
    put(await pic(`rel-${id}-m-old`), l.sex === 'm' ? old : old * 0.45);
    return q;
  };
  const rel = new Map<string, HTMLCanvasElement>();
  for (const id of solid) {
    const r = px.get(id)!;
    let src: CanvasImageSource | null;
    if (id === 'head' || id === 'hands' || id === 'trunk' || id === 'arms') {
      const k = await skin(l, id, r.w, r.h);
      if (id === 'head') { stubble(k, l); roots(k, l, sh); }
      if (relief) rel.set(id, await bumps(id, k.width, k.height));
      if (id !== 'head') limb(sh, id, k, l, rel.get(id) ?? null);
      src = k;
    } else if (id === 'eyes') src = await eye(l.eyes);
    else if (id === 'bone') src = capPaint(r.w, r.h, l.cap!);
    else if (kt.has(id)) { const [t, y] = canvas(r.w, r.h, true); kt.get(id)!.draw(y, t.width, t.height); src = t; }
    else {
      const b = await pic(foto(id));
      const w = wear.get(id);
      src = b && w?.print ? fabric(b, r.w, r.h, w) : b;
      if (!b && w) { // peça sem desenho (armação dos óculos): só a cor
        const [t, y] = canvas(8, 8);
        y.fillStyle = w.a;
        y.fillRect(0, 0, 8, 8);
        src = t;
      }
      if (b && w && !w.print && w.a !== '#ffffff') {
        const [t, y] = canvas(r.w, r.h);
        y.drawImage(b, 0, 0, t.width, t.height);
        y.globalCompositeOperation = 'multiply';
        y.fillStyle = w.a;
        y.fillRect(0, 0, t.width, t.height);
        src = t;
      }
    }
    const tinta = sh.kit?.ink.get(id);
    if (src && tinta) { const t = tela(src, r.w, r.h); ink(sh.parts.find((p) => p.id === id)!, t, tinta); src = t; }
    if (src && (tinta || kt.has(id))) x.clearRect(r.x, r.y, r.w, r.h);
    if (src) x.drawImage(src, r.x, r.y, r.w, r.h);
  }
  let n: HTMLCanvasElement | null = null;
  if (relief) {
    const [q, y] = canvas(S, S);
    y.fillStyle = 'rgb(128,128,255)';
    y.fillRect(0, 0, S, S);
    for (const id of solid) {
      const r = px.get(id)!;
      const b = rel.get(id) ?? (wear.has(id) ? await pic(foto(id) + '-n') : null);
      if (b) y.drawImage(b, r.x, r.y, r.w, r.h);
    }
    n = q;
  }
  const [h, z] = canvas(S / 2, S / 2);
  for (const id of strand) {
    const r = px.get(id)!;
    if (id === 'mecha') tufts(z, r);
    else if (id === 'fios') fiosTile(z, r);
    else { const b = await pic(foto(id)); if (!b) continue;
      if (!id.startsWith('brow')) {
        z.globalAlpha = id === 'lashes' ? 0.72 : 1;
        z.drawImage(b, r.x, r.y, r.w, r.h);
        z.globalAlpha = 1;
        continue;
      }
      // sobrancelha: menos contraste entre os fios e ponta macia
      const [k, y] = canvas(r.w, r.h);
      y.filter = 'blur(0.6px)';
      y.drawImage(b, 0, 0, k.width, k.height);
      y.filter = 'none';
      y.globalCompositeOperation = 'source-atop';
      y.fillStyle = 'rgba(120,120,120,.18)';
      y.fillRect(0, 0, k.width, k.height);
      z.globalAlpha = 0.82;
      z.drawImage(k, r.x, r.y);
      z.globalAlpha = 1;
    }
  }
  const tex = (e: HTMLCanvasElement, srgb: boolean): THREE.CanvasTexture => {
    const t = new THREE.CanvasTexture(e);
    t.flipY = false;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 4;
    return t;
  };
  const at = new Map<string, Rect>();
  for (const id of [...solid, ...strand]) { const r = px.get(id)!; const Q = strand.includes(id) ? S / 2 : S; at.set(id, { x: r.x / Q, y: r.y / Q, w: r.w / Q, h: r.h / Q }); }
  return { map: tex(c, true), nrm: n && tex(n, false), hair: tex(h, true), at };
}

/**
 * MAIS CONSTRUTORES do OBJETO FALADO.
 *   pecas  — objeto desenhado em texto curto (uma linha por objeto; ver `desenha`)
 *   gente  — pessoas e profissões (roupa, chapéu, cabelo, ferramenta)
 *   arma   — coisas de segurar e usar: lançadores, espadas, arco, martelo (cano/ponta para +z)
 * Frente = +z, chão em y=0, metros. Mesmas regras do builders.ts (até 24 peças).
 */
import type { Axis, ColorName, JointType, ObjMat, V3 } from '../cavaspec';
import type { Builder, Opts } from './builders';
import { ball, box, cap, cone, cyl, eyes, joint, ring, rotor, wedge, wheel, wing, type GPart, type Slot, type Tag } from './kit';

const MATL: Record<string, ObjMat> = { w: 'wood', m: 'metal', r: 'rubber', g: 'glow', l: 'glass', j: 'jelly', s: 'stone', p: 'plastic' };
const NOMES: Record<string, ColorName> = { re: 'red', or: 'orange', ye: 'yellow', li: 'lime', gn: 'green', te: 'teal', sk: 'sky', bl: 'blue', na: 'navy', pu: 'purple', la: 'lavender', pi: 'pink', ma: 'magenta', pe: 'peach', cr: 'cream', wh: 'white', si: 'silver', gy: 'gray', bk: 'black', br: 'brown', tn: 'tan', ch: 'chocolate', go: 'gold', mi: 'mint' };

/**
 * Peças separadas por ";". Cada uma: FORMA[x|z|q] medidas posição cor [extras]
 *   B caixa w h d · O bola w h d · S bola d · C cilindro dia h · N cone dia h · P cápsula dia h · T anel dia grossura · W rampa w h d
 *   R roda dia largura · H hélice vão · A par de asas vão corda · E olhos distância raio
 *   x = espelha em x · z = espelha em z · q = nos 4 cantos
 *   cor: a b c (cores do objeto) ou 2 letras da paleta (re, bl, wh...)
 *   extras: %m material · @rx,ry,rz rotação · ~s|h|w|p,eixo,vel,amplitude junta (s=gira h=balança w=roda p=mola) · #tag
 */
export function desenha(txt: string): GPart[] {
  const out: GPart[] = [];
  for (const linha of txt.split(';')) {
    const t = linha.trim().split(/\s+/);
    if (!t[0]) continue;
    const f = t[0][0];
    const esp = t[0][1] ?? '';
    const nd = 'BOW'.includes(f) ? 3 : 'SH'.includes(f) ? 1 : 2;
    const d = t.slice(1, 1 + nd).map(Number);
    const [x, y, z] = t.slice(1 + nd, 4 + nd).map(Number);
    const cr = t[4 + nd] ?? 'a';
    const col: Slot = cr === 'a' || cr === 'b' || cr === 'c' ? cr : (NOMES[cr] ?? 'a');
    let m: ObjMat | undefined;
    let rot: V3 = [0, 0, 0];
    let tag: Tag | undefined;
    let jt: { t: JointType; e: Axis; v: number; s: number } | undefined;
    for (const e of t.slice(5 + nd)) {
      if (e[0] === '%') m = MATL[e[1]];
      else if (e[0] === '@') rot = e.slice(1).split(',').map(Number) as V3;
      else if (e[0] === '#') tag = e.slice(1) as Tag;
      else if (e[0] === '~') {
        const q = e.slice(1).split(',');
        jt = { t: ({ s: 'spin', h: 'hinge', w: 'wheel', p: 'spring' } as Record<string, JointType>)[q[0]], e: q[1] as Axis, v: Number(q[2] ?? 1), s: Number(q[3] ?? 0) };
      }
    }
    if (Number.isNaN(x + y + z) || d.some(Number.isNaN)) throw new Error('desenho ruim: ' + linha);
    const cantos: [number, number][] = esp === 'x' ? [[1, 1], [-1, 1]] : esp === 'z' ? [[1, 1], [1, -1]] : esp === 'q' ? [[1, 1], [-1, 1], [1, -1], [-1, -1]] : [[1, 1]];
    for (const [sx, sz] of cantos) {
      const X = x * sx,
        Z = z * sz;
      const r: V3 = [rot[0] * sz, rot[1] * sx * sz, rot[2] * sx];
      let ps: GPart[];
      if (f === 'B') ps = [box(d[0], d[1], d[2], X, y, Z, col, tag ?? 'body', r, m)];
      else if (f === 'O') ps = [ball(d[0], d[1], d[2], X, y, Z, col, tag ?? 'body', r, m)];
      else if (f === 'S') ps = [ball(d[0], d[0], d[0], X, y, Z, col, tag ?? 'body', r, m)];
      else if (f === 'C') ps = [cyl(d[0], d[1], X, y, Z, col, tag ?? 'body', r, m)];
      else if (f === 'N') ps = [cone(d[0], d[1], X, y, Z, col, tag ?? 'deco', r, m)];
      else if (f === 'P') ps = [cap(d[0], d[1], X, y, Z, col, tag ?? 'body', r, m)];
      else if (f === 'T') ps = [ring(d[0], d[1], X, y, Z, col, tag ?? 'deco', r, m)];
      else if (f === 'W') ps = [wedge(d[0], d[1], d[2], X, y, Z, col, tag ?? 'body', r, m)];
      else if (f === 'R') ps = [wheel(X, y, Z, d[0], d[1], col)[0]];
      else if (f === 'H') ps = rotor(X, y, Z, d[0], col);
      else if (f === 'A') ps = [wing(1, x, y, z, d[0], d[1], col), wing(-1, -x, y, z, d[0], d[1], col)];
      else if (f === 'E') ps = eyes(y, z, d[0], d[1], x);
      else throw new Error('forma desconhecida: ' + linha);
      if (jt) for (const p of ps) joint(p, jt.t, jt.e, jt.v * (jt.t === 'hinge' ? sx * sz : 1), jt.s);
      out.push(...ps);
    }
  }
  return out;
}
const pecas: Builder = (o) => desenha(String(o.p ?? 'B 1 1 1 0 .5 0 a'));

const S = (o: Opts, k: string, d = '') => (typeof o[k] === 'string' ? (o[k] as string) : d);
/** pessoa: a = roupa, b = calça, c = detalhe. o: skin, hair, hat, tool, long (saia), cape, beard, big, small */
const gente: Builder = (o) => {
  const sk = (S(o, 'skin', 'peach') as ColorName) || 'peach';
  const hair = S(o, 'hair', 'brown') as ColorName | 'none';
  const p: GPart[] = [];
  const saia = o.long === true;
  if (saia) p.push(cone(1.5, 1.5, 0, 0.72, 0, 'a', 'body'), box(0.62, 0.7, 0.42, 0, 1.45, 0, 'a'));
  else {
    for (const s of [-1, 1]) p.push(joint(box(0.32, 0.8, 0.36, s * 0.2, 0.42, 0, 'b', 'leg'), 'hinge', 'x', 2 * s, 24, [s * 0.2, 0.8, 0]), joint(box(0.34, 0.2, 0.5, s * 0.2, 0.1, 0.06, 'c', 'leg'), 'hinge', 'x', 2 * s, 24, [s * 0.2, 0.8, 0]));
    p.push(box(0.82, 0.9, 0.5, 0, 1.24, 0, 'a'));
  }
  for (const s of [-1, 1]) p.push(joint(box(0.24, 0.78, 0.28, s * 0.54, 1.28, 0, 'a', 'arm'), 'hinge', 'x', -2 * s, 20, [s * 0.54, 1.62, 0]));
  p.push(ball(0.92, 0.88, 0.86, 0, 2.08, 0, sk, 'head'));
  for (const s of [-1, 1]) p.push(ball(0.15, 0.2, 0.1, s * 0.2, 2.12, 0.42, 'black', 'eye'));
  const hat = S(o, 'hat');
  if (hair !== 'none' && hat !== 'elmo' && hat !== 'capacete' && hat !== 'bolha') {
    p.push(ball(1.0, 0.62, 0.96, 0, 2.32, -0.08, hair, 'deco'));
    if (saia || o.longhair) p.push(box(0.8, 0.9, 0.2, 0, 1.95, -0.42, hair, 'deco'));
  }
  const hc = (S(o, 'hatCol') as Slot) || 'c';
  if (hat === 'aba') p.push(cyl(1.5, 0.1, 0, 2.5, 0, hc, 'deco'), cyl(0.85, 0.45, 0, 2.74, 0, hc, 'deco'));
  else if (hat === 'bone') p.push(ball(1.02, 0.6, 1.0, 0, 2.4, 0, hc, 'deco'), box(0.7, 0.08, 0.5, 0, 2.38, 0.62, hc, 'deco'));
  else if (hat === 'capacete') p.push(ball(1.12, 0.8, 1.12, 0, 2.36, 0, hc, 'deco'), cyl(1.35, 0.1, 0, 2.3, 0.05, hc, 'deco'));
  else if (hat === 'elmo') p.push(ball(1.06, 1.0, 1.02, 0, 2.14, 0, hc, 'deco', [0, 0, 0], 'metal'), box(0.6, 0.14, 0.1, 0, 2.14, 0.5, 'black', 'deco'), cone(0.3, 0.6, 0, 2.86, -0.05, 'red', 'deco'));
  else if (hat === 'bolha') p.push(ball(1.35, 1.3, 1.3, 0, 2.1, 0, 'sky', 'deco', [0, 0, 0], 'glass'));
  else if (hat === 'cozinheiro') p.push(cyl(0.85, 0.4, 0, 2.56, 0, 'white', 'deco'), ball(1.15, 0.6, 1.1, 0, 2.86, 0, 'white', 'deco'));
  else if (hat === 'ponta') p.push(cyl(1.5, 0.1, 0, 2.44, 0, hc, 'deco'), cone(0.95, 1.2, 0, 3.0, 0, hc, 'deco'));
  else if (hat === 'coroa') p.push(cyl(0.85, 0.28, 0, 2.62, 0, 'gold', 'deco', [0, 0, 0], 'metal'), ...[-0.3, 0, 0.3].map((x) => cone(0.24, 0.34, x, 2.9, 0.28 - Math.abs(x) * 0.5, 'gold', 'deco')));
  else if (hat === 'cartola') p.push(cyl(1.3, 0.1, 0, 2.5, 0, hc, 'deco'), cyl(0.8, 0.8, 0, 2.9, 0, hc, 'deco'));
  else if (hat === 'gorro') p.push(cone(0.98, 0.9, 0, 2.76, 0, hc, 'deco'), cyl(1.02, 0.2, 0, 2.38, 0, 'white', 'deco'), ball(0.28, 0.28, 0.28, 0, 3.22, 0, 'white', 'deco'));
  else if (hat === 'fita') p.push(cyl(0.98, 0.16, 0, 2.28, 0, hc, 'deco'));
  else if (hat === 'chifres') p.push(ball(1.05, 0.6, 1.02, 0, 2.42, 0, 'silver', 'deco', [0, 0, 0], 'metal'), ...[-1, 1].map((s) => cone(0.24, 0.6, s * 0.6, 2.72, 0, 'cream', 'deco', [0, 0, -s * 30])));
  else if (hat === 'pano') p.push(ball(1.03, 0.6, 1.0, 0, 2.38, -0.02, hc, 'deco'), box(0.16, 0.5, 0.12, 0.5, 2.1, -0.3, hc, 'deco'));
  else if (hat === 'farao') p.push(box(1.2, 0.9, 0.5, 0, 2.12, -0.24, 'gold', 'deco'), ball(1.02, 0.5, 0.96, 0, 2.42, 0, 'blue', 'deco'));
  else if (hat === 'antena') p.push(ball(0.96, 0.4, 0.9, 0, 2.42, 0, hc, 'deco'), cyl(0.08, 0.4, 0, 2.8, 0, 'gray', 'deco'), ball(0.2, 0.2, 0.2, 0, 3.02, 0, 'red', 'light', [0, 0, 0], 'glow'));
  else if (hat === 'fone') p.push(ring(1.1, 0.14, 0, 2.2, 0, hc, 'deco', [90, 0, 0]), ...[-1, 1].map((s) => ball(0.24, 0.4, 0.4, s * 0.52, 2.1, 0, hc, 'deco')));
  if (o.cape) p.push(joint(box(0.9, 1.3, 0.1, 0, 1.1, -0.36, (S(o, 'capeCol') as Slot) || 'c', 'deco', [12, 0, 0]), 'hinge', 'x', 1.4, 10, [0, 1.7, -0.28]));
  if (o.beard) p.push(ball(0.7, 0.7, 0.4, 0, 1.72, 0.34, (S(o, 'beardCol', 'white') as ColorName) || 'white', 'deco'));
  if (o.mask) p.push(box(0.8, 0.26, 0.12, 0, 2.12, 0.38, (S(o, 'mask') as Slot) || 'black', 'deco'));
  if (o.avental) p.push(box(0.6, 0.9, 0.08, 0, 1.05, 0.28, 'white', 'deco'));
  if (o.cruz) p.push(box(0.36, 0.12, 0.08, 0, 1.3, 0.27, 'red', 'deco'), box(0.12, 0.36, 0.08, 0, 1.3, 0.27, 'red', 'deco'));
  if (o.asas) p.push(wing(1, 0.2, 1.5, -0.3, 1.2, 1.0, (S(o, 'asas') as Slot) || 'white', 2, 25), wing(-1, -0.2, 1.5, -0.3, 1.2, 1.0, (S(o, 'asas') as Slot) || 'white', 2, 25));
  // ferramenta na mão direita (desenho curto; posição já no lugar da mão)
  const tool = S(o, 'tool');
  if (tool) for (const q of desenha(tool)) (q.tag = 'deco'), p.push(q);
  return p;
};

/** lançador de segurar: cano para +z. o: len, bore, barrels, mag, tank, scope, stock, drum, bell, grip */
const arma: Builder = (o) => {
  const N = (k: string, d: number) => (typeof o[k] === 'number' ? (o[k] as number) : d);
  const L = N('len', 1.8),
    B = N('bore', 0.36),
    nb = N('barrels', 1),
    H = 0.5;
  const y = 1.0;
  const p: GPart[] = [];
  p.push(box(0.42 + (nb > 1 ? 0.2 : 0), H, L * 0.5, 0, y, 0, 'a'));
  if (nb >= 5) {
    for (let i = 0; i < 5; i++) p.push(joint(cyl(B * 0.55, L * 0.7, Math.cos((i * 6.283) / 5) * B * 0.6, y + 0.05 + Math.sin((i * 6.283) / 5) * B * 0.6, L * 0.58, 'gray', 'prop', [90, 0, 0], 'metal'), 'spin', 'z', 1.5));
    for (const q of p.slice(1)) q.joint!.pivot = [0, y + 0.05, L * 0.58];
    p.push(cyl(B * 2.1, 0.16, 0, y + 0.05, L * 0.8, 'c', 'deco', [90, 0, 0]));
  } else for (let i = 0; i < nb; i++) p.push(cyl(B, L * 0.6, nb > 1 ? (i - (nb - 1) / 2) * B * 1.1 : 0, y + 0.06, L * 0.5, 'gray', 'prop', [90, 0, 0], 'metal'), cyl(B * 1.3, 0.16, nb > 1 ? (i - (nb - 1) / 2) * B * 1.1 : 0, y + 0.06, L * 0.8, 'c', 'deco', [90, 0, 0]));
  if (o.bell) p.push(cone(B * 3, 0.6, 0, y + 0.06, L * 0.86, 'c', 'deco', [-90, 0, 0]));
  p.push(box(0.26, 0.62, 0.3, 0, y - 0.5, -L * 0.14, 'b', 'deco', [15, 0, 0]));
  p.push(ring(0.4, 0.1, 0, y - 0.38, L * 0.06, 'gray', 'deco', [0, 0, 90]));
  if (o.stock) p.push(wedge(0.28, 0.5, L * 0.42, 0, y - 0.12, -L * 0.44, 'b', 'deco', [0, 180, 0]));
  if (o.mag) p.push(box(0.22, 0.7, 0.3, 0, y - 0.55, L * 0.2, 'c', 'deco', [-12, 0, 0]));
  if (o.drum) p.push(cyl(0.7, 0.34, 0, y - 0.45, L * 0.2, 'c', 'deco', [0, 0, 90]));
  if (o.tank) p.push(ball(0.75, 0.75, 0.75, 0, y + 0.55, -L * 0.06, (S(o, 'tank', 'sky') as ColorName) || 'sky', 'light', [0, 0, 0], 'glass'), cyl(0.3, 0.2, 0, y + 0.24, -L * 0.06, 'c', 'deco'));
  if (o.scope) p.push(cyl(0.22, 0.8, 0, y + 0.44, 0, 'black', 'deco', [90, 0, 0]), ball(0.24, 0.24, 0.1, 0, y + 0.44, 0.4, 'sky', 'light', [0, 0, 0], 'glass'));
  if (o.grip) p.push(cyl(0.2, 0.5, 0, y - 0.35, L * 0.36, 'b', 'deco'));
  if (o.neon) p.push(...[0.1, 0.3, 0.5].map((z) => ring(B * 1.6, 0.12, 0, y + 0.06, L * z + 0.2, 'c', 'light', [90, 0, 0], 'glow')));
  if (o.coils) p.push(ball(B * 1.7, B * 1.7, B * 1.7, 0, y + 0.06, L * 0.86, 'c', 'light', [0, 0, 0], 'glow'));
  return p;
};

export const BUILDERS2: Record<string, Builder> = { pecas, gente, arma };

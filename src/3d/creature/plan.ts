/* ============================================================
 *  BICHOS POR MOLDE — um corpo de pele contínua feito a partir de números (BodyPlan).
 *  Dez moldes: quadrúpede, bípede, ave, peixe, inseto/caranguejo, serpente, lesma, gota, fantasma,
 *  planta. O mesmo molde dá vaca, porco, ovelha, urso, coelho…: muda medida, orelha, chifre, rabo,
 *  pelagem e pintura. Uma malha só por espécie, com no máximo uma parte móvel por vértice:
 *    aPivot = (junta, parte) · aWgt = quanto o vértice segue a parte (a dobra sai macia)
 *  Partes: 0 corpo · 1 cabeça · 2..5 pernas · 6 rabo · 7/8 asas · 9 orelha · 10 pescoço.
 * ============================================================ */
import * as THREE from 'three';
import type { BodyPlan } from '../../games/floresta/world/content/mobs/types';
import { Sculpt, type V3 } from './sculpt';
import type { SkinKind } from './skin';

export type { BodyPlan };
const BONES = ['corpo', 'head', 'legFL', 'legFR', 'legBL', 'legBR', 'tail', 'wingL', 'wingR', 'ear', 'neck'] as const;
type Bone = (typeof BONES)[number];
const INK = '#1d1420';
const _c = new THREE.Color();
const mixc = (a: string, b: string, t: number): string => '#' + _c.set(a).lerp(new THREE.Color(b), t).getHexString();
const shade = (h: string, k: number): string => (k >= 0 ? mixc(h, '#ffffff', k) : mixc(h, '#000000', -k));
const add3 = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const TAU = Math.PI * 2;
const wob = (x: number, y: number, z: number): number => Math.sin(x + Math.sin(z * 1.3) * 1.3) * Math.sin(y * 1.1 + Math.sin(x * 0.7) * 1.7) * Math.sin(z * 0.9 + 1.1);

/* ---- peças duras lisas ---- */
/** tubo por pontos com raio e cor em cada um (perna fina, rabo, galhada, antena) */
export function tubeGeo(p: V3[], r: number[], seg: number, cols: string[]): THREE.BufferGeometry {
  const c = new THREE.CatmullRomCurve3(p.map((q) => new THREE.Vector3(...q)));
  const n = Math.max(2, (p.length - 1) * (seg > 5 ? 3 : 2));
  const fr = c.computeFrenetFrames(n);
  const P: number[] = [];
  const C: number[] = [];
  const I: number[] = [];
  const v = new THREE.Vector3();
  const at = (a: number[], t: number) => { const f = t * (a.length - 1); const i = Math.min(a.length - 2, Math.floor(f)); return a.length < 2 ? a[0] : a[i] + (a[i + 1] - a[i]) * (f - i); };
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    c.getPoint(t, v);
    const R = at(r, t);
    const k = Math.min(cols.length - 1, Math.floor(t * cols.length));
    _c.set(cols[k]);
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * TAU;
      P.push(v.x + (fr.normals[i].x * Math.cos(a) + fr.binormals[i].x * Math.sin(a)) * R, v.y + (fr.normals[i].y * Math.cos(a) + fr.binormals[i].y * Math.sin(a)) * R, v.z + (fr.normals[i].z * Math.cos(a) + fr.binormals[i].z * Math.sin(a)) * R);
      C.push(_c.r, _c.g, _c.b);
      if (i < n) { const q = (j + 1) % seg; I.push(i * seg + j, i * seg + q, (i + 1) * seg + j, i * seg + q, (i + 1) * seg + q, (i + 1) * seg + j); }
    }
  }
  // ponta
  c.getPoint(1, v);
  const m = P.length / 3;
  P.push(v.x + fr.tangents[n].x * at(r, 1) * 0.7, v.y + fr.tangents[n].y * at(r, 1) * 0.7, v.z + fr.tangents[n].z * at(r, 1) * 0.7);
  C.push(_c.r, _c.g, _c.b);
  for (let j = 0; j < seg; j++) I.push(n * seg + j, n * seg + ((j + 1) % seg), m);
  return geo(P, C, I);
}
function geo(P: number[], C: number[], I: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}
interface Blade {
  a: V3;
  /** para onde cresce e para que lado é larga */
  d: V3;
  u: V3;
  L: number;
  W: number;
  prof: (t: number) => number;
  /** curva para a frente da lâmina, concavidade e varredura para o lado (frações de L e W) */
  bend?: number;
  cup?: number;
  sweep?: number;
  th?: number;
  nt?: number;
  nw?: number;
  col: (t: number, s: number, back: boolean) => string;
}
const nrm = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** lâmina com frente e costas: orelha, pena, nadadeira, folha, asa */
export function bladeGeo(o: Blade): THREE.BufferGeometry {
  const d = nrm(o.d);
  const u = nrm(add3(o.u, d, -(o.u[0] * d[0] + o.u[1] * d[1] + o.u[2] * d[2])));
  const n = cross(d, u);
  const nt = o.nt ?? 6;
  const nw = o.nw ?? 4;
  const th = o.th ?? o.W * 0.04;
  const P: number[] = [];
  const C: number[] = [];
  const I: number[] = [];
  for (const back of [false, true]) {
    const b0 = P.length / 3;
    for (let i = 0; i <= nt; i++)
      for (let j = 0; j <= nw; j++) {
        const t = i / nt;
        const s = (j / nw) * 2 - 1;
        const w = o.W * o.prof(t);
        const e = th * (back ? -1 : 1) * (1 - s * s * 0.9) * (1 - t * 0.7);
        const h = (o.bend ?? 0) * t * t * o.L + (o.cup ?? 0) * w * s * s + e;
        const q = add3(add3(add3(o.a, d, o.L * t), u, s * w + (o.sweep ?? 0) * t * t * o.L), n, h);
        P.push(...q);
        _c.set(o.col(t, s, back));
        C.push(_c.r, _c.g, _c.b);
        if (i < nt && j < nw) {
          const a = b0 + i * (nw + 1) + j;
          const r = a + nw + 1;
          if (back) I.push(a, a + 1, r, a + 1, r + 1, r);
          else I.push(a, r, a + 1, a + 1, r, r + 1);
        }
      }
  }
  return geo(P, C, I);
}
const leaf = (t: number): number => Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)) ** 0.75 * 0.98 + 0.02;

/** pelagem a partir do plano (quem quiser outra põe `coat`) */
export function coatOf(p: BodyPlan): SkinKind {
  const c = p.coat;
  if (c) return c === 'liso' ? 'wet' : c === 'casca' ? 'shell' : 'fur';
  if (p.form === 'fish' || p.form === 'blob' || p.form === 'ghost' || p.form === 'worm' || p.form === 'serpent' || p.form === 'plant') return 'wet';
  return p.form === 'bug' ? 'shell' : 'fur';
}

export interface Molded {
  s: Sculpt;
  cell: number;
  /** junta do pescoço (w = 1 se tem) */
  neck: [number, number, number, number];
  headY: number;
  headZ: number;
}
/** esculpe o plano. tri = triângulos desejados; os detalhes finos viram peças lisas quando a malha não os alcança */
export function moldSculpt(p: BodyPlan, tri: number, monster = false): Molded {
  const s = new Sculpt();
  const [L, H, W] = p.body;
  const form = p.form;
  const legs = p.legs ?? { n: 0 as const, len: 0, w: 0 };
  const leg = legs.n ? legs.len : 0;
  const floaty = form === 'ghost' || form === 'fish' || (form === 'bird' && !legs.n) || (form === 'bug' && !legs.n);
  const by = p.bodyY ?? (floaty ? H * 0.6 : (form === 'bug' ? leg * 0.6 : leg) + H * 0.42);
  const h = p.head;
  const hr = h?.r ?? 0;
  const area = 2.2 * (L * H + H * W + L * W) + 9 * hr * hr + (p.neck ? 9 * p.neck.w * p.neck.len : 0) + legs.n * legs.w * leg * 3.2 + (p.tail ? p.tail.len * W * 0.4 : 0);
  const cell = Math.sqrt((3.4 * area) / tri);
  const lo = tri < 1500;
  const seg = lo ? 5 : 8;
  const furry = coatOf(p) === 'fur' ? 0.55 : 0;
  const wool = p.coat === 'la' ? 1 : 0;
  const pc = p.patCol ?? shade(p.col, -0.35);
  const belly = p.belly ?? mixc(p.col, '#ffffff', 0.22);
  const K = (r: number) => Math.max(r, cell * 1.1);
  s.def = { fur: furry, rough: form === 'fish' ? 0.35 : form === 'bug' ? 0.4 : 0.8 };

  /* ossos: a ordem é a das partes */
  let neckB: V3 = [0, by + H * 0.2, L * 0.36];
  let headP: V3 = [0, by + H * 0.25, L * 0.4];
  let hc: V3 = [0, by + H * 0.35, L * 0.5];
  if (p.neck) {
    const t = p.neck.tilt ?? 0.35;
    const top: V3 = [0, neckB[1] + Math.cos(t) * p.neck.len, neckB[2] + Math.sin(t) * p.neck.len];
    headP = top;
    hc = [0, top[1] + hr * 0.3, top[2] + hr * 0.5];
  } else if (form === 'quad') {
    hc = [0, by + H * 0.35, L * 0.5];
  } else if (form === 'fish' || form === 'worm' || form === 'serpent' || form === 'blob' || form === 'ghost' || form === 'plant') {
    hc = [0, form === 'worm' || form === 'serpent' ? Math.max(hr, by) : form === 'plant' ? H * 0.85 : by + H * 0.1, form === 'fish' ? L * 0.35 : form === 'plant' ? 0 : form === 'blob' || form === 'ghost' ? L * 0.15 : L * 0.55];
    headP = form === 'blob' || form === 'ghost' ? [0, by, 0] : [0, hc[1] - hr * 0.5, hc[2] - hr * 0.5];
  } else {
    const up = form === 'bug' ? 0.1 : 0.45;
    hc = [0, by + H * up + (form === 'biped' ? hr * 0.35 : 0), L * (form === 'biped' ? 0.12 : 0.42)];
    headP = [0, by + H * 0.25, L * (form === 'biped' ? 0.05 : 0.3)];
  }
  if (!p.neck) neckB = headP;
  const hipY = Math.min(by, leg + H * 0.1);
  const lx = form === 'biped' || form === 'bird' ? W * 0.22 : W * 0.3;
  const lz = legs.n === 4 ? L * 0.28 : 0;
  const armX = p.arms ? W * 0.44 : lx;
  const armY = by + H * 0.3;
  const tailB: V3 = [0, by + (form === 'fish' ? 0 : H * 0.12), -L * (form === 'fish' ? 0.36 : 0.42)];
  const wx = W * 0.36;
  const wy = by + H * (form === 'fish' ? -0.05 : 0.22);
  const J: Record<Bone, V3> = {
    corpo: [0, 0, 0], head: headP, neck: neckB, ear: headP, tail: tailB,
    legFL: [lx, hipY, lz], legFR: [-lx, hipY, lz],
    legBL: p.arms || p.claws ? [armX, armY, p.claws ? L * 0.3 : 0] : [lx, hipY, -lz], legBR: p.arms || p.claws ? [-armX, armY, p.claws ? L * 0.3 : 0] : [-lx, hipY, -lz],
    wingL: [wx, wy, L * 0.05], wingR: [-wx, wy, L * 0.05],
  };
  for (const b of BONES) s.bone(b, b === 'corpo' ? null : 'corpo', ...J[b]);
  const both = (f: (q: 1 | -1, S: 'L' | 'R') => void) => s.both(f);

  /** membro: pele quando a grade alcança, senão tubo liso */
  const limb = (bone: Bone, pts: V3[], r: number[], col: string, o: { fur?: number; end?: string } = {}) => {
    if (Math.min(...r) > cell * 0.85) for (let i = 0; i < pts.length - 1; i++) s.cap(bone, pts[i], pts[i + 1], r[i], r[i + 1], { col: i === pts.length - 2 && o.end ? o.end : col, k: Math.max(r[i] * 0.55, cell * 0.8), flow: [0, -1, -0.1], fur: o.fur });
    else s.hard(bone, tubeGeo(pts, r, seg, pts.slice(1).map((_, i, a) => (i === a.length - 1 && o.end ? o.end : col))), '#ffffff', { rough: 0.7 });
  };

  /* ---------------- corpo ---------------- */
  const B = p.col;
  if (form === 'quad') {
    const k = K(H * 0.22);
    s.ell('corpo', [0, by + H * 0.02, L * 0.2], [W * 0.45, H * 0.49, L * 0.3], { col: B, k });
    s.ell('corpo', [0, by - H * 0.03, 0], [W * 0.44, H * 0.44, L * 0.36], { col: B, k });
    s.ell('corpo', [0, by + H * 0.02, -L * 0.22], [W * 0.44, H * 0.47, L * 0.28], { col: B, k });
    if (wool) for (let i = 0; i < 46; i++) {
      // velo em gomos
      const y = 1 - ((i + 0.5) / 46) * 1.75;
      const a = i * 2.39996;
      const q = Math.sqrt(1 - Math.min(1, y * y));
      const g = Math.min(W, H) * 0.15;
      s.ell('corpo', [Math.cos(a) * q * W * 0.46, by + y * H * 0.46, Math.sin(a) * q * L * 0.47], [g, g, g], { col: B, k: g * 0.35, fur: 0.7 });
    }
    if (p.udder) {
      s.ell('corpo', [0, by - H * 0.42, -L * 0.2], [W * 0.2, H * 0.17, L * 0.12], { col: p.udder, k: K(H * 0.08), fur: 0 });
      if (!lo) both((q) => { for (const z of [-0.25, -0.15]) s.cap('corpo', [q * W * 0.09, by - H * 0.54, L * z], [q * W * 0.1, by - H * 0.64, L * z], Math.max(cell * 0.7, W * 0.03), Math.max(cell * 0.6, W * 0.022), { col: p.udder!, k: K(H * 0.02), fur: 0 }); });
    }
    if (p.humps) for (let i = 0; i < p.humps; i++) s.ell('corpo', [0, by + H * 0.44, (p.humps > 1 ? (i ? -0.19 : 0.17) : 0) * L], [W * 0.24, H * 0.36, L * 0.13], { col: B, k: K(H * 0.16), fur: furry * 1.3 });
  } else if (form === 'biped') {
    s.ell('corpo', [0, by - H * 0.1, 0], [W * 0.47, H * 0.42, L * 0.48], { col: B, k: K(H * 0.2) });
    s.ell('corpo', [0, by + H * 0.22, -L * 0.02], [W * 0.38, H * 0.3, L * 0.38], { col: B, k: K(H * 0.2) });
  } else if (form === 'bird') {
    // peito cheio, corpo afinando para o rabo
    s.ell('corpo', [0, by, L * 0.1], [W * 0.46, H * 0.47, L * 0.34], { col: B, k: K(H * 0.2) });
    s.cap('corpo', [0, by, L * 0.05], [0, by + H * 0.12, -L * 0.42], H * 0.4, H * 0.14, { col: B, k: K(H * 0.2), flat: [[1, 0, 0], W / H] });
  } else if (form === 'fish') {
    const f = W / H;
    if (f > 2.5) {
      // raia: disco de asas
      s.ell('corpo', [0, by, 0], [W * 0.16, H * 0.5, L * 0.44], { col: B, k: K(H * 0.6) });
      s.ell('corpo', [0, by, L * 0.02], [W * 0.5, H * 0.2, L * 0.3], { col: B, k: K(H * 0.6) });
      s.ell('corpo', [0, by, L * 0.14], [W * 0.3, H * 0.26, L * 0.26], { col: B, k: K(H * 0.6) });
    } else {
      s.ell('corpo', [0, by, L * 0.12], [W * 0.5, H * 0.5, L * 0.38], { col: B, k: K(H * 0.15) });
      s.cap('corpo', [0, by, L * 0.02], [0, by + H * 0.03, -L * 0.4], H * 0.42, H * 0.09, { col: B, k: K(H * 0.15), flat: [[1, 0, 0], Math.min(1, f)] });
      if (L > 1) s.ell('head', [0, by - H * 0.06, L * 0.4], [W * 0.24, H * 0.2, L * 0.14], { col: B, k: K(H * 0.25) });
    }
  } else if (form === 'worm' || form === 'serpent') {
    const n = form === 'serpent' ? 12 : 8;
    const c = (f: number): V3 => {
      const r = (1 - f * 0.62) * W * 0.5;
      return [0, Math.max(r * 0.95, by * (1 - f * 1.2)), L * 0.5 - f * L];
    };
    for (let i = 0; i < n; i++) {
      const a = i / n;
      const b = (i + 1) / n;
      const pat = p.pattern === 'band' && i % 2;
      s.cap(i > n * 0.6 ? 'tail' : 'corpo', c(a), c(b), (1 - a * 0.62) * W * 0.5 * (pat ? 1.03 : 1), (1 - b * 0.62) * W * 0.5, { col: pat ? pc : B, k: K(W * 0.05), flat: [[0, 1, 0], Math.min(1, H / W)] });
    }
  } else if (form === 'blob') {
    s.ell('corpo', [0, by, 0], [W * 0.5, H * 0.5, L * 0.5], { col: B, k: K(H * 0.2) });
    s.ell('corpo', [0, Math.max(H * 0.16, by - H * 0.3), 0], [W * 0.53, H * 0.2, L * 0.53], { col: B, k: K(H * 0.2) });
  } else if (form === 'ghost') {
    s.ell('corpo', [0, by + H * 0.15, 0], [W * 0.46, H * 0.42, L * 0.46], { col: B, k: K(H * 0.2) });
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU;
      s.cap('tail', [Math.sin(a) * W * 0.26, by, Math.cos(a) * L * 0.26], [Math.sin(a) * W * 0.36, by - H * (0.42 + 0.09 * (i % 2)), Math.cos(a) * L * 0.36], W * 0.2, W * 0.05, { col: shade(B, -0.08), k: K(W * 0.07) });
    }
    both((q, S) => s.cap(`wing${S}`, [q * W * 0.36, by + H * 0.06, L * 0.08], [q * W * 0.6, by - H * 0.05, L * 0.26], W * 0.11, W * 0.06, { col: B, k: K(W * 0.1) }));
  } else if (form === 'plant') {
    s.ell('corpo', [0, H * 0.12, 0], [W * 0.42, H * 0.14, L * 0.42], { col: shade(B, -0.3), k: K(W * 0.12) });
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.3; s.cap('corpo', [Math.sin(a) * W * 0.2, H * 0.1, Math.cos(a) * L * 0.2], [Math.sin(a) * W * 0.6, W * 0.05, Math.cos(a) * L * 0.6], W * 0.12, W * 0.04, { col: shade(B, -0.38), k: K(W * 0.06) }); }
    limb('corpo', [[0, H * 0.18, 0], [W * 0.1, H * 0.42, W * 0.05], [0, H * 0.78, 0]], [W * 0.15, W * 0.11, W * 0.09], B);
    both((q, S) => s.hard(`wing${S}`, bladeGeo({ a: [q * W * 0.06, H * 0.46, 0], d: [q, 0.55, 0.15], u: [0, 0.1, 1], L: W * 0.85, W: W * 0.24, prof: leaf, bend: q * -0.4, cup: q * 0.25, nt: lo ? 4 : 8, nw: 4, col: (t, e) => (Math.abs(e) < 0.12 ? shade(B, 0.45) : shade(B, 0.12 - 0.2 * t)) }), '#ffffff', { rough: 0.5 }));
  } else {
    // inseto: abdome, tórax
    s.ell('corpo', [0, by, -L * 0.08], [W * 0.48, H * 0.48, L * 0.42], { col: B, k: K(H * 0.12) });
    s.ell('corpo', [0, by, L * 0.24], [W * 0.36, H * 0.4, L * 0.2], { col: shade(B, -0.08), k: K(H * 0.08) });
  }
  /* carapaça */
  if (p.shell) {
    const q = form === 'bug' ? 0.5 : 0.56;
    s.ell('corpo', [0, by + H * 0.05, -L * 0.03], [W * q * 1.02, H * 0.56, L * 0.54], { col: p.shell, k: K(H * 0.03), rough: 0.35, fur: 0 });
    s.ell('corpo', [0, by - H * 0.06, -L * 0.03], [W * q * 1.12, H * 0.1, L * 0.585], { col: shade(p.shell, -0.22), k: K(H * 0.05), rough: 0.4, fur: 0 });
  }
  /* crina e juba */
  if (p.mane && !p.neck && !wool) for (let i = 0; i < 9; i++) {
    const a = -2.0 + (i / 8) * 4.0;
    s.ell('neck', [Math.sin(a) * W * 0.34, by + H * 0.16 + Math.cos(a) * H * 0.34, L * 0.32], [W * 0.17, H * 0.19, L * 0.13], { col: p.mane, k: K(W * 0.05), fur: 1, flow: [Math.sin(a) * 0.4, -0.6, -0.8] });
  }

  /* ---------------- pescoço ---------------- */
  if (p.neck) {
    const n = p.neck;
    const r0 = Math.min(H * 0.34, Math.max(n.w * 1.9, H * 0.2));
    const r1 = Math.max(n.w * 0.95, hr * 0.45);
    if (n.w * 0.9 < cell) limb('neck', [add3(neckB, [0, -H * 0.1, -L * 0.04]), lerp3(neckB, headP, 0.4), lerp3(neckB, headP, 0.8), add3(headP, [0, hr * 0.1, hr * 0.2])], [r0 * 0.8, n.w * 1.15, n.w * 0.9, n.w * 0.85], B);
    else {
      const m = lerp3(neckB, headP, 0.55);
      s.cap('neck', add3(neckB, [0, -H * 0.08, -L * 0.05]), m, r0, (r0 * 0.4 + r1 * 0.6), { col: B, k: K(H * 0.12), flow: [0, -1, -0.3] });
      s.cap('neck', m, add3(headP, [0, hr * 0.12, hr * 0.15]), r0 * 0.4 + r1 * 0.6, r1, { col: B, k: K(r1 * 0.5), flow: [0, -1, -0.3] });
    }
    if (p.mane) {
      const m = lo ? 5 : 10;
      for (let i = 0; i < m; i++) {
        const f = i / (m - 1);
        const q = add3(lerp3(neckB, headP, f * 1.05), [0, r1 * 0.75, -r1 * (1.0 - 0.3 * f)]);
        s.hard('neck', bladeGeo({ a: add3(q, [0, -r1 * 0.35, r1 * 0.2]), d: [i % 2 ? 0.25 : -0.25, 0.8, -0.75], u: [0, 0.3, 1], L: r1 * 1.15 + hr * 0.2, W: r1 * 0.55, prof: (t) => 1 - t * t * 0.8, bend: i % 2 ? 0.2 : -0.2, nt: 3, nw: 2, col: (t) => shade(p.mane!, 0.12 * t) }), '#ffffff', { rough: 0.8 });
      }
    }
  }

  /* ---------------- cabeça ---------------- */
  if (h) {
    const face = form === 'fish' || form === 'blob' || form === 'ghost';
    const col = h.col ?? B;
    const kh = K(hr * 0.28);
    const [, hy, hz] = hc;
    const flow: V3 = [0, 0.1, -1];
    const E: V3 = [0, 0, 0];
    const sn = h.snout ?? 0;
    const top = hy + hr * 0.85;
    if (!face) {
      const long = sn > 0.95;
      s.ell('head', [0, hy + hr * 0.06, hz - hr * 0.08], [hr * (long ? 0.72 : 0.9), hr * (long ? 0.74 : 0.86), hr * (long ? 0.86 : 0.92)], { col, k: kh, flow, fur: furry * 0.6 });
      if (sn && form !== 'worm') {
        const sc = h.snoutCol ?? shade(col, 0.18);
        const tip: V3 = [0, hy - hr * (0.3 + sn * 0.08), hz + hr * (0.62 + sn * 0.42)];
        const rt = hr * (long ? 0.36 : 0.32);
        s.cap('head', [0, hy - hr * 0.16, hz + hr * 0.3], tip, hr * (long ? 0.56 : 0.5), rt, { col: long ? mixc(col, sc, 0.35) : sc, k: K(hr * 0.22), flow, fur: furry * 0.35 });
        s.ell('head', add3(tip, [0, -rt * 0.15, rt * 0.12]), [rt * 1.02, rt * 0.86, rt * 0.86], { col: sc, k: K(rt * 0.4), flow, fur: furry * 0.2 });
        // queixo, focinho e narinas
        s.cap('head', [0, hy - hr * 0.42, hz + hr * 0.2], add3(tip, [0, -rt * 0.75, -rt * 0.35]), hr * 0.34, rt * 0.6, { col: sc, k: K(hr * 0.1), flow, fur: furry * 0.2 });
        const pig = h.snoutCol && p.coat === 'porco';
        if (pig) {
          s.hard('head', new THREE.CylinderGeometry(rt * 0.92, rt * 1.05, rt * 0.5, lo ? 9 : 18).rotateX(Math.PI / 2).translate(0, tip[1], tip[2] + rt * 0.85), h.snoutCol!, { rough: 0.45 });
          both((q) => s.hard('head', new THREE.SphereGeometry(rt * 0.2, 7, 5).scale(0.8, 1.25, 0.4).translate(q * rt * 0.34, tip[1], tip[2] + rt * 1.1), shade(h.snoutCol!, -0.55), { rough: 0.6 }));
        } else {
          s.hard('head', new THREE.SphereGeometry(rt * 0.5, lo ? 7 : 12, lo ? 5 : 8).scale(1, 0.72, 0.7).translate(0, tip[1] + rt * 0.42, tip[2] + rt * 0.86), long && legs.len > 0.5 ? shade(sc, -0.6) : INK, { rough: 0.25 });
          if (long && !lo) both((q) => s.hard('head', new THREE.SphereGeometry(rt * 0.2, 7, 5).scale(0.6, 1, 0.5).translate(q * rt * 0.42, tip[1] + rt * 0.15, tip[2] + rt * 0.9), INK, { rough: 0.4 }));
        }
        if (!lo) s.hard('head', tubeGeo([[-rt * 0.8, tip[1] - rt * 0.3, tip[2] - rt * 0.05], [-rt * 0.42, tip[1] - rt * 0.5, tip[2] + rt * 0.72], [0, tip[1] - rt * 0.28, tip[2] + rt * 0.98], [rt * 0.42, tip[1] - rt * 0.5, tip[2] + rt * 0.72], [rt * 0.8, tip[1] - rt * 0.3, tip[2] - rt * 0.05]], [rt * 0.045], 4, [mixc(sc, INK, 0.7)]), '#ffffff', { rough: 0.6 });
      }
      // bochechas
      if (!long && form !== 'bird' && form !== 'bug') both((q) => s.ell('head', [q * hr * 0.46, hy - hr * 0.26, hz + hr * 0.36], [hr * 0.38, hr * 0.34, hr * 0.38], { col: h.blush ? mixc(col, '#ff8aa0', 0.35) : col, k: K(hr * 0.2), flow, fur: furry * 0.6 }));
    }
    /* bico */
    if (h.beak) {
      const q = hr * (hr > 0.17 && form === 'bird' && L < 0.7 ? 1.08 : 0.95);
      const w = hr * 0.36;
      const hook = p.wings && p.wings.span > 2 ? 0.5 : 0.18;
      const a: V3 = [0, hy - hr * 0.08, hz + hr * 0.62];
      s.hard('head', tubeGeo([a, [0, a[1] + w * 0.1, a[2] + q * 0.45], [0, a[1] - w * hook, a[2] + q * 0.85], [0, a[1] - w * (hook * 2.2), a[2] + q * 0.98]], [w * 0.95, w * 0.66, w * 0.3, w * 0.06], lo ? 6 : 12, [h.beak, h.beak, shade(h.beak, -0.18)]), '#ffffff', { rough: 0.3 });
      s.hard('head', tubeGeo([[0, a[1] - w * 0.5, a[2] - w * 0.2], [0, a[1] - w * 0.52, a[2] + q * 0.35], [0, a[1] - w * 0.42, a[2] + q * 0.7]], [w * 0.55, w * 0.38, w * 0.08], lo ? 5 : 9, [shade(h.beak, -0.25)]), '#ffffff', { rough: 0.35 });
    }
    /* olhos: encaixados na órbita, com pálpebra */
    const es = hr * 0.185 * (h.eye ?? 1) * (face ? 1.25 : 1);
    if (form === 'fish') E[0] = W * (W / H > 2.5 ? 0.14 : 0.42);
    else E[0] = face ? hr * 0.55 : hr * (sn > 0.95 ? 0.6 : 0.5);
    E[1] = form === 'fish' ? (W / H > 2.5 ? by + H * 0.5 : by + H * 0.1) : face ? by + H * 0.16 : hy + hr * 0.16;
    if (face && form !== 'fish') {
      const q = 1 - (E[0] / (W * 0.5)) ** 2 - ((E[1] - by - (form === 'ghost' ? H * 0.15 : 0)) / (H * 0.45)) ** 2;
      E[2] = L * 0.5 * Math.sqrt(Math.max(0.1, q)) - es * 0.35;
    } else E[2] = form === 'fish' ? L * 0.3 : hz + hr * (sn > 0.95 ? 0.42 : 0.62) - es * 0.2;
    const dir: V3 = form === 'fish' ? (W / H > 2.5 ? [0.5, 0.85, 0.2] : [0.95, 0.1, 0.3]) : sn > 0.95 ? [0.82, 0.12, 0.55] : [0.42, 0.04, 0.9];
    const bright = monster && p.glow;
    // sapo: olhos no alto da cabeça
    if (form === 'blob' && legs.n) {
      E[0] = W * 0.24;
      E[1] = by + H * 0.42;
      E[2] = L * 0.2;
      dir[1] = 0.35;
    }
    const mask = h.mask;
    const out = cell * (lo ? 0.3 : 0.12);
    if (mask) both((q) => s.ell('head', [q * E[0] * 1.04, E[1] - es * 0.3, E[2] - es * 0.35], [es * 1.75, es * 2.05, es * 1.3], { col: mask, k: K(es * 0.5), rot: [0, 0, q * 0.5], fur: 0.2 }));
    both((q) => {
      const l = Math.hypot(...dir);
      const c: V3 = [q * (E[0] + (dir[0] / l) * out), E[1] + (dir[1] / l) * out, E[2] + (dir[2] / l) * out];
      if (form === 'blob' && legs.n) s.ell('head', [q * E[0], E[1] - es * 0.4, E[2] - es * 0.4], [es * 1.15, es * 1.2, es * 1.15], { col: B, k: K(es * 0.4) });
      const d: V3 = [q * dir[0], dir[1], dir[2]];
      s.eye('head', c, es, d, bright ? p.glow! : form === 'bird' || form === 'fish' ? '#c08a2a' : '#6a3e1c', bright ? 0.8 : form === 'bird' ? 0.95 : 0.92, lo ? 8 : 14, bright ? 0.8 : 0);
      if (!lo && !bright && form !== 'bug' && !face) s.lid('head', c, es * 1.08, mask ? h.mask! : shade(col, -0.14), 0.92, q * -0.1);
    });
    /* orelhas */
    const ec = h.earCol ?? col;
    const inn = mixc(ec, '#ff9aa8', 0.45);
    if (h.ears) both((q) => {
      const cup = (t: number, e: number, back: boolean) => (back !== q > 0 && Math.abs(e) < 0.72 && t > 0.08 && t < 0.86 ? inn : shade(ec, -0.05 - 0.12 * Math.max(0, t - 0.7)));
      const ear = (a: V3, d: V3, u: V3, EL: number, EW: number, prof: (t: number) => number, bend = 0) => s.hard('ear', bladeGeo({ a, d, u, L: EL, W: EW, prof, cup: 0.42, bend, th: EW * 0.13, nt: lo ? 4 : 8, nw: lo ? 2 : 6, col: cup }), '#ffffff', { rough: 0.85 });
      const y = hy + hr * 0.55;
      const u: V3 = [q, 0, 0.35];
      if (h.ears === 'round' || h.ears === 'tiny') { const k = h.ears === 'tiny' ? 0.6 : 1; ear([q * hr * 0.5, y - hr * 0.05, hz - hr * 0.12], [q * 0.65, 0.8, -0.1], [q * 0.8, -0.55, 0.3], hr * 0.62 * k, hr * 0.33 * k, (t) => Math.sqrt(Math.max(0, 1 - (t * 1.5 - 0.5) ** 2)) * 0.98 + 0.03); }
      else if (h.ears === 'long') ear([q * hr * 0.24, y + hr * 0.1, hz - hr * 0.15], [q * 0.2, 1, -0.24], u, hr * 1.75, hr * 0.27, (t) => 0.5 * (1 - t) ** 2 + 1.25 * Math.sqrt(Math.max(0, t * (1 - t))) * 1.6 * (1 - 0.15 * t) + 0.02, -0.06);
      else if (h.ears === 'big') ear([q * hr * 0.48, y - hr * 0.05, hz - hr * 0.15], [q * 0.75, 0.85, -0.12], [q * 0.75, -0.7, 0.35], hr * 1.45, hr * 0.5, (t) => leaf(t) * 1.0);
      else ear([q * hr * 0.45, y - hr * 0.08, hz - hr * 0.1], [q * 0.32, 1, -0.08], u, hr * 0.92, hr * 0.34, (t) => (1 - t) ** 0.72 * (0.82 + 0.5 * Math.min(t, 0.35)) + 0.02);
    });
    /* chifres, galhada, crista, chapéu, antenas */
    const ho = h.hornCol ?? '#e8dcc0';
    const gh = h.horns && (p.glow || monster) ? 0.35 : 0;
    if (h.horns === 'uni') s.spike('head', [0, top - hr * 0.2, hz + hr * 0.35], [0, top + hr * 0.75, hz + hr * 1.05], hr * 0.17, ho, { bend: [0, hr * 0.08, 0], n: 6, seg, glow: gh });
    else if (h.horns) both((q) => {
      const a: V3 = [q * hr * 0.36, top - hr * 0.2, hz - hr * 0.15];
      if (h.horns === 'stub') s.spike('head', a, [q * hr * 0.46, top + hr * 0.3, hz - hr * 0.1], hr * 0.15, ho, { n: 3, seg });
      else if (h.horns === 'spike') s.spike('head', a, [q * hr * 0.85, top + hr * 0.62, hz - hr * 0.45], hr * 0.19, ho, { bend: [q * hr * 0.12, -hr * 0.1, 0], n: 6, seg, glow: gh });
      else if (h.horns === 'curl') {
        const m = lo ? 7 : 12;
        const pts: V3[] = Array.from({ length: m }, (_, i) => { const f = i / (m - 1); const g = 1.5 - f * 5.2; const R = hr * (0.5 - 0.22 * f); return [q * (hr * 0.5 + f * hr * 0.42), hy + hr * 0.3 + Math.sin(g) * R, hz - hr * 0.3 + Math.cos(g) * R * 1.0] as V3; });
        s.hard('head', tubeGeo([a, ...pts], [hr * 0.19, hr * 0.2, hr * 0.18, hr * 0.13, hr * 0.03], seg, pts.map((_, i) => (i % 2 ? shade(ho, -0.16) : ho))), '#ffffff', { rough: 0.6 });
      } else {
        const t1: V3 = [q * hr * 1.05, top + hr * 1.25, hz - hr * 0.45];
        const m: V3 = [q * hr * 0.75, top + hr * 0.45, hz - hr * 0.55];
        const g = p.glow ? 0.5 : 0;
        s.hard('ear', tubeGeo([a, m, t1], [hr * 0.09, hr * 0.075, hr * 0.03], lo ? 4 : 7, [ho, shade(ho, 0.2)]), '#ffffff', { rough: 0.6, glow: g });
        for (const [f, e] of [[0.25, [q * hr * 0.42, top + hr * 0.6, hz + hr * 0.32]], [0.6, [q * hr * 1.35, top + hr * 0.85, hz + hr * 0.05]], [0.82, [q * hr * 0.75, top + hr * 1.3, hz - hr * 0.05]]] as [number, V3][])
          s.hard('ear', tubeGeo([f < 0.5 ? lerp3(a, m, f * 2) : lerp3(m, t1, f * 2 - 1), e], [hr * 0.06, hr * 0.02], lo ? 4 : 6, [ho]), '#ffffff', { rough: 0.6, glow: g });
      }
    });
    if (h.cap) {
      const pts = [[0.02, 1.0], [0.4, 0.95], [0.8, 0.72], [1.1, 0.38], [1.28, 0.05], [1.3, -0.08], [1.18, -0.12], [0.6, 0.02], [0.3, 0.06]].map(([x, y]) => new THREE.Vector2(x * hr, y * hr));
      const g = new THREE.LatheGeometry(pts.reverse(), lo ? 10 : 22).translate(0, hy + hr * 0.55, hz - hr * 0.05);
      const C = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < C.length / 3; i++) { const r = Math.hypot(g.attributes.position.getX(i), g.attributes.position.getZ(i) - hz) / hr; const y = (g.attributes.position.getY(i) - hy) / hr; _c.set(r < 1.2 && y < 0.62 ? '#f4e4cc' : shade(h.cap, 0.06 * y)).toArray(C, i * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(C, 3));
      s.hard('ear', g, '#ffffff', { rough: 0.35 });
      for (let i = 0; i < 9; i++) { const a = i * 2.4; const f = 0.3 + 0.7 * ((i * 0.37) % 1); const x = Math.sin(a) * f * 1.05; const z = Math.cos(a) * f * 1.05; s.hard('ear', new THREE.SphereGeometry(hr * (0.1 + 0.08 * ((i * 0.61) % 1)), 8, 5).scale(1, 0.45, 1).translate(x * hr, hy + hr * (0.58 + 0.97 * Math.sqrt(Math.max(0, 1 - (x * x + z * z) / 1.55))), hz + z * hr), '#fff6e8', { rough: 0.5 }); }
    }
    if (h.crest) for (let i = 0; i < 5; i++) {
      const chick = p.wings?.kind === 'stub' && L < 0.45;
      const f = i / 4;
      if (form === 'plant') { const a = (i / 5) * TAU; s.hard('ear', bladeGeo({ a: [0, hy, hz - hr * 0.2], d: [Math.sin(a), Math.cos(a), -0.1], u: [Math.cos(a), -Math.sin(a), 0], L: hr * 1.7, W: hr * 0.6, prof: leaf, bend: 0.2, nt: 5, nw: 4, col: (t) => shade(h.crest!, 0.2 - 0.3 * t) }), '#ffffff', { rough: 0.5 }); }
      else if (chick) s.hard('ear', new THREE.SphereGeometry(hr * (0.26 - Math.abs(f - 0.4) * 0.14), 8, 6).scale(0.4, 1.15, 0.9).translate(0, top + hr * (0.12 - Math.abs(f - 0.4) * 0.2), hz + hr * (0.42 - f * 0.95)), h.crest, { rough: 0.45 });
      else s.hard('ear', bladeGeo({ a: [0, top - hr * 0.2, hz + hr * (0.25 - f * 0.5)], d: [(i % 2 ? 0.12 : -0.12), 1, -0.35 - f * 1.1], u: [0.2, 0.2, 1], L: hr * (0.95 - 0.1 * i), W: hr * 0.13, prof: leaf, bend: 0.1, nt: 4, nw: 2, col: (t) => shade(h.crest!, 0.25 * t) }), '#ffffff', { rough: 0.7 });
    }
    if (h.antennae) both((q) => {
      const tp: V3 = [q * hr * 0.85, hy + hr * 1.8, hz + hr * 0.7];
      s.hard('ear', tubeGeo([[q * hr * 0.3, hy + hr * 0.6, hz + hr * 0.2], [q * hr * 0.55, hy + hr * 1.4, hz + hr * 0.3], tp], [hr * 0.06, hr * 0.035], 4, [INK]), '#ffffff');
      s.hard('ear', new THREE.SphereGeometry(hr * 0.17, 8, 6).translate(...tp), h.antennae!, { glow: 0.9 });
    });
    if (form === 'bug' && p.claws === undefined && !lo) both((q) => s.spike('head', [q * hr * 0.3, hy - hr * 0.4, hz + hr * 0.6], [q * hr * 0.08, hy - hr * 0.6, hz + hr * 1.25], hr * 0.16, shade(B, -0.45), { bend: [q * hr * 0.22, 0, 0], n: 4, seg: 5 }));
  }

  /* ---------------- pernas ---------------- */
  if (legs.n) {
    const lc = legs.col ?? shade(B, -0.08);
    const r = legs.w * 0.5;
    if (legs.n === 4) {
      const hoof = p.coat === 'porco' || (leg > 0.42 && leg / legs.w > 3.2);
      both((q, S) => {
        const x = q * lx;
        const f = lz;
        const kneeF: V3 = [x, leg * 0.52, f + r * 0.35];
        // ombro e coxa entram no corpo
        if (r * 1.3 > cell * 0.8) {
          s.cap(`legF${S}`, [q * lx * 1.02, hipY + H * 0.14, f], kneeF, Math.max(r * 1.55, H * 0.13), r * 0.92, { col: leg > 0.4 ? mixc(B, lc, 0.3) : B, k: K(r * 0.9), flow: [0, -1, -0.2] });
          s.ell(`legB${S}`, [q * lx * 1.02, hipY + H * 0.1, -f + L * 0.02], [Math.max(r * 1.6, W * 0.17), H * 0.3, Math.max(r * 2, L * 0.14)], { col: B, k: K(r * 1.1), flow: [0, -1, -0.3], w: 0.75 });
        } else s.hard(`legF${S}`, tubeGeo([[q * lx * 0.95, hipY + H * 0.12, f], kneeF], [r * 1.35, r * 0.95], seg, [leg > 0.4 ? mixc(B, lc, 0.3) : B]), '#ffffff', { rough: 0.75 });
        const foot = (b: Bone, z: number) => {
          if (hoof) {
            const g = new THREE.CylinderGeometry(r * 0.86, r * 1.12, r * 1.15, lo ? 6 : 12).translate(x, r * 0.57, z + r * 0.28);
            s.hard(b, g, mixc(lc, '#2a2018', 0.75), { rough: 0.45 });
          } else if (r * 0.62 > cell * 0.8) {
            s.ell(b, [x, r * 0.62, z + r * 0.45], [r * 1.12, r * 0.66, r * 1.45], { col: lc, k: K(r * 0.4), flow: [0, -0.4, 1], fur: furry * 0.5 });
            if (!lo) for (let i = -1; i <= 1; i++) s.hard(b, new THREE.SphereGeometry(r * 0.27, 7, 5).scale(0.8, 0.75, 1.4).translate(x + i * r * 0.62, r * 0.3, z + r * (1.72 - Math.abs(i) * 0.25)), shade(lc, -0.5), { rough: 0.45 });
          } else s.hard(b, new THREE.SphereGeometry(r * 1.2, 8, 5).scale(1, 0.55, 1.5).translate(x, r * 0.5, z + r * 0.5), shade(lc, -0.15), { rough: 0.7 });
        };
        limb(`legF${S}`, [kneeF, [x, leg * 0.26, f], [x, r * 0.8, f]], [r * 0.95, r * 0.72, r * 0.8], lc, { fur: furry * 0.6 });
        const kneeB: V3 = [x, leg * 0.62, -f + r * 1.1];
        const hock: V3 = [x, leg * 0.36, -f - r * (leg > 0.4 ? 1.1 : 0.3)];
        s.cap(`legB${S}`, [x, hipY + H * 0.02, -f + r * 0.3], kneeB, Math.max(cell * 0.9, r * 1.5), Math.max(cell * 0.9, r * 1.05), { col: leg > 0.4 ? mixc(B, lc, 0.3) : B, k: K(r * 0.9), flow: [0, -1, -0.2] });
        limb(`legB${S}`, [kneeB, hock, [x, r * 0.8, -f - r * 0.4]], [r * 1.0, r * 0.74, r * 0.8], lc, { fur: furry * 0.6 });
        foot(`legF${S}`, f);
        foot(`legB${S}`, -f - r * 0.4);
      });
    } else if (legs.n === 2) {
      both((q, S) => {
        const x = q * lx;
        const b: Bone = `legF${S}`;
        const web = form === 'bird' || !!h?.beak;
        if (web) {
          // coxa de pena, canela lisa, três dedos
          s.ell(b, [x, hipY + H * 0.02, 0], [Math.max(r * 1.7, W * 0.13), Math.max(H * 0.2, r * 2), Math.max(r * 2, L * 0.13)], { col: h?.beak && form === 'biped' ? '#ffffff' : B, k: K(H * 0.08) });
          s.hard(b, tubeGeo([[x, hipY, 0], [x, leg * 0.55, -r * 1.2], [x, r * 0.7, 0]], [r * 1.05, r * 0.85, r * 0.8], lo ? 5 : 8, [lc, shade(lc, -0.1)]), '#ffffff', { rough: 0.55 });
          for (let i = -1; i <= 1; i++) s.hard(b, tubeGeo([[x, r * 0.6, 0], [x + i * r * 1.6, r * 0.45, r * 2.1], [x + i * r * 2.5, r * 0.25, r * 3.6]], [r * 0.6, r * 0.45, r * 0.16], lo ? 4 : 6, [lc, lc, shade(lc, -0.45)]), '#ffffff', { rough: 0.55 });
          if (!lo) s.hard(b, tubeGeo([[x, r * 0.6, 0], [x, r * 0.3, -r * 1.9]], [r * 0.5, r * 0.14], 5, [lc]), '#ffffff', { rough: 0.55 });
        } else {
          s.cap(b, [x, hipY + H * 0.05, 0], [x, leg * 0.5, r * 0.5], Math.max(cell, r * 1.6), Math.max(cell * 0.9, r * 1.1), { col: mixc(B, lc, 0.4), k: K(r) });
          limb(b, [[x, leg * 0.5, r * 0.5], [x, r, 0]], [r * 1.1, r * 0.9], lc);
          s.ell(b, [x, Math.max(cell * 0.6, r * 0.7), r * 0.9], [Math.max(cell * 0.8, r * 1.1), Math.max(cell * 0.7, r * 0.75), Math.max(cell, r * 2)], { col: lc, k: K(r * 0.5), fur: furry * 0.4 });
        }
      });
    } else {
      const per = legs.n / 2;
      for (let i = 0; i < per; i++) {
        const z = L * 0.32 - (i / (per - 1)) * L * 0.62;
        both((q) => {
          const part = 2 + ((i + (q > 0 ? 1 : 0)) % 2) + (i % 2 ? 2 : 0);
          const spread = (i - (per - 1) / 2) * -0.35;
          const a: V3 = [q * W * 0.3, by - H * 0.08, z];
          const k: V3 = [q * (W * 0.46 + leg * 0.5), by + leg * 0.45, z + spread * leg];
          const t: V3 = [q * (W * 0.5 + leg * 0.95), by * 0.4, z + spread * leg * 1.6];
          const e: V3 = [q * (W * 0.48 + leg * 1.05), 0, z + spread * leg * 1.8];
          s.hard(p.claws ? (part === 4 || part === 5 ? 'corpo' : (BONES[part] as Bone)) : (BONES[part] as Bone), tubeGeo([a, k, t, e], [r * 1.25, r * 1.1, r * 0.75, r * 0.2], lo ? 4 : 7, [lc, shade(lc, 0.12), shade(lc, -0.25)]), '#ffffff', { rough: 0.35 });
        });
      }
    }
  }
  /* braços e pinças */
  if (p.arms) {
    const a = p.arms;
    const ac = a.col ?? shade(B, -0.08);
    both((q, S) => {
      const b: Bone = `legB${S}`;
      const r = a.w * 0.5;
      const sh: V3 = [q * armX, armY, 0];
      const el: V3 = [q * (W * 0.5 + a.w * 0.6), armY - a.len * 0.5, -L * 0.04];
      const ha: V3 = [q * (W * 0.5 + a.w * 0.5), armY - a.len, L * 0.14];
      s.cap(b, sh, el, Math.max(cell * 0.9, r * 1.35), Math.max(cell * 0.85, r), { col: ac, k: K(r), flow: [0, -1, 0] });
      s.cap(b, el, ha, Math.max(cell * 0.85, r), Math.max(cell * 0.8, r * 0.85), { col: ac, k: K(r * 0.5), flow: [0, -1, 0] });
      s.ell(b, ha, [r * 1.15, r * 1.4, r * 1.15].map((v) => Math.max(v, cell)) as V3, { col: p.belly ?? shade(ac, -0.2), k: K(r * 0.5), fur: 0.1 });
    });
  }
  if (p.claws) both((q, S) => {
    const b: Bone = `legB${S}`;
    const r = W * 0.15;
    const w: V3 = [q * W * 0.62, by, L * 0.42];
    const c: V3 = [q * W * 0.56, by + H * 0.1, L * 0.72];
    s.hard(b, tubeGeo([[q * W * 0.36, by - H * 0.05, L * 0.24], w, c], [r * 0.5, r * 0.55, r * 0.6], lo ? 5 : 8, [shade(p.claws!, -0.1)]), '#ffffff', { rough: 0.35 });
    s.hard(b, new THREE.SphereGeometry(r, lo ? 8 : 14, lo ? 6 : 10).scale(0.8, 1, 1.25).translate(...c), p.claws!, { rough: 0.3 });
    s.spike(b, add3(c, [q * r * 0.35, r * 0.25, r * 0.8]), add3(c, [-q * r * 0.15, r * 0.1, r * 2.7]), r * 0.52, p.claws!, { bend: [q * r * 0.5, 0, 0], n: 5, seg });
    s.spike(b, add3(c, [-q * r * 0.45, -r * 0.1, r * 0.8]), add3(c, [-q * r * 0.35, r * 0.05, r * 2.3]), r * 0.36, shade(p.claws!, -0.18), { bend: [-q * r * 0.3, 0, 0], n: 5, seg });
  });
  if (p.shield) s.hard('corpo', new THREE.SphereGeometry(H * 0.62, lo ? 10 : 22, lo ? 6 : 12, 0, TAU, 0, 0.75).rotateX(Math.PI / 2).translate(-W * 0.12, by + H * 0.04, L * 0.28), p.shield, { rough: 0.3, metal: 0.4 });

  /* ---------------- rabo ---------------- */
  if (p.tail) {
    const t = p.tail;
    const tc = t.col ?? B;
    const [, ty, tz] = tailB;
    if (t.kind === 'thin') {
      const long = by > 0.4 && H < 1.2;
      const end: V3 = long ? [0, ty - t.len * 0.8, tz - t.len * 0.35] : [0, Math.max(0.02, ty - t.len * 0.3), tz - t.len];
      const mid: V3 = long ? [0, ty - t.len * 0.1, tz - t.len * 0.3] : [0, ty - t.len * 0.05, tz - t.len * 0.5];
      const r = Math.max(W * 0.07, 0.008) * (form === 'fish' ? 0.4 : !long && furry === 0 ? 1.8 : 1);
      s.hard('tail', tubeGeo([add3(tailB, [0, 0, L * 0.08]), mid, end], [r * 1.6, r, r * 0.45], seg, [B, mixc(B, tc, 0.5), tc]), '#ffffff', { rough: 0.75 });
      if (long) for (let i = 0; i < 3; i++) s.hard('tail', bladeGeo({ a: add3(end, [0, t.len * 0.12, 0]), d: [(i - 1) * 0.25, -1, -0.15], u: [Math.cos(i), 0, Math.sin(i)], L: t.len * 0.42, W: r * 1.9, prof: leaf, nt: 4, nw: 2, col: (q) => shade(tc, 0.1 * q) }), '#ffffff', { rough: 0.85 });
    } else if (t.kind === 'fluffy') {
      const a: V3 = tailB;
      const up = form === 'quad' && L < 0.45;
      const m: V3 = [0, ty + t.len * (up ? 0.55 : -0.05), tz - t.len * 0.45];
      const e: V3 = [0, ty + t.len * (up ? 1.0 : 0.12), tz - t.len * (up ? 0.4 : 1.0)];
      const r = t.len * 0.2;
      s.cap('tail', a, m, r * 0.55, r, { col: B, k: K(r * 0.5), fur: 1, flow: [0, 0, -1] });
      s.cap('tail', m, lerp3(m, e, 0.65), r, r * 0.85, { col: mixc(B, tc, 0.55), k: K(r * 0.5), fur: 1, flow: [0, 0.2, -1] });
      s.cap('tail', lerp3(m, e, 0.65), e, r * 0.85, r * 0.2, { col: tc, k: K(r * 0.4), fur: 1, flow: [0, 0.2, -1] });
    } else if (t.kind === 'puff') s.ell('tail', [0, ty + H * 0.04, tz - t.len * 0.32], [t.len * 0.42, t.len * 0.42, t.len * 0.42], { col: tc, k: K(t.len * 0.12), fur: 1 });
    else if (t.kind === 'fin' || t.kind === 'flat') {
      const flat = t.kind === 'flat' || L > 1.2;
      for (const q of [1, -1]) s.hard('tail', bladeGeo({ a: [0, by + H * 0.03, tz + L * 0.02], d: flat ? [q * 0.85, 0.1, -1] : [0, q * 0.8, -1], u: flat ? [1, 0, 0] : [0, 1, 0], L: t.len * 1.15, W: t.len * 0.34, prof: (f) => 0.28 + 0.9 * Math.sin(Math.PI * Math.min(1, f * 0.85 + 0.08)), sweep: q * 0.1, nt: lo ? 4 : 8, nw: lo ? 3 : 6, th: t.len * 0.035, col: (f, e) => shade(tc, (Math.sin(e * 16) > 0.5 ? -0.12 : 0) - 0.15 * f) }), '#ffffff', { rough: 0.35 });
    } else if (t.kind === 'fan') for (let i = 0; i < (lo ? 3 : 5); i++) {
      const n = lo ? 1 : 2;
      const a = ((i - n) / n) * 0.42;
      s.hard('tail', bladeGeo({ a: [0, ty, tz + L * 0.08], d: [Math.sin(a), 0.3, -Math.cos(a)], u: [1, 0, 0], L: t.len * 1.5 + L * 0.1, W: t.len * 0.24, prof: (f) => 0.45 + 0.65 * Math.sin(Math.min(1, f * 1.02) * Math.PI * 0.86), bend: 0.12, nt: lo ? 3 : 6, nw: 2, th: 0.006 * L, col: (f, e) => (Math.abs(e) < 0.1 ? shade(tc, -0.25) : f > 0.8 ? shade(tc, -0.3) : tc) }), '#ffffff', { rough: 0.75 });
    }
    else {
      // cauda de escorpião em gomos
      let a: V3 = tailB;
      for (let i = 0; i < 6; i++) {
        const g = 0.15 + i * 0.46;
        const b = add3(a, [0, Math.sin(g) * t.len * 0.22, -Math.cos(g) * t.len * 0.22]);
        if (i < 5) s.hard('tail', new THREE.SphereGeometry(Math.max(W * 0.17, t.len * 0.12) * (1 - i * 0.07), lo ? 7 : 12, lo ? 5 : 8).scale(1, 0.9, 1.25).rotateX(g).translate(...lerp3(a, b, 0.5)), i % 2 ? shade(tc, -0.12) : tc, { rough: 0.35 });
        else s.spike('tail', a, add3(b, [0, -t.len * 0.05, t.len * 0.1]), W * 0.13, p.glow ?? INK, { bend: [0, t.len * 0.05, 0], n: 5, seg, glow: p.glow ? 0.8 : 0 });
        a = b;
      }
    }
  }

  /* ---------------- asas e nadadeiras ---------------- */
  if (p.wings) {
    const w = p.wings;
    const wc = w.col ?? shade(B, -0.12);
    const span = w.span * 0.5;
    both((q, S) => {
      const b: Bone = `wing${S}`;
      const a: V3 = [q * wx, wy, L * 0.12];
      if (w.kind === 'feather') {
        // braço, coberteiras e remiges em leque
        s.hard(b, bladeGeo({ a: add3(a, [-q * W * 0.08, 0, -L * 0.1]), d: [q, 0.06, -0.05], u: [0, 0, 1], L: span * 0.72, W: L * 0.24, prof: (t) => 0.95 - 0.35 * t, bend: q * -0.05, cup: q * -0.12, th: H * 0.09, nt: lo ? 4 : 7, nw: 4, col: (t, e) => shade(wc, 0.1 + 0.05 * Math.sin(t * 24) - (e < -0.3 ? 0.12 : 0)) }), '#ffffff', { rough: 0.8 });
        const n = lo ? 5 : 10;
        for (let i = 0; i < n; i++) {
          const f = i / (n - 1);
          const g = 0.12 + (1 - f) * 1.3;
          const root = add3(a, [q * span * (0.1 + 0.62 * f), H * 0.012 * (i % 2), -L * (0.16 - 0.1 * f)]);
          s.hard(b, bladeGeo({ a: root, d: [q * Math.cos(g), 0.03, -Math.sin(g)], u: [Math.sin(g), 0, q * Math.cos(g)], L: L * 0.42 + span * (0.06 + 0.3 * f), W: Math.max(L * 0.07, span * 0.06), prof: (t) => 0.7 + 0.4 * Math.sin(Math.min(1, t) * Math.PI * 0.94) - 0.35 * t * t, bend: q * 0.04, nt: lo ? 3 : 5, nw: 2, th: 0.004 * L, col: (t, e) => (Math.abs(e) < 0.1 ? shade(wc, -0.3) : shade(wc, -0.1 - 0.32 * Math.max(0, t - 0.55))) }), '#ffffff', { rough: 0.8 });
        }
      } else if (w.kind === 'bat') {
        const tips: V3[] = [[0.98, 0.2, 0.2], [0.92, -0.05, -0.35], [0.62, -0.15, -0.62], [0.25, -0.2, -0.62]].map(([x, y, z]) => [q * (wx + span * x), wy + H * y, L * z] as V3);
        const el: V3 = [q * (wx + span * 0.42), wy + H * 0.45, L * 0.22];
        const P: number[] = [];
        const C: number[] = [];
        const I: number[] = [];
        const m = lo ? 3 : 6;
        for (let k = 0; k < tips.length - 1; k++) {
          const b0 = P.length / 3;
          for (let i = 0; i <= m; i++) for (let j = 0; j <= m; j++) {
            const e = lerp3(tips[k], tips[k + 1], j / m);
            const r = 1 - 0.2 * Math.sin((j / m) * Math.PI);
            const o = lerp3(el, e, (i / m) * r);
            P.push(o[0], o[1] - Math.sin((i / m) * Math.PI) * H * 0.08, o[2]);
            _c.set(shade(wc, 0.12 - 0.25 * (i / m))).toArray(C, C.length);
            if (i < m && j < m) { const v = b0 + i * (m + 1) + j; I.push(v, v + m + 1, v + 1, v + 1, v + m + 1, v + m + 2, v, v + 1, v + m + 1, v + 1, v + m + 2, v + m + 1); }
          }
        }
        const g = geo(P, C, I);
        g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: P.length }, (_, i) => (i % 3 === 1 ? 1 : 0)), 3));
        s.hard(b, g, '#ffffff', { rough: 0.6 });
        for (const t of tips) s.hard(b, tubeGeo([el, add3(lerp3(el, t, 0.5), [0, H * 0.04, 0]), t], [W * 0.05, W * 0.035, W * 0.015], 5, [shade(wc, -0.35)]), '#ffffff', { rough: 0.6 });
        s.hard(b, tubeGeo([a, el], [W * 0.08, W * 0.055], 6, [shade(wc, -0.3)]), '#ffffff', { rough: 0.7 });
      } else if (w.kind === 'bug') {
        for (const [k, z, g] of [[1, 0.1, 0.35], [0.72, -0.2, -0.65]] as V3[])
          s.hard(b, bladeGeo({ a: [q * W * 0.12, by + H * 0.42, L * z], d: [q, 0.32, g], u: [-q * g, 0, 1], L: span * k, W: span * 0.42 * k, prof: (t) => 0.12 + Math.sin(Math.min(1, t * 0.95) * Math.PI * 0.78) ** 0.8, cup: 0.05, nt: lo ? 4 : 9, nw: lo ? 3 : 6, th: 0.002, col: (t, e) => (t > 0.86 || Math.abs(e) > 0.86 ? shade(wc, -0.55) : (t - 0.62) ** 2 * 9 + e * e < 0.09 ? shade(wc, 0.6) : shade(wc, 0.05 - 0.2 * t)) }), '#ffffff', { rough: 0.45, glow: 0.12 });
      } else if (form === 'fish') s.hard(b, bladeGeo({ a: [q * W * (W / H > 2.5 ? 0.3 : 0.4), by - H * 0.2, L * 0.16], d: [q, -0.35, -0.8], u: [0, 0, 1], L: span * 1.1, W: span * 0.3, prof: leaf, bend: q * -0.1, nt: lo ? 4 : 8, nw: 4, th: span * 0.03, col: (t) => shade(wc, -0.1 * t) }), '#ffffff', { rough: 0.35 });
      else {
        // asinha recolhida ou nadadeira de pinguim: pele do próprio corpo
        const flip = form === 'biped';
        const r = W * 0.16;
        const e: V3 = flip ? [q * (wx + span * 0.75), wy - H * 0.42, L * 0.04] : [q * (wx + W * 0.08), wy - H * 0.22, -L * 0.32];
        s.cap(b, [q * wx * 0.92, wy, L * 0.12], e, Math.max(cell, r), Math.max(cell * 0.7, r * 0.4), { col: wc, k: K(r * 0.35), flat: [flip ? nrm([1, 0.5, 0]) : [1, 0, 0], 0.55], flow: [0, -0.4, -1] });
        if (!flip) for (let i = 0; i < (lo ? 2 : 4); i++) s.hard(b, bladeGeo({ a: [q * (wx + W * 0.09), wy - H * (0.02 + i * 0.07), -L * 0.02], d: [q * 0.06, -0.3, -1], u: [0, 1, -0.3], L: L * 0.46, W: H * 0.07, prof: (t) => 0.8 + 0.3 * Math.sin(t * Math.PI * 0.9) - 0.7 * t ** 3, nt: 4, nw: 2, th: W * 0.02, col: (t) => shade(wc, -0.08 * i - 0.15 * t) }), '#ffffff', { rough: 0.8 });
      }
    });
  } else if (form === 'fish' && W / H < 2.5) both((q) => s.hard('corpo', bladeGeo({ a: [q * W * 0.42, by - H * 0.16, L * 0.14], d: [q * 0.6, -0.4, -0.9], u: [0, 1, 0], L: L * 0.24, W: L * 0.07, prof: leaf, nt: lo ? 3 : 6, nw: 3, th: L * 0.005, col: (t) => shade(p.dorsal ?? shade(B, -0.2), 0.15 * t) }), '#ffffff', { rough: 0.35 }));
  if (p.dorsal) {
    const big = L > 1.2;
    s.hard('corpo', bladeGeo({ a: [0, by + H * 0.4, L * (big ? 0.02 : 0.06)], d: [0, 1, big ? -0.75 : -0.35], u: [0, 0, 1], L: H * (big ? 0.55 : 0.42), W: L * (big ? 0.12 : 0.22), prof: (t) => (1 - t * 0.85) * (big ? 1 : 0.85 + 0.15 * Math.cos(t * 9)), bend: 0, nt: lo ? 3 : 6, nw: lo ? 3 : 8, th: W * 0.05, col: (t, e) => shade(p.dorsal!, Math.sin(e * 14) > 0.4 && !big ? 0.15 : -0.1 * t) }), '#ffffff', { rough: 0.35 });
  }
  if (p.spikes) {
    const soft = form === 'fish' || form === 'quad' && L < 0.6;
    const n = lo ? 14 : soft ? 70 : 16;
    const g = p.glow === p.spikes ? 0.6 : monster ? 0.25 : 0;
    for (let i = 0; i < n; i++) {
      const y = soft ? 1 - (i / n) * 1.25 : 0.95 - 0.35 * ((i * 0.618) % 1);
      const a = i * 2.39996;
      const q = Math.sqrt(1 - Math.min(1, y * y));
      const d = nrm([(Math.cos(a) * q) / W, y / H, (Math.sin(a) * q) / L]);
      if (form === 'quad' && soft && Math.sin(a) * q > 0.72) continue;
      const c: V3 = [Math.cos(a) * q * W * 0.44, by + y * H * 0.44, Math.sin(a) * q * L * 0.45];
      const len = Math.min(W, H) * (soft ? 0.36 : 0.34 + 0.3 * ((i * 0.37) % 1));
      s.spike('corpo', c, add3(add3(c, d, len), [0, 0, soft && form === 'quad' ? -len * 0.5 : 0]), len * (soft ? 0.1 : 0.26), i % 3 ? p.spikes : shade(p.spikes, 0.25), { n: soft ? 2 : 1, seg: soft ? 4 : 5, glow: g });
    }
  }
  if (p.bulb) for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    s.hard('corpo', bladeGeo({ a: [Math.cos(a) * W * 0.03, by + H * 0.42, Math.sin(a) * W * 0.03], d: [Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3], u: [-Math.sin(a), 0, Math.cos(a)], L: H * 0.95, W: W * 0.11, prof: leaf, bend: -0.28, cup: -0.2, nt: 8, nw: 4, col: (t) => shade(p.bulb!, 0.3 * t - 0.1) }), '#ffffff', { rough: 0.45, glow: 0.12 });
  }
  if (p.glow && !h?.antennae && form !== 'ghost') {
    if (form === 'bug') s.hard('corpo', new THREE.SphereGeometry(1, 10, 7).scale(W * 0.36, H * 0.36, L * 0.2).translate(0, by - H * 0.04, -L * 0.36), p.glow, { glow: 0.9 });
    else if (form === 'quad' || form === 'biped') s.hard('corpo', new THREE.OctahedronGeometry(W * 0.12, 1).scale(1, 1.3, 0.6).translate(0, by - H * 0.02, L * (form === 'biped' ? 0.42 : 0.47)), p.glow, { glow: 0.9 });
  }

  /* ---------------- pintura ---------------- */
  const cb = new THREE.Color(B);
  const cp = new THREE.Color(pc);
  const cl = new THREE.Color(belly);
  const cs = p.shell ? new THREE.Color(p.shell) : null;
  const F = 1 / Math.max(0.12, Math.min(H, L));
  s.paint = (v, n, c, fur) => {
    if (cs && Math.abs(c.r - cs.r) + Math.abs(c.g - cs.g) + Math.abs(c.b - cs.b) < 0.09 && v.y > by - H * 0.02) {
      // placas do casco: sulco escuro entre gomos; besouro tem a emenda no meio
      if (form === 'bug') { c.multiplyScalar(Math.abs(v.x) < W * 0.012 ? 0.35 : 0.9 + 0.2 * n.y); return 0; }
      const a = Math.abs(((v.z / L) * 4 + 8) % 1 - 0.5) * 2;
      const b = Math.abs((Math.atan2(v.x, v.y - by + H * 0.3) * 1.9 + 8.5) % 1 - 0.5) * 2;
      c.multiplyScalar(0.4 + 0.75 * Math.min(1, (1 - Math.max(a, b)) * 3.2) + 0.12 * wob(v.x * F * 9, v.y * F * 9, v.z * F * 9));
      return 0;
    }
    const e = Math.abs(c.r - cb.r) + Math.abs(c.g - cb.g) + Math.abs(c.b - cb.b);
    const k = 1 - Math.min(1, e * 9);
    if (k > 0) {
      let t = 0;
      const w = wob(v.x * F * 2.2, v.y * F * 2.2, v.z * F * 2.2);
      if (p.pattern === 'stripes') t = Math.sin(v.z * F * 11 + v.y * F * 3 + w * 1.4 + (v.y < hipY ? v.y * F * 8 : 0)) > 0.25 ? 1 : 0;
      else if (p.pattern === 'spots') t = Math.sin(v.x * F * 8 + w * 2) * Math.sin(v.y * F * 8.5 + w) * Math.sin(v.z * F * 7 + 0.6) > 0.13 ? 1 : 0;
      else if (p.pattern === 'band') t = Math.abs(v.z / L + w * 0.03) < 0.17 ? 1 : 0;
      else if (p.pattern === 'patch') t = form === 'quad' ? (wob(v.x * F * 1.6 + 2, v.y * F * 1.3, v.z * F * 1.5 + 1) > 0.12 ? 1 : 0) : v.y > by + H * (0.12 + w * 0.06) ? 1 : 0;
      c.lerp(cp, t * k * 0.92);
      // barriga clara, dorso mais fechado
      const u = Math.max(0, Math.min(1, (by - H * 0.1 - v.y) / (H * 0.22)));
      const front = form === 'biped' || form === 'bird' || form === 'blob' ? Math.max(0, Math.min(1, n.z * 2.4 - 0.5)) * Math.max(0, Math.min(1, (by + H * 0.42 - v.y) / (H * 0.2))) : 0;
      if (v.y > hipY * 0.75) c.lerp(cl, k * Math.max(u * Math.max(0, 0.5 - n.y), p.belly ? front : 0) * (p.belly ? 1 : 0.5));
      c.multiplyScalar(1 - 0.16 * Math.max(0, n.y) * (1 - t));
    }
    return fur;
  };
  return { s, cell, neck: [neckB[0], neckB[1], neckB[2], p.neck ? 1 : 0], headY: hc[1], headZ: hc[2] };
}

export interface MoldGeo {
  geo: THREE.BufferGeometry;
  neck: [number, number, number, number];
  headY: number;
  headZ: number;
  /** célula usada (m): dá a escala do desenho da pele */
  cell: number;
}
/** malha pronta para o shader dos bichos (ver mobs/render.ts e critter.ts) */
export function moldGeo(p: BodyPlan, tri: number, monster = false): MoldGeo {
  const m = moldSculpt(p, tri, monster);
  const thin = p.legs && p.legs.n === 4 ? m.s.at('legFL')[1] * 0.8 : 0;
  const g = m.s.build({ cell: m.cell, fine: thin ? [[0, 0, p.body[2], 1.25]] : undefined, far: tri < 900 });
  const si = g.getAttribute('skinIndex') as THREE.BufferAttribute;
  const sw = g.getAttribute('skinWeight') as THREE.BufferAttribute;
  const n = si.count;
  const piv = new Float32Array(n * 4);
  const w = new Uint8Array(n);
  for (let v = 0; v < n; v++) {
    let b = 0;
    let q = 0;
    for (let j = 0; j < 4; j++) {
      const i = si.getComponent(v, j);
      const k = sw.getComponent(v, j);
      if (i !== 0 && k > q) {
        b = i;
        q = k;
      }
    }
    const at = m.s.bones[b].p;
    piv.set([at[0], at[1], at[2], b], v * 4);
    w[v] = Math.round(q * 255);
  }
  g.deleteAttribute('skinIndex');
  g.deleteAttribute('skinWeight');
  g.setAttribute('aPivot', new THREE.BufferAttribute(piv, 4));
  g.setAttribute('aWgt', new THREE.BufferAttribute(w, 1, true));
  return { geo: g, neck: m.neck, headY: m.headY, headZ: m.headZ, cell: m.cell };
}
/** todos os níveis pedidos; as medidas do molde vão em userData */
export function moldAll(o: { plan: BodyPlan; tri: number[]; monster: boolean }): THREE.BufferGeometry[] {
  return o.tri.map((t) => {
    const m = moldGeo(o.plan, t, o.monster);
    m.geo.userData = { ...m.geo.userData, neck: m.neck, headY: m.headY, headZ: m.headZ, cell: m.cell };
    return m.geo;
  });
}

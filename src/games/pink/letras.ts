/* ============================================================
 *  BLOOP PINK — letra-caixa: qualquer desenho de canvas (logo, nome na língua do jogador) vira
 *  relevo de verdade. Segue o contorno do alfa (marching squares), simplifica e extruda com chanfro.
 * ============================================================ */
import * as THREE from 'three';

interface P2 {
  x: number;
  y: number;
}
/** contornos fechados do alfa ≥ 50% (coordenadas de pixel) */
function loops(a: Uint8ClampedArray, W: number, H: number): P2[][] {
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : a[(y * W + x) * 4 + 3]);
  const next = new Map<string, P2 & { to: string }>();
  const key = (p: P2) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`;
  const seg = (p: P2, q: P2) => next.set(key(p), { ...p, to: key(q) });
  const T = 127.5;
  const li = (v0: number, v1: number) => (T - v0) / (v1 - v0);
  for (let y = -1; y < H; y++)
    for (let x = -1; x < W; x++) {
      const v = [at(x, y), at(x + 1, y), at(x + 1, y + 1), at(x, y + 1)];
      const c = (v[0] > T ? 1 : 0) | (v[1] > T ? 2 : 0) | (v[2] > T ? 4 : 0) | (v[3] > T ? 8 : 0);
      if (c === 0 || c === 15) continue;
      const t = () => ({ x: x + li(v[0], v[1]), y });
      const r = () => ({ x: x + 1, y: y + li(v[1], v[2]) });
      const b = () => ({ x: x + li(v[3], v[2]), y: y + 1 });
      const l = () => ({ x, y: y + li(v[0], v[3]) });
      // cheio sempre do mesmo lado do sentido
      if (c === 1) seg(t(), l());
      else if (c === 2) seg(r(), t());
      else if (c === 3) seg(r(), l());
      else if (c === 4) seg(b(), r());
      else if (c === 5) (seg(t(), l()), seg(b(), r()));
      else if (c === 6) seg(b(), t());
      else if (c === 7) seg(b(), l());
      else if (c === 8) seg(l(), b());
      else if (c === 9) seg(t(), b());
      else if (c === 10) (seg(r(), t()), seg(l(), b()));
      else if (c === 11) seg(r(), b());
      else if (c === 12) seg(l(), r());
      else if (c === 13) seg(t(), r());
      else seg(l(), t());
    }
  const out: P2[][] = [];
  while (next.size) {
    const [k0] = next.keys();
    const lp: P2[] = [];
    let k = k0;
    for (;;) {
      const n = next.get(k);
      if (!n) break;
      next.delete(k);
      lp.push({ x: n.x, y: n.y });
      k = n.to;
    }
    if (lp.length > 6) out.push(lp);
  }
  return out;
}
/** Douglas-Peucker num laço fechado */
function simplify(l: P2[], eps: number): P2[] {
  const keep = new Uint8Array(l.length);
  let far = 0;
  let fd = 0;
  l.forEach((p, i) => {
    const d = Math.hypot(p.x - l[0].x, p.y - l[0].y);
    if (d > fd) (fd = d), (far = i);
  });
  keep[0] = keep[far] = 1;
  const st: [number, number][] = [[0, far], [far, l.length]];
  while (st.length) {
    const [a, b] = st.pop()!;
    const A = l[a];
    const B = l[b % l.length];
    const dx = B.x - A.x;
    const dy = B.y - A.y;
    const L = Math.hypot(dx, dy) || 1;
    let m = -1;
    let md = eps;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((l[i].x - A.x) * dy - (l[i].y - A.y) * dx) / L;
      if (d > md) (md = d), (m = i);
    }
    if (m > 0) {
      keep[m] = 1;
      st.push([a, m], [m, b]);
    }
  }
  return l.filter((_, i) => keep[i]);
}
const area = (l: P2[]): number => l.reduce((s, p, i) => s + p.x * l[(i + 1) % l.length].y - l[(i + 1) % l.length].x * p.y, 0) / 2;
const inside = (p: P2, l: P2[]): boolean => {
  let c = false;
  for (let i = 0, j = l.length - 1; i < l.length; j = i++) if (l[i].y > p.y !== l[j].y > p.y && p.x < ((l[j].x - l[i].x) * (p.y - l[i].y)) / (l[j].y - l[i].y) + l[i].x) c = !c;
  return c;
};

export interface Relief {
  /** frente das letras (UV = o canvas inteiro: dá para pôr a arte) */
  front: THREE.BufferGeometry;
  /** laterais e chanfro */
  side: THREE.BufferGeometry;
}
/**
 * Relevo do que `draw` pintar num canvas W×H. `w` = largura em metros do canvas inteiro.
 * Centrado em (0,0); encosta em z = 0 e avança até `depth`.
 */
export function relief(draw: (x: CanvasRenderingContext2D) => void, W: number, H: number, w: number, depth: number, o: { bevel?: number; eps?: number; grow?: number } = {}): Relief {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  draw(x);
  const all = loops(x.getImageData(0, 0, W, H).data, W, H)
    .map((l) => simplify(l, o.eps ?? 0.55))
    .filter((l) => l.length > 3 && Math.abs(area(l)) > 14);
  const k = w / W;
  const v2 = (p: P2) => new THREE.Vector2((p.x + 0.5 - W / 2) * k, (H / 2 - p.y - 0.5) * k);
  const sgn = Math.sign(all.reduce((m, l) => (Math.abs(area(l)) > Math.abs(m) ? area(l) : m), 0));
  const outer = all.filter((l) => Math.sign(area(l)) === sgn);
  const holes = all.filter((l) => Math.sign(area(l)) !== sgn);
  const shapes = outer.map((l) => ({ l, s: new THREE.Shape(l.map(v2)) }));
  for (const h of holes) {
    // o menor contorno que contém o furo
    const own = shapes.filter((q) => inside(h[0], q.l)).sort((a, b) => Math.abs(area(a.l)) - Math.abs(area(b.l)))[0];
    own?.s.holes.push(new THREE.Path(h.map(v2)));
  }
  const bv = o.bevel ?? depth * 0.18;
  const g = new THREE.ExtrudeGeometry(shapes.map((q) => q.s), { depth: depth - bv, bevelEnabled: bv > 0, bevelThickness: bv, bevelSize: bv * 0.8, bevelOffset: -bv * 0.8 + (o.grow ?? 0), bevelSegments: 1, curveSegments: 1, steps: 1 });
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const pick = (gi: number): THREE.BufferGeometry => {
    const p: number[] = [];
    const n: number[] = [];
    const uv: number[] = [];
    for (const gr of g.groups) {
      if (gr.materialIndex !== gi) continue;
      for (let i = gr.start; i < gr.start + gr.count; i += 3) {
        // a costa encosta na parede: não desenha
        if (gi === 0 && nor.getZ(i) < 0) continue;
        for (let j = i; j < i + 3; j++) {
          p.push(pos.getX(j), pos.getY(j), pos.getZ(j));
          n.push(nor.getX(j), nor.getY(j), nor.getZ(j));
          uv.push(pos.getX(j) / w + 0.5, pos.getY(j) / (H * k) + 0.5);
        }
      }
    }
    const b = new THREE.BufferGeometry();
    b.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    b.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    b.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return b;
  };
  const r = { front: pick(0), side: pick(1) };
  g.dispose();
  return r;
}

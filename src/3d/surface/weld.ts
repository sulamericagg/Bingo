/* ============================================================
 *  SURFACE — paredes soldadas: uma linha de pontos vira uma parede só, com canto em meia-esquadria
 *  (nenhuma fresta, nenhuma face sobrando dentro) e textura contínua pelo comprimento.
 * ============================================================ */
import * as THREE from 'three';

export interface WallOpts {
  /** altura e espessura (m); a linha passa pelo meio da espessura */
  h: number;
  t: number;
  y0?: number;
  /** o último ponto volta para o primeiro */
  closed?: boolean;
  /** some/entra tanto por baixo do piso e por cima do teto (padrão 2 cm): a emenda fica escondida */
  sink?: number;
}
/** pontos [x, z] em ordem → geometria com UV em metros (u = comprimento andado, v = altura) */
export function weldWall(pts: [number, number][], o: WallOpts): THREE.BufferGeometry {
  const n = pts.length;
  const cl = !!o.closed;
  const k = o.t / 2;
  const s = o.sink ?? 0.02;
  const y0 = (o.y0 ?? 0) - s;
  const y1 = (o.y0 ?? 0) + o.h + s;
  const dir = (i: number): THREE.Vector2 => {
    const a = pts[(i + n) % n];
    const b = pts[(i + 1 + n) % n];
    return new THREE.Vector2(b[0] - a[0], b[1] - a[1]).normalize();
  };
  // lado esquerdo e direito de cada ponto, na bissetriz do canto
  const L: [number, number][] = [];
  const R: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = cl || i > 0 ? dir(i - 1) : dir(i);
    const b = cl || i < n - 1 ? dir(i) : dir(i - 1);
    const m = new THREE.Vector2(-(a.y + b.y), a.x + b.x);
    if (m.lengthSq() < 1e-6) m.set(-a.y, a.x);
    m.normalize();
    const q = k / Math.max(0.35, m.x * -a.y + m.y * a.x);
    L.push([pts[i][0] + m.x * q, pts[i][1] + m.y * q]);
    R.push([pts[i][0] - m.x * q, pts[i][1] - m.y * q]);
  }
  const P: number[] = [];
  const N: number[] = [];
  const U: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[], ua: number[], ub: number[], uc: number[], ud: number[]) => {
    const e = new THREE.Vector3().subVectors(new THREE.Vector3(...b), new THREE.Vector3(...a)).cross(new THREE.Vector3(...d).sub(new THREE.Vector3(...a))).normalize();
    for (const [p, w] of [[a, ua], [b, ub], [c, uc], [a, ua], [c, uc], [d, ud]]) {
      P.push(...p);
      N.push(e.x, e.y, e.z);
      U.push(...w);
    }
  };
  let len = 0;
  for (let i = 0; i < (cl ? n : n - 1); i++) {
    const j = (i + 1) % n;
    const l = Math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]);
    const a = len;
    const b = len + l;
    len = b;
    quad([R[j][0], y0, R[j][1]], [R[i][0], y0, R[i][1]], [R[i][0], y1, R[i][1]], [R[j][0], y1, R[j][1]], [b, y0], [a, y0], [a, y1], [b, y1]);
    quad([L[i][0], y0, L[i][1]], [L[j][0], y0, L[j][1]], [L[j][0], y1, L[j][1]], [L[i][0], y1, L[i][1]], [a, y0], [b, y0], [b, y1], [a, y1]);
    quad([L[i][0], y1, L[i][1]], [L[j][0], y1, L[j][1]], [R[j][0], y1, R[j][1]], [R[i][0], y1, R[i][1]], [a, 0], [b, 0], [b, o.t], [a, o.t]);
  }
  if (!cl)
    for (const [i, f] of [[0, 1], [n - 1, -1]]) {
      const a = f > 0 ? R[i] : L[i];
      const b = f > 0 ? L[i] : R[i];
      quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], [0, y0], [o.t, y0], [o.t, y1], [0, y1]);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  return g;
}

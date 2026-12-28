/* ============================================================
 *  CAVA & FALA — a PAZINHA de verdade: lâmina côncava com ponta e
 *  fio gasto, espiga de metal rebitada, cabo de madeira torneado e
 *  punho em D. Cabo na origem, ponta para −Z (frente).
 * ============================================================ */
import * as THREE from 'three';

let geo: { lamina: THREE.BufferGeometry; fio: THREE.BufferGeometry; metal: THREE.BufferGeometry; cabo: THREE.BufferGeometry; punho: THREE.BufferGeometry } | null = null;
let mats: { aco: THREE.Material; fio: THREE.Material; pinta: THREE.Material; madeira: THREE.Material } | null = null;

/** meia largura da lâmina em v (0 = ombro, 1 = ponta) */
const larg = (v: number) => 0.066 * (v < 0.12 ? 0.72 + 0.28 * Math.sin((v / 0.12) * Math.PI * 0.5) : v < 0.45 ? 1 : Math.sqrt(Math.max(0, 1 - Math.pow((v - 0.45) / 0.55, 2.3))));

/** faixa da lâmina entre v0 e v1, com espessura e curvatura */
function lamina(v0: number, v1: number, L: number, esp: number, nv: number): THREE.BufferGeometry {
  const nu = 12;
  const P: number[] = [],
    I: number[] = [];
  const pt = (u: number, v: number, s: number): void => {
    const w = larg(v);
    const x = u * w;
    // concha: bordas para a frente, ponta levemente erguida, nervura no meio
    const z = 5.2 * x * x * (1 - 0.35 * v) + 0.02 * v * v - 0.006 * Math.exp(-((x / 0.012) ** 2)) * (1 - v) + s * esp * (1 - 0.6 * v);
    P.push(x, v * L, z);
  };
  for (const s of [0.5, -0.5]) for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pt((i / nu) * 2 - 1, v0 + ((v1 - v0) * j) / nv, s);
  const w = nu + 1,
    lado = w * (nv + 1);
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * w + i;
      I.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
      const b = a + lado;
      I.push(b, b + w, b + 1, b + 1, b + w, b + w + 1);
    }
  // borda (espessura visível)
  const beira: number[] = [];
  for (let j = 0; j <= nv; j++) beira.push(j * w);
  for (let i = 1; i <= nu; i++) beira.push(nv * w + i);
  for (let j = nv - 1; j >= 0; j--) beira.push(j * w + nu);
  for (let i = nu - 1; i > 0; i--) beira.push(i);
  for (let k = 0; k < beira.length; k++) {
    const a = beira[k],
      b = beira[(k + 1) % beira.length];
    I.push(a, b, a + lado, b, b + lado, a + lado);
  }
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  g = g.toNonIndexed();
  return g;
}

function madeira(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 64;
  cv.height = 128;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#b9793f';
  c.fillRect(0, 0, 64, 128);
  for (let i = 0; i < 46; i++) {
    const x = (i * 37) % 64;
    c.strokeStyle = i % 3 ? 'rgba(98,52,20,.28)' : 'rgba(240,190,130,.3)';
    c.lineWidth = 0.6 + ((i * 7) % 5) * 0.35;
    c.beginPath();
    c.moveTo(x, 0);
    c.bezierCurveTo(x + 4, 40, x - 4, 88, x, 128);
    c.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 1);
  return t;
}

export function pazinha(): THREE.Group {
  const v2 = (l: [number, number][]) => l.map(([x, y]) => new THREE.Vector2(x, y));
  geo ??= {
    lamina: lamina(0, 0.9, 0.19, 0.007, 14),
    fio: lamina(0.88, 1, 0.19, 0.0075, 6),
    metal: new THREE.LatheGeometry(v2([[0.0165, 0], [0.0195, 0.004], [0.0195, 0.03], [0.017, 0.038], [0.0145, 0.075], [0.008, 0.115], [0.001, 0.122]]), 16),
    cabo: new THREE.LatheGeometry(v2([[0.012, -0.112], [0.0155, -0.1], [0.0165, -0.06], [0.0178, 0], [0.0165, 0.06], [0.0152, 0.12], [0.0152, 0.15]]), 16),
    punho: new THREE.TorusGeometry(0.036, 0.0095, 10, 22, Math.PI),
  };
  mats ??= {
    aco: new THREE.MeshPhongMaterial({ color: '#aeb9cc', specular: '#dfe8ff', shininess: 55 }),
    fio: new THREE.MeshPhongMaterial({ color: '#eef3fb', specular: '#ffffff', shininess: 90 }),
    pinta: new THREE.MeshPhongMaterial({ color: '#e2503f', specular: '#553333', shininess: 40 }),
    madeira: new THREE.MeshPhongMaterial({ map: madeira(), specular: '#3a2a1a', shininess: 24 }),
  };
  const g = new THREE.Group();
  const put = (q: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh => {
    const o = new THREE.Mesh(q, m);
    o.position.set(x, y, z);
    g.add(o);
    return o;
  };
  put(geo.cabo, mats.madeira);
  put(geo.metal, mats.aco, 0, 0.135, -0.002);
  put(geo.lamina, mats.aco, 0, 0.205, 0);
  put(geo.fio, mats.fio, 0, 0.205, 0);
  // punho em D: arco vermelho e travessa de madeira
  const d = put(geo.punho, mats.pinta, 0, -0.158, 0);
  d.scale.set(1, 1.15, 1);
  const t = put(geo.cabo, mats.madeira, 0, -0.158, 0);
  t.rotation.z = Math.PI / 2;
  t.scale.set(0.62, 0.34, 0.62);
  t.position.x = -0.006;
  g.rotation.x = -Math.PI / 2;
  const fora = new THREE.Group();
  fora.add(g);
  return fora;
}
export function disposePazinha(): void {
  if (geo) for (const q of Object.values(geo)) q.dispose();
  if (mats) for (const m of Object.values(mats)) {
    (m as THREE.MeshPhongMaterial).map?.dispose();
    m.dispose();
  }
  geo = null;
  mats = null;
}

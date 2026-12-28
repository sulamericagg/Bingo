/* ============================================================
 *  POUSO FORÇADO — aeroporto vivo (o mesmo desenho serve à partida e ao
 *  destino: o grupo muda de lugar no meio da viagem, longe da vista).
 *  Cabeceira em (0,0), pista para -z. À direita (+x): taxiway, pátio,
 *  terminal com fingers, torre, hangares, cidade. À esquerda: biruta,
 *  radar, estrada com carros.
 *  Tudo mesclado ou instanciado: ~25 chamadas de desenho com tudo ligado.
 * ============================================================ */
import * as THREE from 'three';
import { GeoBuilder } from '../../3d/common/geo';
import { canvas } from '../../3d/common/tex';
import { GROUND_ORDER, worldMat } from './ambiente';
import { LIVERIES } from './data';
import { houseGeo, treeGeo } from './models';
import { buildParked, vc } from './plane3d';
import { RWY_HALF, RWY_LEN } from './sim';

const TAU = Math.PI * 2;
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const V1 = new THREE.Vector3(1, 1, 1);

/* posições-chave (m) */
const TAXI_X = 95;
const TERM = { x: 312, z0: -1130, z1: -390 };
const GATE_Z = [-1085, -1025, -965, -905, -845, -675, -615, -555, -495, -435];
const GATE_X = TERM.x - 33;
const HANG_Z = [70, 165, 260];

/** ponto da rota: x, z */
type Path = { pts: [number, number][]; len: number[]; total: number; closed: boolean };
const mkPath = (pts: [number, number][], closed = true): Path => {
  const p = closed ? [...pts, pts[0]] : pts;
  const len = [0];
  for (let i = 1; i < p.length; i++) len.push(len[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  return { pts: p, len, total: len[len.length - 1], closed };
};
const onPath = (p: Path, d: number, out: { x: number; z: number }) => {
  d = p.closed ? ((d % p.total) + p.total) % p.total : clamp(d, 0, p.total);
  let i = 1;
  while (i < p.len.length - 1 && d > p.len[i]) i++;
  const k = (d - p.len[i - 1]) / Math.max(0.001, p.len[i] - p.len[i - 1]);
  out.x = lerp(p.pts[i - 1][0], p.pts[i][0], k);
  out.z = lerp(p.pts[i - 1][1], p.pts[i][1], k);
};
interface Mover {
  mesh: THREE.InstancedMesh;
  i: number;
  path: Path;
  d: number;
  v: number;
  gap: number;
}

/* ------------------------------ texturas ------------------------------ */
function facade(kind: 'glass' | 'city'): { map: THREE.CanvasTexture; glow: THREE.CanvasTexture } {
  const [cv, c] = canvas(256, 256);
  const [gv, g] = canvas(256, 256);
  let s = kind === 'glass' ? 31 : 77;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.fillStyle = '#000';
  g.fillRect(0, 0, 256, 256);
  if (kind === 'glass') {
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 8; x++) {
        const gr = c.createLinearGradient(0, y * 64, 32, y * 64 + 64);
        const k = r() * 26;
        gr.addColorStop(0, `rgb(${120 + k},${178 + k},${214 + k})`);
        gr.addColorStop(0.5, `rgb(${84 + k},${142 + k},${186 + k})`);
        gr.addColorStop(1, `rgb(${58 + k},${106 + k},${152 + k})`);
        c.fillStyle = gr;
        c.fillRect(x * 32, y * 64, 32, 64);
        g.fillStyle = r() < 0.8 ? `rgba(255,214,150,${0.55 + r() * 0.45})` : 'rgba(120,150,200,0.4)';
        g.fillRect(x * 32 + 2, y * 64 + 3, 28, 58);
      }
    c.strokeStyle = '#eef2f8';
    for (let x = 0; x <= 8; x++) (c.lineWidth = x % 4 ? 2 : 6), c.beginPath(), c.moveTo(x * 32, 0), c.lineTo(x * 32, 256), c.stroke();
    for (let y = 0; y <= 4; y++) (c.lineWidth = 4), c.beginPath(), c.moveTo(0, y * 64), c.lineTo(256, y * 64), c.stroke();
  } else {
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        c.fillStyle = r() < 0.16 ? '#dfe9f2' : r() < 0.5 ? '#6f8fae' : '#557391';
        c.fillRect(x * 32 + 5, y * 32 + 7, 22, 18);
        c.fillStyle = 'rgba(255,255,255,0.3)';
        c.fillRect(x * 32 + 5, y * 32 + 7, 22, 4);
        if (r() < 0.55) {
          g.fillStyle = r() < 0.75 ? '#ffd58a' : '#cfe2ff';
          g.fillRect(x * 32 + 5, y * 32 + 7, 22, 18);
        }
      }
  }
  const mk = (q: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(q);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  };
  return { map: mk(cv), glow: mk(gv) };
}
function signTex(): THREE.CanvasTexture {
  const [cv, c] = canvas(1024, 192);
  c.clearRect(0, 0, 1024, 192);
  c.font = '900 168px Fredoka, system-ui, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.lineWidth = 16;
  c.strokeStyle = '#ffffff';
  c.strokeText('AEROBLOOP', 512, 102);
  c.fillStyle = '#ff3d9a';
  c.fillText('AEROBLOOP', 512, 102);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function blobTex(): THREE.CanvasTexture {
  // sombra do avião: silhueta borrada (x = envergadura, y = comprimento)
  const [cv, c] = canvas(256, 256);
  c.filter = 'blur(5px)';
  c.fillStyle = '#000';
  const X = (x: number) => 128 + x * 6;
  const Y = (z: number) => 48 + (z + 7) * 4.6;
  c.beginPath();
  c.ellipse(X(0), Y(11), 14, 84, 0, 0, TAU);
  c.fill();
  c.beginPath();
  c.moveTo(X(0), Y(5));
  c.lineTo(X(17), Y(13.5));
  c.lineTo(X(17), Y(15.5));
  c.lineTo(X(0), Y(14));
  c.lineTo(X(-17), Y(15.5));
  c.lineTo(X(-17), Y(13.5));
  c.fill();
  c.beginPath();
  c.moveTo(X(0), Y(23.5));
  c.lineTo(X(6.3), Y(27.5));
  c.lineTo(X(-6.3), Y(27.5));
  c.fill();
  const t = new THREE.CanvasTexture(cv);
  return t;
}

/* ------------------------------ veículos (frente em -z, chão em y=0) ------------------------------ */
const wheels = (b: GeoBuilder, xs: number, zs: number[], r: number) => {
  for (const z of zs) for (const s of [-1, 1]) b.cyl(r, r, 0.26, s * xs + 0.13, r, z, vc('#23252e'), 10, 0, Math.PI / 2), b.cyl(r * 0.5, r * 0.5, 0.28, s * xs + 0.14, r, z, vc('#cfd4de'), 8, 0, Math.PI / 2);
};
type VKind = 'tug' | 'bus' | 'fuel' | 'cater' | 'van' | 'fire' | 'push' | 'belt' | 'car';
function vehicle(k: VKind, lite: boolean): THREE.BufferGeometry {
  const b = new GeoBuilder();
  b.bevel = lite ? 0 : 1;
  b.ao = false;
  const G = vc('#31507a');
  if (k === 'tug') {
    b.box(1.5, 0.75, 2.6, 0, 0.3, 0, vc('#ffc93a'));
    b.box(1.4, 0.7, 0.9, 0, 1.05, 0.4, vc('#f4f6fb'));
    b.sharp(1.42, 0.45, 0.5, 0, 1.15, -0.1, G);
    b.box(1.5, 0.08, 1.4, 0, 1.75, 0.2, vc('#ffc93a'));
    b.sph(0.12, 0, 1.92, 0.2, vc('#ff8a1e'), 1, 1, 1, 6);
    wheels(b, 0.66, [-0.8, 0.8], 0.32);
    const bag = ['#ff5cae', '#2fb6ff', '#8a5cff', '#46d98a', '#ff7a3a', '#5b4a8a'];
    for (let c = 0; c < 3; c++) {
      const z = 3.3 + c * 3.1;
      b.sharp(1.6, 0.16, 2.6, 0, 0.42, z, vc('#8f98ac'));
      b.sharp(0.08, 0.08, 0.7, 0, 0.45, z - 1.6, vc('#4a5168'));
      b.sharp(1.7, 0.08, 2.6, 0, 1.95, z, vc(c % 2 ? '#e8ecf6' : '#ff5cae'));
      for (const s of [-1, 1]) for (const q of [-1.2, 1.2]) b.sharp(0.07, 1.4, 0.07, s * 0.78, 0.55, z + q, vc('#c9cfdb'));
      for (let i = 0; i < 6; i++) b.sharp(0.62, 0.42, 0.7, (i % 2 ? 0.36 : -0.36), 0.58 + (i > 3 ? 0.44 : 0), z - 0.75 + (Math.floor(i / 2) % 2) * 0.95, vc(bag[(i + c * 2) % 6]));
      wheels(b, 0.7, [z - 0.8, z + 0.8], 0.24);
    }
  } else if (k === 'bus') {
    b.box(2.9, 2.5, 12, 0, 0.45, 0, vc('#f6f8fd'));
    b.sharp(2.94, 1.05, 10.9, 0, 1.45, 0.1, G);
    b.sharp(2.5, 1.2, 12.06, 0, 1.4, 0, G);
    b.sharp(2.95, 0.34, 12.02, 0, 0.8, 0, vc('#8a5cff'));
    b.sharp(2.95, 0.12, 12.03, 0, 1.18, 0, vc('#ff5cae'));
    for (const z of [-3.2, 0.2, 3.6]) for (const s of [-1, 1]) b.sharp(0.05, 2.0, 1.3, s * 1.47, 0.6, z, vc('#dfe6f2')), b.sharp(0.06, 1.4, 1.1, s * 1.48, 1.05, z, G);
    b.box(1.8, 0.3, 3, 0, 2.92, 1.5, vc('#dfe3ec'));
    wheels(b, 1.3, [-4, 3.8], 0.48);
  } else if (k === 'fuel') {
    b.box(2.5, 2.2, 2.2, 0, 0.6, -3.7, vc('#f6f8fd'));
    b.sharp(2.3, 0.85, 2.26, 0, 1.7, -3.7, G);
    b.box(2.4, 0.3, 8.6, 0, 0.55, 0.2, vc('#4a5168'));
    b.cyl(1.12, 1.12, 6.2, 0, 1.95, -2.2, vc('#e9edf5'), 16, Math.PI / 2);
    b.cyl(1.14, 1.14, 0.7, 0, 1.95, 0.4, vc('#46d98a'), 16, Math.PI / 2);
    b.sharp(0.7, 0.1, 5.6, 0, 3.05, 0.9, vc('#aab1c0'));
    b.box(2.5, 1.0, 1.0, 0, 0.8, 4.3, vc('#ffc93a'));
    wheels(b, 1.12, [-3.4, 1.6, 2.9], 0.5);
  } else if (k === 'cater') {
    b.box(2.5, 2.1, 2.0, 0, 0.6, -3.2, vc('#f6f8fd'));
    b.sharp(2.3, 0.85, 2.06, 0, 1.65, -3.2, G);
    b.box(2.3, 0.3, 7.2, 0, 0.55, 0.2, vc('#4a5168'));
    for (const s of [-1, 1]) b.sharp(0.12, 0.16, 5.2, s * 0.9, 1.7, 0.9, vc('#8f98ac'), 0, 0.42), b.sharp(0.12, 0.16, 5.2, s * 0.9, 1.7, 0.9, vc('#8f98ac'), 0, -0.42);
    b.box(2.6, 2.4, 5.2, 0, 2.85, 0.9, vc('#ffffff'));
    b.sharp(2.64, 0.5, 5.24, 0, 3.6, 0.9, vc('#ff7a3a'));
    b.sharp(2.4, 0.1, 1.6, 0, 2.85, -2.4, vc('#aab1c0'));
    wheels(b, 1.1, [-2.9, 2.4], 0.48);
  } else if (k === 'van') {
    b.box(1.9, 1.1, 4.4, 0, 0.35, 0, vc('#ffd34a'));
    b.box(1.75, 0.85, 3.2, 0, 1.4, 0.45, vc('#ffd34a'));
    b.sharp(1.79, 0.55, 3.0, 0, 1.5, 0.45, G);
    b.sharp(1.5, 0.55, 3.24, 0, 1.5, 0.45, G);
    for (let i = 0; i < 4; i++) b.sharp(1.93, 0.3, 0.42, 0, 0.65, -1.7 + i * 1.1, vc('#2b2f3a'));
    b.box(1.3, 0.55, 0.12, 0, 2.3, 1.2, vc('#1b1e2a'));
    b.sharp(1.1, 0.3, 0.14, 0, 2.42, 1.2, vc('#ffb02e'));
    wheels(b, 0.86, [-1.4, 1.4], 0.36);
  } else if (k === 'fire') {
    b.box(3, 2.6, 9.6, 0, 0.75, 0, vc('#ff3a3a'));
    b.sharp(2.8, 1.2, 9.66, 0, 2.0, 0, G);
    b.sharp(3.04, 0.3, 9.62, 0, 1.4, 0, vc('#fff2a8'));
    b.sharp(3.04, 1.2, 4.6, 0, 1.95, 1.6, vc('#ff3a3a'));
    b.cyl(0.14, 0.18, 2.6, 0, 3.6, -1.6, vc('#e9edf5'), 8, -1.3);
    b.box(1.8, 0.25, 0.4, 0, 3.35, -4, vc('#4aa8ff'));
    wheels(b, 1.35, [-3.2, 1.6, 3.4], 0.62);
  } else if (k === 'push') {
    b.box(2.6, 0.9, 5, 0, 0.35, 0, vc('#f6f8fd'));
    b.box(2.0, 1.0, 1.5, 0, 1.2, 1.3, vc('#f6f8fd'));
    b.sharp(2.04, 0.6, 1.54, 0, 1.4, 1.3, G);
    b.sharp(2.64, 0.25, 5.02, 0, 0.6, 0, vc('#ff5cae'));
    b.cyl(0.08, 0.08, 4.4, 0, 0.6, -6.8, vc('#ffc93a'), 6, Math.PI / 2);
    wheels(b, 1.15, [-1.6, 1.6], 0.5);
  } else if (k === 'belt') {
    b.box(1.8, 0.7, 5, 0, 0.35, 0, vc('#ffc93a'));
    b.box(0.9, 0.2, 7.6, 0.2, 1.75, -0.6, vc('#4a5168'), 0, 0.2);
    for (let i = 0; i < 3; i++) b.box(0.6, 0.42, 0.7, 0.2, 2.0 + (1.6 - i * 1.7) * -0.2 + 0.42, -2 + i * 1.9, vc(['#ff5cae', '#2fb6ff', '#8a5cff'][i]));
    b.box(0.8, 0.7, 0.8, -0.5, 1.05, 1.8, vc('#f6f8fd'));
    wheels(b, 0.8, [-1.6, 1.6], 0.36);
  } else {
    b.sharp(1.8, 0.58, 4.2, 0, 0.32, 0, '#ffffff');
    b.frustum(1.66, 2.5, 1.3, 1.5, 0.5, 0, 0.9, 0.2, vc('#33435f'));
    b.sharp(1.32, 0.07, 1.55, 0, 1.4, 0.2, '#ffffff');
    for (const z of [-1.3, 1.3]) b.cyl(0.32, 0.32, 1.86, 0.93, 0.32, z, vc('#23252e'), 6, 0, Math.PI / 2);
  }
  return b.build();
}
/** pessoal de pista: bichinho de colete refletivo e bastões luminosos (vista de frente = -z) */
function marshal(): THREE.BufferGeometry {
  const b = new GeoBuilder();
  b.ao = false;
  b.bevel = 0;
  b.sph(0.52, 0, 0.62, 0, vc('#ff8ac8'), 1, 1.15, 0.95, 12);
  b.lathe([[0.5, 0.28], [0.555, 0.5], [0.53, 0.78]], 0, 0, 0, vc('#c8ff3a'), 14);
  b.lathe([[0.558, 0.48], [0.562, 0.54], [0.556, 0.6]], 0, 0, 0, vc('#f4f8ff'), 14);
  b.sph(0.4, 0, 1.12, 0, vc('#ffb02e'), 1, 0.55, 1, 10);
  for (const s of [-1, 1]) {
    b.sph(0.09, s * 0.17, 0.88, -0.44, vc('#1c1430'), 1, 1.35, 0.6, 6);
    b.sph(0.13, s * 0.6, 0.85, -0.05, vc('#ff8ac8'), 1, 1, 1, 6);
    b.cyl(0.05, 0.06, 0.62, s * 0.66, 0.9, -0.08, vc('#ff6a1e'), 6, 0, -s * 0.35);
    b.sph(0.16, s * 0.2, 0.08, -0.04, vc('#d85a9a'), 1, 0.6, 1.3, 6);
  }
  return b.build();
}

/* ============================== aeroporto ============================== */
export class Airport {
  group = new THREE.Group();
  /** sombra-mancha do avião (celular fraco não tem sombra de verdade) */
  blob: THREE.Mesh;
  private movers: Mover[] = [];
  private crew: THREE.InstancedMesh;
  private crewAt: [number, number, number, number][] = [];
  private taxi: { paint: THREE.InstancedMesh; parts: THREE.InstancedMesh; i: number; z: number } | null = null;
  private glow: THREE.MeshLambertMaterial[] = [];
  private radar: THREE.Mesh;
  private sock: THREE.Mesh;
  private junk: { dispose(): void }[] = [];
  private life = new THREE.Group();
  private t = 0;

  constructor(tier: number, fields: THREE.Texture, runway: THREE.Texture) {
    const lite = tier < 2;
    const g = this.group;
    const keep = <X extends { dispose(): void }>(x: X): X => (this.junk.push(x), x);
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D = g, recv = false, cast = false) => {
      const q = new THREE.Mesh(geo, m);
      q.receiveShadow = recv;
      q.castShadow = cast;
      parent.add(q);
      return q;
    };
    // ---------- chão ----------
    const grass = add(new THREE.PlaneGeometry(9000, 12000), worldMat({ color: '#86b765', kind: 'grama', layer: 1, fields }), g, true);
    grass.rotation.x = -Math.PI / 2;
    grass.position.set(0, -0.5, -500);
    grass.renderOrder = GROUND_ORDER + 1;
    const rwy = add(new THREE.PlaneGeometry(RWY_HALF * 2 + 6, RWY_LEN + 40), worldMat({ map: runway, kind: 'asfalto', layer: 5 }), g, true);
    rwy.rotation.x = -Math.PI / 2;
    rwy.position.set(0, 0.05, -RWY_LEN / 2 + 10);
    rwy.renderOrder = GROUND_ORDER + 3;
    // pavimentos: acostamento, taxiways com curvas de entrada, pátio, ruas
    const A = '#7b7d88';
    const C = '#a9aab0';
    const pv = new GeoBuilder();
    pv.ao = false;
    pv.bevel = 0;
    const flat = (x0: number, x1: number, z0: number, z1: number, col: string, y = 0) => {
      const p = new THREE.PlaneGeometry(x1 - x0, z1 - z0);
      p.rotateX(-Math.PI / 2);
      pv.geo(p, vc(col), (x0 + x1) / 2, y, (z0 + z1) / 2);
    };
    const poly = (pts: [number, number][], col: string, y = 0) => {
      const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
      const p = new THREE.ShapeGeometry(s);
      p.rotateX(-Math.PI / 2);
      pv.geo(p, vc(col), 0, y, 0);
    };
    for (const s of [-1, 1]) flat(s > 0 ? 25 : -33, s > 0 ? 33 : -25, -RWY_LEN - 10, 30, '#8d8f98', -0.04);
    flat(TAXI_X - 11, TAXI_X + 11, -RWY_LEN, 60, A);
    const conn = [20, -520, -1040, -1560, -2080, -2560];
    for (const z of conn) {
      flat(24, TAXI_X, z - 10, z + 10, A);
      // cantos chanfrados
      for (const s of [-1, 1]) {
        poly([[26, z + s * 10], [44, z + s * 10], [26, z + s * 28]], A);
        poly([[TAXI_X - 11, z + s * 10], [TAXI_X - 28, z + s * 10], [TAXI_X - 11, z + s * 27]], A);
      }
    }
    flat(TAXI_X + 11, TERM.x + 6, TERM.z0 - 60, TERM.z1 + 60, C, 0.01);
    flat(TAXI_X + 11, 330, -60, 330, C, 0.01); // pátio dos hangares
    for (const z of [-80, -290]) flat(TAXI_X + 11, 250, z - 9, z + 9, A);
    flat(232, 250, TERM.z1 + 40, -40, A);
    // rua do terminal, estacionamento e avenida até a cidade
    flat(TERM.x + 62, TERM.x + 86, -1500, 500, '#74767f', 0.02);
    flat(TERM.x + 100, TERM.x + 230, -1080, -440, '#8b8d95', 0.02);
    flat(TERM.x + 86, 1500, -768, -746, '#74767f', 0.03);
    flat(640, 664, -4200, 4200, '#74767f', 0.01);
    flat(-292, -272, -5200, 5200, '#74767f', 0.01);
    add(pv.build(), worldMat({ vc: true, kind: 'asfalto', layer: 1 }), g, true).renderOrder = GROUND_ORDER + 2;
    // ---------- pinturas no chão ----------
    const mk = new GeoBuilder();
    mk.ao = false;
    mk.bevel = 0;
    const Y = vc('#ffcf2e');
    const Wt = vc('#f4f6fa');
    const strip = (x0: number, z0: number, x1: number, z1: number, w: number, col: string) => {
      const L = Math.hypot(x1 - x0, z1 - z0);
      const p = new THREE.PlaneGeometry(w, L);
      p.rotateX(-Math.PI / 2);
      p.rotateY(Math.atan2(x1 - x0, z1 - z0));
      mk.geo(p, col, (x0 + x1) / 2, 0.07, (z0 + z1) / 2);
    };
    strip(TAXI_X, 55, TAXI_X, -RWY_LEN, 0.5, Y);
    for (const s of [-1, 1]) for (const q of [10, 10.6]) strip(TAXI_X + s * q, 55, TAXI_X + s * q, -RWY_LEN, 0.25, Y);
    for (const z of conn) {
      strip(26, z, TAXI_X, z, 0.45, Y);
      // barra de espera
      for (const q of [0, 0.7]) strip(60 + q, z - 9.5, 60 + q, z + 9.5, 0.3, Y);
      for (let k = -9; k < 9; k += 1.8) strip(61.8, z + k, 61.8, z + k + 1, 0.3, Y);
    }
    strip(TAXI_X + 40, TERM.z0 - 40, TAXI_X + 40, TERM.z1 + 40, 0.5, Y);
    for (const z of GATE_Z) {
      strip(TAXI_X + 40, z, GATE_X + 17, z, 0.4, Y);
      strip(GATE_X + 17, z - 3, GATE_X + 17, z + 3, 0.4, Y);
      for (const s of [-1, 1]) strip(GATE_X - 24, z + s * 26, TERM.x - 6, z + s * 23, 0.35, vc('#ff4d4d'));
    }
    // via de serviço
    for (const x of [TERM.x - 12, TERM.x - 4]) strip(x, TERM.z0 - 50, x, TERM.z1 + 50, 0.25, Wt);
    for (let z = TERM.z0 - 48; z < TERM.z1 + 48; z += 6) strip(TERM.x - 8, z, TERM.x - 8, z + 3, 0.2, Wt);
    for (const z of HANG_Z) strip(TAXI_X, z, 250, z, 0.4, Y);
    // estradas e vagas
    for (let z = -4200; z < 4200; z += 22) strip(652, z, 652, z + 9, 0.35, Wt);
    for (let z = -5200; z < 5200; z += 22) strip(-282, z, -282, z + 9, 0.35, Wt);
    for (let r = 0; r < 4; r++) for (let z = -1070; z < -450; z += 6) strip(TERM.x + 112 + r * 32, z, TERM.x + 118 + r * 32, z, 0.18, Wt);
    const markM = keep(new THREE.MeshLambertMaterial({ vertexColors: true, depthTest: false, depthWrite: false }));
    add(mk.build(), markM, g, true).renderOrder = GROUND_ORDER + 4;

    // ---------- prédios ----------
    const solid = new GeoBuilder();
    solid.ao = false;
    solid.bevel = lite ? 0 : 1;
    const glass = new GeoBuilder();
    glass.ao = false;
    glass.bevel = 0;
    glass.uvScale = 1 / 16;
    const W1 = vc('#f3f5fa');
    const W2 = vc('#d9deea');
    const ZC = (TERM.z0 + TERM.z1) / 2;
    /** perfil (x,y) extrudado em z */
    const extr = (b: GeoBuilder, pts: [number, number][], z0: number, z1: number, col: string) => {
      const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
      const e = new THREE.ExtrudeGeometry(s, { depth: z1 - z0, bevelEnabled: false });
      b.geo(e, col, 0, 0, z0);
    };
    const T = TERM.x;
    extr(solid, [[T + 1, 0], [T + 1, 5], [T + 52, 5], [T + 52, 0]], TERM.z0, TERM.z1, W2);
    extr(glass, [[T, 5], [T - 5, 15.5], [T + 55, 15.5], [T + 52, 5]], TERM.z0 + 4, TERM.z1 - 4, '#ffffff');
    // hall central mais alto
    extr(glass, [[T - 8, 0], [T - 14, 24], [T + 64, 24], [T + 60, 0]], ZC - 48, ZC + 48, '#ffffff');
    // telhado ondulado
    const roof = (x0: number, x1: number, z0: number, z1: number, y: number, amp: number, wl: number) => {
      const nx = lite ? 6 : 10;
      const nz = Math.round(((z1 - z0) / wl) * (lite ? 6 : 10));
      const p: number[] = [];
      const ix: number[] = [];
      for (let layer = 0; layer < 2; layer++)
        for (let i = 0; i <= nx; i++)
          for (let j = 0; j <= nz; j++) {
            const u = i / nx;
            const z = lerp(z0, z1, j / nz);
            p.push(lerp(x0, x1, u), y + Math.sin(u * Math.PI) * 3.6 - u * 1.5 + Math.cos(((z - z0) / wl) * TAU) * amp - layer * 0.9, z);
          }
      const R = nz + 1;
      const N = (nx + 1) * R;
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < nz; j++) {
          const a = i * R + j;
          ix.push(a, a + 1, a + R, a + 1, a + R + 1, a + R);
          ix.push(N + a, N + a + R, N + a + 1, N + a + 1, N + a + R, N + a + R + 1);
        }
      const rim = (a: number, b: number) => ix.push(a, a + N, b, b, a + N, b + N, a, b, a + N, b, b + N, a + N);
      for (let j = 0; j < nz; j++) rim(j, j + 1), rim(nx * R + j, nx * R + j + 1);
      for (let i = 0; i < nx; i++) rim(i * R, (i + 1) * R), rim(i * R + nz, (i + 1) * R + nz);
      const q = new THREE.BufferGeometry();
      q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      q.setIndex(ix);
      q.computeVertexNormals();
      solid.geo(q, W1);
    };
    roof(T - 14, T + 62, TERM.z0 - 8, ZC - 48, 16.6, 1.3, 74);
    roof(T - 14, T + 62, ZC + 48, TERM.z1 + 8, 16.6, 1.3, 74);
    roof(T - 26, T + 74, ZC - 58, ZC + 58, 25.5, 1.2, 116);
    for (let z = TERM.z0 + 10; z <= TERM.z1 - 10; z += 24) {
      if (Math.abs(z - ZC) < 54) continue;
      solid.cyl(0.35, 0.35, 16, T - 9, 0, z, W1, 8, 0, -0.12);
      solid.box(0.5, 11, 1.2, T - 3.2, 5, z, W1, 0, 0, 0.44);
    }
    for (const s of [-1, 1]) for (const q of [-1, 1]) solid.cyl(0.8, 0.9, 25, T - 20, 0, ZC + s * 28 + q * 10, W1, 10);
    // fingers: rotunda, túnel telescópico, cabine e roda
    for (const z of GATE_Z) {
      const dx = GATE_X + 12.2; // porta dianteira esquerda do avião
      const dz = z - 2.05;
      const rx = T - 6;
      const rz = z - 17;
      solid.cyl(2.3, 2.3, 3.2, rx, 3.3, rz, W1, lite ? 8 : 14);
      solid.cyl(0.9, 1, 3.4, rx, 0, rz, W2, 8);
      solid.box(8, 2.8, 2.6, T - 1, 3.4, rz, W1);
      const cx = dx;
      const cz = dz - 3.2;
      const L = Math.hypot(cx - rx, cz - rz);
      const an = Math.atan2(cx - rx, cz - rz);
      const mid = (k: number): [number, number] => [lerp(rx, cx, k), lerp(rz, cz, k)];
      const [ax, az] = mid(0.33);
      const [bx, bz] = mid(0.76);
      solid.box(2.7, 2.8, L * 0.6, ax, 3.3, az, W1, an);
      solid.box(2.35, 2.5, L * 0.5, bx, 3.4, bz, W2, an);
      glass.sharp(2.74, 1.1, L * 0.56, ax, 4.3, az, '#ffffff', an);
      solid.sharp(2.76, 0.35, L * 0.58, ax, 3.5, az, vc('#ff5cae'), an);
      solid.box(3.2, 3.1, 3.2, cx, 3.2, cz + 0.4, vc('#8a5cff'));
      solid.box(2.6, 2.7, 1.1, cx, 3.3, dz - 0.75, vc('#3a3f52'));
      const [wx, wz] = mid(0.8);
      for (const s of [-1, 1]) solid.cyl(0.18, 0.18, 3, wx + Math.cos(an) * s, 0.4, wz - Math.sin(an) * s, vc('#8f98ac'), 6);
      solid.box(3, 0.9, 1, wx, 0, wz, vc('#2d3242'), an);
      // placa do portão
      solid.box(2.4, 1.6, 0.3, T - 7, 7.2, rz + 3, vc('#ffd34a'), Math.PI / 2);
    }
    // torre de controle
    {
      const x = 215;
      const z = -190;
      solid.lathe([[7.5, 0], [6, 6], [4.4, 22], [4.1, 44], [5.4, 50], [9, 54], [9.4, 56]], x, 0, z, W1, lite ? 12 : 24);
      glass.lathe([[8.6, 56], [10.2, 62]], x, 0, z, '#bfe4ff', lite ? 12 : 24);
      solid.lathe([[11.4, 61.8], [11.8, 62.6], [10.6, 63.6], [4, 64.4], [0.1, 64.6]], x, 0, z, vc('#8a5cff'), lite ? 12 : 24);
      solid.lathe([[9.6, 55.6], [10.8, 55.8], [10.8, 56.6], [8.6, 56.6]], x, 0, z, vc('#ff5cae'), lite ? 12 : 24);
      solid.cyl(0.12, 0.2, 12, x, 64, z, W2, 6);
      solid.box(34, 9, 22, x + 16, 0, z - 4, W2);
      glass.sharp(34.4, 3, 22.4, x + 16, 4, z - 4, '#ffffff');
    }
    // hangares com teto em arco e porta aberta
    HANG_Z.forEach((z, i) => {
      const col = [vc('#ff5cae'), vc('#8a5cff'), vc('#2fb6ff')][i];
      const n = lite ? 10 : 18;
      const arc: [number, number][] = [];
      for (let k = 0; k <= n; k++) arc.push([-41 + (82 * k) / n, 14 + Math.sin((k / n) * Math.PI) * 9]);
      const sh = new THREE.Shape([new THREE.Vector2(-41, 0), ...arc.map(([a, h]) => new THREE.Vector2(a, h)), new THREE.Vector2(41, 0), new THREE.Vector2(33, 0), new THREE.Vector2(33, 14.5), new THREE.Vector2(-33, 14.5), new THREE.Vector2(-33, 0)]);
      const front = new THREE.ExtrudeGeometry(sh, { depth: 2, bevelEnabled: false });
      front.rotateY(-Math.PI / 2);
      solid.geo(front, W1, 262, 0, z);
      // casca do teto
      const p: number[] = [];
      const ix: number[] = [];
      arc.forEach(([a, h]) => p.push(260, h + 0.4, z + a, 335, h + 0.4, z + a));
      for (let k = 0; k < n; k++) ix.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2, k * 2, k * 2 + 2, k * 2 + 1, k * 2 + 1, k * 2 + 2, k * 2 + 3);
      const rg = new THREE.BufferGeometry();
      rg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      rg.setIndex(ix);
      rg.computeVertexNormals();
      solid.geo(rg, col);
      for (const s of [-1, 1]) solid.sharp(75, 14.4, 1, 298, 0, z + s * 41, W2);
      solid.sharp(1, 20, 82, 335, 0, z, W2);
      solid.sharp(72, 0.1, 80, 299, 0.02, z, vc('#c4c8d2'));
      solid.sharp(0.6, 14, 14, 261, 0, z - 26, vc('#c9cfdb'));
      solid.sharp(0.6, 14, 14, 261, 0, z + 26, vc('#c9cfdb'));
    });
    // bombeiros, tanques, biruta, radar, localizador, placas
    solid.box(40, 9, 26, 215, 0, -330, vc('#ff5a4a'));
    for (let k = 0; k < 4; k++) solid.sharp(0.5, 6, 5.4, 194.8, 0, -339 + k * 6.2, vc('#f4f6fa'));
    for (let k = 0; k < 4; k++) solid.cyl(9, 9, 11, 420 + (k % 2) * 24, 0, 60 + Math.floor(k / 2) * 24, W1, lite ? 12 : 20), solid.cyl(1, 9, 2, 420 + (k % 2) * 24, 11, 60 + Math.floor(k / 2) * 24, W2, lite ? 12 : 20);
    solid.cyl(0.12, 0.16, 7, -70, -0.4, -380, vc('#ff7a3a'), 6);
    solid.cyl(3.2, 3.8, 12, -210, -0.5, -900, W1, 12);
    for (let k = -6; k <= 6; k++) solid.box(0.3, 3, 1.2, k * 3, 0, -RWY_LEN - 160, vc(k % 2 ? '#ff5a3a' : '#f4f6fa'));
    for (const z of conn) for (const [col, q] of [['#ffcf2e', 0], ['#22242c', 3.2]] as [string, number][]) solid.box(0.35, 1.3, 3, 46, 0.2, z + 14 + q, vc(col));
    // cerca
    if (tier > 0) for (let z = -3200; z < 1500; z += 40) for (const x of [-250, 610]) solid.sharp(0.15, 2.4, 40, x, -0.4, z, vc('#aab4c4'));
    // postes do pátio
    for (let z = TERM.z0; z <= TERM.z1; z += 92) solid.cyl(0.2, 0.32, 24, T - 15, 0, z + 30, W2, 6), solid.box(1.2, 0.5, 5, T - 15.6, 24, z + 30, vc('#fff6d8'));
    const solidM = keep(new THREE.MeshLambertMaterial({ vertexColors: true }));
    add(solid.build(), solidM, g, false, !lite);
    const gf = facade('glass');
    keep(gf.map);
    keep(gf.glow);
    const glassM = keep(new THREE.MeshLambertMaterial({ vertexColors: true, map: gf.map, emissive: '#ffffff', emissiveMap: gf.glow, emissiveIntensity: 0 }));
    this.glow.push(glassM);
    add(glass.build(), glassM);
    // letreiro
    const sg = new THREE.PlaneGeometry(74, 13.9);
    const signM = keep(new THREE.MeshBasicMaterial({ map: keep(signTex()), transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    const sign = add(sg, signM);
    sign.position.set(T - 26, 33, ZC);
    sign.rotation.y = -Math.PI / 2;
    // ---------- cidade ----------
    const city = new GeoBuilder();
    city.ao = false;
    city.bevel = 0;
    city.uvScale = 1 / 28;
    let seed = 5;
    const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
    const nB = [70, 130, 230, 300][tier];
    const cols = ['#f2e8dc', '#e8c9b4', '#d8d4e6', '#c6d6e8', '#f0d8a8', '#e6b8b0', '#dfe6ea', '#b8c4dc'];
    for (let i = 0; i < nB; i++) {
      const cx = i % 4 === 3 ? -1500 : 1500;
      const cz = i % 4 === 3 ? 1200 : -900;
      const a = rnd() * TAU;
      const r = Math.sqrt(rnd());
      const x = Math.round((cx + Math.cos(a) * r * 760) / 62) * 62;
      const z = Math.round((cz + Math.sin(a) * r * 1500) / 62) * 62;
      if (Math.abs(z + 757) < 40 && x > 0) continue;
      const h = 12 + rnd() * 26 + Math.pow(Math.max(0, 1 - r * 1.25), 1.6) * (i % 4 === 3 ? 40 : 130) * (0.4 + rnd());
      const w = 20 + rnd() * 22;
      const d = 20 + rnd() * 22;
      const c = vc(cols[Math.floor(rnd() * cols.length)]);
      city.sharp(w, h, d, x, -0.5, z, c);
      if (h > 60) city.sharp(w * 0.66, h * 0.22, d * 0.66, x, h - 0.5, z, c);
    }
    const cf = facade('city');
    keep(cf.map);
    keep(cf.glow);
    const cityM = keep(new THREE.MeshLambertMaterial({ vertexColors: true, map: cf.map, emissive: '#ffffff', emissiveMap: cf.glow, emissiveIntensity: 0 }));
    this.glow.push(cityM);
    add(city.build(), cityM);
    // casas e árvores
    const lam = keep(new THREE.MeshLambertMaterial({ vertexColors: true }));
    const nH = [60, 120, 220, 300][tier];
    const houses = new THREE.InstancedMesh(houseGeo(), lam, nH);
    const dirs = [[-1100, 3000], [1700, 2600], [-1500, -2600], [1300, -4400]];
    for (let i = 0; i < nH; i++) {
      const [cx, cz] = dirs[i % 4];
      const s = 9 + rnd() * 5;
      _m.compose(_p.set(Math.round((cx + (rnd() * 2 - 1) * 620) / 34) * 34, -0.5, Math.round((cz + (rnd() * 2 - 1) * 900) / 30) * 30), _q.setFromAxisAngle(UP, Math.round(rnd() * 4) * (Math.PI / 2)), _s.set(s, s * 0.8, s * 1.3));
      houses.setMatrixAt(i, _m);
      houses.setColorAt(i, new THREE.Color().setHSL(rnd(), 0.25, 0.86));
    }
    g.add(houses);
    const nT = [260, 480, 900, 1300][tier];
    const trees = new THREE.InstancedMesh(treeGeo(), lam, nT);
    for (let i = 0; i < nT; i++) {
      let x = 0;
      let z = 0;
      for (let k = 0; k < 14; k++) {
        const near = rnd() < 0.35;
        x = near ? (rnd() < 0.5 ? -330 - rnd() * 260 : 690 + rnd() * 160) : (rnd() * 2 - 1) * 4200;
        z = near ? -3400 + rnd() * 5600 : -5000 + rnd() * 10500;
        if (!(x > -310 && x < 685 && z > -3200 && z < 1700) && !(Math.abs(x) < 130 && z > 0) && !(x > 800 && x < 2300 && z > -2450 && z < 650)) break;
        x = -900 - rnd() * 1500;
      }
      const s = 6 + rnd() * 9;
      _m.compose(_p.set(x, -0.5, z), _q.setFromAxisAngle(UP, rnd() * TAU), _s.set(s, s * (0.8 + rnd() * 0.7), s));
      trees.setMatrixAt(i, _m);
      trees.setColorAt(i, new THREE.Color().setHSL(0.2 + rnd() * 0.16, 0.35, 0.72 + rnd() * 0.2));
    }
    g.add(trees);

    // ---------- vida ----------
    g.add(this.life);
    // aviões das outras companhias
    const liv = [LIVERIES[1], LIVERIES[2], LIVERIES[3], LIVERIES[5]].slice(0, tier < 1 ? 2 : tier < 2 ? 3 : 4);
    type Spot = [number, number, number]; // x, z, rumo (0 = nariz para -z; -90° = nariz para +x)
    const spots: Spot[] = [];
    const skip = tier < 1 ? [1, 3, 4, 6, 8] : [3, 8];
    GATE_Z.forEach((z, i) => {
      if (!skip.includes(i)) spots.push([GATE_X, z, -Math.PI / 2]);
    });
    spots.push([78, 20, Math.PI / 2 + 0.0]); // esperando para decolar, nariz para a pista
    spots.push([292, HANG_Z[1], Math.PI / 2]); // no hangar
    spots.push([200, HANG_Z[0] + 8, Math.PI / 2 + 0.5]);
    const per = liv.map((_, k) => spots.filter((_, i) => i % liv.length === k));
    const partsM = keep(new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 50, specular: '#3a4256' }));
    liv.forEach((l, k) => {
      const pk = buildParked(l, tier);
      keep(pk.map);
      const n = per[k].length + (k === 0 ? 1 : 0);
      const pa = new THREE.InstancedMesh(pk.paint, keep(new THREE.MeshPhongMaterial({ map: pk.map, shininess: 60, specular: '#3a4256' })), n);
      const pb = new THREE.InstancedMesh(pk.parts, partsM, n);
      per[k].forEach(([x, z, r], i) => {
        _m.compose(_p.set(x, 0, z), _q.setFromAxisAngle(UP, r), V1);
        pa.setMatrixAt(i, _m);
        pb.setMatrixAt(i, _m);
      });
      if (k === 0) this.taxi = { paint: pa, parts: pb, i: n - 1, z: -1900 };
      pa.frustumCulled = pb.frustumCulled = false;
      pa.castShadow = pb.castShadow = !lite;
      this.life.add(pa, pb);
    });
    // veículos: parados junto dos aviões + em rota
    const serv = mkPath([[T - 10, TERM.z0 - 44], [T - 10, TERM.z1 + 44], [T - 6, TERM.z1 + 44], [T - 6, TERM.z0 - 44]]);
    const ring = mkPath([[TAXI_X + 30, TERM.z1 + 30], [TAXI_X + 30, TERM.z0 - 30], [T - 10, TERM.z0 - 40], [T - 10, TERM.z1 + 30]]);
    const link = mkPath([[241, TERM.z1 + 30], [241, -290], [190, -290], [190, -80], [241, -80], [241, -290], [236, TERM.z1 + 30]]);
    const st = mkPath([[T + 70, -1480], [T + 70, 480], [T + 78, 480], [T + 78, -1480]]);
    const hwy = mkPath([[646, -4100], [646, 4100], [658, 4100], [658, -4100]]);
    const west = mkPath([[-286, -5100], [-286, 5100], [-278, 5100], [-278, -5100]]);
    const vm = keep(new THREE.MeshLambertMaterial({ vertexColors: true }));
    const addV = (k: VKind, still: Spot[], run: { path: Path; n: number; v: number; gap?: number }[], tint = false) => {
      const n = still.length + run.reduce((s, r) => s + r.n, 0);
      if (!n) return;
      const im = new THREE.InstancedMesh(vehicle(k, lite), vm, n);
      im.frustumCulled = false;
      im.castShadow = !lite && k !== 'car';
      still.forEach(([x, z, r], i) => im.setMatrixAt(i, _m.compose(_p.set(x, 0, z), _q.setFromAxisAngle(UP, r), V1)));
      let i = still.length;
      for (const r of run)
        for (let q = 0; q < r.n; q++) {
          this.movers.push({ mesh: im, i, path: r.path, d: (q + rnd() * 0.5) * (r.path.total / r.n), v: r.v * (0.9 + rnd() * 0.2), gap: 0 });
          if (tint) im.setColorAt(i, new THREE.Color(['#ff6a6a', '#ffffff', '#6ab0ff', '#ffd34a', '#3a4056', '#8adfa0', '#c9cfdb', '#ff9ad0'][q % 8]));
          i++;
        }
      this.life.add(im);
    };
    const at = GATE_Z.filter((_, i) => !skip.includes(i));
    addV('tug', at.filter((_, i) => i % 2 === 0).map((z): Spot => [GATE_X - 12, z + 8, 0.3]), [{ path: serv, n: lite ? 2 : 4, v: 5 }, { path: link, n: 1, v: 5 }]);
    addV('belt', at.map((z): Spot => [GATE_X + 5.4, z + 5.6, 0]), []);
    addV('fuel', at.filter((_, i) => i % 3 === 0).map((z): Spot => [GATE_X - 4, z + 14, Math.PI / 2]), [{ path: ring, n: 1, v: 7 }]);
    addV('cater', at.filter((_, i) => i % 3 === 1).map((z): Spot => [GATE_X - 4.5, z + 7.2, 0]), [{ path: serv, n: 1, v: 6 }]);
    addV('bus', [[T - 18, ZC + 30, 0]], [{ path: ring, n: 2, v: 8 }, { path: st, n: lite ? 1 : 3, v: 10 }]);
    addV('van', [[72, 38, Math.PI / 2]], [{ path: link, n: 2, v: 11 }, { path: ring, n: 1, v: 12 }]);
    addV('fire', [[188, -336, Math.PI / 2], [188, -324, Math.PI / 2]], []);
    addV('push', at.filter((_, i) => i % 4 === 2).map((z): Spot => [GATE_X + 24, z, Math.PI / 2]), []);
    const lot: Spot[] = [];
    for (let r = 0; r < 4; r++) for (let z = -1067; z < -455; z += 6) if (rnd() < (tier < 1 ? 0.25 : 0.62)) lot.push([T + 115 + r * 32, z + 0, Math.PI / 2]);
    addV('car', lot, [{ path: hwy, n: lite ? 26 : 60, v: 26 }, { path: west, n: lite ? 16 : 36, v: 23 }, { path: st, n: lite ? 4 : 9, v: 11 }], true);
    // carros do estacionamento coloridos
    const carM = this.life.children[this.life.children.length - 1] as THREE.InstancedMesh;
    lot.forEach((_, i) => carM.setColorAt(i, new THREE.Color(['#ff7a7a', '#f4f6fa', '#7ab8ff', '#ffe07a', '#4a5168', '#9ae6b0', '#c9cfdb'][Math.floor(rnd() * 7)])));
    // pessoal de pista
    for (const z of at) this.crewAt.push([GATE_X + 25, z + 5, Math.PI / 2, 0], [GATE_X + 3, z + 9, 2.4, 1]);
    this.crewAt.push([58, 8, -Math.PI / 2, 0], [58, 31, -Math.PI / 2 - 0.3, 0], [-31, -96, -Math.PI / 2, 2], [-32, -99, -Math.PI / 2, 2], [36, -118, Math.PI / 2, 2], [37, -121.5, Math.PI / 2, 2], [170, 72, 2, 1]);
    this.crew = new THREE.InstancedMesh(marshal(), lam, this.crewAt.length);
    this.crew.frustumCulled = false;
    this.crew.castShadow = !lite;
    this.life.add(this.crew);
    // radar giratório e biruta
    const rb = new GeoBuilder();
    rb.ao = false;
    rb.bevel = 0;
    rb.sharp(9, 3, 0.4, 0, 0, 0, vc('#ff7a3a'), 0, -0.25);
    rb.sharp(0.5, 1.4, 2, 0, -0.4, 0.8, vc('#8f98ac'));
    this.radar = add(rb.build(), solidM, this.life);
    this.radar.position.set(-210, 12.4, -900);
    const wb = new GeoBuilder();
    wb.ao = false;
    wb.bevel = 0;
    for (let k = 0; k < 5; k++) wb.lathe([[0.62 - k * 0.09, k * 0.8], [0.53 - k * 0.09, k * 0.8 + 0.8]], 0, 0, 0, vc(k % 2 ? '#ffffff' : '#ff5a2a'), 10, Math.PI / 2);
    this.sock = add(wb.build(), keep(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), this.life);
    this.sock.position.set(-70, 6.5, -380);
    // sombra-mancha
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(256 / 6, 256 / 4.6), keep(new THREE.MeshBasicMaterial({ map: keep(blobTex()), transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -9, polygonOffsetUnits: -18 })));
    this.blob.geometry.rotateX(-Math.PI / 2);
    this.blob.geometry.translate(0, 0, 256 / 4.6 / 2 - 48 / 4.6 - 17);
    this.blob.renderOrder = 2;
    this.blob.visible = false;
  }

  /** near = perto o bastante para a vida do pátio valer o custo; dusk 0..1 acende as janelas */
  update(dt: number, near: boolean, dusk: number, wind: number, windDir: number): void {
    this.life.visible = near;
    for (const m of this.glow) m.emissiveIntensity = clamp((dusk - 0.45) * 1.1, 0, 0.5);
    if (!near) return;
    this.t += dt;
    const o = { x: 0, z: 0 };
    const o2 = { x: 0, z: 0 };
    const dirty = new Set<THREE.InstancedMesh>();
    for (const m of this.movers) {
      m.d += m.v * dt;
      onPath(m.path, m.d, o);
      onPath(m.path, m.d + 3.5, o2);
      const r = Math.atan2(-(o2.x - o.x), -(o2.z - o.z));
      m.mesh.setMatrixAt(m.i, _m.compose(_p.set(o.x, 0, o.z), _q.setFromAxisAngle(UP, r), V1));
      dirty.add(m.mesh);
    }
    for (const m of dirty) m.instanceMatrix.needsUpdate = true;
    // um avião taxiando até a cabeceira (e recomeça lá do fundo)
    const tx = this.taxi;
    if (tx) {
      tx.z += dt * 9 * clamp((-70 - tx.z) / 60, 0, 1);
      if (tx.z > -72) tx.z = -2450;
      _m.compose(_p.set(TAXI_X, 0, tx.z), _q.setFromAxisAngle(UP, Math.PI), V1);
      tx.paint.setMatrixAt(tx.i, _m);
      tx.parts.setMatrixAt(tx.i, _m);
      tx.paint.instanceMatrix.needsUpdate = tx.parts.instanceMatrix.needsUpdate = true;
    }
    // acenos do pessoal
    this.crewAt.forEach(([x, z, r, kind], i) => {
      const a = this.t * (kind === 2 ? 5 : 3) + i * 1.7;
      const hop = kind === 2 ? Math.abs(Math.sin(a)) * 0.35 : Math.abs(Math.sin(a)) * 0.06;
      _q.setFromEuler(_e.set(0, r + Math.sin(a * 0.4) * 0.25, Math.sin(a) * (kind === 1 ? 0.04 : 0.16)));
      this.crew.setMatrixAt(i, _m.compose(_p.set(x, hop, z), _q, _s.setScalar(1.25)));
    });
    this.crew.instanceMatrix.needsUpdate = true;
    this.radar.rotation.y = this.t * 1.6;
    this.sock.rotation.set(lerp(1.1, 0.12, clamp(Math.abs(wind) / 9, 0, 1)) + Math.sin(this.t * 5) * 0.05, windDir + Math.sin(this.t * 1.3) * 0.12, 0, 'YXZ');
  }
  dispose(): void {
    for (const j of this.junk) j.dispose();
  }
}
const _e = new THREE.Euler();

/* ============================================================
 *  RADAR — poste com câmera, placa de limite 200 m antes, faixa pintada no chão e flash quando pega alguém acima do
 *  limite. Lugares por semente, longe de cidade, posto e ponte.
 *    const r = new Radars(road, grupo, (s) => limite km/h);  r.next(s) → [metros, limite] | null
 *    r.step(dt, s, kmh) → excesso (km/h) no momento em que foi fotografado, senão 0
 * ============================================================ */
import * as THREE from 'three';
import { S, solidMat } from '../model/mats';
import { geom, type Mb } from '../model/mb';
import { retro } from './retro';
import { HALF, type Road } from './road';
import type { Solids } from './solids';

const O = [0, 0, 0, 0, 0];
/** poste no acostamento da direita e distância da placa até ele */
const LAT = -(HALF + 1.7);
const AHEAD = 200;
/** tolerância antes de multar: até 100 km/h são 7 km/h (via de 60 multa quem passa de 67) */
export const SLACK = 7;

let sheet: THREE.MeshLambertMaterial | null = null;
/** folha: limites 40, 60 e 80 (redondos) e a placa amarela de fiscalização */
const LIMS = [40, 50, 60, 80];
function sheetMat(): THREE.MeshLambertMaterial {
  if (sheet) return sheet;
  const c = document.createElement('canvas');
  c.width = 1280;
  c.height = 256;
  const x = c.getContext('2d')!;
  LIMS.forEach((n, i) => {
    const cx = i * 256 + 128;
    x.fillStyle = '#f7f4ee';
    x.fillRect(i * 256, 0, 256, 256);
    x.lineWidth = 34;
    x.strokeStyle = '#c8201a';
    x.beginPath();
    x.arc(cx, 128, 106, 0, 7);
    x.stroke();
    x.fillStyle = '#17181b';
    x.font = '800 118px system-ui, sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(String(n), cx, 122);
    x.font = '700 30px system-ui, sans-serif';
    x.fillText('km/h', cx, 186);
  });
  // câmera em traço preto sobre amarelo
  x.fillStyle = '#f2b81b';
  x.fillRect(1024, 0, 256, 256);
  x.strokeStyle = x.fillStyle = '#17181b';
  x.lineWidth = 12;
  x.strokeRect(1038, 14, 228, 228);
  x.beginPath();
  x.roundRect(1072, 84, 110, 66, 12);
  x.fill();
  x.beginPath();
  x.moveTo(1186, 104);
  x.lineTo(1228, 82);
  x.lineTo(1228, 152);
  x.lineTo(1186, 130);
  x.fill();
  x.fillRect(1120, 150, 14, 48);
  x.fillStyle = '#f2b81b';
  x.beginPath();
  x.arc(1104, 117, 17, 0, 7);
  x.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return (sheet = retro(new THREE.MeshLambertMaterial({ map: t })));
}
const pole = (b: Mb): void => {
  b.use([0.45, 0.7, 0.14, 0.1], 0xa9aeb0).cyl(0.075, 5.1, 'y', 0, 2.55, 0, 18, 0.004, 0.06);
  b.use(S.paintMatte, 0x9ba0a2).box(0.34, 0.05, 0.34, 0, 0.03, 0, 0.012);
  for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.use(S.chrome, 0xb9bfc5).cyl(0.016, 0.05, 'y', i * 0.12, 0.07, j * 0.12, 8, 0.002);
  // caixa de comando no meio do poste, com tampa e tubo
  b.use([0.5, 0.1, 0.14, 0.1], 0xd8dcdc).box(0.36, 0.52, 0.22, 0, 1.5, -0.17, 0.02);
  b.use([0.5, 0.1, 0.1, 0], 0xb8bdbe).box(0.3, 0.44, 0.012, 0, 1.5, -0.285, 0.008);
  b.use(S.rubber, 0x1b1c1e).cyl(0.018, 0.9, 'y', 0.09, 2.2, -0.05, 8, 0);
  // braço sobre a faixa com duas câmeras e o refletor
  b.use([0.45, 0.7, 0.14, 0.1], 0xa9aeb0).tube([[0, 4.86, 0], [0.4, 5.08, 0], [1.4, 5.16, 0], [2.9, 5.18, 0]], 0.042, 12, 6);
  for (const x of [1.35, 2.6])
    b.at(x, 5.02, 0, () => {
      b.use([0.45, 0.1, 0.12, 0.1], 0xe9ecec).box(0.17, 0.17, 0.42, 0, 0, 0, 0.03);
      b.use([0.45, 0.1, 0.1, 0], 0xd3d8d8).box(0.21, 0.02, 0.5, 0, 0.1, -0.02, 0.008);
      b.use([0.12, 0, 0.1, 0], 0x0b0d10).cyl(0.058, 0.03, 'z', 0, 0, -0.215, 18, 0.004);
      b.use(S.chrome, 0x8a9096).bar([0, 0.09, 0], [0, 0.18, 0], 0.016, 8);
    }, -0.2);
  b.use([0.4, 0.1, 0.12, 0.1], 0x2a2d31).box(0.34, 0.2, 0.12, 2.0, 5.02, 0, 0.02, -0.2);
  b.use([0.1, 0, 0.1, 0], 0xdfe9f2).box(0.3, 0.16, 0.012, 2.0, 5.008, -0.062, 0.006, -0.2);
};
const post = (b: Mb): void => {
  b.use([0.45, 0.7, 0.14, 0.1], 0xa9aeb0).cyl(0.032, 3, 'y', 0, 1.5, 0.05, 14, 0.004);
  b.use(S.paintMatte, 0x9ba0a2).box(0.5, 0.05, 0.05, 0, 2.55, 0.03, 0.006).box(0.5, 0.05, 0.05, 0, 1.75, 0.03, 0.006);
};
/** lombada eletrônica: totem amarelo com o painel que mostra a velocidade de quem vem */
const totem = (b: Mb): void => {
  b.use(S.paintMatte, 0x9ba0a2).box(1.1, 0.08, 0.5, 0, 0.04, 0, 0.015);
  b.use([0.5, 0.1, 0.14, 0.1], 0xe8b21c).box(0.92, 2.5, 0.34, 0, 1.3, 0, 0.05);
  b.use([0.35, 0.1, 0.12, 0.05], 0x121417).box(0.8, 0.62, 0.03, 0, 2.12, -0.165, 0.012);
  b.use([0.12, 0, 0.1, 0], 0x0b0d10).cyl(0.07, 0.04, 'z', -0.2, 1.52, -0.175, 18, 0.004).cyl(0.045, 0.04, 'z', 0.2, 1.52, -0.175, 16, 0.004);
  b.use([0.5, 0.1, 0.1, 0], 0x17181b);
  for (let i = 0; i < 4; i++) b.box(0.8, 0.08, 0.012, 0, 0.35 + i * 0.22, -0.172, 0.004);
};
let led: { x: CanvasRenderingContext2D; t: THREE.CanvasTexture; m: THREE.MeshBasicMaterial; n: string } | null = null;
/** o número aceso (um só basta: nunca há duas lombadas à vista) */
function painel(txt: string, cor: string): THREE.MeshBasicMaterial {
  if (!led) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 192;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    led = { x: c.getContext('2d')!, t, m: new THREE.MeshBasicMaterial({ map: t }), n: '' };
  }
  if (led.n !== txt + cor) {
    led.n = txt + cor;
    const { x } = led;
    x.fillStyle = '#08090b';
    x.fillRect(0, 0, 256, 192);
    x.fillStyle = cor;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = "800 168px 'Barlow SC', system-ui, sans-serif";
    x.fillText(txt, 128, 104, 240);
    led.t.needsUpdate = true;
  }
  return led.m;
}
/** placa: `w` larga, redonda ou quadrada, com o quadro i da folha; de frente para quem vem (−z) */
function plate(i: number, y: number, w: number, round: boolean): THREE.BufferGeometry {
  const n = round ? 28 : 4;
  const pos: number[] = [0, y, 0];
  const uv: number[] = [(i + 0.5) / 5, 0.5];
  const nor: number[] = [0, 0, -1];
  const idx: number[] = [];
  for (let k = 0; k <= n; k++) {
    const a = ((k + 0.5) / n) * Math.PI * 2;
    const r = round ? 0.5 : Math.SQRT1_2;
    const [px, py] = [Math.cos(a) * r, Math.sin(a) * r];
    pos.push(-px * w, y + py * w, 0);
    uv.push((i + 0.5 + px * (round ? 0.96 : 0.99)) / 5, 0.5 + py * (round ? 0.96 : 0.99));
    nor.push(0, 0, -1);
    if (k < n) idx.push(0, k + 1, k + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
export interface Spot {
  s: number;
  limit: number;
}
/** no mapa grande o poste fica em trecho reto: na curva ele está justamente onde o caminhão escapa */
const reta = (road: Road, s: number): boolean => {
  for (let d = -110; d <= 60; d += 17) if (Math.abs((road.sample(s + d, O), O[4])) > 1 / 520) return false;
  return true;
};
/** lugares por semente: um a cada 1,4–2,2 km, fora de cidade, pátio, posto e ponte */
export function radarSpots(road: Road, limit: (s: number) => number): Spot[] {
  const out: Spot[] = [];
  const free = (s: number) => !road.plan?.look?.piso?.(s) && road.stops.every((q) => Math.abs(q.s - s) > (q.half ?? 45) + 60) && road.bridges.every((b) => s < b.s0 - 40 || s > b.s1 + 40) && (!road.plan || reta(road, s));
  let h = (road.seed ^ 0x5bd1e995) >>> 0;
  const rnd = () => ((h = (Math.imul(h, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let s = 760 + rnd() * 400; s < road.L - 520; s += 1400 + rnd() * 800) {
    let q = s;
    for (let k = 0; k < (road.plan ? 26 : 14) && !free(q); k++) q += 45;
    if (!free(q) || q > road.L - 460 || (out.length && q - out[out.length - 1].s < 900)) continue;
    out.push({ s: Math.round(q), limit: limit(q) });
  }
  return out;
}
export class Radars {
  readonly spots: Spot[];
  private roots: THREE.Group[] = [];
  private light: THREE.Mesh;
  private t = 0;
  private was: number;
  constructor(
    private road: Road,
    group: THREE.Object3D,
    limit: (s: number) => number,
    solids: Solids | null,
    from: number,
  ) {
    this.was = from;
    this.spots = radarSpots(road, limit);
    const gp = geom(pole, 0);
    const gs = geom(post, 0);
    const gt = geom(totem, 0);
    const band = new THREE.MeshLambertMaterial({ color: 0xf1efe6, transparent: true, opacity: 0.86, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    this.spots.forEach((q, vez) => {
      const g = new THREE.Group();
      const put = (o: THREE.Object3D, s: number, lat: number, volta = false) => {
        road.sample(s, O);
        o.position.set(O[0] + Math.cos(O[3]) * lat, road.ground(s, lat, O[1]), O[2] - Math.sin(O[3]) * lat);
        o.rotation.y = O[3] + (volta ? Math.PI : 0);
        g.add(o);
        return o;
      };
      // um poste e um aviso para cada sentido; a cada três, em vez do poste, a lombada eletrônica com painel
      const tela = vez % 3 === 1;
      const i = Math.max(0, LIMS.indexOf(q.limit));
      for (const volta of [false, true]) {
        const w = volta ? -1 : 1;
        const p = new THREE.Group();
        const corpo = new THREE.Mesh(tela ? gt : gp, solidMat());
        corpo.castShadow = true;
        p.add(corpo);
        if (tela) {
          const v = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.54), painel('--', '#ffb52e'));
          v.position.set(0, 2.12, -0.184);
          v.rotation.y = Math.PI;
          p.add(v, new THREE.Mesh(plate(i, 2.95, 0.62, true), sheetMat()));
        }
        put(p, q.s, LAT * w, volta);
        const sign = new THREE.Group();
        sign.add(new THREE.Mesh(gs, solidMat()), new THREE.Mesh(plate(i, 2.55, 0.78, true), sheetMat()), new THREE.Mesh(plate(4, 1.75, 0.66, false), sheetMat()));
        put(sign, q.s - AHEAD * w, -(HALF + 1.2) * w, volta);
      }
      // faixas no chão, três riscos que atravessam a pista logo antes da câmera
      const pos: number[] = [];
      const idx: number[] = [];
      for (const d of [0, 1.1, 2.2])
        for (let k = 0; k < 8; k++) {
          const l0 = -3.65 + k * 0.9125;
          const a = pos.length / 3;
          for (const [s, l] of [[q.s - 9 + d, l0], [q.s - 9 + d, l0 + 0.9125], [q.s - 8.6 + d, l0 + 0.9125], [q.s - 8.6 + d, l0]]) {
            road.sample(s, O);
            pos.push(O[0] + Math.cos(O[3]) * l, road.ground(s, l, O[1]) + 0.012, O[2] - Math.sin(O[3]) * l);
          }
          idx.push(a, a + 2, a + 1, a, a + 3, a + 2);
        }
      const bg = new THREE.BufferGeometry();
      bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      bg.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
      bg.setIndex(idx);
      band.side = THREE.DoubleSide;
      g.add(new THREE.Mesh(bg, band));
      g.visible = false;
      group.add(g);
      this.roots.push(g);
      for (const [at, lat, r] of [[q.s, LAT, tela ? 0.4 : 0.14], [q.s, -LAT, tela ? 0.4 : 0.14], [q.s - AHEAD, -(HALF + 1.2), 0.08], [q.s + AHEAD, HALF + 1.2, 0.08]]) {
        road.sample(at, O);
        solids?.add(O[0] + Math.cos(O[3]) * lat, O[2] - Math.sin(O[3]) * lat, O[3], r, r, at);
      }
    });
    this.light = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, map: glow() }));
    this.light.visible = false;
    group.add(this.light);
  }
  /** o próximo à frente: metros que faltam e o limite dele */
  next(s: number, reach = 700): [number, number] | null {
    for (const q of this.spots) if (q.s > s - 4 && q.s - s < reach) return [Math.max(0, q.s - s), q.limit];
    return null;
  }
  step(dt: number, s: number, kmh: number, cam: THREE.Camera): number {
    let over = 0;
    this.spots.forEach((q, i) => {
      this.roots[i].visible = q.s - s < 620 && s - q.s < 260;
      if (i % 3 === 1 && Math.abs(q.s - s) < 200) {
        // o painel lê quem está chegando: verde dentro do limite, vermelho acima
        const lendo = q.s - s < 90 && s < q.s + 12 && kmh > 1;
        painel(lendo ? String(Math.round(kmh)) : '--', !lendo ? '#ffb52e' : kmh > q.limit ? '#ff3b2a' : '#4dff6a');
      }
      if (this.was < q.s && s >= q.s && s - this.was < 40 && kmh > q.limit + SLACK) {
        over = kmh - q.limit;
        this.road.sample(q.s, O);
        this.light.position.set(O[0] + Math.cos(O[3]) * (LAT + 2), this.road.ground(q.s, LAT, O[1]) + 5, O[2] - Math.sin(O[3]) * (LAT + 2));
        this.t = 0.34;
      }
    });
    this.was = s;
    this.t = Math.max(0, this.t - dt);
    // dois estouros curtos
    const k = this.t > 0.26 ? 1 : this.t > 0.18 ? 0 : this.t / 0.18;
    this.light.visible = k > 0.01;
    if (this.light.visible) {
      (this.light.material as THREE.MeshBasicMaterial).opacity = k;
      this.light.quaternion.copy(cam.quaternion);
    }
    return over;
  }
  /** a origem do desenho andou (ver RoadWorld.shift) */
  shift(dx: number, dz: number): void {
    for (const g of this.roots) {
      g.position.x -= dx;
      g.position.z -= dz;
    }
  }
  dispose(): void {
    for (const g of this.roots) g.removeFromParent();
    this.light.removeFromParent();
    this.light.geometry.dispose();
    (this.light.material as THREE.Material).dispose();
  }
}
let gl: THREE.CanvasTexture | null = null;
function glow(): THREE.CanvasTexture {
  if (gl) return gl;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, '#fff');
  g.addColorStop(0.2, 'rgba(235,244,255,.7)');
  g.addColorStop(1, 'rgba(220,235,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return (gl = new THREE.CanvasTexture(c));
}

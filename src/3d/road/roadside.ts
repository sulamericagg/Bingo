/* ============================================================
 *  GARIMPO — beira da estrada: guarda-corpo de aço, ponte de concreto, balizador, placas,
 *  rede elétrica, mata, moita, capim e pedra. Uma malha por pedaço para o que é fixo;
 *  árvore e moita vão para o campo com níveis e cartaz (src/3d/nature + src/3d/vis).
 * ============================================================ */
import * as THREE from 'three';
import type { SkyLight } from '../gfx/sky';
import type { Tier } from '../../core/quality';
import { BlobShadows, Forest, GrassField, hash3, natureFern, natureMat, natureQ, natureBoulder, setNatureSoil, natureTuft, vnoise2 } from '../nature';
import { geom, Mb, type P3 } from '../model/mb';
import { S, solidMat } from '../model/mats';
import { PECA, type Put, type RoadLook } from './look';
import { EDGE, type FarLand, nearRiver, woodsAt } from './ground';
import { type Sol, solDe, Sombra } from './sombra';
import { type Belt, beltOf, carpet, type Crop, cropGeo, CROP0, CROP1, CROPS, FIELD } from './belts';
import { DS, HALF, RAIL_LAT, RAMP_LEN, RIVER_Y, type Road, SHOULDER } from './road';

const O = [0, 0, 0, 0, 0];
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

/** ponto (lado, altura sobre o eixo da pista) em s */
function at(road: Road, s: number, lat: number, y: number): P3 {
  road.sample(s, O);
  return [O[0] + Math.cos(O[3]) * lat, O[1] + y, O[2] - Math.sin(O[3]) * lat];
}

/** perfil varrido ao longo da pista: pts = [lado, altura][] */
function run(b: Mb, road: Road, s0: number, s1: number, pts: [number, number][], step: number, o: { crease?: number; flip?: boolean; lift?: (s: number) => number; ground?: boolean } = {}): void {
  const n = Math.max(1, Math.ceil((s1 - s0) / step));
  b.surf(
    (u, v) => {
      const s = s0 + (s1 - s0) * u;
      const p = pts[Math.round(v * (pts.length - 1))];
      road.sample(s, O);
      const y = (o.ground ? road.terrain(s, p[0], O[1]) - O[1] : 0) + p[1] + (o.lift?.(s) ?? 0);
      return at(road, s, p[0], y);
    },
    n,
    pts.length - 1,
    { crease: o.crease ?? 32, flip: o.flip },
  );
}

/** lâmina em W do guarda-corpo (lado +): [afastamento para a pista, altura] */
const WB: [number, number][] = [[0.0, 0.16], [0.075, 0.135], [0.08, 0.1], [0.01, 0.05], [0.0, 0.0], [0.01, -0.05], [0.08, -0.1], [0.075, -0.135], [0.0, -0.16]];

/** tudo que é fixo no pedaço [s0, s1): uma geometria */
export function structures(road: Road, s0: number, s1: number, tier: Tier): THREE.BufferGeometry | null {
  const lvl = tier >= 2 ? 0 : 1;
  let any = false;
  const g = geom(
    (b) => {
      // ---- guarda-corpo ----
      for (const r of road.rails) {
        if (r.madeira) continue;
        const a = Math.max(s0, r.s0);
        const z = Math.min(s1, r.s1);
        if (z - a < 0.5) continue;
        any = true;
        const sg = r.side;
        // a ponta deita e entra no chão
        const lift = (s: number) => -0.62 * (1 - Math.min(1, (s - r.s0) / 7)) - 0.62 * (1 - Math.min(1, (r.s1 - s) / 7));
        const gy = (s: number) => {
          road.sample(s, O);
          return road.terrain(s, sg * RAIL_LAT, O[1]) - O[1];
        };
        b.use([0.4, 0.75, 0.16, 0.1], 0xaab0b4);
        run(b, road, a, z, WB.map(([d, y]) => [sg * (RAIL_LAT - d), y + 0.62]), 2, { crease: 55, flip: sg < 0, lift: (s) => lift(s) + gy(s) });
        run(b, road, a, z, WB.map(([d, y]) => [sg * (RAIL_LAT - d + 0.012), y + 0.62]), 4, { crease: 55, flip: sg > 0, lift: (s) => lift(s) + gy(s) });
        for (let s = Math.ceil(a / 4) * 4; s < z; s += 4) {
          const p = at(road, s, sg * (RAIL_LAT + 0.1), gy(s) + lift(s) * 0.9);
          b.use([0.5, 0.6, 0.2, 0.1], 0x8e9498).at(p[0], p[1], p[2], (q) => {
            q.box(0.1, 1.3, 0.06, 0, 0.1, 0, 0.008);
            q.box(0.12, 0.2, 0.05, -sg * 0.06, 0.62, 0, 0.008);
          }, 0, O[3]);
          if (Math.round(s / 4) % 2 === 0)
            b.light(sg > 0 ? 0xffc23a : 0xff4a30, 0.25).at(p[0], p[1], p[2], (q) => q.box(0.012, 0.07, 0.1, -sg * 0.185, 0.62, 0, 0.004), 0, O[3]);
        }
      }
      // ---- balizador (só onde não há guarda-corpo) ----
      for (let s = Math.ceil(s0 / 32) * 32; s < s1; s += 32) {
        if (s < 40 || road.plan?.look?.piso?.(s) || road.stopAt(s, 60) || road.bridgeAt(s) || (road.plan && road.stops.some((q) => Math.abs(q.s - s) < (q.half ?? 45) + 12))) continue;
        for (const sg of [1, -1]) {
          if (road.rails.some((r) => r.side === sg && s > r.s0 - 3 && s < r.s1 + 3)) continue;
          if (road.rampAt(s, sg * (SHOULDER + 0.6)) >= 0) continue;
          any = true;
          road.sample(s, O);
          const gy = road.terrain(s, sg * 7.15, O[1]) - O[1];
          const p = at(road, s, sg * 7.15, gy);
          const tilt = (hash3(s, sg, 3) - 0.5) * 0.14;
          b.at(p[0], p[1], p[2], (q) => {
            q.use(S.plastic, 0xe9e7df).box(0.11, 0.95, 0.045, 0, 0.42, 0, 0.018);
            q.use(S.plastic, 0x17181a).box(0.114, 0.2, 0.049, 0, 0.72, 0, 0.018);
            q.light(sg > 0 ? 0xffffff : 0xffb02e, 0.3).box(0.05, 0.12, 0.056, 0, 0.72, 0, 0.006);
          }, tilt, O[3], tilt * 0.6);
        }
      }
      // ---- meio-fio pintado nas pontas e no fundo dos pátios, e na beira da calçada da cidade ----
      if (road.plan)
        for (const st of road.stops) {
          const h = st.half ?? 45;
          if (st.kind === 'trevo' || st.s + h < s0 || st.s - h > s1) continue;
          const town = st.kind === 'town';
          const back = HALF + (town ? 0 : (st.deep ?? 20)) + 0.6;
          for (const sg of town ? [1, -1] : [st.side]) {
            const line = (a: number, z: number, l0: number, l1: number, n: number) => {
              for (let i = 0; i < n; i++) {
                const s = a + ((z - a) * (i + 0.5)) / n;
                if (s < s0 || s >= s1) continue;
                const lat = sg * (l0 + ((l1 - l0) * (i + 0.5)) / n);
                road.sample(s, O);
                const y = road.terrain(s, lat, O[1]) - O[1];
                const p = at(road, s, lat, y);
                const L = Math.hypot(z - a, l1 - l0) / n;
                any = true;
                b.use(S.concrete, i % 2 ? 0xe9e5d8 : town ? 0xd9d4c6 : 0xe0b21c);
                b.at(p[0], p[1], p[2], (q) => q.box(l1 === l0 ? 0.16 : L, 0.34, l1 === l0 ? L : 0.16, 0, 0.0, 0, 0.03), 0, O[3]);
              }
            };
            if (town) line(st.s - h + 8, st.s + h - 8, HALF + 3.4, HALF + 3.4, Math.round((h * 2 - 16) / 2));
            else {
              line(st.s - h + 6, st.s + h - 6, back, back, Math.round((h * 2 - 12) / 2));
              for (const e of [-1, 1]) line(st.s + e * (h - 1), st.s + e * (h - 1) + 0.001, HALF + 5, back, Math.round((back - HALF - 5) / 2));
            }
          }
        }
      // ---- marco de quilômetro ----
      for (let s = Math.ceil(Math.max(1, s0) / 1000) * 1000; s < s1; s += 1000) {
        any = true;
        const p = at(road, s, -7.6, -0.3);
        b.use(S.concrete, 0xd8d3c6).at(p[0], p[1], p[2], (q) => q.box(0.34, 0.8, 0.14, 0, 0.35, 0, 0.05), 0, O[3]);
      }
      // ---- pontes ----
      for (const br of road.bridges) {
        if (br.feitio) continue;
        const a = Math.max(s0, br.s0 - 5);
        const z = Math.min(s1, br.s1 + 5);
        if (z - a > 0.5) {
          any = true;
          const T = HALF + 0.35;
          const E = T + 0.5;
          for (const sg of [1, -1]) {
            // barreira de concreto com pé inclinado
            b.use(S.concrete, 0xb9b3a4);
            run(b, road, a, z, ([[T - 0.12, 0.0], [T, 0.1], [T + 0.13, 0.32], [T + 0.19, 0.82], [T + 0.21, 0.86], [T + 0.37, 0.86], [T + 0.4, 0.82], [T + 0.42, 0.02], [E, 0.0], [E, -0.3], [E - 0.06, -0.36], [T - 0.5, -0.42]] as [number, number][]).map(([x, y]) => [sg * x, y]), 4, { crease: 30, flip: sg < 0 });
            // cano de cima e pés
            b.use([0.42, 0.8, 0.14, 0], 0xa4abb0);
            b.tube(Array.from({ length: Math.max(2, Math.ceil((z - a) / 4) + 1) }, (_, i) => at(road, Math.min(z, a + i * 4), sg * (T + 0.29), 1.17)), 0.045, 8, 1);
            for (let s = Math.ceil(a / 4) * 4; s < z; s += 4) {
              const p = at(road, s, sg * (T + 0.29), 1.0);
              b.at(p[0], p[1], p[2], (q) => q.box(0.03, 0.32, 0.1, 0, 0, 0, 0.006), 0, O[3]);
            }
          }
          // longarinas e laje por baixo
          b.use(S.concrete, 0x9c968a);
          // a laje entra por baixo da mureta: sem fresta entre as duas
          run(b, road, a, z, [[E - 0.08, -0.22], [E - 0.1, -0.34], [HALF - 0.1, -0.44], [-HALF + 0.1, -0.44], [-E + 0.1, -0.34], [-E + 0.08, -0.22]], 8, { flip: true });
          run(b, road, a, z, [[E - 0.1, -0.34], [HALF - 0.1, -0.44], [-HALF + 0.1, -0.44], [-E + 0.1, -0.34]], 8, {});
          for (const x of [-4.2, -1.4, 1.4, 4.2])
            run(b, road, a, z, [[x + 0.28, -0.4], [x + 0.22, -1.45], [x + 0.36, -1.6], [x + 0.36, -1.78], [x - 0.36, -1.78], [x - 0.36, -1.6], [x - 0.22, -1.45], [x - 0.28, -0.4]], 8, { crease: 28 });
          // juntas de dilatação
          b.use(S.rubber, 0x1c1c1e);
          for (const s of [br.s0, br.s1]) if (s >= s0 && s < s1) {
            const p = at(road, s, 0, 0.035);
            b.at(p[0], p[1], p[2], (q) => q.box(T * 2 - 0.3, 0.05, 0.12, 0, 0, 0, 0.004), 0, O[3]);
          }
        }
        // encontros (parede e alas) e pilares
        for (const [s, d] of [[br.s0 - 1, 1], [br.s1 + 1, -1]] as const) {
          if (s < s0 || s >= s1) continue;
          const p = at(road, s, 0, 0);
          b.use(S.concrete, 0xa39d90).at(p[0], p[1], p[2], (q) => {
            q.box(HALF * 2 + 1.5, 4.6, 1.1, 0, -2.75, 0, 0.05);
            for (const sg of [1, -1]) q.box(0.45, 3.4, 5.2, sg * (HALF + 0.75), -2.1, -d * 2.6, 0.05);
            q.box(HALF * 2 + 0.6, 0.35, 1.6, 0, -1.95, d * 0.5, 0.05);
          }, 0, O[3]);
        }
        const nP = Math.max(1, Math.round((br.s1 - br.s0) / 24) - 1);
        for (let i = 1; i <= nP; i++) {
          const s = br.s0 + ((br.s1 - br.s0) * i) / (nP + 1);
          if (s < s0 || s >= s1) continue;
          const p = at(road, s, 0, 0);
          b.use(S.concrete, 0x9f998c).at(p[0], p[1], p[2], (q) => {
            q.box(10.6, 1.0, 1.5, 0, -2.28, 0, 0.12);
            for (const x of [-3.4, 3.4]) q.lathe([[0.62, -2.7], [0.62, -9.2], [0.95, -9.4], [0.95, -11]], 'y', x, 0, 0, tier >= 2 ? 18 : 10);
            // marca d'água da cheia
            q.use(S.concrete, 0x5e5748);
            for (const x of [-3.4, 3.4]) q.lathe([[0.628, -RIVER_Y + 0.55], [0.63, -RIVER_Y + 0.4], [0.63, -RIVER_Y - 1.2]], 'y', x, 0, 0, tier >= 2 ? 18 : 10);
          }, 0, O[3]);
        }
      }
    },
    lvl,
    0.05,
  );
  if (!any) {
    g.dispose();
    return null;
  }
  return g;
}

/* ------------------------------ placas ------------------------------ */
type Face = 'curvaE' | 'curvaD' | 'v80' | 'v60' | 'bicho' | 'ponte' | 'declive';
const FACE: Face[] = ['curvaE', 'curvaD', 'v80', 'v60', 'bicho', 'ponte', 'declive'];
let faceMat: THREE.MeshLambertMaterial | null = null;
function faces(): THREE.MeshLambertMaterial {
  if (faceMat) return faceMat;
  const N = 256;
  const c = document.createElement('canvas');
  c.width = N * 4;
  c.height = N * 2;
  const x = c.getContext('2d')!;
  const rr = (r: number, i: number, fill: string) => {
    x.fillStyle = fill;
    x.beginPath();
    x.roundRect(-r + i, -r + i, (r - i) * 2, (r - i) * 2, 22 - i * 0.6);
    x.fill();
  };
  FACE.forEach((f, i) => {
    x.save();
    x.translate((i % 4) * N + N / 2, Math.floor(i / 4) * N + N / 2);
    if (f === 'v80' || f === 'v60') {
      for (const [r, k] of [[124, '#f2f0ea'], [118, '#c4231c'], [92, '#f2f0ea']] as const) {
        x.fillStyle = k;
        x.beginPath();
        x.arc(0, 0, r, 0, 7);
        x.fill();
      }
      x.fillStyle = '#141416';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.font = '700 104px system-ui, sans-serif';
      x.fillText(f.slice(1), 0, 2);
      x.font = '700 30px system-ui, sans-serif';
      x.fillText('km/h', 0, 62);
    } else {
      x.rotate(Math.PI / 4);
      rr(88, 0, '#f4b81a');
      rr(88, 5, '#17171a');
      rr(88, 11, '#f4b81a');
      x.rotate(-Math.PI / 4);
      x.strokeStyle = x.fillStyle = '#17171a';
      x.lineWidth = 17;
      x.lineCap = 'butt';
      x.lineJoin = 'round';
      if (f === 'curvaE' || f === 'curvaD') {
        x.scale(f === 'curvaE' ? 1 : -1, 1);
        x.beginPath();
        x.moveTo(24, 66);
        x.lineTo(24, 12);
        x.quadraticCurveTo(22, -28, -18, -30);
        x.stroke();
        x.beginPath();
        x.moveTo(-62, -30);
        x.lineTo(-16, -60);
        x.lineTo(-16, 0);
        x.fill();
      } else if (f === 'ponte') {
        for (const s of [1, -1]) {
          x.beginPath();
          x.moveTo(s * 62, -62 + 24);
          x.lineTo(s * 30, -26);
          x.lineTo(s * 30, 26);
          x.lineTo(s * 62, 62 - 24);
          x.stroke();
        }
      } else if (f === 'declive') {
        x.beginPath();
        x.moveTo(-64, -10);
        x.lineTo(64, 44);
        x.lineTo(-64, 44);
        x.fill();
        x.translate(4, -22);
        x.rotate(0.4);
        x.fillRect(-40, -26, 52, 30);
        x.fillRect(14, -14, 22, 18);
        for (const wx of [-26, 20]) {
          x.beginPath();
          x.arc(wx, 8, 9, 0, 7);
          x.fill();
        }
      } else {
        // capivara
        x.beginPath();
        x.ellipse(8, 4, 46, 27, 0, 0, 7);
        x.fill();
        x.beginPath();
        x.ellipse(-42, -16, 24, 17, -0.35, 0, 7);
        x.fill();
        x.fillRect(-66, -22, 20, 21);
        for (const lx of [-24, -8, 28, 44]) x.fillRect(lx, 22, 10, 26);
        x.beginPath();
        x.arc(-34, -34, 7, 0, 7);
        x.fill();
      }
    }
    x.restore();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return (faceMat = new THREE.MeshLambertMaterial({ map: t, alphaTest: 0.5, side: THREE.FrontSide }));
}
/** placas do pedaço: poste e verso na malha de aço, frente com desenho */
export function signs(road: Road, s0: number, s1: number, tier: Tier): THREE.Object3D[] {
  // o mapa que põe as próprias placas põe todas: as daqui sairiam em dobro
  if (road.plan?.look?.ownSigns) return [];
  const list: { s: number; f: Face }[] = [];
  let prev = 0;
  for (let i = 1; i < road.n; i++) {
    const k = Math.abs(road.K[i]) > 1 / 420 ? Math.sign(road.K[i]) : 0;
    if (k && !prev) list.push({ s: i * DS + road.s0 - 70, f: k > 0 ? 'curvaE' : 'curvaD' });
    prev = k;
  }
  for (const b of road.bridges) list.push({ s: b.s0 - 130, f: 'ponte' });
  for (const r of road.ramps) list.push({ s: r.s - 420, f: 'declive' });
  for (let s = 260; s < road.L; s += 1150) list.push({ s, f: Math.round(s / 1150) % 3 === 1 ? 'v60' : 'v80' });
  for (let s = 780; s < road.L; s += 1700) list.push({ s, f: 'bicho' });
  const mine = list.filter((q) => q.s >= Math.max(30, s0) && q.s < s1 && !road.stopAt(q.s, 70) && !road.bridgeAt(q.s));
  if (!mine.length) return [];
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const back = geom((b) => {
    for (const q of mine) {
      const sq = q.f !== 'v80' && q.f !== 'v60';
      road.sample(q.s, O);
      const lat = -(SHOULDER + 1.1);
      const gy = road.terrain(q.s, lat, O[1]) - O[1];
      const p = at(road, q.s, lat, gy);
      const yaw = O[3] + Math.PI - 0.06;
      const tilt = (hash3(Math.round(q.s), 7, 1) - 0.5) * 0.07;
      b.at(p[0], p[1], p[2], (m) => {
        m.use([0.5, 0.6, 0.18, 0.15], 0x8d9296).box(0.075, 3.5, 0.075, 0, 1.3, -0.07, 0.012);
        m.use([0.5, 0.6, 0.12, 0.05], 0x9aa0a4);
        if (sq) m.box(1.06, 1.06, 0.02, 0, 2.55, 0, 0.09, 0, 0, Math.PI / 4);
        else m.lathe([[0, -0.012], [0.6, -0.012], [0.612, 0], [0.6, 0.009], [0, 0.009]], 'z', 0, 2.55, 0, tier >= 2 ? 30 : 18);
        m.box(0.5, 0.05, 0.05, 0, 2.55, -0.035, 0.008);
      }, tilt, yaw, tilt * 0.7);
      const c = Math.cos(yaw);
      const sn = Math.sin(yaw);
      const i = FACE.indexOf(q.f);
      const r = sq ? 0.79 : 0.63;
      for (const [a, b2] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
        const lx = a * r;
        const ly = 2.55 + b2 * r;
        const lz = 0.016;
        const y = ly * Math.cos(tilt) - lz * Math.sin(tilt);
        const z = ly * Math.sin(tilt) + lz * Math.cos(tilt);
        pos.push(p[0] + lx * c + z * sn - ly * tilt * 0.7 * c, p[1] + y, p[2] - lx * sn + z * c + ly * tilt * 0.7 * sn);
        nor.push(sn, 0, c);
        uv.push(((i % 4) + (a + 1) / 2) / 4, 1 - (Math.floor(i / 4) + (1 - b2) / 2) / 2);
      }
    }
  }, tier >= 2 ? 0 : 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return [new THREE.Mesh(back, solidMat()), new THREE.Mesh(g, faces())];
}

/* ------------------------------ rede elétrica ------------------------------ */
export const SPAN = 40;
/** lado do poste em s: desvia por trás dos pátios e fica na calçada da cidade */
export const poleLat = (road: Road, s: number): number => {
  const sg = road.seed % 2 ? 1 : -1;
  let l = 15.5 + 2 * Math.sin(s * 0.004);
  if (road.plan)
    for (const st of road.stops) {
      const h = st.half ?? 45;
      const k = 1 - Math.max(0, Math.min(1, (Math.abs(s - st.s) - h - 12) / 60));
      if (k > 0 && (st.kind === 'town' || st.side === sg)) l += ((st.kind === 'town' ? HALF + 12.4 : HALF + (st.deep ?? 20) + 5) - l) * k * k * (3 - 2 * k);
    }
  return sg * l;
};
export const poleOk = (road: Road, s: number) => s > 60 && s < road.L - 80 && (road.plan?.look?.power?.(s) ?? true) && !road.bridges.some((b) => s > b.s0 - 12 && s < b.s1 + 12);
/** topo do poste em s: três fios na cruzeta */
function wireAt(road: Road, s: number, k: number, out: P3): P3 {
  road.sample(s, O);
  const lat = poleLat(road, s);
  const y = road.terrain(s, lat, O[1]);
  const l = lat + [-0.95, 0.12, 0.95][k];
  out[0] = O[0] + Math.cos(O[3]) * l;
  out[1] = y + [8.42, 8.78, 8.42][k];
  out[2] = O[2] - Math.sin(O[3]) * l;
  return out;
}
/** cerca de arame: mourões tortos e quatro fios, dos dois lados, longe de parada, ponte e rampa */
export function fence(road: Road, s0: number, s1: number, tier: Tier): THREE.Object3D[] {
  const D = tier ? 4 : 5;
  const w: number[] = [];
  const posts: [P3, number][] = [];
  const ok = (s: number, lat: number) => s > 95 && !road.plan?.look?.semCerca?.(s) && s < road.L - 130 && !road.stopAt(s, 104) && !road.bridges.some((q) => s > q.s0 - 34 && s < q.s1 + 34) && !road.ramps.some((r) => r.side === Math.sign(lat) && s > r.s - 12 && s < r.s + 190);
  for (const sd of [1, -1]) {
    let prev: P3 | null = null;
    for (let s = Math.floor(s0 / D) * D; s <= s1 + D - 0.01; s += D) {
      // o alinhamento respira um pouco: ninguém finca cerca com laser
      const lat = sd * (15.2 + Math.sin(s * 0.013 + sd) * 0.9);
      if (!ok(s, lat)) {
        prev = null;
        continue;
      }
      road.sample(s, O);
      const p = at(road, s, lat, road.terrain(s, lat, O[1]) - O[1]);
      if (s >= s0 && s < s1) posts.push([p, s]);
      if (prev && s - D >= s0 - 0.01 && s - D < s1) for (const y of tier ? [0.34, 0.64, 0.92, 1.18] : [0.5, 0.85, 1.18]) w.push(prev[0], prev[1] + y, prev[2], p[0], p[1] + y, p[2]);
      prev = p;
    }
  }
  if (!posts.length) return [];
  const g = geom((b) => {
    for (const [p, s] of posts) {
      const h = hash3(Math.round(s), Math.round(p[0]), 3);
      b.use(S.wood, h > 0.5 ? 0x6f5b46 : 0x84715c);
      b.at(p[0], p[1], p[2], (q) => (b.lo ? q.box(0.11, 1.62, 0.11, 0, 0.5, 0, 0) : q.lathe([[0.075, -0.3], [0.065, 1.2 + h * 0.14], [0.03, 1.25 + h * 0.14], [0, 1.26 + h * 0.14]], 'y', 0, 0, 0, 7)), (h - 0.5) * 0.16, h * 6, (hash3(Math.round(s), 1, 9) - 0.5) * 0.16);
    }
  }, tier >= 2 ? 0 : 1);
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(w, 3));
  const m = new THREE.Mesh(g, solidMat());
  // quem derruba precisa saber onde está cada mourão (tomba.ts)
  m.userData.postes = posts;
  return [m, new THREE.LineSegments(lg, FENCE)];
}
const FENCE = new THREE.LineBasicMaterial({ color: 0x2c2823, transparent: true, opacity: 0.55 });

export function powerline(road: Road, s0: number, s1: number, tier: Tier): THREE.Object3D[] {
  const ps: number[] = [];
  for (let s = Math.ceil(s0 / SPAN) * SPAN; s < s1; s += SPAN) if (poleOk(road, s)) ps.push(s);
  if (!ps.length) return [];
  const g = geom((b) => {
    for (const s of ps) {
      const lat = poleLat(road, s);
      road.sample(s, O);
      const p = at(road, s, lat, road.terrain(s, lat, O[1]) - O[1]);
      const h = hash3(Math.round(s), 3, 5) - 0.5;
      b.at(p[0], p[1], p[2], (q) => {
        q.use(S.concrete, 0x9d978b).box(0.24, 9.4, 0.18, 0, 4.0, 0, 0.03);
        q.use(S.wood, 0x5b4630).box(2.3, 0.12, 0.1, 0, 8.25, 0.13, 0.015);
        q.use(S.chrome, 0x6a4a3a);
        for (const [x, y] of [[-0.95, 8.31], [0.95, 8.31], [0.12, 8.66]]) q.lathe([[0.02, y - 0.02], [0.055, y + 0.015], [0.03, y + 0.05], [0.055, y + 0.08], [0.02, y + 0.13]], 'y', x, 0, x > 0.5 || x < -0.5 ? 0.13 : 0, 8);
        q.fine(() => {
          q.use(S.iron, 0x55585a).bar([0, 7.7, 0.08], [0.62, 8.2, 0.13], 0.014, 5).bar([0, 7.7, 0.08], [-0.62, 8.2, 0.13], 0.014, 5);
        });
        if (Math.round(s / SPAN) % 6 === 0) q.use(S.steel, 0x8b9298).lathe([[0, 6.4], [0.27, 6.42], [0.3, 6.5], [0.3, 7.15], [0.26, 7.24], [0, 7.28]], 'y', 0.02, 0, 0.42, 14);
      }, 0, O[3] + h * 0.06, h * 0.035);
    }
  }, tier >= 2 ? 0 : 1);
  const w: number[] = [];
  const A: P3 = [0, 0, 0];
  const B: P3 = [0, 0, 0];
  for (const s of ps) {
    if (!poleOk(road, s + SPAN)) continue;
    for (let k = 0; k < 3; k++) {
      wireAt(road, s, k, A);
      wireAt(road, s + SPAN, k, B);
      const n = tier ? 10 : 6;
      for (let i = 0; i < n; i++) for (const u of [i / n, (i + 1) / n]) w.push(A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u - 0.95 * 4 * u * (1 - u), A[2] + (B[2] - A[2]) * u);
    }
  }
  const out: THREE.Object3D[] = [new THREE.Mesh(g, solidMat())];
  if (w.length) {
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(w, 3));
    out.push(new THREE.LineSegments(lg, wireMat));
  }
  return out;
}
const wireMat = new THREE.LineBasicMaterial({ color: 0x2a2b2d, transparent: true, opacity: 0.75 });

/* ------------------------------ mata e moita ------------------------------ */
/** no mapa grande a roça começa depois da cerca */
const ROCA0 = 17.4;
const ROCA1 = 32;
/** folha de lavoura: as duas faces recebem a mesma luz (virar a normal pintava o canteiro de quadradinhos claros e
 *  escuros) e o tom varia por ruído do lugar, da folha ao talhão */
function folhagem(): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFo;').replace('#include <project_vertex>', `vec4 fo = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  fo = instanceMatrix * fo;
#endif
  vFo = (modelMatrix * fo).xyz;
#include <project_vertex>`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vFo;
float fh(vec2 p) { return fract(sin(dot(p, vec2(12.71, 78.23))) * 4375.85); }
float fn(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fh(i), fh(i + vec2(1.0, 0.0)), f.x), mix(fh(i + vec2(0.0, 1.0)), fh(i + vec2(1.0, 1.0)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  float fd = length(vViewPosition);
  float f1 = fn(vFo.xz * 3.7 + vFo.y * 2.3); float f2 = fn(vFo.xz * 0.9); float f3 = fn(vFo.xz * 0.043);
  diffuseColor.rgb *= 0.62 + mix(0.5, f1, smoothstep(110.0, 25.0, fd)) * 0.42 + f2 * 0.2 + f3 * 0.26;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.22, 1.04, 0.8), f3 * 0.6);`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
  normal = normalize(mix(normalize(vNormal), normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), 0.55));`);
  };
  m.customProgramCacheKey = () => 'folhagem1';
  return m;
}
/** até onde vai a planta de verdade (m) e até onde vai a massa do fundo, por nível gráfico */
export const PLANTA = [420, 520, 640, 800];
export const FUNDO = [820, 900, 1000, 1100];
export class Green {
  readonly mata: Forest;
  readonly grass: GrassField | null;
  private sp: { id: number; wet: number; open: number }[] = [];
  private low: number[] = [];
  private shrub: number[] = [];
  /** peso de cada espécie no pedaço que está sendo plantado */
  private wet = new Float32Array(0);
  private open = new Float32Array(0);
  private rocks: number[] = [];
  private pecas: number[] = [];
  private pr = { s: 0, lat: 0 };
  private s = 0;
  private blobs: BlobShadows;
  /** sombra do sol: só onde a estrada tem `look` (o mapa grande) */
  private manchas: Sombra | null = null;
  sol: Sol = { dx: 0, dz: 0, yaw: 0, l: 0, key: 0 };
  private casas = new Map<number, { x: number; y: number; z: number; yaw: number; t: number; m: number[] }>();
  private medidas: number[][] = [];
  private bx = 1e9;
  private bz = 1e9;
  private bm: THREE.MeshLambertMaterial;
  private rm = natureMat({ tintGray: true, rock: true });
  private crop: Partial<Record<Belt, number[]>> = {};
  readonly leafMat: THREE.MeshLambertMaterial;

  constructor(
    private road: Road,
    scene: THREE.Scene,
    r: THREE.WebGLRenderer,
    readonly tier: Tier,
  ) {
    const look = road.plan?.look;
    this.leafMat = look ? folhagem() : new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.blobs = new BlobShadows(scene, 220, 0.72);
    if (look) this.manchas = new Sombra(scene, [420, 700, 1100, 1400][tier]);
    const F = (this.mata = new Forest(scene, r, tier, { far: PLANTA[tier], band: PLANTA[tier] * 0.24, models: look ? 49 : 25, block: 48 }));
    const v = 2;
    const add = (kind: Parameters<Forest['species']>[0]['kind'], h: number, wet: number, open: number, extra = {}) => this.sp.push({ id: F.species({ kind, h, seed: this.sp.length + 3, ...extra }, v), wet, open });
    if (look) {
      for (const t of look.species) this.sp.push({ id: F.species({ seed: this.sp.length + 3, ...t.spec }, look.species.length > 11 || tier < 1 ? 1 : 2), wet: t.wet, open: t.open });
      this.wet = new Float32Array(this.sp.length);
      this.open = new Float32Array(this.sp.length);
    } else {
      add('broad', 11, 0.9, 0.5);
      add('mango', 9, 0.8, 0.6);
      add('ipe', 10, 0.35, 0.8);
      add('acai', 12, 1, 0.2);
      add('rubber', 16, 0.9, 0.2);
      add('acacia', 7, 0.1, 1);
      if (tier >= 1) add('eucalyptus', 15, 0.3, 0.4);
    }
    // moita: árvore baixa de copa cheia, com o tronco enterrado
    this.shrub = [F.species({ kind: 'mango', h: 2.5, seed: 41, leaf: '#5c9a34', leaf2: '#2c5a1c' }, 2), F.species({ kind: 'broad', h: 2.1, seed: 47, leaf: '#8a9a3c', leaf2: '#4c5a1e' }, 1)];
    if (look?.massas) {
      const de = PLANTA[tier] * 0.76;
      for (const [i, l] of look.massas.entries()) this.massas.push([F.massa(l, i * 3 + 1, 15, 0, FUNDO[tier]), F.massa(l, i * 3 + 1, 15, de, FUNDO[tier])]);
    }
    // moita, samambaia, touceira e pedra no mesmo campo (longe viram cartaz)
    this.bm = natureMat({ amp: 0.012, y0: 0.1 });
    const dye = (g: THREE.BufferGeometry, r: number, gg: number, b: number) => {
      const c = g.attributes.color as THREE.BufferAttribute;
      for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * r, c.getY(i) * gg, c.getZ(i) * b);
      return g;
    };
    const lowGeo = [dye(natureFern(5), 0.36, 0.6, 0.2), natureTuft('#5d7a2c', '#b9b04e', 11, 0.95, undefined, 6), natureTuft('#4d7a2e', '#9cc04e', 9, 0.7, undefined, 9)];
    const mod = (g: THREE.BufferGeometry, mat: THREE.Material, px: number) => {
      g.computeBoundingBox();
      const bb = g.boundingBox!;
      const c = new THREE.Vector3(0, (bb.min.y + bb.max.y) / 2, 0);
      const r = Math.max(Math.hypot(bb.max.x, bb.max.z) * 0.9, (bb.max.y - bb.min.y) / 2);
      return F.field.addModel({ levels: [{ parts: [{ geo: g, mat }], px }], c, r, slot: F.atlas.add(c, r, () => new THREE.Mesh(g, mat)) });
    };
    const px = [15, 12, 9, 7][tier];
    for (const g of lowGeo) this.low.push(mod(g, this.bm, px));
    for (const k of [2, 7]) this.rocks.push(mod(natureBoulder(k, { stone: '#a59a8a', mossK: 0.5, lod: tier >= 2 ? 0 : 1 }), this.rm, px));
    setNatureSoil('#9a5a30', 0.9);
    if (road.plan) for (const k of look ? look.crops : (['milho', 'girassol'] as const)) this.crop[k] = [1, 2].map((i) => mod(cropGeo(k, i, tier < 2), this.leafMat, px * 1.6));
    for (const p of look?.pecas ?? []) {
      const lv = ([0, 1, 2] as const).filter((l) => l > 0 || tier >= 2).map((l) => ({ g: p.malha(l), px: [[1e9, 90, 30], [1e9, 80, 26], [230, 80, 24], [170, 64, 20]][tier][l] }));
      const g = lv[lv.length - 2].g;
      g.computeBoundingBox();
      const bb = g.boundingBox!;
      const c = new THREE.Vector3(0, (bb.min.y + bb.max.y) / 2, 0);
      const r = Math.hypot(Math.max(bb.max.x, -bb.min.x), Math.max(bb.max.z, -bb.min.z), (bb.max.y - bb.min.y) / 2);
      this.pecas.push(F.field.addModel({ levels: lv.map((q) => ({ parts: [{ geo: q.g, mat: p.mat }], px: q.px })), c, r, slot: F.atlas.add(c, r, () => new THREE.Mesh(g, p.mat)) }));
    }
    F.ready();
    const gq = natureQ(tier).grass;
    this.grass =
      gq && tier >= 2
        ? new GrassField(
            scene,
            {
              height: (x, z) => {
                this.at(x, z);
                road.sample(this.pr.s, O);
                return road.terrain(this.pr.s, this.pr.lat, O[1]);
              },
              cell: (x, z, out) => {
                this.at(x, z);
                const { s, lat } = this.pr;
                const a = Math.abs(lat);
                if (a < 8.4 || road.flatAt(s, a) > 0.25 || road.rampAt(s, lat) >= 0) return 0;
                const br = nearRiver(road, s);
                if (br) {
                  road.sample(s, O);
                  if (road.terrain(s, lat, O[1]) < road.yAt((br.s0 + br.s1) / 2) - (br.agua ?? RIVER_Y) + 1.6) return 0;
                }
                const n = vnoise2((x + road.ox) / 7.3, (z + road.oz) / 7.3, 3);
                const d = vnoise2((x + road.ox) / 23, (z + road.oz) / 23, 4);
                if (look) look.blade(s, n, d, out);
                else {
                  out[0] = 0.2 + d * 0.24;
                  out[1] = 0.33 + d * 0.06;
                  out[2] = 0.085;
                  out[3] = 0.75 + n * 0.8;
                }
                return Math.min(1, Math.max(0, (a - 9.5 + (n - 0.5) * 4) / 3)) * (0.35 + n * 0.75);
              },
            },
            gq,
            { width: 0.62, height: 0.6 },
          )
        : null;
  }
  private at(x: number, z: number): void {
    this.road.project(x, z, this.s, this.pr);
  }

  private massas: [number, number][] = [];
  private longe = new Map<number, number>();
  /** massa de mata até a névoa: grade presa no mundo, posta sempre além de onde ela começa a aparecer */
  *fundo(x: number, z: number, s: number, far: FarLand): Generator<void, void> {
    const look = this.road.plan?.look;
    if (!look?.massa || !this.massas.length) return;
    const { ox, oz } = this.road;
    const G = 27;
    const R = FUNDO[this.tier] + 130;
    const f = this.mata.field;
    for (const [k, id] of this.longe) {
      const i = Math.floor(k / 65536) - 32768;
      const j = (k % 65536) - 32768;
      if (Math.hypot(i * G - ox - x, j * G - oz - z) > R + 110) {
        if (id >= 0) f.remove(id);
        this.longe.delete(k);
      }
    }
    for (let i = Math.floor((x - R + ox) / G); i <= (x + R + ox) / G; i++) {
      yield;
      for (let j = Math.floor((z - R + oz) / G); j <= (z + R + oz) / G; j++) {
        const k = (i + 32768) * 65536 + j + 32768;
        const wx = (i + hash3(i, j, 5) * 0.8) * G - ox;
        const wz = (j + hash3(i, j, 6) * 0.8) * G - oz;
        if (this.longe.has(k) || Math.hypot(wx - x, wz - z) > R) continue;
        const [y, d, sp] = far.height(wx, wz, s);
        // o que ficou vazio fica vazio: nada aparece depois no mesmo lugar
        this.longe.set(k, -1);
        if (d < 34 || sp < 40) continue;
        const q = look.massa(wx + ox, wz + oz, sp, d);
        if (q < 0) continue;
        const h = hash3(i, j, 7);
        const v = 0.8 + h * 0.3;
        _m.compose(_p.set(wx, y - 1.6, wz), _q.setFromAxisAngle(UP, h * 60), _s.setScalar(0.82 + hash3(i, j, 8) * 0.42));
        this.longe.set(k, f.add(this.massas[q][d > EDGE + 12 ? 0 : 1], _m, _c.setRGB(v, v, v * 0.94)));
      }
    }
  }
  /** planta o pedaço; devolve os números para tirar depois */
  plant(ci: number, s0: number, s1: number, far: FarLand): number[] {
    const g = this.steps(ci, s0, s1, far);
    for (;;) {
      const q = g.next();
      if (q.done) return q.value;
    }
  }
  /** o mesmo, em fatias */
  *steps(ci: number, s0: number, s1: number, far: FarLand): Generator<void, number[]> {
    const road = this.road;
    const F = this.mata;
    const ids: number[] = [];
    let k = 0;
    const R = () => hash3(ci, k++, road.seed & 0xffff);
    const T = this.tier;
    const L = s1 - s0;
    const look = road.plan?.look;
    const dn: ReturnType<RoadLook['dense']> = look ? look.dense((s0 + s1) / 2) : { tree: 1, shrub: 1, tuft: 1 };
    if (look) look.trees((s0 + s1) / 2, this.wet, this.open);
    else {
      this.wet = Float32Array.from(this.sp, (q) => q.wet);
      this.open = Float32Array.from(this.sp, (q) => q.open);
    }
    const wet = this.wet;
    const open = this.open;
    const choose = (w: number, pick: number): number => {
      let tot = 0;
      for (let i = 0; i < wet.length; i++) tot += w * wet[i] + (1 - w) * open[i] * open[i];
      let c = pick * tot;
      for (let i = 0; i < wet.length; i++) {
        c -= w * wet[i] + (1 - w) * open[i] * open[i];
        if (c <= 0) return i;
      }
      return 0;
    };
    const ok = (s: number, lat: number, clear: number): number | null => {
      const a = Math.abs(lat);
      if (road.flatAt(s, a) > 0.12 || road.rampAt(s, lat) >= 0 || road.rampAt(s, lat * 0.7) >= 0 || look?.ocupado?.(s, lat)) return null;
      if (road.ramps.some((r) => r.side * lat > 0 && s > r.s - 60 && s < r.s + RAMP_LEN + 10 && a < 22)) return null;
      road.sample(s, O);
      const y = road.terrain(s, lat, O[1]);
      const br = nearRiver(road, s);
      if (br && y < road.yAt((br.s0 + br.s1) / 2) - (br.agua ?? RIVER_Y) + clear) return null;
      return y;
    };
    const belt = (s: number, lat: number): Belt | null => (road.plan ? beltOf(road, s, Math.sign(lat)) : null);
    // lavoura: fileiras acompanhando a pista
    if (road.plan)
      for (const sg of [1, -1])
        for (let a = look ? ROCA0 : CROP0; a < (look ? ROCA1 : CROP1); a += 2.15)
          for (let q = 0; q < L / 3; q++) {
            if (q % 18 === 17) yield;
            const s = s0 + (q + 0.5) * 3;
            const ids2 = this.crop[beltOf(road, s, sg)];
            const r = R();
            if (!ids2) continue;
            const lat = sg * (a + (r - 0.5) * 0.2);
            if (Math.abs(lat - poleLat(road, s)) < 1.6) continue;
            const borda = look?.roca ? look.roca(s, lat) : 1;
            if (borda < 1 && (borda < 0.08 || r > borda * 1.3)) continue;
            const y = ok(s, lat, 1);
            if (y === null) continue;
            const v = 0.86 + r * 0.26;
            _m.compose(_p.set(O[0] + Math.cos(O[3]) * lat, y, O[2] - Math.sin(O[3]) * lat), _q.setFromAxisAngle(UP, O[3] + (r > 0.5 ? Math.PI : 0)), _s.set(1, (look ? 0.72 + r * 0.24 + 0.32 * vnoise2(s / 11, a, 17) : 0.9 + r * 0.22) * (0.55 + 0.45 * borda), 1.02));
            _c.setRGB(v, v, v * 0.96);
            ids.push(F.field.add(ids2[q & 1], _m, _c));
          }
    // árvores: sorteio pela mancha de mata; beira da estrada tem as mais baixas e abertas
    const N = Math.round((L / 160) * [150, 210, 300, 400][T]);
    for (let i = 0; i < N; i++) {
      if (i % 24 === 23) yield;
      const s = s0 + R() * L;
      const sg = R() < 0.5 ? 1 : -1;
      const lat = sg * (12.5 + Math.pow(R(), 1.25) * (EDGE - 15));
      const pick = R();
      const keep = R();
      const y = ok(s, lat, 1.1);
      if (y === null) continue;
      const a = Math.abs(lat);
      if (Math.abs(lat - poleLat(road, s)) < 3.4) continue;
      const bl = belt(s, lat);
      if (bl && bl !== 'mata' && (a < FIELD + 3 || bl === 'campo') && (CROPS.includes(bl) || keep > (bl === 'campo' ? (dn.solta ?? 0.045) : 0.045) * dn.tree)) continue;
      const x = O[0] + Math.cos(O[3]) * lat;
      const z = O[2] - Math.sin(O[3]) * lat;
      const w = woodsAt(road, x, z, s);
      if (keep > (0.2 + w * 0.85) * dn.tree) continue;
      const q = choose(w, pick);
      ids.push(F.plant(this.sp[q].id, x, y - (look && a > 50 ? 0.12 + look.species[q].spec.h * 0.1 : 0.12), z, a < 19 ? { s: 0.55 + R() * 0.35 } : {}));
    }
    // paredão de mata: onde a faixa é de mata fechada, a borda é cheia do chão à copa, sem campo aparecendo no meio
    if (dn.parede)
      for (let i = 0; i < Math.round([44, 80, 130, 180][T] * dn.parede); i++) {
        if (i % 16 === 15) yield;
        const s = s0 + R() * L;
        const sg = R() < 0.5 ? 1 : -1;
        const g = R();
        const pick = R();
        const z0 = R();
        const lat = sg * (18.4 + g * g * 30);
        if (belt(s, lat) !== 'mata' || belt(s - 14, lat) !== 'mata' || belt(s + 14, lat) !== 'mata' || Math.abs(lat - poleLat(road, s)) < 2.2) continue;
        const y = ok(s, lat, 1.1);
        if (y === null) continue;
        // clareira de vez em quando: a borda respira
        if (vnoise2(s / 26, sg * 11, 53) < 0.3) continue;
        const x = O[0] + Math.cos(O[3]) * lat;
        const z = O[2] - Math.sin(O[3]) * lat;
        if (pick < 0.34) {
          const q = 0.7 + z0 * 0.9;
          ids.push(F.plant(this.shrub[pick < 0.2 ? 0 : 1], x, y - 0.55 * q, z, { s: q }));
        } else ids.push(F.plant(this.sp[choose(1, (pick - 0.34) / 0.66)].id, x, y - 0.15, z, { s: (g < 0.2 ? 0.5 : 0.75) + z0 * 0.42 }));
      }
    // mata dos morros, além da malha de perto (quase sempre cartaz de 2 triângulos)
    const FN = Math.round((L / 160) * [60, 110, 200, 300][T]);
    for (let i = 0; i < FN; i++) {
      if (i % 24 === 23) yield;
      const s = s0 + R() * L;
      const lat = (R() < 0.5 ? 1 : -1) * (EDGE + 2 + R() * 300);
      const pick = R();
      const keep = R();
      road.sample(s, O);
      const x = O[0] + Math.cos(O[3]) * lat;
      const z = O[2] - Math.sin(O[3]) * lat;
      if (keep > (0.12 + woodsAt(road, x, z, s)) * dn.tree) continue;
      // na curva o "lado" cai em cima de outro trecho: confere a distância de verdade
      const h = far.height(x, z, s);
      if (h[1] < EDGE - 6) continue;
      if (look) {
        // no campo aberto a árvore sozinha no alto perde o tronco fino de longe e parece voar: entra mais no chão
        const q = choose(woodsAt(road, x, z, s), (pick * 7.31) % 1);
        ids.push(F.plant(this.sp[q].id, x, h[0] - 0.5 - look.species[q].spec.h * 0.28, z, { s: 0.95 + pick * 0.5 }));
      } else ids.push(F.plant(this.sp[Math.floor(pick * Math.min(5, this.sp.length))].id, x, h[0] - 0.5, z, { s: 0.95 + pick * 0.5 }));
    }
    // moita e touceira: borda da mata, valeta e barranco
    const M = Math.round((L / 160) * [70, 130, 240, 380][T]);
    for (let i = 0; i < M; i++) {
      if (i % 24 === 23) yield;
      const s = s0 + R() * L;
      const lat = (R() < 0.5 ? 1 : -1) * (8.8 + Math.pow(R(), 2) * 46);
      const pick = R();
      const sz = R();
      const h = R();
      const y = ok(s, lat, 0.35);
      if (y === null) continue;
      const x = O[0] + Math.cos(O[3]) * lat;
      const z = O[2] - Math.sin(O[3]) * lat;
      const a = Math.abs(lat);
      const w = woodsAt(road, x, z, s);
      if (h > (0.5 + w * 0.5 + (a < 14 ? 0.2 : 0)) * dn.shrub) continue;
      const bl = belt(s, lat);
      if (bl && bl !== 'mata' && a > CROP0 - 1.4 && (CROPS.includes(bl) || h > 0.12 * dn.shrub)) continue;
      const rock = pick > 0.965;
      const near = a < 11.5;
      const v = 0.8 + sz * 0.35;
      if (!rock && !near && pick < 0.6) {
        const q = 0.5 + sz * 0.75;
        ids.push(F.plant(this.shrub[pick < 0.42 ? 0 : 1], x, y - 0.62 * q, z, { s: q }));
        continue;
      }
      // baixinhas: samambaia na sombra, touceira no aberto
      const id = rock ? this.rocks[i & 1] : this.low[!near && w > 0.4 && pick < 0.8 ? 0 : 1 + (i & 1)];
      const sc = rock ? 0.35 + sz * sz * 1.3 : near ? 0.55 + sz * 0.5 : 0.8 + sz * 0.7;
      _m.compose(_p.set(x, y - (rock ? 0.2 * sc : 0.06), z), _q.setFromAxisAngle(UP, h * 60), _s.set(sc, sc * (0.8 + sz * 0.4), sc));
      _c.setRGB(v, v, v * 0.95);
      ids.push(F.field.add(id, _m, _c));
    }
    // beira da pista (o que passa perto da câmera): tufo na emenda da terra com o capim, pedra solta e cascalho
    const E = Math.round((L / 160) * [330, 420, 480, 560][T]);
    for (let i = 0; i < E; i++) {
      if (i % 24 === 23) yield;
      const s = s0 + R() * L;
      const g = R();
      const pick = R();
      const sz = R();
      const turn = R() * 60;
      const lat = (R() < 0.5 ? 1 : -1) * (7.6 + g * g * 12);
      const a = Math.abs(lat);
      const y = ok(s, lat, 0.3);
      if (y === null) continue;
      const x = O[0] + Math.cos(O[3]) * lat;
      const z = O[2] - Math.sin(O[3]) * lat;
      // em moitas: o ruído junta os tufos em vez de espalhar por igual
      const n = vnoise2((x + road.ox) / 5.5, (z + road.oz) / 5.5, 11);
      const rock = pick < 0.2;
      if (!rock && (a < 8.2 || n < 0.33 || (look && turn > dn.tuft * 60))) continue;
      const id = rock ? this.rocks[i & 1] : this.low[1 + (i & 1)];
      const sc = rock ? 0.09 + sz * sz * 0.26 : 0.42 + sz * 0.5;
      _m.compose(_p.set(x, y - (rock ? 0.15 * sc : 0.07 + 0.1 * sc), z), _q.setFromAxisAngle(UP, turn), _s.set(sc, sc * (0.75 + n * 0.5), sc));
      const v = (0.75 + sz * 0.4) * (rock ? 0.55 : 1);
      _c.setRGB(v * (rock ? 1.18 : 1), v, v * 0.84);
      ids.push(F.field.add(id, _m, _c));
    }
    // macega: o pasto não é um tapete, tem touceira em manchas até o meio do campo
    if (look)
      for (let i = 0; i < [140, 280, 460, 620][T]; i++) {
        if (i % 24 === 23) yield;
        const s = s0 + R() * L;
        const lat = (R() < 0.5 ? 1 : -1) * (17 + Math.pow(R(), 1.35) * 62);
        const g = R();
        const turn = R() * 60;
        const bl = belt(s, lat);
        if (!bl || CROPS.includes(bl) || turn > dn.tuft * 60) continue;
        const y = ok(s, lat, 0.4);
        if (y === null) continue;
        const x = O[0] + Math.cos(O[3]) * lat;
        const z = O[2] - Math.sin(O[3]) * lat;
        const n = vnoise2((x + road.ox) / 16, (z + road.oz) / 16, 41);
        if (n < 0.4 + g * 0.26) continue;
        const sc = 0.6 + g * 0.7 + n * 0.3;
        _m.compose(_p.set(x, y - 0.08, z), _q.setFromAxisAngle(UP, turn), _s.set(sc * 1.15, sc * (0.6 + n * 0.6), sc * 1.15));
        const v = 0.78 + g * 0.4;
        _c.setRGB(v * 1.05, v, v * 0.8);
        ids.push(F.field.add(this.low[1 + (i & 1)], _m, _c));
      }
    // capim alto: moita verde encostada na estrada, onde ninguém roça
    if (look?.capim)
      for (let i = 0; i < [80, 170, 300, 400][T]; i++) {
        if (i % 24 === 23) yield;
        const s = s0 + R() * L;
        const g = R();
        const sz = R();
        const turn = R() * 60;
        const sd = R() < 0.5 ? 1 : -1;
        const k = look.capim(s);
        const lat = sd * (9.6 + g * 6.4);
        if (vnoise2(s / 11, sd * 13 + g * 0.6, 67) > 0.2 + k * 0.6) continue;
        const y = ok(s, lat, 0.25);
        if (y === null) continue;
        const sc = (0.75 + sz * 0.75) * (0.65 + g * 0.45);
        _m.compose(_p.set(O[0] + Math.cos(O[3]) * lat, y - 0.08, O[2] - Math.sin(O[3]) * lat), _q.setFromAxisAngle(UP, turn), _s.set(sc, sc * (1 + sz * 0.6), sc));
        const v = 0.7 + sz * 0.45;
        _c.setRGB(v * 0.8, v * 1.08, v * 0.6);
        ids.push(F.field.add(this.low[1 + (i & 1)], _m, _c));
      }
    // cabeceira de ponte: ninguém roça ali, o mato sobe na mureta
    for (const br of road.bridges)
      for (const [e, d] of [[br.s0, -1], [br.s1, 1]] as const) {
        if (e < s0 - 12 || e > s1 + 12) continue;
        for (let i = 0; i < [10, 16, 26, 32][T]; i++) {
          const s = e + d * (R() * 9 - 1.5);
          const lat = (i & 1 ? 1 : -1) * (HALF + 1.15 + R() * 2.4);
          const sz = R();
          if (s < s0 || s >= s1) continue;
          road.sample(s, O);
          const sc = 0.55 + sz * 0.7;
          _m.compose(_p.set(O[0] + Math.cos(O[3]) * lat, road.terrain(s, lat, O[1]) - 0.08, O[2] - Math.sin(O[3]) * lat), _q.setFromAxisAngle(UP, sz * 40), _s.set(sc, sc * (1 + R() * 0.7), sc));
          _c.setRGB(0.66 + sz * 0.3, 0.86 + sz * 0.3, 0.55);
          ids.push(F.field.add(this.low[1 + (i % 3 ? 0 : 1)], _m, _c));
        }
      }
    // pé de cerca: ali a roçadeira não chega e o boi não alcança, o capim fica alto
    if (look?.cerca)
      for (const sd of [1, -1])
        for (let i = 0; i < [50, 90, 150, 190][T]; i++) {
          if (i % 24 === 23) yield;
          const s = s0 + R() * L;
          const g = R();
          const sz = R();
          const turn = R() * 60;
          const lat = sd * (15.2 + Math.sin(s * 0.013 + sd) * 0.9 + (g - 0.5) * 1.5);
          if (vnoise2(s / 9, sd * 7, 23) < 0.36 || road.stopAt(s, 104)) continue;
          const y = ok(s, lat, 0.4);
          if (y === null) continue;
          const sc = 0.55 + sz * 0.75;
          _m.compose(_p.set(O[0] + Math.cos(O[3]) * lat, y - 0.07, O[2] - Math.sin(O[3]) * lat), _q.setFromAxisAngle(UP, turn), _s.set(sc, sc * (0.85 + g * 0.6), sc));
          const v = 0.82 + g * 0.4;
          _c.setRGB(v * 1.06, v, v * 0.82);
          ids.push(F.field.add(this.low[1 + (i & 1)], _m, _c));
        }
    if (look?.rows) {
      yield;
      const put: Parameters<Put>[] = [];
      look.rows(s0, s1, (...q) => void put.push(q));
      for (let i = 0; i < put.length; i++) {
        if (i % 12 === 11) yield;
        const [t, s, lat, size, giro = 0, tom = 1] = put[i];
        road.sample(s, O);
        const x = O[0] + Math.cos(O[3]) * lat;
        const z = O[2] - Math.sin(O[3]) * lat;
        const y = Math.abs(lat) < EDGE - 2 ? road.terrain(s, lat, O[1]) : far.height(x, z, s)[0] - 0.3;
        if (t >= PECA) {
          // casa em ladeira assenta pelo canto mais baixo
          let base = y;
          if (Math.abs(lat) < EDGE - 8) for (const [p, q] of [[5, 4], [5, -4], [-5, 4], [-5, -4]]) base = Math.min(base, road.terrain(s + p, lat + q, road.yAt(s + p)));
          _m.compose(_p.set(x, Math.max(base, y - 0.5), z), _q.setFromAxisAngle(UP, O[3] + giro), _s.set(size, size, size));
          _c.setRGB(tom, tom, tom);
          const id = F.field.add(this.pecas[t - PECA], _m, _c);
          ids.push(id);
          this.casas.set(id, { x, y: Math.max(base, y - 0.5), z, yaw: O[3] + giro, t: size, m: this.medida(t - PECA) });
        } else ids.push(F.plant(this.sp[t].id, x, y - 0.12, z, { s: size, lean: 0.01 }));
      }
    }
    return ids;
  }
  /** tapete de lavoura do pedaço, longe da pista */
  *fields(s0: number, s1: number): Generator<void, THREE.Mesh[]> {
    const road = this.road;
    const out: THREE.Mesh[] = [];
    if (!road.plan) return out;
    for (const sg of [1, -1])
      for (let s = s0; s < s1 - 1; s += 40) {
        const k = beltOf(road, s + 20, sg);
        if (!CROPS.includes(k)) continue;
        yield;
        const y = (q: number, lat: number): number | null => {
          if (road.flatAt(q, Math.abs(lat)) > 0.12 || road.stops.some((t) => Math.abs(q - t.s) < (t.half ?? 45) + 26)) return null;
          if (nearRiver(road, q)) return null;
          road.sample(q, O);
          return road.terrain(q, lat, O[1]);
        };
        const look = road.plan.look;
        const g = carpet(road, s, s + 40, sg, k as Crop, y, this.tier < 2, look?.roca && ((q, lat) => look.roca!(q, lat)), look ? ROCA1 : CROP1);
        if (g) out.push(new THREE.Mesh(g, this.leafMat));
      }
    return out;
  }
  shift(dx: number, dz: number): void {
    for (const c of this.casas.values()) {
      c.x -= dx;
      c.z -= dz;
    }
    this.mata.shift(dx, dz);
    this.grass?.shift(dx, dz);
    this.bx = 1e9;
    this.feito[0] = 1e9;
  }
  drop(ids: number[]): void {
    for (const i of ids) {
      this.mata.remove(i);
      this.casas.delete(i);
    }
  }
  update(cam: THREE.PerspectiveCamera, dt: number, s: number): void {
    this.s = s;
    this.mata.update(cam, dt);
    const c = cam.position;
    // sombra de contato das árvores perto (sem mapa de sombra em nenhum nível)
    if (Math.hypot(c.x - this.bx, c.z - this.bz) > 7) {
      this.bx = c.x;
      this.bz = c.z;
      const R = [55, 75, 95, 120][this.tier];
      this.blobs.begin();
      for (const t of this.mata.trunks) {
        if (t.h < 0.9 && t.r < 0.05) continue;
        const dx = t.x - c.x;
        const dz = t.z - c.z;
        if (dx * dx + dz * dz > R * R) continue;
        const e = 1.6;
        const h = (x: number, z: number) => {
          this.at(x, z);
          this.road.sample(this.pr.s, O);
          return this.road.terrain(this.pr.s, this.pr.lat, O[1]);
        };
        const r = Math.min(7, 0.8 + t.r * 12);
        this.blobs.push(t.x, t.y + 0.16, t.z, r, (h(t.x - e, t.z) - h(t.x + e, t.z)) / (2 * e), 1, (h(t.x, t.z - e) - h(t.x, t.z + e)) / (2 * e));
      }
      this.blobs.end();
    }
    this.grass?.update(c.x, c.y, c.z);
    if (this.manchas) this.deita(c.x, c.z, s);
  }
  /** planta baixa da casa: centro x, z, meia-largura, meio-comprimento, altura */
  private medida(i: number): number[] {
    let m = this.medidas[i];
    if (!m) {
      // planta só do que faz sombra: cerca, horta e quintal do lote ficam de fora
      const g = this.road.plan!.look!.pecas![i].malha(2);
      const P = g.attributes.position;
      const q = g.index;
      const n = q ? q.count : P.count;
      const b = [1e9, -1e9, 1e9, -1e9, 0];
      const V = [0, 0, 0, 0, 0, 0, 0, 0, 0];
      const cel = new Map<number, number>();
      for (let t = 0; t < n; t += 3) {
        for (let k = 0; k < 3; k++) { const a = q ? q.getX(t + k) : t + k; V[k * 3] = P.getX(a); V[k * 3 + 1] = P.getY(a); V[k * 3 + 2] = P.getZ(a); }
        if ((V[1] + V[4] + V[7]) / 3 < 2.1) continue;
        // área vista de cima, somada em quadrados de 1 m: telhado conta, poste e fio não
        const area = Math.abs((V[3] - V[0]) * (V[8] - V[2]) - (V[6] - V[0]) * (V[5] - V[2])) / 2;
        const N = Math.max(1, Math.min(24, Math.ceil(Math.sqrt(area))));
        for (let u = 0; u < N; u++) for (let w = 0; w < N - u; w++) {
          const e = (u + 0.33) / N;
          const f = (w + 0.33) / N;
          const x = V[0] + (V[3] - V[0]) * e + (V[6] - V[0]) * f;
          const z = V[2] + (V[5] - V[2]) * e + (V[8] - V[2]) * f;
          const c = (Math.floor(x) + 512) * 1024 + Math.floor(z) + 512;
          cel.set(c, (cel.get(c) ?? 0) + (area * 2) / (N * (N + 1)));
        }
        b[4] = Math.max(b[4], area > 0.4 ? Math.max(V[1], V[4], V[7]) : 0);
      }
      for (const [c, a] of cel) {
        if (a < 0.45) continue;
        const x = Math.floor(c / 1024) - 512;
        const z = (c % 1024) - 512;
        b[0] = Math.min(b[0], x); b[1] = Math.max(b[1], x + 1); b[2] = Math.min(b[2], z); b[3] = Math.max(b[3], z + 1);
      }
      m = this.medidas[i] = b[1] < b[0] ? [0, 0, 0, 0, 0] : [(b[0] + b[1]) / 2, (b[2] + b[3]) / 2, (b[1] - b[0]) / 2, (b[3] - b[2]) / 2, b[4]];
    }
    return m;
  }
  luz: SkyLight | null = null;
  private feito = [1e9, 0, 0];
  /** altura e inclinação do chão em volta de (x, z) */
  private piso(x: number, z: number, e: number, o: Float32Array, k: number): void {
    const h = (a: number, b: number) => {
      this.at(a, b);
      this.road.sample(this.pr.s, O);
      return this.road.terrain(this.pr.s, this.pr.lat, O[1]);
    };
    const y = h(x, z);
    o[k] = y;
    o[k + 1] = Math.max(-1, Math.min(1, (h(x + e, z) - y) / e));
    o[k + 2] = Math.max(-1, Math.min(1, (h(x, z + e) - y) / e));
  }
  private deita(cx: number, cz: number, s: number): void {
    if (!this.luz) return;
    this.sol = solDe(this.luz, this.sol);
    const { sol, manchas: M, feito: f } = this;
    if (Math.hypot(cx - f[0], cz - f[1]) < 6 && f[2] === sol.key) return;
    const R = [85, 120, 165, 200][this.tier];
    let novas = 0;
    M!.begin();
    for (const t of this.mata.trunks) {
      const dx = t.x - cx;
      const dz = t.z - cz;
      if (dx * dx + dz * dz > R * R || t.copa < 0.35) continue;
      // o chão embaixo da mancha só é medido uma vez por árvore (enquanto o sol não anda)
      let b = t.sb;
      if (!b || b[0] !== sol.key) {
        if (novas > 40) continue;
        novas++;
        b = t.sb = new Float32Array(4);
        this.piso(t.x + sol.dx * t.meio, t.z + sol.dz * t.meio, Math.max(1.5, t.copa * 0.7), b, 1);
        b[0] = sol.key;
        b[1] -= t.y;
      }
      const comp = t.copa * 2 * Math.sqrt(1 + sol.l * sol.l * 0.55);
      M!.push(0, t.x + sol.dx * t.meio, t.y + b[1], t.z + sol.dz * t.meio, sol.yaw, t.copa * 2.1, comp, 1, b[2], b[3]);
      // o escuro embaixo da copa prende a árvore no chão a qualquer hora e com o céu fechado
      M!.push(0, t.x, t.y + 0.1, t.z, 0, t.copa * 1.7, t.copa * 1.7, 0.62, b[2], b[3]);
      const l = sol.l * t.meio;
      if (l > t.copa * 0.7 && t.r > 0.06) M!.push(2, t.x + sol.dx * t.meio * 0.42, t.y + b[1] * 0.42, t.z + sol.dz * t.meio * 0.42, sol.yaw, t.r * 2.6, l * 0.95, 0.9, b[2], b[3]);
    }
    const P = this.pisoCasa;
    for (const c of this.casas.values()) {
      if (Math.hypot(c.x - cx, c.z - cz) > R * 1.5) continue;
      const [mx, mz, w, l, h] = c.m;
      if (!h) continue;
      const cc = Math.cos(c.yaw);
      const ss = Math.sin(c.yaw);
      const x = c.x + (cc * mx + ss * mz) * c.t;
      const z = c.z + (cc * mz - ss * mx) * c.t;
      M!.push(1, x, c.y + 0.12, z, c.yaw, w * 2 * c.t + 1.4, l * 2 * c.t + 1.4, 0.8);
      this.piso(x + sol.dx * h * 0.4 * c.t, z + sol.dz * h * 0.4 * c.t, 3, P, 0);
      M!.push(1, x + sol.dx * h * 0.4 * c.t, P[0] + 0.1, z + sol.dz * h * 0.4 * c.t, c.yaw, w * 2 * c.t + Math.abs(cc * sol.dx - ss * sol.dz) * h * 0.5 * c.t, l * 2 * c.t + Math.abs(ss * sol.dx + cc * sol.dz) * h * 0.5 * c.t, 0.85, P[1], P[2]);
    }
    for (let q = Math.ceil((s - 30) / SPAN) * SPAN; q < s + R; q += SPAN) {
      if (!poleOk(this.road, q)) continue;
      const lat = poleLat(this.road, q);
      this.road.sample(q, O);
      const x = O[0] + Math.cos(O[3]) * lat;
      const z = O[2] - Math.sin(O[3]) * lat;
      const l = sol.l * 9;
      this.piso(x + sol.dx * 4.5, z + sol.dz * 4.5, 2, P, 0);
      M!.push(2, x + sol.dx * 4.5, P[0], z + sol.dz * 4.5, sol.yaw, 0.55, l, 0.95, P[1], P[2]);
      M!.push(0, x, this.road.terrain(q, lat, O[1]) + 0.05, z, 0, 1.3, 1.3, 1.1);
    }
    M!.end();
    if (novas <= 40) this.feito = [cx, cz, sol.key];
  }
  private pisoCasa = new Float32Array(3);
  dispose(): void {
    this.mata.dispose();
    this.blobs.dispose();
    this.manchas?.dispose();
    this.grass?.dispose();
    this.bm.dispose();
    this.rm.dispose();
    this.leafMat.dispose();
  }
}

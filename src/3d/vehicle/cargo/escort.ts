/* ============================================================
 *  CARGAS — carro de escolta de carga larga: furgão amarelo (ou viatura própria, azul e branca) com barra de
 *  luz girando no teto, painel de setas de lâmpadas atrás e placa "CARGA LARGA".
 *  Parte dos carros do trânsito (src/3d/road/cars). Origem no chão, no meio; frente em +z.
 *    const e = buildEscort('furgao'); e.seta('esq'); por quadro: e.tick(tempo, noite 0..1)
 * ============================================================ */
import * as THREE from 'three';
import { t } from '../../../i18n';
import { lod } from '../../model/level';
import { S } from '../../model/mats';
import { Mb, part, type P3 } from '../../model/mb';
import { K } from '../../model/parts';
import { buildRoadCar, type Car } from '../../road/cars';

export type EscortKind = 'furgao' | 'viatura';
export type Seta = 'esq' | 'dir' | 'dois' | 'nada';
export interface Escort extends Car {
  /** pisca, gira e anda com a seta. noite 0..1 acende o facho girando no asfalto */
  tick(time: number, night?: number): void;
  seta(s: Seta): void;
  /** liga/desliga a barra do teto */
  giro(on: boolean): void;
}

/* ---- placas (texto no idioma do jogador) ---- */
let signM: THREE.MeshLambertMaterial | null = null;
function signMat(): THREE.MeshLambertMaterial {
  if (signM) return signM;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const x = c.getContext('2d')!;
  const fit = (s: string, h: number, w: number, cx: number, cy: number, col: string) => {
    x.font = `900 ${h}px "Arial Black", Arial, sans-serif`;
    const k = Math.min(1, w / x.measureText(s).width);
    x.save();
    x.translate(cx, cy);
    x.scale(k, 1);
    x.fillStyle = col;
    x.fillText(s, 0, 0);
    x.restore();
  };
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  // 0: carga larga
  x.fillStyle = '#f7bd1e';
  x.fillRect(0, 0, 512, 128);
  x.strokeStyle = '#17181a';
  x.lineWidth = 9;
  x.strokeRect(11, 11, 490, 106);
  fit(t('ouro.escolta.placa', 'CARGA LARGA'), 78, 460, 256, 67, '#17181a');
  // 1: lateral da viatura
  x.fillStyle = '#1d3f86';
  x.fillRect(0, 128, 512, 128);
  x.fillStyle = '#f7bd1e';
  x.fillRect(0, 128, 512, 10);
  x.fillRect(0, 246, 512, 10);
  fit(t('ouro.escolta.lado', 'ESCOLTA'), 84, 470, 256, 195, '#ffffff');
  // 2: emblema próprio (estrada subindo num sol)
  x.save();
  x.translate(128, 384);
  x.fillStyle = '#1d3f86';
  x.beginPath();
  x.moveTo(0, -112);
  x.quadraticCurveTo(60, -84, 104, -92);
  x.quadraticCurveTo(108, 50, 0, 112);
  x.quadraticCurveTo(-108, 50, -104, -92);
  x.quadraticCurveTo(-60, -84, 0, -112);
  x.fill();
  x.strokeStyle = '#f7bd1e';
  x.lineWidth = 9;
  x.stroke();
  x.fillStyle = '#f7bd1e';
  x.beginPath();
  x.arc(0, -8, 38, Math.PI, 0);
  x.fill();
  x.fillStyle = '#ffffff';
  x.beginPath();
  x.moveTo(-50, 60);
  x.lineTo(-9, -8);
  x.lineTo(9, -8);
  x.lineTo(50, 60);
  x.fill();
  x.fillStyle = '#1d3f86';
  for (const [y, h, w] of [[4, 10, 3], [24, 14, 5], [46, 14, 7]]) x.fillRect(-w / 2, y, w, h);
  x.restore();
  const tx = new THREE.CanvasTexture(c);
  tx.colorSpace = THREE.SRGBColorSpace;
  tx.anisotropy = 4;
  signM = new THREE.MeshLambertMaterial({ map: tx, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 0.16, transparent: true, alphaTest: 0.4, polygonOffset: true, polygonOffsetFactor: -2 });
  return signM;
}
const R: Record<'larga' | 'lado' | 'selo', [number, number, number, number]> = { larga: [0, 0.75, 1, 1], lado: [0, 0.5, 1, 0.75], selo: [0, 0, 0.5, 0.5] };
type Sign = [keyof typeof R, number, number, P3, number, number?];
function signs(l: Sign[]): THREE.Mesh {
  const P: number[] = [];
  const N: number[] = [];
  const U: number[] = [];
  const I: number[] = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler(0, 0, 0, 'YXZ');
  const v = new THREE.Vector3();
  l.forEach(([r, w, h, p, ry, rx = 0], i) => {
    q.setFromEuler(e.set(rx, ry, 0, 'YXZ'));
    const [u0, v0, u1, v1] = R[r];
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      v.set((a - 0.5) * w, (b - 0.5) * h, 0).applyQuaternion(q);
      P.push(v.x + p[0], v.y + p[1], v.z + p[2]);
      v.set(0, 0, 1).applyQuaternion(q);
      N.push(v.x, v.y, v.z);
      U.push(a ? u1 : u0, b ? v1 : v0);
    }
    I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  return new THREE.Mesh(g, signMat());
}

/* ---- luzes ---- */
let glowT: THREE.Texture | null = null;
function glow(): THREE.Texture {
  if (glowT) return glowT;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, 'rgba(255,255,255,.55)');
  g.addColorStop(0.5, 'rgba(255,255,255,.12)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return (glowT = new THREE.CanvasTexture(c));
}
/** facho duplo girando: dois leques com ponta acesa e borda apagada, deitados para o chão */
function beamGeo(): THREE.BufferGeometry {
  const P: number[] = [];
  const C: number[] = [];
  const I: number[] = [];
  const NR = 5;
  const NA = 6;
  for (const s of [1, -1]) {
    const o = P.length / 3;
    for (let r = 0; r <= NR; r++)
      for (let i = 0; i <= NA; i++) {
        const k = (r / NR) ** 1.4;
        const e = (i / NA) * 2 - 1;
        const a = e * 0.36;
        P.push(Math.sin(a) * 9 * k * s, -1.75 * k, Math.cos(a) * 9 * k * s);
        const c = (1 - k) * (1 - e * e) ** 1.2;
        C.push(c, c, c);
        if (r < NR && i < NA) {
          const q = o + r * (NA + 1) + i;
          I.push(q, q + NA + 1, q + 1, q + 1, q + NA + 1, q + NA + 2);
        }
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  return g;
}

interface Dim {
  /** teto: altura e z da barra, altura e z do painel de trás, meia largura, trás e lateral */
  bar: [number, number];
  board: [number, number];
  hw: number;
  back: number;
  side: [number, number, number];
}
const DIM: Record<EscortKind, Dim> = {
  furgao: { bar: [1.89, 0.62], board: [2.0, -1.72], hw: 0.95, back: -2.44, side: [0.952, 0.74, 0.05] },
  viatura: { bar: [1.6, 0.05], board: [1.66, -1.72], hw: 0.9, back: -2.4, side: [0.902, 0.66, -0.02] },
};
const COLS = 15;
const ROWS = 5;
/** lâmpadas da seta: linha do meio inteira e a ponta em V (para a esquerda de quem vem atrás) */
const ARROW = (() => {
  const s: [number, number][] = [];
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) if (r === 2 || c === Math.abs(r - 2) + 1) s.push([c, r]);
  return s;
})();

export function buildEscort(kind: EscortKind = 'furgao'): Escort {
  const pol = kind === 'viatura';
  const d = DIM[kind];
  const car = buildRoadCar(pol ? 'wagon' : 'van', pol ? 0xf1f0ea : 0xf2b20f, pol ? 41 : 40);
  const root = car.root;
  const [by, bz] = d.bar;
  const [py, pz] = d.board;
  const PW = 1.5;
  const PH = 0.52;
  const pc = py + 0.3 + PH / 2;
  root.add(
    part((b: Mb) => {
      // travessas do teto com pés
      b.use([0.4, 0.6, 0.05, 0.1], 0x2b2d31);
      for (const z of [bz, pz + 0.1, pz + 0.75]) b.box(d.hw * 1.36, 0.035, 0.06, 0, (z === bz ? by : py) + 0.0, z, 0.012);
      b.both(() => b.box(0.05, 0.06, 0.09, d.hw * 0.62, by - 0.035, bz, 0.014).box(0.05, 0.06, 0.09, d.hw * 0.62, py - 0.035, pz + 0.1, 0.014).box(0.05, 0.06, 0.09, d.hw * 0.62, py - 0.035, pz + 0.75, 0.014));
      // barra de luz: base, tampas e miolo com alto-falante
      b.use(S.plastic, 0x1b1c1f).box(1.26, 0.05, 0.27, 0, by + 0.045, bz, 0.02).box(1.2, 0.02, 0.24, 0, by + 0.166, bz, 0.01);
      b.use(S.plastic, 0x2a2c30).box(0.2, 0.09, 0.25, 0, by + 0.11, bz, 0.02);
      b.fine(() => {
        b.use(S.plastic, 0x0e0f10);
        for (let i = 0; i < 5; i++) b.box(0.15, 0.007, 0.006, 0, by + 0.08 + i * 0.015, bz + 0.126, 0);
      });
      // painel de setas: caixa preta com moldura zebrada, braços e chapa de trás
      b.use(S.paint, pol ? 0xf1f0ea : 0xf2b20f).box(PW + 0.08, PH + 0.08, 0.05, 0, pc, pz + 0.032, 0.02);
      b.use(S.plastic, 0x131416).box(PW, PH, 0.05, 0, pc, pz, 0.01);
      b.both(() => {
        b.use([0.4, 0.6, 0.05, 0.1], 0x2b2d31).bar([0.5, py, pz + 0.1], [0.5, pc, pz + 0.06], 0.02, 6).bar([0.5, py, pz + 0.75], [0.5, pc + 0.12, pz + 0.07], 0.016, 6);
      });
      // placa de texto embaixo do painel e outra na frente do teto
      b.use(S.paint, 0x2b2d31).box(PW + 0.08, 0.27, 0.03, 0, py + 0.155, pz + 0.012, 0.008);
      if (!pol) b.box(1.3, 0.25, 0.03, 0, by + 0.32, bz - 0.02, 0.008).box(0.04, 0.2, 0.03, 0.45, by + 0.14, bz - 0.17, 0.006).box(0.04, 0.2, 0.03, -0.45, by + 0.14, bz - 0.17, 0.006);
      // antenas e bandeirolas nas quinas de trás
      b.use(S.rubber, 0x141517).bar([0.42, py, pz + 1.15], [0.47, py + 0.85, pz + 0.95], 0.007, 5).cyl(0.02, 0.05, 'y', 0.42, py, pz + 1.15, 8, 0.004);
      if (!pol)
        b.both(() => {
          b.use(S.steel, K.steel).bar([d.hw - 0.06, 1.05, d.back + 0.1], [d.hw + 0.08, 1.62, d.back - 0.02], 0.01, 5);
          b.use([0.92, 0, 0, 0.05], 0xe2381f).surf((u, v) => [d.hw + 0.075 + u * 0.3, 1.6 - v * 0.24 - u * u * 0.05, d.back - 0.02 + Math.sin(u * 5) * 0.035], 6, 2, { two: 0.004 });
        });
      // faixas: zebrado atrás e refletivo na lateral
      b.decal('hazard', 1.5, 0.15, 0, 0.83, d.back - 0.012, Math.PI);
      b.decals2('reflect', 1.9, 0.055, d.side[0] + 0.002, d.side[1] - 0.17, d.side[2]);
      if (!pol) b.decals2('hazard', 1.9, 0.17, d.side[0] + 0.002, d.side[1], d.side[2]);
    }, 30, 0.1),
  );
  const S2: Sign[] = [['larga', PW + 0.04, 0.24, [0, py + 0.155, pz - 0.006], Math.PI]];
  if (pol) S2.push(['lado', 1.55, 0.3, [d.side[0] + 0.003, d.side[1] + 0.02, d.side[2]], Math.PI / 2], ['lado', 1.55, 0.3, [-d.side[0] - 0.003, d.side[1] + 0.02, d.side[2]], -Math.PI / 2], ['selo', 0.44, 0.44, [0, 1.085, 1.5], 0, -1.47]);
  else S2.push(['larga', 1.27, 0.22, [0, by + 0.32, bz - 0.003], 0]);
  root.add(signs(S2));

  // lentes da barra (1 chamada) e lâmpadas da seta (1 chamada)
  const NL = 10;
  const bar = new THREE.InstancedMesh(new THREE.BoxGeometry(0.104, 0.1, 0.235), new THREE.MeshBasicMaterial({ toneMapped: false }), NL);
  const M = new THREE.Matrix4();
  const X = (i: number) => (i < NL / 2 ? -1 : 1) * (0.155 + (i % (NL / 2)) * 0.108);
  for (let i = 0; i < NL; i++) bar.setMatrixAt(i, M.makeTranslation(X(i), by + 0.108, bz));
  const base = (i: number) => (pol ? (X(i) > 0 ? 0x1f56ff : 0xff2a1c) : 0xff9a12);
  const nl = ARROW.length;
  const arr = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.036, 0.036, 0.02, lod() ? 6 : 10).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ toneMapped: false }), nl);
  const place = (dir: number) => {
    // vista de trás: a direita de quem olha é −x… a ponta da seta "esq" fica em +x
    ARROW.forEach(([c, r], i) => arr.setMatrixAt(i, M.makeTranslation(dir * (0.5 - (c + 0.5) / COLS) * (PW - 0.12), pc + ((r - 2) / ROWS) * (PH - 0.06), pz - 0.03)));
    arr.instanceMatrix.needsUpdate = true;
  };
  const halo = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0.38, by + 0.13, bz + 0.16, -0.38, by + 0.13, bz + 0.16, 0.38, by + 0.13, bz - 0.16, -0.38, by + 0.13, bz - 0.16], 3)).setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(12), 3)),
    new THREE.PointsMaterial({ size: 1.5, map: glow(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
  );
  halo.frustumCulled = false;
  halo.renderOrder = 6;
  const beams = [0.38, -0.38].map((x, i) => {
    const m = new THREE.Mesh(BEAM ??= beamGeo(), new THREE.MeshBasicMaterial({ color: pol ? (i ? 0xff2a1c : 0x1f56ff) : 0xffa21a, vertexColors: true, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    m.position.set(x, by + 0.12, bz);
    m.visible = false;
    m.renderOrder = 5;
    root.add(m);
    return m;
  });
  root.add(bar, arr, halo);

  let seta: Seta = 'dois';
  let on = true;
  const c = new THREE.Color();
  const hc = halo.geometry.attributes.color as THREE.BufferAttribute;
  const e: Escort = {
    ...car,
    seta(s) {
      seta = s;
      place(s === 'dir' ? -1 : 1);
    },
    giro(v) {
      on = v;
    },
    tick(time, night = 0) {
      const w = time * 7.4;
      for (let i = 0; i < NL; i++) {
        const side = X(i) > 0 ? 0 : 1.9;
        const p = on ? Math.pow(Math.abs(Math.cos(w * 0.5 + side + (Math.abs(X(i)) - 0.38) * 2.4)), 7) : 0;
        c.set(base(i)).multiplyScalar(0.34 + p * 0.9);
        if (p > 0.55) c.lerp(W, (p - 0.55) * 1.5);
        bar.setColorAt(i, c);
      }
      bar.instanceColor!.needsUpdate = true;
      for (let i = 0; i < 4; i++) {
        const p = on ? Math.pow(Math.abs(Math.cos(w * 0.5 + (i % 2 ? 1.9 : 0))), 7) : 0;
        c.set(base(i % 2 ? 0 : NL - 1)).multiplyScalar(p * (0.35 + night * 0.75));
        hc.setXYZ(i, c.r, c.g, c.b);
      }
      hc.needsUpdate = true;
      beams.forEach((m, i) => {
        m.visible = on && night > 0.15;
        m.rotation.y = w * 0.5 + (i ? 1.9 : 0);
        (m.material as THREE.MeshBasicMaterial).opacity = night * 0.32;
      });
      // seta anda da cauda para a ponta; "dois" pisca as duas pontas
      const f = (time * 1.35) % 1;
      ARROW.forEach(([q, r], i) => {
        const lit = seta === 'nada' ? 0 : seta === 'dois' ? (f < 0.5 && (r === 2 || q < 5) ? 1 : 0) : f > 0.86 ? 0 : 1 - q / COLS < f * 1.35 ? 1 : 0;
        c.set(lit ? 0xffb52e : 0x3a2c12);
        arr.setColorAt(i, c);
      });
      arr.instanceColor!.needsUpdate = true;
    },
  };
  e.seta('dois');
  e.tick(0);
  return e;
}
let BEAM: THREE.BufferGeometry | undefined;
const W = new THREE.Color(0xffffff);

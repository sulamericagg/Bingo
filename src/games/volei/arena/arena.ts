/* ============================================================
 *  VÔLEI BLOOP — monta um cenário (venues.ts): quadra, linhas, rede que balança, placas, arquibancada,
 *  peças do tema, torcida de papel. ~12 chamadas de desenho no total, em qualquer cenário.
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../../core/quality';
import { COURT_X, COURT_Z, NET_BOT, NET_HALF, NET_TOP, POST_X, WALL_X, WALL_Z } from '../sim/ball';
import { FLOORS, type FloorId, floorTex } from './floors';
import { glow, solid, textured } from './look';
import { Kit, PROPS } from './props';
import type { Place, Struct, Venue } from './venues';

const BOARD_H = 0.86;
function rng(seed: number): () => number {
  let s = seed % 2147483647 || 7;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
const hash = (s: string) => [...s].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) >>> 0, 7);

/** fileiras de arquibancada por lado: trás, esquerda, direita, frente (atrás da câmera) */
const ROWS: Record<Struct, [number, number, number, number]> = {
  arena: [7, 7, 7, 5],
  bowl: [8, 8, 8, 5],
  sides: [0, 6, 6, 0],
  back: [6, 3, 0, 0],
  small: [0, 3, 3, 0],
  gym: [0, 4, 0, 0],
  hall: [0, 0, 0, 0],
  cage: [0, 0, 0, 0],
  open: [0, 0, 0, 0],
};
const STEP_D = 0.85;
const STEP_H = 0.42;

const CROWD_N = 16;
let crowdCv: HTMLCanvasElement | null = null;
/** 16 torcedores de papel × 2 caras (sentado · gritando de braço para cima) */
function crowdAtlas(): HTMLCanvasElement {
  if (crowdCv) return crowdCv;
  const S = 64;
  const c = document.createElement('canvas');
  c.width = S * CROWD_N;
  c.height = S * 2;
  const x = c.getContext('2d')!;
  const cols = ['#ff7a9a', '#ffc83a', '#5ac8f0', '#8ad05a', '#b08af0', '#ff9a4a', '#5ad8b0', '#f0f0f8', '#e86a5a', '#7a9af0', '#ffd8a0', '#c8e86a', '#ff9ad8', '#6ab8a0', '#d8a070', '#a8b4d0'];
  const shirt = ['#3a5ac0', '#e8483e', '#ffffff', '#ffb42a', '#2f8a5a', '#8a4ac0', '#ff6a9a', '#3a3a5a'];
  for (let i = 0; i < CROWD_N; i++)
    for (let f = 0; f < 2; f++) {
      x.save();
      x.translate(i * S + S / 2, f * S);
      const body = cols[i];
      const y = f ? 26 : 29;
      const parts = (fill: boolean) => {
        const arm = (sx: number) => {
          x.beginPath();
          if (f) {
            x.moveTo(sx * 12, 44);
            x.quadraticCurveTo(sx * 24, 34, sx * 21, 12);
          } else {
            x.moveTo(sx * 12, 46);
            x.quadraticCurveTo(sx * 19, 50, sx * 13, 57);
          }
        };
        if (fill) {
          x.strokeStyle = body;
          x.lineWidth = 7;
          arm(1);
          x.stroke();
          arm(-1);
          x.stroke();
          x.fillStyle = shirt[(i * 3) % 8];
          x.beginPath();
          x.roundRect(-13, 41, 26, 30, 9);
          x.fill();
          x.fillStyle = body;
          x.beginPath();
          x.ellipse(0, y, 15, 14.5, 0, 0, 7);
          x.fill();
        } else {
          x.stroke();
          arm(1);
          x.stroke();
          arm(-1);
          x.stroke();
        }
      };
      x.lineCap = x.lineJoin = 'round';
      for (const [w, col] of [[8.5, 'rgba(52,30,70,.9)'], [5.6, '#fffcf6']] as const) {
        x.strokeStyle = col;
        for (const sx of [1, -1]) {
          x.lineWidth = 7 + w;
          x.beginPath();
          if (f) {
            x.moveTo(sx * 12, 44);
            x.quadraticCurveTo(sx * 24, 34, sx * 21, 12);
          } else {
            x.moveTo(sx * 12, 46);
            x.quadraticCurveTo(sx * 19, 50, sx * 13, 57);
          }
          x.stroke();
        }
        x.lineWidth = w;
        x.beginPath();
        x.roundRect(-13, 41, 26, 30, 9);
        x.stroke();
        x.beginPath();
        x.ellipse(0, y, 15, 14.5, 0, 0, 7);
        x.stroke();
      }
      parts(true);
      // enfeite: boné, laço, orelhas, topete
      const k = i % 5;
      x.fillStyle = shirt[(i * 5 + 1) % 8];
      if (k === 0) {
        x.beginPath();
        x.ellipse(0, y - 9, 14, 8, 0, Math.PI, 0);
        x.fill();
        x.fillRect(0, y - 10, 19, 3);
      } else if (k === 1) {
        for (const s of [1, -1]) {
          x.beginPath();
          x.ellipse(s * 5 + 6, y - 13, 5, 4, s * 0.4, 0, 7);
          x.fill();
        }
      } else if (k === 2) {
        x.fillStyle = body;
        for (const s of [1, -1]) {
          x.beginPath();
          x.arc(s * 10, y - 12, 5, 0, 7);
          x.fill();
        }
      } else if (k === 3) x.fillRect(-14, y - 9, 28, 4);
      x.fillStyle = '#2a1640';
      if (f) {
        x.lineWidth = 2.4;
        x.strokeStyle = '#2a1640';
        for (const s of [1, -1]) {
          x.beginPath();
          x.arc(s * 5.5, y, 3, Math.PI, 0);
          x.stroke();
        }
        x.beginPath();
        x.ellipse(0, y + 6.5, 4.6, 4.8, 0, 0, 7);
        x.fill();
        x.fillStyle = '#ff6a7a';
        x.beginPath();
        x.ellipse(0, y + 9, 3, 2, 0, 0, 7);
        x.fill();
      } else {
        for (const s of [1, -1]) {
          x.beginPath();
          x.ellipse(s * 5.5, y - 0.5, 2.3, 3, 0, 0, 7);
          x.fill();
        }
        x.lineWidth = 1.8;
        x.strokeStyle = '#2a1640';
        x.beginPath();
        x.arc(0, y + 3.5, 3.4, 0.3, Math.PI - 0.3);
        x.stroke();
      }
      x.restore();
    }
  return (crowdCv = c);
}

export class Arena {
  readonly obj = new THREE.Group();
  readonly floor: (typeof FLOORS)[FloorId];
  /** 0..1 empolgação da torcida */
  excite = 0;
  private own: { dispose(): void }[] = [];
  private net!: THREE.Mesh;
  private netP!: Float32Array;
  private netWave: { x: number; y: number; a: number; t: number }[] = [];
  private boards!: THREE.CanvasTexture;
  private crowdU = { uT: { value: 0 }, uE: { value: 0 } };
  crowdCount = 0;
  constructor(
    readonly v: Venue,
    readonly tier: Tier,
    paper: THREE.Color,
  ) {
    this.floor = FLOORS[v.floor];
    const q = tier === 0 ? 0 : tier <= 1 ? 1 : 2;
    const kit = new Kit(q, rng(hash(v.id)));
    this.court(v, tier);
    this.netMesh();
    this.posts(kit, v);
    const seats = this.structure(kit, v);
    this.scatter(kit, v);
    if (!kit.g.empty) this.add(kit.g.build(), solid(tier));
    if (!kit.l.empty) this.add(kit.l.build(), glow());
    this.board(v);
    this.crowd(seats, v, tier, paper, kit.rnd);
  }
  private add(g: THREE.BufferGeometry, m: THREE.Material, o: { shadow?: boolean; order?: number } = {}): THREE.Mesh {
    const e = new THREE.Mesh(g, m);
    e.matrixAutoUpdate = false;
    e.receiveShadow = !!o.shadow;
    if (o.order) e.renderOrder = o.order;
    this.obj.add(e);
    this.own.push(g, m);
    return e;
  }
  /* ------------------------------ chão ------------------------------ */
  private court(v: Venue, tier: Tier): void {
    const size = tier === 0 ? 256 : 512;
    const plane = (w: number, d: number, y: number, f: FloorId, col: string, hole?: [number, number]) => {
      const def = FLOORS[f];
      const T = floorTex(f, size);
      let g: THREE.BufferGeometry;
      if (hole) {
        const s = new THREE.Shape([new THREE.Vector2(-w / 2, -d / 2), new THREE.Vector2(w / 2, -d / 2), new THREE.Vector2(w / 2, d / 2), new THREE.Vector2(-w / 2, d / 2)]);
        const [a, b] = hole;
        s.holes.push(new THREE.Path([new THREE.Vector2(-a / 2, -b / 2), new THREE.Vector2(-a / 2, b / 2), new THREE.Vector2(a / 2, b / 2), new THREE.Vector2(a / 2, -b / 2)]));
        g = new THREE.ShapeGeometry(s);
      } else g = new THREE.PlaneGeometry(w, d, 1, 1);
      g.rotateX(-Math.PI / 2);
      const p = g.getAttribute('position');
      const uv = g.getAttribute('uv');
      for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / def.m, p.getZ(i) / def.m);
      g.translate(0, y, 0);
      this.add(g, textured(tier, T.map, T.normal, col, def.rough, def.nrm), { shadow: tier === 3 });
    };
    plane(COURT_X * 2, COURT_Z * 2, 0, v.floor, v.court);
    plane((WALL_X + 0.1) * 2, (WALL_Z + 0.1) * 2, 0, v.outFloor ?? v.floor, v.out, [COURT_X * 2, COURT_Z * 2]);
    if (v.ground !== 'none') plane(260, 260, -0.03, v.ground, v.groundCol, [(WALL_X + 0.08) * 2, (WALL_Z + 0.08) * 2]);
    // linhas: tinta (ou fita, na areia) 7 cm, 1 malha
    const lines: THREE.BufferGeometry[] = [];
    const L = (w: number, d: number, x: number, z: number) => {
      const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
      g.translate(x, 0.012, z);
      lines.push(g);
    };
    const t = this.floor.tape ? 0.09 : 0.075;
    for (const s of [-1, 1]) {
      L(t, COURT_Z * 2 + t, s * COURT_X, 0);
      L(COURT_X * 2 + t, t, 0, s * COURT_Z);
      if (!this.floor.tape) {
        L(COURT_X * 2, t, 0, s * 3);
        for (let i = 0; i < 5; i++) for (const e of [-1, 1]) L(0.2, t, e * (COURT_X + 0.28 + i * 0.38), s * 3);
      }
    }
    if (!this.floor.tape) L(COURT_X * 2, t, 0, 0);
    const n = lines.reduce((a, g) => a + g.getAttribute('position').count, 0);
    const P = new Float32Array(n * 3);
    const I: number[] = [];
    let o = 0;
    for (const g of lines) {
      const p = g.getAttribute('position');
      for (const k of g.index!.array) I.push(k + o);
      P.set(p.array as Float32Array, o * 3);
      o += p.count;
      g.dispose();
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(P, 3));
    lg.setIndex(I);
    lg.computeVertexNormals();
    this.add(lg, new THREE.MeshLambertMaterial({ color: v.line ?? '#ffffff', emissive: v.line ?? '#ffffff', emissiveIntensity: 0.18, polygonOffset: true, polygonOffsetFactor: -1 }), { shadow: tier === 3 });
  }
  /* ------------------------------ rede ------------------------------ */
  private netMesh(): void {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 128;
    const x = c.getContext('2d')!;
    const h = NET_TOP + 0.03 - NET_BOT;
    const px = 128 / h;
    x.strokeStyle = 'rgba(28,20,44,0.92)';
    x.lineWidth = 2;
    const step = 0.115;
    const W = NET_HALF * 2;
    x.beginPath();
    for (let i = 0; i <= W / step; i++) {
      x.moveTo(((i * step) / W) * 1024, 0);
      x.lineTo(((i * step) / W) * 1024, 128);
    }
    for (let i = 0; i < h / step; i++) {
      x.moveTo(0, i * step * px);
      x.lineTo(1024, i * step * px);
    }
    x.stroke();
    x.fillStyle = '#ffffff';
    x.fillRect(0, 0, 1024, 0.085 * px);
    x.fillRect(0, 128 - 0.05 * px, 1024, 0.05 * px);
    x.fillStyle = 'rgba(40,20,80,.35)';
    x.fillRect(0, 0.085 * px, 1024, 1.6);
    // faixas laterais
    x.fillStyle = '#ffffff';
    for (const s of [-1, 1]) x.fillRect(((s * COURT_X + NET_HALF) / W) * 1024 - 4, 0, 8, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const g = new THREE.PlaneGeometry(W, h, 38, 6);
    g.translate(0, NET_BOT + h / 2, 0);
    this.netP = g.getAttribute('position').array as Float32Array;
    const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false, alphaTest: 0.05 });
    this.net = this.add(g, m, { order: 2 });
    this.net.frustumCulled = false;
    this.own.push(tex);
  }
  /** bola bateu na rede: ondula a partir dali */
  netHit(x: number, y: number, power: number): void {
    if (this.netWave.length > 3) this.netWave.shift();
    this.netWave.push({ x, y, a: Math.max(-0.5, Math.min(0.5, power * 0.045)), t: 0 });
  }
  private posts(k: Kit, v: Venue): void {
    const c = v.post ?? '#e8ecf4';
    for (const s of [-1, 1]) {
      k.at(0, 0).cyl(0.07, 0.08, NET_TOP + 0.12, s * POST_X, 0, 0, c, 10).cyl(0.13, 0.14, 1.5, s * POST_X, 0.02, 0, v.accent, 10).sph(0.09, s * POST_X, NET_TOP + 0.13, 0, v.accent, 1, 1, 1, 8);
      k.box(POST_X - NET_HALF, 0.03, 0.03, (s * (POST_X + NET_HALF)) / 2, NET_TOP - 0.05, 0, '#ffffff').box(POST_X - NET_HALF, 0.03, 0.03, (s * (POST_X + NET_HALF)) / 2, NET_BOT + 0.03, 0, '#ffffff');
      // antena listrada
      for (let i = 0; i < 8; i++) k.cyl(0.018, 0.018, 0.21, s * COURT_X, NET_TOP - 0.85 + i * 0.21, 0.02, i % 2 ? '#ffffff' : '#ff3a3a', 6);
    }
    // cadeira do juiz
    if (v.struct !== 'open' || v.floor === 'sand') {
      k.at(6.6, 0, -Math.PI / 2);
      for (const x of [-0.35, 0.35]) k.box(0.07, 1.9, 0.07, x, 0, 0.3, '#ffffff', 0, -0.12).box(0.07, 1.8, 0.07, x, 0, -0.35, '#ffffff', 0, 0.08);
      for (let i = 0; i < 4; i++) k.box(0.7, 0.05, 0.07, 0, 0.35 + i * 0.38, 0.27 - i * 0.045, '#ffffff');
      k.box(0.8, 0.08, 0.6, 0, 1.72, 0, v.accent).box(0.8, 0.7, 0.07, 0, 1.8, -0.3, v.accent);
    }
  }
  /* ------------------------------ arquibancada ------------------------------ */
  /** posição dos lugares: [x, y, z, giro] */
  private structure(k: Kit, v: Venue): number[] {
    const seats: number[] = [];
    const R = ROWS[v.struct];
    const cA = v.stand ?? '#c8ccd8';
    const cB = v.accent;
    const sides: [number, number, number, number, number][] = [
      // eixo ao longo, distância, sinal, comprimento, fileiras
      [0, WALL_Z, -1, WALL_X * 2 + 1, R[0]],
      [1, WALL_X, -1, WALL_Z * 2 - 2, R[1]],
      [1, WALL_X, 1, WALL_Z * 2 - 2, R[2]],
      [0, WALL_Z, 1, WALL_X * 2 + 1, R[3]],
    ];
    for (const [ax, dist, sg, len, rows] of sides) {
      for (let r = 0; r < rows; r++) {
        const d = dist + 0.75 + r * STEP_D;
        const h = 0.62 + r * STEP_H;
        const L = v.struct === 'bowl' || v.struct === 'arena' ? len + r * 1.4 : len;
        if (ax) k.at(0, 0).box(STEP_D, h, L, sg * (d + STEP_D / 2), 0, 0, r % 2 ? cA : cB);
        else k.at(0, 0).box(L, h, STEP_D, 0, 0, sg * (d + STEP_D / 2), r % 2 ? cA : cB);
        const n = Math.floor(L / 0.74);
        for (let i = 0; i < n; i++) {
          if (i % 9 === 4) continue; // escada
          const a = -L / 2 + (i + 0.5) * (L / n) + (k.rnd() - 0.5) * 0.12;
          if (ax) seats.push(sg * (d + 0.42), h, a, sg < 0 ? Math.PI / 2 : -Math.PI / 2);
          else seats.push(a, h, sg * (d + 0.42), sg < 0 ? 0 : Math.PI);
        }
      }
      if (rows > 4 && ax) k.at(0, 0).box(0.3, rows * STEP_H + 2.4, len, sg * (dist + 0.9 + rows * STEP_D), 0, 0, cB);
      if (rows > 4 && !ax) k.at(0, 0).box(len + rows * 1.4, rows * STEP_H + 2.4, 0.3, 0, 0, sg * (dist + 0.9 + rows * STEP_D), cB);
    }
    // de pé atrás das placas
    if (v.struct === 'open' || v.struct === 'cage' || v.struct === 'hall' || v.struct === 'back' || v.struct === 'gym') {
      const m = v.struct === 'open' ? 1 : v.struct === 'gym' ? 0.6 : 1.4;
      for (let i = 0; i < 34 * m; i++) seats.push((k.rnd() - 0.5) * 17, 0, -(WALL_Z + 0.7 + k.rnd() * 1.6), 0);
      if (v.struct !== 'gym')
        for (const s of [-1, 1]) for (let i = 0; i < 28 * m; i++) if (!(v.struct === 'back' && s < 0)) seats.push(s * (WALL_X + 0.7 + k.rnd() * 1.5), 0, (k.rnd() - 0.5) * 24, s < 0 ? Math.PI / 2 : -Math.PI / 2);
    }
    const wall = v.wall ?? '#5a6a9a';
    if (v.struct === 'arena') {
      // ginásio fechado: paredes, treliças e placar pendurado
      const X = WALL_X + 9;
      const Z = WALL_Z + 9;
      k.at(0, 0).box(X * 2, 13, 0.4, 0, 0, -Z, wall).box(X * 2, 13, 0.4, 0, 0, Z, wall).box(0.4, 13, Z * 2, -X, 0, 0, wall).box(0.4, 13, Z * 2, X, 0, 0, wall).box(X * 2, 0.3, Z * 2, 0, 13, 0, v.roof ?? '#2c3454');
      for (let i = -3; i <= 3; i++) {
        k.box(X * 2, 0.25, 0.25, 0, 11.6, i * 6.4, '#8a94b0').box(X * 2, 0.18, 0.18, 0, 12.7, i * 6.4, '#8a94b0');
        for (let j = -6; j <= 6; j++) k.box(0.1, 1.5, 0.1, j * 2.7, 11.6, i * 6.4, '#8a94b0', 0, 0, j % 2 ? 0.7 : -0.7);
        k.lit(true);
        for (const x of [-7, -2.4, 2.4, 7]) k.box(1.6, 0.14, 0.5, x, 11.4, i * 6.4, '#fffbe8');
        k.lit(false);
      }
      k.box(5, 2.2, 1.2, 0, 8.6, -6, '#20263e').lit(true).box(4.5, 1.7, 0.1, 0, 8.85, -5.36, v.accent).box(1.5, 1.1, 0.12, -1.2, 9.15, -5.35, '#fff6c8').box(1.5, 1.1, 0.12, 1.2, 9.15, -5.35, '#fff6c8').lit(false);
      // faixa de luz e bandeiras no alto das paredes
      k.lit(true).box(X * 2, 0.3, 0.1, 0, 6.6, -Z + 0.3, v.accent).lit(false);
      for (let i = -4; i <= 4; i++) k.box(1.5, 2.4, 0.08, i * 3.6, 7.6, -Z + 0.35, i % 2 ? v.accent : '#ffffff');
    } else if (v.struct === 'gym') {
      const X = WALL_X + 5.4;
      const Z = WALL_Z + 3.4;
      k.at(0, 0).box(X * 2, 8, 0.3, 0, 0, -Z, wall).box(X * 2, 8, 0.3, 0, 0, Z, wall).box(0.3, 8, Z * 2, X, 0, 0, wall).box(0.3, 8, Z * 2, -X, 0, 0, wall).box(X * 2, 0.3, Z * 2, 0, 8, 0, v.roof ?? '#d8d0c0').box(X * 2, 1.2, 0.34, 0, 0, -Z + 0.02, cB);
      for (let i = -2; i <= 2; i++) {
        k.box(X * 2, 0.4, 0.3, 0, 7.5, i * 6, '#a87a4a').lit(true).box(3.2, 1.7, 0.08, i * 5, 4.8, -Z + 0.2, '#bfe6ff');
        for (const s of [-1, 1]) k.box(0.08, 1.7, 3.2, s * (X - 0.2), 4.8, i * 6, '#bfe6ff').box(0.4, 0.12, 2, s * 3.6, 7.4, i * 6, '#fffbe8');
        k.lit(false).box(0.1, 1.7, 0.1, i * 5, 4.8, -Z + 0.26, '#ffffff').box(3.2, 0.1, 0.1, i * 5, 5.6, -Z + 0.26, '#ffffff');
      }
    } else if (v.struct === 'hall') {
      const X = WALL_X + 7;
      const Z = WALL_Z + 7.5;
      k.at(0, 0).box(X * 2, 12, 0.4, 0, 0, -Z, wall).box(X * 2, 12, 0.4, 0, 0, Z, wall).box(0.4, 12, Z * 2, -X, 0, 0, wall).box(0.4, 12, Z * 2, X, 0, 0, wall).box(X * 2, 0.3, Z * 2, 0, 12, 0, v.roof ?? '#3a3048').box(X * 2, 0.9, 0.5, 0, 0, -Z + 0.1, cB).box(X * 2, 0.5, 0.6, 0, 11, -Z + 0.1, cB);
    } else if (v.struct === 'bowl' || v.struct === 'sides') {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        k.at(sx * (WALL_X + 8.2), sz * (WALL_Z + (v.struct === 'bowl' ? 7.6 : 3)), Math.atan2(-sx, -sz), 1.25);
        PROPS.flood(k);
      }
      // coberturas das laterais
      if (v.struct === 'bowl')
        for (const s of [-1, 1]) {
          k.at(0, 0).box(5.4, 0.25, WALL_Z * 2, s * (WALL_X + 6.4), 6.7, 0, v.accent, 0, 0, s * 0.16);
          for (let i = -3; i <= 3; i++) k.cyl(0.1, 0.12, 6.6, s * (WALL_X + 8.3), 0, i * 4.2, '#e8ecf4', 6);
        }
    } else if (v.struct === 'cage') {
      for (let i = -1; i <= 1; i++) {
        k.at(i * 10, -(WALL_Z + 3));
        PROPS.fence(k);
        for (const s of [-1, 1]) {
          k.at(s * (WALL_X + 3), i * 10, Math.PI / 2);
          PROPS.fence(k);
        }
      }
    }
    if (v.ground === 'none') {
      // plataforma: borda e pilares/base
      k.at(0, 0).box((WALL_X + 3) * 2, 0.5, (WALL_Z + 3) * 2, 0, -0.56, 0, v.groundCol);
      for (const sx of [-1, 1]) for (const sz of [-1, 0, 1]) k.cyl(0.5, 0.7, 9, sx * (WALL_X + 1.6), -9.4, sz * (WALL_Z + 1), v.groundCol, 8);
      for (let i = -5; i <= 5; i++) k.box(0.08, 1, 0.08, i * 2.4, 0, -(WALL_Z + 2.8), '#ffffff');
      k.box((WALL_X + 2.9) * 2, 0.08, 0.08, 0, 1, -(WALL_Z + 2.8), '#ffffff');
    }
    return seats;
  }
  /* ------------------------------ peças do tema ------------------------------ */
  private scatter(k: Kit, v: Venue): void {
    const R = ROWS[v.struct];
    const off = (rows: number) => (rows ? 1.6 + rows * STEP_D : 2.6);
    const D: Record<string, number> = { b: off(R[0]), l: off(R[1]), r: off(R[2]), f: off(R[3]) };
    const put = (name: string, x: number, z: number, ry: number, s: number, y: number, c?: string, c2?: string) => {
      k.lit(false).at(x, z, ry, s, y);
      PROPS[name](k, c, c2);
      k.lit(false);
    };
    for (const e of v.props) {
      const [name, where, n, dist, spread, sc = 1, y = 0, c, c2] = e as [string, Place, number, number, number, number?, number?, string?, string?];
      const jit = () => 0.9 + k.rnd() * 0.25;
      if (where === 'ring') {
        // em volta de tudo: `dist`..`spread` além da borda
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + k.rnd() * 0.25;
          const d = dist + k.rnd() * (spread - dist);
          const ux = Math.sin(a);
          const uz = -Math.cos(a);
          const bx = WALL_X + 2.5 + d;
          const bz = WALL_Z + 2.5 + d;
          const t = Math.min(bx / Math.max(1e-3, Math.abs(ux)), bz / Math.max(1e-3, Math.abs(uz)));
          put(name, ux * t, uz * t, Math.atan2(-ux, -uz), sc * jit(), y, c, c2);
        }
      } else if (where === 'air') {
        for (let i = 0; i < n; i++) put(name, (k.rnd() - 0.5) * spread * 2, -(WALL_Z + dist + k.rnd() * 40), 0, sc * jit(), y + k.rnd() * 9, c, c2);
      } else if (where === 'c') {
        // cantos livres dentro das placas de trás
        for (const s of [-1, 1]) put(name, s * (WALL_X - 1.3), -(WALL_Z - 1.4), -s * 0.7, sc, y, c, c2);
      } else {
        const sides = where === 's' ? ['l', 'r'] : [where];
        for (const sd of sides)
          for (let i = 0; i < n; i++) {
            const a = n === 1 ? spread : -spread + (2 * spread * (i + 0.5)) / n + (k.rnd() - 0.5) * 0.6;
            const d = D[sd] + dist;
            if (sd === 'b') put(name, a, -(WALL_Z + d), 0, sc * (n > 1 ? jit() : 1), y, c, c2);
            else if (sd === 'f') put(name, a, WALL_Z + d, Math.PI, sc * (n > 1 ? jit() : 1), y, c, c2);
            else {
              const s = sd === 'l' ? -1 : 1;
              put(name, s * (WALL_X + d), a, -s * (Math.PI / 2), sc * (n > 1 ? jit() : 1), y, c, c2);
            }
          }
      }
    }
  }
  /* ------------------------------ placas ------------------------------ */
  private board(v: Venue): void {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 64;
    const x = c.getContext('2d')!;
    const g = x.createLinearGradient(0, 0, 1024, 0);
    g.addColorStop(0, v.board[0]);
    g.addColorStop(0.5, v.board[1]);
    g.addColorStop(1, v.board[0]);
    x.fillStyle = g;
    x.fillRect(0, 0, 1024, 64);
    x.fillStyle = 'rgba(255,255,255,.18)';
    for (let i = 0; i < 9; i++) {
      x.beginPath();
      x.moveTo(i * 128 + 60, 0);
      x.lineTo(i * 128 + 100, 0);
      x.lineTo(i * 128 + 60, 64);
      x.lineTo(i * 128 + 20, 64);
      x.fill();
    }
    x.fillStyle = '#ffffff';
    x.font = '900 42px "Lilita One","Baloo 2",system-ui,sans-serif';
    x.textBaseline = 'middle';
    x.textAlign = 'center';
    x.strokeStyle = 'rgba(30,10,60,.55)';
    x.lineWidth = 7;
    x.lineJoin = 'round';
    for (const [s, X] of [['VÔLEI BLOOP', 256], ['BLOOP WORLD', 768]] as const) {
      x.strokeText(s, X, 35);
      x.fillText(s, X, 35);
    }
    for (const X of [0, 512, 1024]) {
      x.beginPath();
      x.arc(X, 32, 20, 0, 7);
      x.fillStyle = '#fff';
      x.fill();
      x.strokeStyle = v.board[0];
      x.lineWidth = 3.4;
      for (let i = 0; i < 3; i++) {
        x.beginPath();
        x.arc(X + Math.cos(i * 2.094) * 17, 32 + Math.sin(i * 2.094) * 17, 19, 0, 7);
        x.save();
        x.beginPath();
        x.arc(X, 32, 18, 0, 7);
        x.clip();
        x.beginPath();
        x.arc(X + Math.cos(i * 2.094) * 17, 32 + Math.sin(i * 2.094) * 17, 19, 0, 7);
        x.stroke();
        x.restore();
      }
    }
    const t = (this.boards = new THREE.CanvasTexture(c));
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.anisotropy = 8;
    const P: number[] = [];
    const U: number[] = [];
    const face = (x0: number, z0: number, x1: number, z1: number) => {
      const L = Math.hypot(x1 - x0, z1 - z0) / 9.5;
      const q = [x0, 0, z0, 0, 0, x1, 0, z1, L, 0, x1, BOARD_H, z1, L, 1, x0, 0, z0, 0, 0, x1, BOARD_H, z1, L, 1, x0, BOARD_H, z0, 0, 1];
      for (let i = 0; i < 30; i += 5) {
        P.push(q[i], q[i + 1], q[i + 2]);
        U.push(q[i + 3], q[i + 4]);
      }
    };
    const X = WALL_X;
    const Z = WALL_Z;
    face(-X, -Z, X, -Z);
    face(-X, Z, -X, -Z);
    face(X, -Z, X, Z);
    face(X, Z, -X, Z);
    const g2 = new THREE.BufferGeometry();
    g2.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g2.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    this.own.push(t);
    this.add(g2, new THREE.MeshBasicMaterial({ map: t, side: THREE.FrontSide, color: v.hour > 19 || v.hour < 5.6 ? '#ffffff' : '#f2f2f2' }));
  }
  /* ------------------------------ torcida ------------------------------ */
  private crowd(seats: number[], v: Venue, tier: Tier, paper: THREE.Color, rnd: () => number): void {
    const total = seats.length / 4;
    const max = [130, 260, 460, 760][tier];
    const want = Math.min(max, Math.round(total * v.crowd));
    if (!want) return;
    const tex = new THREE.CanvasTexture(crowdAtlas());
    tex.colorSpace = THREE.SRGBColorSpace;
    const g = new THREE.PlaneGeometry(0.78, 0.78);
    g.translate(0, 0.36, 0);
    const cell = new Float32Array(want * 2);
    const m = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, color: paper });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.crowdU);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 cell; uniform float uT; uniform float uE;')
        .replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>
          float on = step(cell.y, uE);
          vMapUv = vec2((uv.x + cell.x) / ${CROWD_N}.0, (uv.y + 1.0 - on) * 0.5);`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float ph = cell.y * 41.0;
          transformed.y += on * abs(sin(uT * (5.0 + cell.y * 3.0) + ph)) * 0.26 + (1.0 - on) * sin(uT * 1.7 + ph) * 0.012;
          transformed.x += sin(uT * 1.1 + ph * 3.0) * 0.03 * (0.4 + on);`,
        );
    };
    const im = new THREE.InstancedMesh(g, m, want);
    im.frustumCulled = false;
    const M = new THREE.Matrix4();
    const Q = new THREE.Quaternion();
    const Y = new THREE.Vector3(0, 1, 0);
    const S = new THREE.Vector3();
    const Pp = new THREE.Vector3();
    // sorteio sem repetição, espalhado
    const idx = Array.from({ length: total }, (_, i) => i);
    for (let i = 0; i < want; i++) {
      const j = i + Math.floor(rnd() * (total - i));
      [idx[i], idx[j]] = [idx[j], idx[i]];
      const o = idx[i] * 4;
      const standing = seats[o + 1] === 0;
      const s = (standing ? 1.62 : 1.12) * (0.88 + rnd() * 0.28);
      Q.setFromAxisAngle(Y, seats[o + 3] + (rnd() - 0.5) * 0.3);
      M.compose(Pp.set(seats[o], seats[o + 1] + (standing ? 0.02 : 0), seats[o + 2]), Q, S.set(s, s, s));
      im.setMatrixAt(i, M);
      cell[i * 2] = Math.floor(rnd() * CROWD_N);
      cell[i * 2 + 1] = 0.04 + rnd() * 0.94;
    }
    g.setAttribute('cell', new THREE.InstancedBufferAttribute(cell, 2));
    this.crowdCount = want;
    this.obj.add(im);
    this.own.push(g, m, tex, im);
  }
  update(dt: number, t: number): void {
    this.crowdU.uT.value = t;
    this.crowdU.uE.value += (this.excite - this.crowdU.uE.value) * Math.min(1, dt * 5);
    this.boards.offset.x = (t * 0.02) % 1;
    // rede: brisa + ondas de batida
    const P = this.netP;
    const wind = this.v.weather === 'indoor' ? 0.004 : 0.016;
    for (const w of this.netWave) w.t += dt;
    this.netWave = this.netWave.filter((w) => w.t < 2.2);
    if (!this.netWave.length && this.tier === 0) return;
    const nx = 39;
    for (let j = 0; j < 7; j++) {
      // fita de cima firme, barriga solta
      const v = j / 6;
      const free = Math.sin(Math.min(1, 0.12 + v) * Math.PI * 0.62);
      for (let i = 0; i < nx; i++) {
        const o = (j * nx + i) * 3;
        const x = P[o];
        const y = NET_TOP - v * (NET_TOP - NET_BOT);
        const edge = 1 - Math.pow(Math.abs(x) / NET_HALF, 6);
        let z = Math.sin(t * 1.4 + x * 1.3 + v * 2) * wind * free;
        for (const w of this.netWave) {
          const r = Math.hypot(x - w.x, (y - w.y) * 1.4);
          const d = r * 0.16;
          if (w.t > d) z += w.a * Math.exp(-(w.t - d) * 3.1 - r * 0.55) * Math.cos((w.t - d) * 13) * (0.3 + free);
        }
        P[o + 2] = z * edge;
      }
    }
    this.net.geometry.getAttribute('position').needsUpdate = true;
  }
  dispose(): void {
    for (const d of this.own) d.dispose();
    this.own.length = 0;
    this.obj.removeFromParent();
  }
}

/* ============================================================
 *  GARIMPO — LONA DE TECIDO (simulação leve de pano, sem alocação por quadro).
 *  Grade de pontos com Verlet no referencial da carreta: a lona sai de um rolo na frente,
 *  corre por cima dos arcos, cai dos lados e é presa por cordas nos ganchos. O pano encosta
 *  nos arcos, nas bordas e na carga; solta, bate com o vento da estrada; presa, fica esticada
 *  e só estufa entre um gancho e outro.
 * ============================================================ */
import * as THREE from 'three';
import { S } from '../../../3d/model/mats';
import { geom, lump } from '../../../3d/model/mb';
import { aim } from '../../../3d/model/parts';
import { solidMat } from '../../../3d/model/mats';
import { lod } from '../../../3d/model/level';

export interface TarpBay {
  /** meia-largura por fora das colunas, z de trás/frente, altura da borda */
  hw: number;
  z0: number;
  z1: number;
  top: number;
  /** z dos ganchos (de trás para a frente) e altura deles */
  hooks: number[];
  hookY: number;
  /** flecha dos arcos */
  arc: number;
}
const NX = 14;
const SEG = 3;
const DROP = 0.56;
const DT = 1 / 60;

let tex: THREE.CanvasTexture | null = null;
/** encerado: trama, costura no meio do vão, barra reforçada com ilhós e manchas de uso */
function cloth(): THREE.CanvasTexture {
  if (tex) return tex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 384;
  const x = c.getContext('2d')!;
  x.fillStyle = '#c4862c';
  x.fillRect(0, 0, 1024, 384);
  // trama
  for (let i = 0; i < 1024; i += 3) {
    x.fillStyle = i % 6 ? 'rgba(255,225,160,.07)' : 'rgba(60,30,0,.09)';
    x.fillRect(i, 0, 1.4, 384);
  }
  for (let i = 0; i < 384; i += 3) {
    x.fillStyle = i % 6 ? 'rgba(255,225,160,.07)' : 'rgba(60,30,0,.09)';
    x.fillRect(0, i, 1024, 1.4);
  }
  let s = 7;
  const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  // manchas (repetem sem emenda na vertical)
  for (let i = 0; i < 46; i++) {
    const px = R() * 1024;
    const py = R() * 384;
    const r = 24 + R() * 90;
    for (const dy of [-384, 0, 384]) {
      const g = x.createRadialGradient(px, py + dy, 0, px, py + dy, r);
      const k = i % 3 ? '86,52,16' : '255,214,140';
      g.addColorStop(0, `rgba(${k},${0.05 + R() * 0.09})`);
      g.addColorStop(1, `rgba(${k},0)`);
      x.fillStyle = g;
      x.fillRect(px - r, py + dy - r, r * 2, r * 2);
    }
  }
  // costura dupla entre panos
  x.fillStyle = 'rgba(80,45,8,.45)';
  x.fillRect(0, 186, 1024, 12);
  x.strokeStyle = 'rgba(255,236,190,.65)';
  x.lineWidth = 1.6;
  x.setLineDash([8, 5]);
  for (const y of [188.5, 195.5]) {
    x.beginPath();
    x.moveTo(0, y);
    x.lineTo(1024, y);
    x.stroke();
  }
  // barras laterais reforçadas
  for (const a of [0, 1024 - 46]) {
    x.fillStyle = 'rgba(70,38,6,.5)';
    x.fillRect(a, 0, 46, 384);
    x.strokeStyle = 'rgba(255,236,190,.7)';
    x.setLineDash([9, 6]);
    const q = a ? a + 5 : 41;
    x.beginPath();
    x.moveTo(q, 0);
    x.lineTo(q, 384);
    x.stroke();
  }
  x.setLineDash([]);
  // ilhós: na linha do gancho (v = 0) e no meio
  for (const px of [23, 1024 - 23])
    for (const py of [0, 192, 384]) {
      x.fillStyle = '#d9dde0';
      x.beginPath();
      x.arc(px, py, 14, 0, 7);
      x.fill();
      x.fillStyle = '#2a1a08';
      x.beginPath();
      x.arc(px, py, 7, 0, 7);
      x.fill();
    }
  tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
let mat: THREE.Material | null = null;
const clothMat = (): THREE.Material =>
  (mat ??= lod() ? new THREE.MeshLambertMaterial({ map: cloth(), side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ map: cloth(), side: THREE.DoubleSide, roughness: 0.62, metalness: 0 }));

const _m = new THREE.Matrix4();
const _o = new THREE.Object3D();

export class Tarp {
  readonly group = new THREE.Group();
  /** 0 = enrolada na frente, 1 = cobrindo tudo */
  pull = 0;
  /** gancho k preso (dos dois lados) */
  readonly on: boolean[];
  private tie: Float32Array;
  private nz: number;
  private W: number;
  private pos: Float32Array;
  private old: Float32Array;
  private rowZ: Float32Array;
  private geo = new THREE.BufferGeometry();
  private mesh: THREE.Mesh;
  private roll: THREE.Mesh;
  private rope: THREE.InstancedMesh;
  private acc = 0;
  private t = 0;
  private dx: number;
  private xs: number;
  private rest = 0;
  private live = 40;
  private free: Uint8Array;

  constructor(
    readonly bay: TarpBay,
    /** altura da carga em (x, z) para o pano encostar nela */
    private load: (x: number, z: number) => number,
  ) {
    const nh = bay.hooks.length;
    this.on = bay.hooks.map(() => false);
    this.tie = new Float32Array(nh * 2);
    this.nz = (nh - 1) * SEG + 2; // + uma aba em cada ponta
    this.W = NX + 1;
    this.xs = bay.hw + 0.035;
    const n = (this.nz + 1) * this.W;
    this.pos = new Float32Array(n * 3);
    this.old = new Float32Array(n * 3);
    this.rowZ = new Float32Array(this.nz + 1);
    this.free = new Uint8Array(this.nz + 1);
    // linha 0 = aba da frente
    for (let i = 0; i <= this.nz; i++) {
      const h = (i - 1) / SEG; // em ganchos, a partir da frente
      const k = nh - 1 - h;
      this.rowZ[i] = i === 0 ? bay.z1 + 0.24 : i === this.nz ? bay.z0 - 0.24 : THREE.MathUtils.lerp(bay.hooks[Math.max(0, Math.floor(k))], bay.hooks[Math.min(nh - 1, Math.floor(k) + 1)], k - Math.floor(k));
    }
    // comprimento do pano em corte: arco + caída dos dois lados
    let len = 0;
    for (let i = 0; i < 24; i++) len += Math.hypot(this.xs / 12, this.arcY(-this.xs + ((i + 1) * this.xs) / 12) - this.arcY(-this.xs + (i * this.xs) / 12));
    this.dx = (len + DROP * 2) / NX;
    const uv = new Float32Array(n * 2);
    const idx: number[] = [];
    for (let i = 0; i <= this.nz; i++)
      for (let j = 0; j < this.W; j++) {
        uv.set([j / NX, (i - 1) / SEG], (i * this.W + j) * 2);
        if (i < this.nz && j < NX) {
          const a = i * this.W + j;
          const b = a + this.W;
          // diagonal alternada: a dobra não segue sempre o mesmo lado
          if ((i + j) & 1) idx.push(a, a + 1, b, a + 1, b + 1, b);
          else idx.push(a, a + 1, b + 1, a, b + 1, b);
        }
      }
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.geo.setIndex(idx);
    this.mesh = new THREE.Mesh(this.geo, clothMat());
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    // rolo: espiral nas pontas, amarrado com duas cintas
    this.roll = new THREE.Mesh(
      geom((b) => {
        const wv = (x: number, a: number) => 1 + 0.05 * lump(x * 3, a * 1.3, 2);
        b.use([0.62, 0, 0.1, 0.06], 0xc4862c).surf((u, v) => {
          const x = (u - 0.5) * 2 * bay.hw * 0.98;
          const a = v * Math.PI * 2;
          const r = wv(x, a);
          return [x, Math.cos(a) * r, Math.sin(a) * r];
        }, 14, 16, { flip: true });
        for (const s of [1, -1]) for (let i = 0; i < 5; i++) b.use([0.62, 0, 0, 0], i % 2 ? 0x8a5a18 : 0xc4862c).cyl(0.98 - i * 0.19, 0.02 + i * 0.006, 'x', s * bay.hw * 0.98, 0, 0, 18, 0);
        b.use(S.rubber, 0x2a2c30);
        for (const x of [-0.6, 0.6]) b.cyl(1.05, 0.05, 'x', x, 0, 0, 18, 0);
      }, lod()),
      solidMat(),
    );
    this.roll.castShadow = true;
    const rg = new THREE.CylinderGeometry(0.011, 0.011, 1, 5, 1);
    rg.translate(0, 0.5, 0);
    this.rope = new THREE.InstancedMesh(rg, new THREE.MeshLambertMaterial({ color: 0xe8dcc0 }), nh * 4);
    this.rope.frustumCulled = false;
    this.group.add(this.mesh, this.roll, this.rope);
    this.reset(0);
  }

  private arcY(x: number): number {
    const t = Math.min(1, Math.abs(x) / this.xs);
    return this.bay.top + 0.03 + this.bay.arc * (1 - Math.pow(t, 2.6));
  }
  private rollZ(): number {
    return THREE.MathUtils.lerp(this.bay.z1 - 0.05, this.bay.z0 + 0.02, this.pull);
  }
  /** repõe o pano na forma de repouso com `p` puxado */
  reset(p: number, hooked = false): void {
    this.pull = p;
    for (let k = 0; k < this.on.length; k++) {
      this.on[k] = hooked;
      this.tie[k * 2] = this.tie[k * 2 + 1] = hooked ? 1 : 0;
    }
    for (let i = 0; i <= this.nz; i++) this.shape(i, 0);
    this.live = 40;
    this.step(DT, 0, 0, 0);
  }
  /** linha i na forma de repouso: por cima do arco e caída dos lados (n = amassado) */
  private shape(i: number, n: number): void {
    const top = (NX / 2) * this.dx - DROP;
    for (let j = 0; j < this.W; j++) {
      const s = (j - NX / 2) * this.dx;
      const o = (i * this.W + j) * 3;
      const x = Math.sign(s) * Math.min(1, Math.abs(s) / top) * this.xs;
      const w = n * lump(i * 1.7, j * 0.9, 1);
      this.pos[o] = x * (1 + Math.abs(w) * 0.6);
      this.pos[o + 1] = (Math.abs(s) > top ? this.bay.top + 0.03 - (Math.abs(s) - top) : this.arcY(x)) + Math.abs(w);
      this.pos[o + 2] = this.rowZ[i];
      for (let k = 0; k < 3; k++) this.old[o + k] = this.pos[o + k];
    }
    this.free[i] = 1;
  }
  get hooked(): number {
    return this.on.reduce((a, q) => a + (q ? 1 : 0), 0) / this.on.length;
  }
  get next(): number {
    return this.on.indexOf(false);
  }
  hook(k: number, v = true): void {
    this.on[k] = v;
    this.live = 60;
  }
  /** posição do gancho k no lado s, no referencial da carreta */
  hookPos(k: number, s: number, out: THREE.Vector3): THREE.Vector3 {
    return out.set(s * (this.bay.hw + 0.05), this.bay.hookY, this.bay.hooks[k]);
  }

  /** wind = vento aparente (m/s, vem da frente); ax/ay = aceleração da carreta (frente / +x) */
  step(dt: number, wind: number, ax: number, ay: number): void {
    // tudo preso e parado: o pano dorme
    if (wind > 1.5 || this.hooked < 1) this.live = 40;
    if (this.live <= 0) return;
    this.live--;
    this.acc = Math.min(this.acc + dt, DT * 2);
    let ran = false;
    while (this.acc >= DT) {
      this.acc -= DT;
      this.sub(wind, ax, ay);
      ran = true;
    }
    if (!ran && this.rest) return;
    this.rest = 1;
    this.geo.attributes.position.needsUpdate = true;
    this.normals();
    this.pose();
  }

  private sub(wind: number, ax: number, ay: number): void {
    const { pos, old, W, nz, bay, dx } = this;
    this.t += DT;
    const t = this.t;
    const g = -9.8 * DT * DT;
    const rz = this.rollZ();
    const w2 = Math.min(40, wind) ** 2;
    const nh = this.on.length;
    // amarração sobe/desce suave
    for (let k = 0; k < nh; k++) this.tie[k] += ((this.on[k] ? 1 : 0) - this.tie[k]) * 0.12;
    for (let i = 0; i <= nz; i++) {
      const rolled = this.rowZ[i] < rz && this.pull < 0.999;
      // acabou de sair do rolo: abre na largura toda, com a barra caindo dos lados
      if (!rolled && !this.free[i]) this.shape(i, 0.05);
      this.free[i] = rolled ? 0 : 1;
      for (let j = 0; j < W; j++) {
        const o = (i * W + j) * 3;
        if (rolled) {
          pos[o] = old[o] = (j / NX - 0.5) * 2 * bay.hw * 0.9;
          pos[o + 1] = old[o + 1] = bay.top + bay.arc + 0.05;
          pos[o + 2] = old[o + 2] = rz;
          continue;
        }
        const vx = (pos[o] - old[o]) * 0.968;
        const vy = (pos[o + 1] - old[o + 1]) * 0.968;
        const vz = (pos[o + 2] - old[o + 2]) * 0.968;
        old[o] = pos[o];
        old[o + 1] = pos[o + 1];
        old[o + 2] = pos[o + 2];
        // vento: rajadas correndo para trás, mais forte na barra solta
        const e = Math.abs(j / NX - 0.5) * 2;
        const n = Math.sin(t * (7 + wind * 0.55) + pos[o + 2] * 1.9 + j * 0.5) + 0.6 * Math.sin(t * 17.3 + pos[o + 2] * 4.1 - j);
        const f = w2 * (0.05 + 0.1 * e * e) * DT * DT;
        const side = pos[o + 1] < bay.top ? Math.sign(pos[o]) : pos[o] * 0.3;
        pos[o] += vx + f * n * side - ay * 0.25 * DT * DT;
        pos[o + 1] += vy + g + f * (0.35 + n * 0.6) * (1.1 - e * 0.5);
        pos[o + 2] += vz - w2 * 0.012 * DT * DT - ax * 0.25 * DT * DT;
      }
    }
    const it = lod() ? 3 : 5;
    for (let q = 0; q < it; q++) {
      for (let i = 0; i <= nz; i++)
        for (let j = 0; j < W; j++) {
          const a = i * W + j;
          if (j < NX) this.link(a, a + 1, dx, 0.5);
          if (i < nz) this.link(a, a + W, this.rowZ[i] - this.rowZ[i + 1], 0.5);
          if (i < nz && j < NX) {
            const d = Math.hypot(dx, this.rowZ[i] - this.rowZ[i + 1]);
            this.link(a, a + W + 1, d, 0.16);
            this.link(a + 1, a + W, d, 0.16);
          }
        }
      this.collide(rz);
      // testeira: a ponta da frente é costurada num sarrafo preso na cabeceira
      for (let j = 0; j < W; j++) {
        const o = (W + j) * 3;
        const s = (j - NX / 2) * dx;
        if (Math.abs(s) > (NX / 2) * dx - DROP + 0.02) continue;
        const x = (s / ((NX / 2) * dx - DROP)) * this.xs;
        pos[o] = x;
        pos[o + 1] = this.arcY(x);
        pos[o + 2] = this.rowZ[1];
      }
      // cordas puxando a barra para baixo
      for (let k = 0; k < nh; k++) {
        const tk = this.tie[k];
        if (tk < 0.02) continue;
        const i = 1 + (nh - 1 - k) * SEG;
        for (const j of [0, NX]) {
          const o = (i * W + j) * 3;
          const s = j ? 1 : -1;
          const y = bay.top - 0.52;
          pos[o] += (s * (this.xs + 0.012) - pos[o]) * tk;
          pos[o + 1] += (y - pos[o + 1]) * tk;
          pos[o + 2] += (bay.hooks[k] - pos[o + 2]) * tk;
        }
      }
    }
  }
  private link(a: number, b: number, rest: number, k: number): void {
    const p = this.pos;
    a *= 3;
    b *= 3;
    const x = p[b] - p[a];
    const y = p[b + 1] - p[a + 1];
    const z = p[b + 2] - p[a + 2];
    const d = Math.sqrt(x * x + y * y + z * z) || 1e-6;
    // pano estica pouco e dobra fácil: só corrige forte quando passa do tamanho
    const e = ((d - rest) / d) * (d > rest ? k : k * 0.12);
    p[a] += x * e;
    p[a + 1] += y * e;
    p[a + 2] += z * e;
    p[b] -= x * e;
    p[b + 1] -= y * e;
    p[b + 2] -= z * e;
  }
  private collide(rz: number): void {
    const { pos, W, nz, bay, xs } = this;
    for (let i = 0; i <= nz; i++) {
      if (this.rowZ[i] < rz && this.pull < 0.999) continue;
      for (let j = 0; j < W; j++) {
        const o = (i * W + j) * 3;
        const x = pos[o];
        const y = pos[o + 1];
        const z = pos[o + 2];
        const ax = Math.abs(x);
        if (z > bay.z1 + 0.05 || z < bay.z0 - 0.05) {
          // abas das pontas: não entram na chapa
          if (y < bay.top + 0.02 && ax < xs) {
            const f = z > bay.z1 ? bay.z1 + 0.09 : bay.z0 - 0.09;
            if (Math.abs(z - f) < 0.12) pos[o + 2] = z > 0 ? Math.max(z, f) : Math.min(z, f);
          }
          continue;
        }
        if (ax < bay.hw - 0.09) {
          // arcos (perto dos ganchos) ou carga
          let m = this.load(x, z) + 0.03;
          const q = (bay.hooks.length - 1) * ((z - bay.hooks[0]) / (bay.hooks[bay.hooks.length - 1] - bay.hooks[0]));
          if (Math.abs(q - Math.round(q)) < 0.17) m = Math.max(m, this.arcY(x));
          // borda e cabeceiras: o vão entre dois pontos não pode cortar a chapa
          if (ax > bay.hw - 0.36 || z > bay.z1 - 0.3 || z < bay.z0 + 0.3) m = Math.max(m, bay.top + 0.03);
          if (y < m) {
            pos[o + 1] = m;
            // atrito: o pano não patina sozinho em cima da carga
            this.old[o] += (pos[o] - this.old[o]) * 0.3;
            this.old[o + 2] += (pos[o + 2] - this.old[o + 2]) * 0.3;
          }
        } else if (y < bay.top + 0.03) {
          if (ax > bay.hw - 0.02 || y < bay.top - 0.1) {
            if (ax < xs) pos[o] = (x < 0 ? -1 : 1) * xs;
          } else pos[o + 1] = bay.top + 0.03;
        }
      }
    }
  }
  /** normais lisas pela grade (vizinhos), sem criar nada */
  private normals(): void {
    const { pos, W, nz } = this;
    const N = this.geo.attributes.normal.array as Float32Array;
    for (let i = 0; i <= nz; i++)
      for (let j = 0; j < W; j++) {
        const l = (i * W + Math.max(0, j - 1)) * 3;
        const r = (i * W + Math.min(NX, j + 1)) * 3;
        const u = (Math.max(0, i - 1) * W + j) * 3;
        const d = (Math.min(nz, i + 1) * W + j) * 3;
        const ax = pos[r] - pos[l];
        const ay = pos[r + 1] - pos[l + 1];
        const az = pos[r + 2] - pos[l + 2];
        const bx = pos[d] - pos[u];
        const by = pos[d + 1] - pos[u + 1];
        const bz = pos[d + 2] - pos[u + 2];
        const x = ay * bz - az * by;
        const y = az * bx - ax * bz;
        const z = ax * by - ay * bx;
        const k = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
        const o = (i * W + j) * 3;
        N[o] = x * k;
        N[o + 1] = y * k;
        N[o + 2] = z * k;
      }
    this.geo.attributes.normal.needsUpdate = true;
  }
  private pose(): void {
    const { bay, pos, W } = this;
    const r = 0.05 + 0.15 * Math.sqrt(Math.max(0, 1 - this.pull));
    this.roll.visible = this.pull < 0.995;
    this.roll.scale.set(1, r, r);
    this.roll.position.set(0, bay.top + bay.arc + r * 0.9, this.rollZ());
    this.roll.rotation.x = -this.pull * 40;
    // cordas: do ilhós ao gancho (reta) e do ilhós do meio ao mesmo gancho (em V)
    const nh = this.on.length;
    let c = 0;
    for (let k = 0; k < nh; k++)
      for (const s of [-1, 1])
        for (const m of [0, 1]) {
          const i = 1 + (nh - 1 - k) * SEG + (m ? (k > 0 ? 1 : -1) : 0);
          const o = (i * W + (s > 0 ? NX : 0)) * 3;
          const vis = this.tie[k] > 0.3 && pos[o + 2] > this.rollZ() - 0.01;
          if (vis) {
            const hx = s * (bay.hw + 0.06);
            aim(_o, pos[o], pos[o + 1] + 0.05, pos[o + 2], hx, bay.hookY - 0.03, bay.hooks[k]);
            _o.scale.y = Math.hypot(hx - pos[o], bay.hookY - 0.08 - pos[o + 1], bay.hooks[k] - pos[o + 2]);
            _o.updateMatrix();
            this.rope.setMatrixAt(c++, _o.matrix);
          } else this.rope.setMatrixAt(c++, _m.makeScale(0, 0, 0));
        }
    this.rope.instanceMatrix.needsUpdate = true;
  }
  dispose(): void {
    this.geo.dispose();
    this.rope.dispose();
    this.rope.geometry.dispose();
  }
}

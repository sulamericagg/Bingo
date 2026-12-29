/* ============================================================
 *  MODELAGEM — peças comuns das máquinas: cores, cilindro hidráulico, roda, esteira com sapatas,
 *  farol, espelho, banco, volante, corrimão, monte de terra.
 * ============================================================ */
import * as THREE from 'three';
import { fixo, lod } from './level';
import { clamp, geom, levels, lump, Mb, part, rpoly, type P2, type P3 } from './mb';
import { S, solidMat } from './mats';

export const C = {
  yellow: 0xf2b20f,
  yellowD: 0xc98a08,
  orange: 0xe8651e,
  red: 0xd23a2a,
  teal: 0x1f8f8a,
  white: 0xf3efe6,
  steel: 0x8b9096,
  steelD: 0x4d5257,
  chrome: 0xd9dde2,
  dark: 0x2b2d31,
  black: 0x18191b,
  rubber: 0x1c1c1f,
  glass: 0x24394a,
  glassL: 0x5d86a0,
  light: 0xfff4c8,
  redL: 0xff3a2a,
  amber: 0xffa21a,
  dirt: 0x8a4a26,
  wood: 0x7a5232,
  woodL: 0xa8784c,
  roof: 0xb5462e,
  gold: 0xffcc33,
  hat: 0xffc21a,
  skin: 0xe0a77a,
  shirt: 0x2f6fbf,
  jeans: 0x34496e,
  concrete: 0xa8a49a,
};
/** paleta das máquinas (cor real, sem a dupla conversão do kit antigo) */
export const K = {
  yellow: 0xeda81a,
  yellowD: 0xc98812,
  char: 0x43474d,
  charD: 0x2c2f33,
  black: 0x1e2023,
  steel: 0x9a9fa5,
  bucket: 0x9b9fa4,
  chrome: 0xe6e9ec,
  rubber: 0x26272a,
  seat: 0x34373c,
  lens: 0xfff6dc,
  red: 0xe02a1c,
  amber: 0xff9a1a,
  soil: 0x9a6040,
  soilD: 0x7d4b31,
  stone: 0xa79a8a,
};

const _a = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/* ------------------------------ cilindro hidráulico ------------------------------ */
/** camisa no pino A, haste cromada no pino B; set() a cada quadro. pair = dois lado a lado (±x) */
export class Ram extends THREE.Group {
  private barrel: THREE.Object3D;
  private rod: THREE.Object3D;
  constructor(r: number, len: number, color = K.char, pair = 0, rodLen = len) {
    super();
    const xs = pair ? [pair, -pair] : [0];
    const eye = (b: Mb, x: number, w: number) => {
      b.use(S.iron, K.charD).cyl(r * 1.0, w, 'x', x, 0, 0, 14, 0.01);
      b.fine(() => b.use(S.chrome, K.chrome).cyl(r * 0.42, w * 1.12, 'x', x, 0, 0, 10, 0.006));
    };
    this.barrel = part((b) => {
      for (const x of xs) {
        eye(b, x, r * 2);
        b.use(S.paint, color).lathe([[0, r * 0.5], [r * 0.82, r * 0.5], [r, r * 0.9], [r, len - 0.12]], 'y', x, 0, 0, 18);
        // cabeçote com aro de parafusos
        b.use(S.iron, K.charD).lathe([[r, len - 0.14], [r * 1.16, len - 0.13], [r * 1.16, len - 0.02], [r * 1.05, len], [0, len]], 'y', x, 0, 0, 18);
        b.fine(() => {
          // tubo rígido e mangueira ao longo da camisa
          b.use(S.steel, K.steel).tube([[x + r * 1.1, len - 0.2, r * 0.3], [x + r * 1.3, len - 0.26, r * 0.4], [x + r * 1.3, r * 2, r * 0.4], [x + r * 0.9, r * 1.3, r * 0.3]], r * 0.13, 6, 3);
          for (const y of [len * 0.35, len * 0.7]) b.use(S.iron, K.charD).lathe([[r, y - 0.02], [r * 1.07, y - 0.02], [r * 1.07, y + 0.02], [r, y + 0.02]], 'y', x, 0, 0, 16);
        });
      }
    });
    this.rod = part((b) => {
      for (const x of xs) {
        eye(b, x, r * 1.9);
        b.use(S.chrome, K.chrome).cyl(r * 0.55, rodLen, 'y', x, rodLen / 2, 0, 14, 0);
        b.use(S.iron, K.charD).cyl(r * 0.72, r * 0.5, 'y', x, r * 1.15, 0, 14, 0.008);
      }
    });
    this.add(this.barrel, this.rod);
  }
  set(ax: number, ay: number, az: number, bx: number, by: number, bz: number): void {
    aim(this.barrel, ax, ay, az, bx, by, bz);
    aim(this.rod, bx, by, bz, ax, ay, az);
  }
}
/** põe o objeto em A com o eixo +y apontando para B (gira só em torno de x quando os dois estão no mesmo x) */
export function aim(m: THREE.Object3D, ax: number, ay: number, az: number, bx: number, by: number, bz: number): void {
  m.position.set(ax, ay, az);
  if (Math.abs(bx - ax) < 1e-6) {
    m.rotation.set(Math.atan2(bz - az, by - ay), 0, 0);
    return;
  }
  _a.set(bx - ax, by - ay, bz - az).normalize();
  m.quaternion.setFromUnitVectors(UP, _a);
}

/* ------------------------------ rodas ------------------------------ */
/** road / roadDual = pneu de asfalto (sulcos corridos), nas rodas do cavalo e das carretas */
export type RimStyle = 'steel' | 'alloy' | 'truck' | 'dual' | 'road' | 'roadDual' | 'car';
const WHEELS = new Map<string, THREE.BufferGeometry[]>();
/** geometria da roda: pneu com ombro e garras em V, aro fundo com ventilação, cubo e porcas */
function wheelGeo(b: Mb, r: number, w: number, rim: number, st: RimStyle): void {
  const road = st === 'road' || st === 'roadDual' || st === 'car';
  const style = st === 'road' ? 'truck' : st === 'roadDual' ? 'dual' : st === 'car' ? 'alloy' : st;
  const hw = w / 2;
  const ri = r * (style === 'alloy' ? 0.62 : 0.58);
  const tire = (x0: number, h: number) => {
    b.use(S.rubber, K.rubber);
    const pr: P2[] = [[ri * 0.96, -h * 0.82], [ri * 1.04, -h * 0.94], [r * 0.78, -h], [r * 0.9, -h * 0.97], [r * 0.955, -h * 0.86], [r * 0.972, -h * 0.5], [r * 0.975, 0], [r * 0.972, h * 0.5], [r * 0.955, h * 0.86], [r * 0.9, h * 0.97], [r * 0.78, h], [ri * 1.04, h * 0.94], [ri * 0.96, h * 0.82]];
    if (road && !b.lo) {
      // banda lisa com quatro sulcos corridos e ombro arredondado
      const g: P2[] = [];
      for (const c of [-0.62, -0.21, 0.21, 0.62]) g.push([r * 0.993, (c - 0.055) * h], [r * 0.962, (c - 0.04) * h], [r * 0.962, (c + 0.04) * h], [r * 0.993, (c + 0.055) * h]);
      b.lathe([pr[0], pr[1], pr[2], [r * 0.9, -h * 0.985], [r * 0.955, -h * 0.95], [r * 0.984, -h * 0.86], ...g, [r * 0.984, h * 0.86], [r * 0.955, h * 0.95], [r * 0.9, h * 0.985], pr[10], pr[11], pr[12]], 'x', x0, 0, 0, 40);
    } else b.lathe(b.lo ? [pr[0], pr[2], pr[4], pr[8], pr[10], pr[12]] : pr, 'x', x0, 0, 0, b.lo ? 32 : 28);
    b.fine(() => {
      const n = style === 'alloy' ? 26 : style === 'dual' ? 14 : 20;
      const lw = h * 0.8;
      if (road) {
        // cortes finos no ombro
        b.use(S.rubber, 0x0c0d0e);
        for (let i = 0; i < 36; i++) for (const s of [1, -1]) b.at(x0, 0, 0, () => b.box(h * 0.2, r * 0.012, r * 0.022, s * h * 0.8, r * 0.984, 0, 0), (i / 36) * Math.PI * 2, 0, 0);
      } else for (let i = 0; i < n; i++)
        for (const s of [1, -1]) {
          const a = ((i + (s > 0 ? 0 : 0.5)) / n) * Math.PI * 2;
          // garra inclinada: vai do meio da banda até o ombro
          b.at(x0, 0, 0, () => {
            b.at(s * lw * 0.56, r * 0.972, 0, () => b.box(lw * 0.98, r * 0.055, r * 0.13, 0, 0, 0, 0), 0, s * 0.42, 0);
            b.at(s * h * 0.95, r * 0.925, r * 0.05 * 1, () => b.box(h * 0.12, r * 0.11, r * 0.12, 0, 0, 0, 0), 0, 0, -s * 0.55);
          }, a, 0, 0);
        }
      // friso na lateral
      b.use(S.rubber, 0x303236);
      for (const s of [1, -1]) b.lathe([[r * 0.8, 0], [r * 0.81, 0.008], [r * 0.83, 0.008], [r * 0.84, 0]].map(([q, v]) => [q, x0 * 0 + s * (h + v * 0.8)] as P2).sort((p, q) => s * (p[0] - q[0]) * -1), 'x', x0, 0, 0, 28);
    });
  };
  if (style === 'dual') {
    tire(hw * 0.54, hw * 0.44);
    tire(-hw * 0.54, hw * 0.44);
    b.use(S.iron, K.charD).cyl(ri * 0.9, w * 0.5, 'x', 0, 0, 0, 20, 0);
  } else tire(0, hw);
  for (const s of [1, -1]) {
    const f = (p: P2[]): P2[] => (s > 0 ? p.map(([a, c]) => [a, c] as P2).reverse() : p.map(([a, c]) => [a, -c] as P2));
    // aba do aro → barril → disco → cubo (perfil do lado de fora)
    const rs: typeof S.paint | typeof S.steel = style === 'steel' || style === 'dual' || style === 'truck' ? S.paint : S.steel;
    b.use(rs, rim);
    const dish = style === 'dual' ? hw * 0.42 : hw * 0.36;
    b.lathe(f([[0, dish + 0.0], [ri * 0.52, dish], [ri * 0.66, dish + hw * 0.1], [ri * 0.8, dish - hw * 0.02], [ri * 0.86, hw * 0.62], [ri * 0.93, hw * 0.86], [ri * 1.0, hw * 0.93], [ri * 1.02, hw * 0.88], [ri * 1.0, hw * 0.8]]), 'x', 0, 0, 0, 24);
    if (b.lo) {
      b.use(S.iron, K.charD).cyl(ri * 0.24, hw * 0.3, 'x', s * (dish + hw * 0.1), 0, 0, 12);
      continue;
    }
    const holes = style === 'alloy' ? 6 : 8;
    // janelas de ventilação (fundo escuro com aro)
    for (let i = 0; i < holes; i++) {
      const a = (i / holes) * Math.PI * 2;
      const y = Math.cos(a) * ri * 0.66;
      const z = Math.sin(a) * ri * 0.66;
      b.use(S.rubber, 0x101113).at(0, 0, 0, () => b.ball(ri * 0.115, s * (dish + hw * 0.055), ri * 0.665, 0, 7, 0.35, style === 'alloy' ? 1.35 : 1, style === 'alloy' ? 1.7 : 1.1), a, 0, 0);
      void y;
      void z;
    }
    b.use(style === 'alloy' ? S.chrome : S.iron, style === 'alloy' ? K.steel : K.char);
    b.lathe(f([[0, dish + hw * 0.4], [ri * 0.13, dish + hw * 0.4], [ri * 0.17, dish + hw * 0.34], [ri * 0.19, dish + hw * 0.06], [ri * 0.26, dish - 0.002]]), 'x', 0, 0, 0, 16);
    const nuts = style === 'alloy' ? 6 : 8;
    b.use(S.chrome, K.steel);
    for (let i = 0; i < nuts; i++) {
      const a = ((i + 0.5) / nuts) * Math.PI * 2;
      b.cyl(ri * 0.045, hw * 0.14, 'x', s * (dish + hw * 0.06), Math.cos(a) * ri * 0.37, Math.sin(a) * ri * 0.37, 6, 0);
    }
  }
}
/** roda pronta (malha de perto e de longe; geometria dividida entre rodas iguais) */
export function wheelMesh(r: number, w: number, rim = K.steel, style: RimStyle = 'steel', far = 26): THREE.Group {
  const key = [r, w, rim, style, lod(), fixo()].join();
  let g = WHEELS.get(key);
  if (!g) {
    g = [0, 1, 2].map((l) => ((fixo() ? l !== fixo() : l < lod()) ? new THREE.BufferGeometry() : geom((b) => wheelGeo(b, r, w, rim, style), l as 0 | 1 | 2, r * 0.4)));
    WHEELS.set(key, g);
  }
  const out = new THREE.Group();
  out.add(
    levels((l) => {
      const m = new THREE.Mesh(g![l], solidMat());
      m.castShadow = true;
      return [m];
    }, far),
  );
  return out;
}

/* ------------------------------ esteira ------------------------------ */
export interface TrackSpec {
  /** meia-bitola (centro da esteira) */
  gauge: number;
  /** distância entre os centros das rodas das pontas */
  len: number;
  /** altura do centro e altura total (por fora das sapatas) */
  y: number;
  h: number;
  /** largura da sapata */
  w: number;
  /** garras por sapata: 3 baixas (escavadeira) ou 1 alta (trator) */
  grouser: 1 | 3;
  color: number;
}
/** correia de sapatas (instâncias) + rodas motrizes: anda com a rotação das rodas da física */
export class Track extends THREE.Group {
  private inst: THREE.InstancedMesh[] = [];
  private spr: THREE.InstancedMesh;
  private n: number;
  private pitch: number;
  private ph = [NaN, NaN];
  private path: number;
  constructor(readonly o: TrackSpec) {
    super();
    const R = o.h / 2 - 0.045;
    this.path = 2 * o.len + 2 * Math.PI * R;
    this.n = Math.round(this.path / (o.grouser === 3 ? 0.19 : 0.21));
    if (lod()) this.n = Math.round(this.n * 0.8);
    this.pitch = this.path / this.n;
    const p = this.pitch;
    const shoe = (b: Mb) => {
      // origem na linha média, +y para fora, +z no sentido do caminho
      b.use([0.5, 0.6, 0.12, 0.34], 0x5c5f63);
      b.box(o.w, 0.028, p * 0.95, 0, 0.012, 0, 0);
      const hb = o.grouser === 3 ? 0.034 : 0.07;
      const zs = o.grouser === 3 ? [-0.38, 0, 0.38] : [-0.34];
      b.use([0.38, 0.85, 0, 0.1], 0x8b8e92);
      for (const z of zs) b.box(o.w, hb, p * (o.grouser === 3 ? 0.13 : 0.16), 0, 0.02 + hb / 2, z * p, 0);
      if (!b.lo) {
        b.use([0.6, 0.6, 0, 0.55], 0x3c3e41);
        for (const s of [1, -1]) b.box(0.05, 0.1, p * 0.99, s * 0.085, -0.05, 0, 0);
        b.use([0.4, 0.8, 0, 0], 0x7c8084);
        for (const s of [1, -1]) for (const z of [-0.2, 0.2]) b.cyl(0.016, 0.02, 'y', s * 0.13, 0.034, z * p, 6, 0);
      }
    };
    let mat: THREE.InstancedBufferAttribute | null = null;
    const L = levels((lvl) => {
      const m = new THREE.InstancedMesh(geom(shoe, lvl, 0.1), solidMat(), this.n * 2);
      if (mat) m.instanceMatrix = mat;
      else mat = m.instanceMatrix;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.castShadow = true;
      m.receiveShadow = !lod();
      this.inst.push(m);
      return [m];
    }, 28);
    this.add(L);
    // roda motriz (atrás) com dentes: gira junto
    const sg = geom((b) => {
      const rr = R - 0.045;
      b.use([0.5, 0.6, 0.2, 0.3], o.color).cyl(rr * 0.72, 0.16, 'x', 0, 0, 0, 24, 0.02);
      b.use([0.45, 0.7, 0.15, 0.2], 0x6b6e72);
      const t = b.lo ? 9 : 15;
      const pts: P2[] = [];
      for (let i = 0; i < t; i++)
        for (const [q, k] of [[-0.5, 0.86], [-0.16, 1.04], [0.16, 1.04], [0.5, 0.86]] as P2[]) {
          const a = ((i + q * 0.98) / t) * Math.PI * 2;
          pts.push([Math.cos(a) * rr * k, Math.sin(a) * rr * k]);
        }
      b.plate(pts, 0.07, 0, 0, 0, 0.008);
      b.fine(() => {
        b.use(S.iron, K.charD);
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          for (const s of [1, -1]) b.cyl(0.022, 0.02, 'x', s * 0.085, Math.cos(a) * rr * 0.55, Math.sin(a) * rr * 0.55, 6, 0);
        }
      });
    }, 1);
    this.spr = new THREE.InstancedMesh(sg, solidMat(), 2);
    this.spr.castShadow = true;
    this.add(this.spr);
    this.set(0, 0);
    for (const m of [...this.inst, this.spr]) m.computeBoundingSphere();
  }
  /** rotação (rad) da esteira esquerda (+x) e direita (−x) */
  set(a: number, b: number): void {
    const R = this.o.h / 2 - 0.045;
    let ch = false;
    for (let s = 0; s < 2; s++) {
      const v = (((s ? b : a) * (this.o.h / 2)) % this.pitch) / this.pitch;
      if (Math.abs(v - this.ph[s]) < 1e-3) continue;
      this.ph[s] = v;
      ch = true;
      const x = (s ? -1 : 1) * this.o.gauge;
      const M = this.inst[0];
      for (let i = 0; i < this.n; i++) {
        const [z, y, r] = this.at((i + ((v % 1) + 1)) * this.pitch, R);
        _m.makeRotationX(r).setPosition(x, this.o.y + y, z);
        M.setMatrixAt(s * this.n + i, _m);
      }
      _m.makeRotationX(s ? b : a).setPosition(x, this.o.y, -this.o.len / 2);
      this.spr.setMatrixAt(s, _m);
    }
    if (!ch) return;
    this.inst[0].instanceMatrix.needsUpdate = true;
    this.spr.instanceMatrix.needsUpdate = true;
  }
  /** ponto do caminho: em cima anda para a frente, embaixo para trás (o chão segura a sapata) */
  private at(s: number, R: number): [number, number, number] {
    const L = this.o.len;
    s = ((s % this.path) + this.path) % this.path;
    if (s < L) {
      // em cima: barriga leve entre os roletes de apoio
      const t = s / L;
      return [-L / 2 + s, R - Math.abs(Math.sin(t * Math.PI * 2)) * 0.028, 0];
    }
    s -= L;
    const A = Math.PI * R;
    if (s < A) {
      const a = s / R;
      return [L / 2 + Math.sin(a) * R, Math.cos(a) * R, a];
    }
    s -= A;
    if (s < L) return [L / 2 - s, -R, Math.PI];
    s -= L;
    const a = Math.PI + s / R;
    return [-L / 2 + Math.sin(a) * R, Math.cos(a) * R, a];
  }
}
const _m = new THREE.Matrix4();
/** quadro da esteira: longarina, roda guia, roletes, capa do motor de tração (parte parada) */
export function trackFrame(b: Mb, o: TrackSpec): void {
  const R = o.h / 2 - 0.045;
  b.both(() => {
    const x = o.gauge;
    const L = o.len;
    b.use(S.paintMatte, K.char);
    // longarina em caixa com topo inclinado (a terra escorre)
    b.at(x, o.y, 0, () => {
      b.plate(rpoly([[-L / 2 + R * 0.75, -R * 0.42], [L / 2 - R * 0.9, -R * 0.42], [L / 2 - R * 0.5, -R * 0.1], [L / 2 - R * 0.5, R * 0.14], [L / 2 - R * 0.95, R * 0.36], [-L / 2 + R * 0.95, R * 0.36], [-L / 2 + R * 0.6, R * 0.1]], 0.04, 2), o.w * 0.56, 0, 0, 0, 0.05);
      // protetor dos roletes
      b.box(o.w * 0.66, 0.1, L * 0.36, 0, -R * 0.45, 0, 0.02);
      // roda guia na frente
      b.use([0.45, 0.6, 0.25, 0.3], K.charD);
      b.lathe([[0, -0.1], [R * 0.86, -0.1], [R * 0.9, -0.07], [R * 0.9, -0.05], [R * 0.8, -0.03], [R * 0.8, 0.03], [R * 0.9, 0.05], [R * 0.9, 0.07], [R * 0.86, 0.1], [0, 0.1]], 'x', 0, 0, L / 2, 26);
      b.use(S.iron, K.char).cyl(R * 0.3, o.w * 0.62, 'x', 0, 0, L / 2, 16, 0.02);
      b.box(o.w * 0.5, R * 0.3, R * 0.9, 0, 0, L / 2 - R * 0.55, 0.03);
      // motor de tração atrás
      b.use(S.paintMatte, K.charD).cyl(R * 0.5, o.w * 0.5, 'x', o.w * 0.12, 0, -L / 2, 22, 0.04);
      b.use(S.iron, K.char).cyl(R * 0.26, 0.05, 'x', o.w * 0.39, 0, -L / 2, 16, 0.012);
      // roletes de baixo e de cima
      const nr = b.lo ? 4 : 8;
      b.use([0.45, 0.7, 0.2, 0.45], 0x55585c);
      for (let i = 0; i < nr; i++) {
        const z = -L / 2 + R * 1.15 + (i / (nr - 1)) * (L - R * 2.3);
        b.lathe([[0, -0.15], [0.085, -0.15], [0.085, -0.12], [0.115, -0.115], [0.115, -0.07], [0.085, -0.06], [0.085, 0.06], [0.115, 0.07], [0.115, 0.115], [0.085, 0.12], [0.085, 0.15], [0, 0.15]], 'x', 0, -R * 0.72, z, 16);
      }
      for (const z of [-L * 0.2, L * 0.22]) b.cyl(0.07, 0.3, 'x', 0, R * 0.72, z, 14).use(S.paintMatte, K.char).box(0.08, R * 0.5, 0.12, 0, R * 0.45, z, 0.01).use([0.45, 0.7, 0.2, 0.45], 0x55585c);
      b.fine(() => {
        // parafusos da longarina e bocal de graxa
        b.use(S.steel, K.steel);
        for (let i = 0; i < 9; i++) b.cyl(0.02, 0.03, 'x', o.w * 0.29, -R * 0.2, -L * 0.36 + i * L * 0.09, 6, 0);
        b.use(S.paintMatte, K.charD);
        for (const z of [-L * 0.12, L * 0.2]) b.box(0.02, 0.13, 0.36, o.w * 0.288, R * 0.1, z, 0.006);
      });
    });
  });
}

/* ------------------------------ miudezas ------------------------------ */
/** farol redondo ou retangular: carcaça, refletor cromado, lente e luz. Aponta para +z */
export function lamp(b: Mb, x: number, y: number, z: number, r: number, o: { sq?: number; color?: number; k?: number; ry?: number; rx?: number; body?: number } = {}): void {
  const col = o.color ?? K.lens;
  const k = o.k ?? 0.42;
  b.at(x, y, z, () => {
    if (o.sq) {
      const w = r * 2 * o.sq;
      const h = r * 2;
      b.use(S.plastic, o.body ?? K.black).box(w + 0.03, h + 0.03, 0.09, 0, 0, -0.045, 0.018);
      b.use(S.chrome, K.chrome).box(w, h, 0.012, 0, 0, 0.001, 0.004);
      b.light(col, k).box(w * 0.92, h * 0.86, 0.012, 0, 0, 0.007, 0.004);
      b.fine(() => {
        b.use(S.chrome, K.chrome);
        for (let i = 1; i < 4; i++) b.box(0.006, h * 0.86, 0.006, -w * 0.46 + (i / 4) * w * 0.92, 0, 0.015, 0);
      });
    } else {
      b.use(S.plastic, o.body ?? K.black).lathe([[0, -0.1], [r * 0.7, -0.09], [r * 1.12, -0.03], [r * 1.12, 0.012], [r * 1.0, 0.014]], 'z', 0, 0, 0, 18);
      b.use(S.chrome, K.chrome).lathe([[r * 1.0, 0.014], [r * 0.62, -0.03], [0, -0.05]].reverse().map(([a, c]) => [a, c] as P2), 'z', 0, 0, 0, 18);
      b.light(col, k).lathe([[0, -0.02], [r * 0.45, -0.02], [r * 0.36, 0.008], [0, 0.016]], 'z', 0, 0, 0, 12);
      b.fine(() => b.glass(0xe8f4ff, 0.22).lathe([[r, 0.012], [r * 0.6, 0.03], [0, 0.036]], 'z', 0, 0, 0, 18));
    }
  }, o.rx ?? 0, o.ry ?? 0);
}
/** lanterna traseira de lente facetada, virada para −z */
export function tailLamp(b: Mb, x: number, y: number, z: number, w: number, h: number, col = K.red, k = 0.3): void {
  b.use(S.plastic, K.black).box(w + 0.025, h + 0.025, 0.05, x, y, z + 0.02, 0.012);
  b.light(col, k).box(w, h, 0.03, x, y, z - 0.012, 0.012);
  b.fine(() => {
    b.use(S.plastic, 0xffffff, k * 0.5);
    b.light(new THREE.Color(col).lerp(new THREE.Color(0xffffff), 0.35).getHex(), k);
    for (let i = 0; i < 3; i++) b.box(w * 0.86, h * 0.1, 0.008, x, y - h * 0.28 + i * h * 0.28, z - 0.028, 0.002);
  });
}
/** giroflex */
export function beacon(b: Mb, x: number, y: number, z: number, r = 0.075): void {
  b.use(S.plastic, K.black).cyl(r * 1.15, 0.04, 'y', x, y + 0.02, z, 14, 0.008);
  b.light(K.amber, 0.45).lathe([[r, 0.04], [r, r * 1.7], [r * 0.8, r * 2.05], [0, r * 2.15]], 'y', x, y, z, 14);
}
/** espelho com braço: braço sai de (0,0,0) até a carcaça em (dx,dy,dz); espelho virado para trás */
export function mirror(b: Mb, p: P3, d: P3, w: number, h: number): void {
  const [x, y, z] = p;
  const [dx, dy, dz] = d;
  b.use(S.plastic, K.black);
  b.tube([[x, y, z], [x + dx * 0.55, y + dy * 0.9, z + dz * 0.7], [x + dx, y + dy, z + dz]], 0.014, 6, 4);
  b.box(w, h, 0.05, x + dx, y + dy, z + dz + 0.012, 0.022);
  b.use(S.chrome, 0xcfe0ec).box(w * 0.86, h * 0.9, 0.006, x + dx, y + dy, z + dz - 0.016, 0);
}
/** banco de operador com encosto, apoio de cabeça e braços; origem no chão, olhando +z */
export function seat(b: Mb, x: number, y: number, z: number, o: { arms?: boolean; sticks?: boolean; color?: number; base?: number; w?: number; trim?: number } = {}): void {
  if (b.far) return;
  const w = o.w ?? 0.46;
  const c = o.color ?? K.seat;
  const base = o.base ?? 0.34;
  b.at(x, y, z, () => {
    b.use(S.plastic, K.black).box(w * 0.62, base * 0.9, 0.34, 0, base * 0.45, 0, 0.03);
    b.use(S.leather, c).box(w, 0.13, 0.46, 0, base + 0.05, 0.02, 0.055, -0.06);
    b.box(w * 0.94, 0.56, 0.12, 0, base + 0.42, -0.24, 0.055, -0.14);
    b.box(w * 0.56, 0.17, 0.09, 0, base + 0.79, -0.3, 0.04, -0.1);
    b.fine(() => {
      b.use(S.leather, o.trim ?? 0xc4571f);
      b.box(w * 0.5, 0.42, 0.02, 0, base + 0.42, -0.176, 0.008, -0.14);
      b.box(w * 0.5, 0.02, 0.34, 0, base + 0.115, 0.04, 0.008, -0.06);
      b.use(S.leather, c);
      for (const s of [1, -1]) b.box(0.07, 0.17, 0.44, s * w * 0.47, base + 0.08, 0.01, 0.03);
    });
    if (o.arms)
      for (const s of [1, -1]) {
        b.use(S.plastic, 0x3a3e44).box(0.15, 0.12, 0.46, s * (w / 2 + 0.1), base + 0.2, 0.08, 0.03);
        if (o.sticks === false) continue;
        b.use(S.rubber, K.black).tube([[s * (w / 2 + 0.1), base + 0.25, 0.24], [s * (w / 2 + 0.1), base + 0.38, 0.25]], 0.012, 6, 2);
        b.lathe([[0, 0], [0.022, 0], [0.026, 0.05], [0.03, 0.1], [0.018, 0.13], [0, 0.135]], 'y', s * (w / 2 + 0.1), base + 0.36, 0.25, 10);
      }
  });
}
/** volante com 3 raios; (x,y,z) centro, rx = inclinação */
export function steering(b: Mb, x: number, y: number, z: number, r = 0.2, rx = -0.6): void {
  if (b.far) return;
  b.at(x, y, z, () => {
    b.use(S.plastic, K.black);
    const pts: P2[] = [];
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      pts.push([r + Math.cos(a) * 0.016, Math.sin(a) * 0.016]);
    }
    b.lathe(pts.reverse(), 'z', 0, 0, 0, 22);
    b.cyl(0.05, 0.05, 'z', 0, 0, -0.01, 12, 0.012);
    for (const a of [Math.PI / 2 + Math.PI, 0.35, Math.PI - 0.35]) b.bar([0, 0, 0], [Math.cos(a) * r, Math.sin(a) * r, 0], 0.012, 6);
    b.bar([0, 0, 0], [0, -0.02, 0.34], 0.03, 8);
  }, rx + Math.PI, 0, Math.PI);
}
/** corrimão: tubo dobrado com pés */
export function rail(b: Mb, pts: P3[], r = 0.018, color = K.char): void {
  b.use(S.paintMatte, color).tube(pts, r, 7, 4);
}
/** fileira de aletas de ventilação numa parede (plano ZY, saindo em +x) */
export function louvers(b: Mb, x: number, y: number, z: number, w: number, h: number, n: number, color = K.black): void {
  b.use(S.plastic, 0x0f1012).box(0.012, h, w, x, y, z, 0);
  b.use(S.paintMatte, color);
  const m = b.lo ? Math.max(3, n >> 1) : n;
  for (let i = 0; i < m; i++) b.box(0.03, (h / m) * 0.62, w * 0.96, x + 0.01, y - h / 2 + ((i + 0.5) * h) / m, z, 0.004, 0, 0, -0.5);
}
/** linha de emenda de painel (sulco escuro) num plano x = cte: contorno [z,y][] fechado */
export function seam(b: Mb, x: number, s: number, poly: P2[], w = 0.012): void {
  b.fine(() => {
    b.use(S.rubber, 0x17181a);
    ringFlat(b, poly, x, s, w);
  });
}
function ringFlat(b: Mb, poly: P2[], x: number, s: number, w: number): void {
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const nz = ((q[1] - p[1]) / l) * w * 0.5;
    const ny = (-(q[0] - p[0]) / l) * w * 0.5;
    const v = (a: P2, k: number) => b.vert(x, a[1] + ny * k, a[0] + nz * k, s, 0, 0);
    const a0 = v(p, -1), a1 = v(q, -1), c1 = v(q, 1), c0 = v(p, 1);
    s > 0 ? b.quad(a0, a1, c1, c0) : b.quad(a0, c0, c1, a1);
  }
}
/** monte de terra: cúpula irregular (meias-medidas hx×hz, altura h) com torrões e pedras. +y para cima */
export function mound(b: Mb, hx: number, hz: number, h: number, o: { seed?: number; skirt?: number; round?: number; clods?: number; color?: number; taper?: number } = {}): void {
  const tp = o.taper ?? 1;
  const sd = o.seed ?? 1;
  const n = b.lo ? 8 : 18;
  const col = o.color ?? K.soil;
  const round = o.round ?? 0.5;
  const sk = o.skirt ?? h * 0.6;
  let s = sd * 7919 + 13;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const f = (u: number, v: number): P3 => {
    const a = u * 2 - 1;
    const c = v * 2 - 1;
    // quadrado → superelipse
    const m = Math.max(Math.abs(a), Math.abs(c));
    const l = Math.hypot(a, c) || 1;
    const k = 1 - round + (round * m) / l;
    const x = a * k * hx;
    const z = c * k * hz;
    const e = 1 - m;
    const y = m > 0.999 ? -sk : h * (1 - Math.pow(m, 2.2)) + (lump(x * 1.6 + sd, 0, z * 1.6) * 0.16 + lump(x * 4 + sd, 1, z * 4) * 0.07) * h * Math.min(1, e * 4) * 1.4;
    // a saia afunila para dentro (não fura o casco)
    return m > 0.999 ? [x * tp, y, z * tp] : [x, y, z];
  };
  b.use(S.soil, col).surf(f, n, n, { flip: true, crease: 60 });
  const cl = b.lo ? Math.min(5, o.clods ?? 14) : (o.clods ?? 14);
  for (let i = 0; i < cl; i++) {
    const u = 0.14 + rnd() * 0.72;
    const v = 0.14 + rnd() * 0.72;
    const p = f(u, v);
    const r = Math.min(hx, hz) * (0.06 + rnd() * rnd() * 0.16);
    const st = rnd() < 0.22;
    b.use(st ? S.concrete : S.soil, st ? K.stone : rnd() < 0.5 ? K.soilD : col);
    clod(b, p[0], p[1] + r * 0.35, p[2], r, rnd() * 9);
  }
}
/** laço fechado reamostrado com passo igual */
function even(l: P3[], n: number): P3[] {
  const d = l.map((p, i) => Math.hypot(l[(i + 1) % l.length][0] - p[0], l[(i + 1) % l.length][2] - p[2]));
  const st = d.reduce((a, c) => a + c, 0) / n;
  const out: P3[] = [];
  let i = 0;
  let acc = 0;
  for (let k = 0; k < n; k++) {
    while (acc + d[i] < k * st - 1e-9 && i < l.length - 1) acc += d[i++];
    const t = d[i] ? (k * st - acc) / d[i] : 0;
    const q = l[(i + 1) % l.length];
    out.push([l[i][0] + (q[0] - l[i][0]) * t, l[i][1] + (q[1] - l[i][1]) * t, l[i][2] + (q[2] - l[i][2]) * t]);
  }
  return out;
}
/** monte que encosta em qualquer contorno (laço fechado de pontos, visto de cima): cumeeira ao longo de z,
 *  relevo de terra solta, torrões miúdos espalhados e algumas pedras. A saia desce afunilando. */
export function pile(b: Mb, loop0: P3[], h: number, o: { seed?: number; skirt?: number; taper?: number; clods?: number; size?: number; color?: number } = {}): void {
  const sd = o.seed ?? 1;
  const loop = even(loop0, b.lo ? 16 : 44);
  const N = loop.length;
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 0;
  for (const p of loop) {
    x0 = Math.min(x0, p[0]);
    x1 = Math.max(x1, p[0]);
    z0 = Math.min(z0, p[2]);
    z1 = Math.max(z1, p[2]);
    y0 += p[1] / N;
  }
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const rl = Math.max(0, (z1 - z0 - (x1 - x0)) / 2) * 0.85;
  const W = Math.min(x1 - x0, z1 - z0);
  const q = 3.4 / W;
  const nv = b.lo ? 4 : 11;
  const sk = o.skirt ?? h * 0.5;
  const tp = o.taper ?? 0.9;
  const f = (u: number, r: number): P3 => {
    const i = Math.floor(u * N) % N;
    const k = u * N - Math.floor(u * N);
    const A = loop[i];
    const B = loop[(i + 1) % N];
    const px = A[0] + (B[0] - A[0]) * k;
    const py = A[1] + (B[1] - A[1]) * k;
    const pz = A[2] + (B[2] - A[2]) * k;
    const mz = cz + clamp(pz - cz, -rl, rl);
    if (r > 1) return [cx + (px - cx) * tp, py - sk, mz + (pz - mz) * tp];
    const x = cx + (px - cx) * r;
    const z = mz + (pz - mz) * r;
    const e = Math.min(1, (1 - r) * 5);
    const n = lump(x * q + sd, 0, z * q) * 0.2 + lump(x * q * 2.7 + sd * 2, 3, z * q * 2.7) * 0.12;
    return [x, y0 + (py - y0) * r * r + h * (1 - Math.pow(r, 1.7)) + n * h * e + (r > 0.99 ? 0 : 0.0), z];
  };
  b.use(S.soil, o.color ?? K.soil);
  // uma volta a mais (r > 1) é a saia
  b.surf((v, u) => (u > 0.999 ? f(v % 1, 2) : f(v % 1, (u * (nv + 1)) / nv)), N, nv + 1, { crease: 75 });
  let s = sd * 7919 + 13;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const sz = o.size ?? W * 0.045;
  const c = b.lo ? Math.min(7, o.clods ?? 40) : (o.clods ?? 40);
  for (let i = 0; i < c; i++) {
    const p = f(rnd(), 0.08 + Math.sqrt(rnd()) * 0.86);
    const t = rnd();
    const r = sz * (0.32 + t * t * t * 1.1) * (b.lo ? 1.5 : 1);
    const st = rnd() < 0.13;
    b.use(st ? S.concrete : S.soil, st ? K.stone : rnd() < 0.45 ? K.soilD : (o.color ?? K.soil));
    clod(b, p[0], p[1] + r * 0.2, p[2], r, rnd() * 9);
  }
}
/** torrão/pedra irregular */
export function clod(b: Mb, x: number, y: number, z: number, r: number, sd: number): void {
  const w = b.warp;
  b.warp = (v) => {
    const k = 1 + 0.26 * Math.sin(v.x / r * 2.1 + sd) * Math.cos(v.z / r * 2.6 - sd * 1.7) + 0.16 * Math.sin(v.y / r * 3.7 + sd * 2);
    v.set(x + v.x * k, y + v.y * k * 0.78, z + v.z * k);
    w?.(v);
  };
  b.ball(r, 0, 0, 0, b.lo ? 12 : 8);
  b.warp = w;
}
/** monte de terra (some/cresce pela carga): mexer em visible/scale/position do objeto devolvido */
export function heapMesh(fn: (b: Mb) => void, far = 22, cut = 0.12): THREE.Object3D {
  const g = part(fn, far, cut);
  g.visible = false;
  return g;
}
export { clamp };

/** volante que gira: pôr o grupo no centro do volante; girar `userData.spin` em z (rad) */
export function steerNode(r = 0.22, rx = 0.6, far = 14): THREE.Group {
  const g = new THREE.Group();
  g.rotation.set(rx, 0, 0);
  const spin = part((b) => {
    if (b.far) return;
    b.use(S.leather, 0x1a1b1d);
    const n = b.lo ? 5 : 9;
    b.lathe(Array.from({ length: n }, (_, i) => [r + Math.cos((-i / (n - 1)) * Math.PI * 2) * 0.017, Math.sin((-i / (n - 1)) * Math.PI * 2) * 0.017] as P2), 'z', 0, 0, 0, 34);
    b.use(S.plastic, 0x24262a).lathe([[0, 0.02], [0.05, 0.018], [0.07, 0.0], [0.07, -0.03], [0, -0.03]].reverse() as P2[], 'z', 0, 0, 0, 20);
    b.use([0.35, 0.5, 0.05, 0], 0x3a3d42);
    for (const a of [-Math.PI / 2, 0.22, Math.PI - 0.22]) b.at(0, 0, 0, () => b.box(r - 0.05, 0.036, 0.016, (r + 0.05) / 2, 0, -0.012, 0.006), 0, 0, a);
    b.decal('gearW', 0.075, 0.075, 0, 0, 0.0215);
  }, far, 0.04);
  // o motorista fica em −z: a face do volante olha para trás
  const turn = new THREE.Group();
  turn.rotation.y = Math.PI;
  turn.add(spin);
  g.add(turn);
  g.userData.spin = spin;
  return g;
}

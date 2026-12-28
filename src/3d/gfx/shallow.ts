/* ============================================================
 *  gfx/shallow — LÂMINA D'ÁGUA QUE ESCOA (a mesma água do mar/lago, agora andando pelo chão).
 *
 *  Desce a ladeira, junta no ponto baixo, enche o buraco e transborda. Serve para balde despejado,
 *  chuva que empoça, nascente, represa que vaza, enchente pequena. Para mar/lago/rio fixos use `Water`.
 *
 *  Simulação (CPU, typed arrays): "águas rasas" no modelo de tubos, um fluxo por aresta de célula:
 *    hE = max(ηA, ηB) − max(chãoA, chãoB)          água não passa por cima de parede mais alta que os dois lados
 *    q += dt·g·hE·(ηA − ηB);  atrito de Manning semi-implícito;  |u| ≤ 6 m/s
 *    cada célula nunca entrega mais do que tem (conserva o volume; nada de profundidade negativa)
 *  Só a caixa que tem água é processada: poça parada longe do jogador custa quase nada; sem água, custo 0.
 *
 *  Desenho: uma malha, um material (o MESMO shader de `Water`, modo SHALLOW). A altura vem de uma
 *  textura; nas células secas vizinhas ela guarda o nível da água ao lado, então a margem é o encontro
 *  do plano d'água com o chão de verdade — sem quadrado de célula, sem serrilhado. Poça parada é
 *  espelho; correnteza enruga e faz espuma.
 *
 *  Outros shaders leem a mesma textura com `SHALLOW_GLSL` + `shallow.uniforms`:
 *  a grama some onde há água, o chão escurece molhado (e continua úmido um tempo depois).
 * ============================================================ */
import * as THREE from 'three';
import type { GfxQ } from './quality';
import type { Sky } from './sky';
import { fluidMaterial, syncWater, SHALLOW_GLSL, type FluidLook } from './water';

const G = 9.81;
const MANNING2 = 0.03 * 0.03;
const UMAX = 6;
const EPS = 1e-5;
/** células por lado, por nível (o lado maior; o outro acompanha a proporção) */
const CAP = [96, 128, 176, 224];

export interface ShallowOptions {
  /** área coberta, em metros do mundo */
  rect: { x0: number; z0: number; x1: number; z1: number };
  /** altura do chão em (x, z). É lida no centro de cada célula; depois de cavar chame `rebake`. */
  ground: (x: number, z: number) => number;
  /** tamanho da célula pedido (m). O módulo aumenta se passar do teto do nível gráfico. Padrão 0,5. */
  cell?: number;
  /** faixa de alturas que o chão e a água podem ocupar: [mínimo, máximo] em metros. Padrão: medido no chão, com 4 m de folga. */
  yRange?: [number, number];
  /** aparência (padrão: água de rio; lama/barrenta → suba `silt`) */
  look?: string | FluidLook;
  /** 0..1: barro em suspensão (0 = limpa, 1 = caldo) */
  silt?: number;
  /** o chão bebe a lâmina fina: metros de água por segundo (0 = impermeável). Padrão 0,0012. */
  soak?: number;
  /** água que chega na borda da área some (true) ou a borda é parede (false). Padrão true. */
  open?: boolean;
}
export interface ShallowSource {
  x: number;
  z: number;
  /** m³ por segundo */
  rate: number;
  remove(): void;
}

export class ShallowWater {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.ShaderMaterial;
  /** uniforms para outros shaders lerem a lâmina (`SHALLOW_GLSL`): uShA, uShB, uShRect, uShY */
  readonly uniforms: { uShA: THREE.IUniform; uShB: THREE.IUniform; uShRect: THREE.IUniform; uShY: THREE.IUniform };
  readonly cols: number;
  readonly rows: number;
  readonly cell: number;
  /** volume total (m³) */
  volume = 0;
  /** chuva: metros de água por segundo em toda a área (0,00002 = garoa, 0,0002 = temporal) */
  rain = 0;
  soak: number;
  open: boolean;
  private readonly x0: number;
  private readonly z0: number;
  private readonly yMin: number;
  private readonly ySpan: number;
  private readonly ground: (x: number, z: number) => number;
  /** chão, profundidade, fluxo para +x e +z (m²/s), velocidade, molhado, espuma */
  private readonly b: Float32Array;
  private readonly d: Float32Array;
  private readonly qx: Float32Array;
  private readonly qz: Float32Array;
  private readonly ux: Float32Array;
  private readonly uz: Float32Array;
  private readonly wet: Float32Array;
  private readonly foam: Float32Array;
  private readonly K: Float32Array;
  private readonly dataA: Uint8Array<ArrayBuffer>;
  private readonly dataB: Uint8Array<ArrayBuffer>;
  private readonly texA: THREE.DataTexture;
  private readonly texB: THREE.DataTexture;
  private readonly sources: ShallowSource[] = [];
  /** caixa ativa (células com água, com margem) */
  private i0 = 0;
  private i1 = -1;
  private j0 = 0;
  private j1 = -1;
  private acc = 0;
  private dirtyB = true;
  private bT = 0;
  private time = 0;

  constructor(
    q: GfxQ,
    private sky: Sky | null,
    o: ShallowOptions,
  ) {
    const sx = o.rect.x1 - o.rect.x0;
    const sz = o.rect.z1 - o.rect.z0;
    const cap = CAP[q.tier] ?? 128;
    const cell = Math.max(o.cell ?? 0.5, Math.max(sx, sz) / cap);
    this.cell = cell;
    this.cols = Math.max(4, Math.round(sx / cell));
    this.rows = Math.max(4, Math.round(sz / cell));
    this.x0 = o.rect.x0;
    this.z0 = o.rect.z0;
    this.ground = o.ground;
    this.soak = o.soak ?? 0.0012;
    this.open = o.open ?? true;
    const n = this.cols * this.rows;
    this.b = new Float32Array(n);
    this.d = new Float32Array(n);
    this.qx = new Float32Array(n);
    this.qz = new Float32Array(n);
    this.ux = new Float32Array(n);
    this.uz = new Float32Array(n);
    this.wet = new Float32Array(n);
    this.foam = new Float32Array(n);
    this.K = new Float32Array(n);
    let lo = Infinity;
    let hi = -Infinity;
    for (let j = 0; j < this.rows; j++)
      for (let i = 0; i < this.cols; i++) {
        const h = o.ground(this.x0 + (i + 0.5) * cell, this.z0 + (j + 0.5) * cell);
        this.b[j * this.cols + i] = h;
        if (h < lo) lo = h;
        if (h > hi) hi = h;
      }
    this.yMin = o.yRange ? o.yRange[0] : lo - 4;
    this.ySpan = (o.yRange ? o.yRange[1] : hi + 4) - this.yMin;
    this.dataA = new Uint8Array(new ArrayBuffer(n * 4));
    this.dataB = new Uint8Array(new ArrayBuffer(n * 4));
    const mk = (data: Uint8Array<ArrayBuffer>): THREE.DataTexture => {
      const t = new THREE.DataTexture(data, this.cols, this.rows, THREE.RGBAFormat, THREE.UnsignedByteType);
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      t.generateMipmaps = false;
      t.colorSpace = THREE.NoColorSpace;
      t.needsUpdate = true;
      return t;
    };
    this.texA = mk(this.dataA);
    this.texB = mk(this.dataB);
    this.material = fluidMaterial(q, sky, {
      look: (o.look as 'water') ?? { deep: '#1d4a4a', shallow: '#5fa39a', opacity: 0.86, emissive: 0, spec: 1, flow: 1, kind: 0 },
      waves: 0,
      vertexColors: false,
      shallow: true,
      shore: 0,
      depth: 3,
      rough: 0.8,
    });
    const u = this.material.uniforms;
    u.uShA.value = this.texA;
    u.uShB.value = this.texB;
    (u.uShRect.value as THREE.Vector4).set(this.x0, this.z0, 1 / (this.cols * cell), 1 / (this.rows * cell));
    (u.uShY.value as THREE.Vector4).set(this.yMin, this.ySpan, 0, UMAX);
    (u.uShTexel.value as THREE.Vector2).set(1 / this.cols, 1 / this.rows);
    u.uSilt.value = o.silt ?? 0;
    this.uniforms = { uShA: u.uShA, uShB: u.uShB, uShRect: u.uShRect, uShY: u.uShY };
    // um vértice no centro de cada célula (casa com o centro do texel)
    const geo = new THREE.PlaneGeometry((this.cols - 1) * cell, (this.rows - 1) * cell, this.cols - 1, this.rows - 1).rotateX(-Math.PI / 2);
    geo.translate(this.x0 + (this.cols * cell) / 2, 0, this.z0 + (this.rows * cell) / 2);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(this.x0 + sx / 2, this.yMin + this.ySpan / 2, this.z0 + sz / 2), Math.hypot(sx, sz, this.ySpan) / 2);
    this.material.side = THREE.FrontSide;
    this.material.depthWrite = false;
    this.material.polygonOffset = true;
    this.material.polygonOffsetFactor = -1;
    this.material.polygonOffsetUnits = -2;
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.name = 'gfx-shallow';
    this.mesh.renderOrder = -1;
    this.mesh.visible = false;
    this.bakeB(0, 0, this.cols - 1, this.rows - 1);
    this.pack();
  }

  /** barro em suspensão 0..1 */
  set silt(v: number) {
    this.material.uniforms.uSilt.value = v;
  }
  get silt(): number {
    return this.material.uniforms.uSilt.value as number;
  }

  /* ------------------------------ entrada e saída de água ------------------------------ */
  private idx(x: number, z: number): number {
    const i = Math.floor((x - this.x0) / this.cell);
    const j = Math.floor((z - this.z0) / this.cell);
    return i < 0 || j < 0 || i >= this.cols || j >= this.rows ? -1 : j * this.cols + i;
  }
  private grow(i: number, j: number, r = 2): void {
    if (this.i1 < this.i0) {
      this.i0 = this.i1 = i;
      this.j0 = this.j1 = j;
    }
    this.i0 = Math.max(0, Math.min(this.i0, i - r));
    this.i1 = Math.min(this.cols - 1, Math.max(this.i1, i + r));
    this.j0 = Math.max(0, Math.min(this.j0, j - r));
    this.j1 = Math.min(this.rows - 1, Math.max(this.j1, j + r));
  }
  /** Despeja `volume` m³ em (x, z), espalhado num círculo de `radius` m (balde, mangueira, cano). */
  add(x: number, z: number, volume: number, radius = 0): void {
    const c = this.cell;
    const r = Math.max(radius, c * 0.5);
    const i0 = Math.max(0, Math.floor((x - r - this.x0) / c));
    const i1 = Math.min(this.cols - 1, Math.floor((x + r - this.x0) / c));
    const j0 = Math.max(0, Math.floor((z - r - this.z0) / c));
    const j1 = Math.min(this.rows - 1, Math.floor((z + r - this.z0) / c));
    if (i1 < i0 || j1 < j0) return;
    const per = volume / ((i1 - i0 + 1) * (j1 - j0 + 1) * c * c);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) this.d[j * this.cols + i] += per;
    this.volume += volume;
    this.grow(i0, j0);
    this.grow(i1, j1);
  }
  /** Tira até `volume` m³ em volta de (x, z) (encher o balde, bomba). Devolve quanto saiu. */
  take(x: number, z: number, volume: number, radius = 0): number {
    const c = this.cell;
    const r = Math.max(radius, c * 0.5);
    const i0 = Math.max(0, Math.floor((x - r - this.x0) / c));
    const i1 = Math.min(this.cols - 1, Math.floor((x + r - this.x0) / c));
    const j0 = Math.max(0, Math.floor((z - r - this.z0) / c));
    const j1 = Math.min(this.rows - 1, Math.floor((z + r - this.z0) / c));
    let got = 0;
    for (let j = j0; j <= j1 && got < volume; j++)
      for (let i = i0; i <= i1 && got < volume; i++) {
        const k = j * this.cols + i;
        const v = Math.min(this.d[k] * c * c, volume - got);
        this.d[k] -= v / (c * c);
        got += v;
      }
    this.volume -= got;
    return got;
  }
  /** Nascente/cano: `rate` m³/s em (x, z) até `remove()`. */
  addSource(x: number, z: number, rate: number): ShallowSource {
    const s: ShallowSource = {
      x,
      z,
      rate,
      remove: () => {
        const i = this.sources.indexOf(s);
        if (i >= 0) this.sources.splice(i, 1);
      },
    };
    this.sources.push(s);
    return s;
  }
  /** O chão mudou (cavou, aterrou, barragem) dentro do retângulo: relê a altura. A água fica e escoa para o novo baixo. */
  rebake(x0: number, z0: number, x1: number, z1: number): void {
    const c = this.cell;
    const i0 = Math.max(0, Math.floor((x0 - this.x0) / c));
    const i1 = Math.min(this.cols - 1, Math.floor((x1 - this.x0) / c));
    const j0 = Math.max(0, Math.floor((z0 - this.z0) / c));
    const j1 = Math.min(this.rows - 1, Math.floor((z1 - this.z0) / c));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) this.b[j * this.cols + i] = this.ground(this.x0 + (i + 0.5) * c, this.z0 + (j + 0.5) * c);
    this.dirtyB = true;
    if (this.i1 >= this.i0) {
      this.grow(i0, j0);
      this.grow(i1, j1);
    }
  }
  /** esvazia tudo */
  clear(): void {
    this.d.fill(0);
    this.qx.fill(0);
    this.qz.fill(0);
    this.ux.fill(0);
    this.uz.fill(0);
    this.foam.fill(0);
    this.wet.fill(0);
    this.volume = 0;
    this.i1 = this.i0 - 1;
    this.dirtyB = true;
    this.pack();
  }

  /* ------------------------------ leitura ------------------------------ */
  /** profundidade (m) em (x, z); 0 fora da área */
  depthAt(x: number, z: number): number {
    const k = this.idx(x, z);
    return k < 0 ? 0 : this.d[k];
  }
  /** altura da superfície (chão + água) em (x, z); `fallback` fora da área ou no seco */
  surfaceAt(x: number, z: number, fallback = -Infinity): number {
    const k = this.idx(x, z);
    return k < 0 || this.d[k] < 0.002 ? fallback : this.b[k] + this.d[k];
  }
  /** velocidade da água (m/s) em (x, z) → out.x, out.y (= z do mundo) */
  flowAt(x: number, z: number, out: THREE.Vector2): THREE.Vector2 {
    const k = this.idx(x, z);
    return k < 0 ? out.set(0, 0) : out.set(this.ux[k], this.uz[k]);
  }
  /** 0..1: o chão em (x, z) está molhado (fica um tempo depois que a água sai) */
  wetAt(x: number, z: number): number {
    const k = this.idx(x, z);
    return k < 0 ? 0 : this.wet[k];
  }

  /* ------------------------------ simulação ------------------------------ */
  private step(dt: number): void {
    const { cols, rows, b, d, qx, qz, ux, uz, K, cell, foam, wet } = this;
    for (const s of this.sources) this.add(s.x, s.z, s.rate * dt, cell);
    if (this.rain > 0) {
      const r = this.rain * dt;
      for (let k = 0; k < d.length; k++) d[k] += r;
      this.volume += r * d.length * cell * cell;
      this.i0 = this.j0 = 0;
      this.i1 = cols - 1;
      this.j1 = rows - 1;
    }
    if (this.i1 < this.i0) return;
    const i0 = this.i0;
    const i1 = this.i1;
    const j0 = this.j0;
    const j1 = this.j1;
    // 1) fluxos nas arestas
    for (let j = j0; j <= j1; j++) {
      const row = j * cols;
      for (let i = i0; i <= i1; i++) {
        const k = row + i;
        const eA = b[k] + d[k];
        if (i < cols - 1) {
          const eB = b[k + 1] + d[k + 1];
          const hE = Math.max(eA, eB) - Math.max(b[k], b[k + 1]);
          if (hE <= 1e-4 || (d[k] < EPS && d[k + 1] < EPS)) qx[k] = 0;
          else {
            let q = qx[k] + dt * G * hE * ((eA - eB) / cell);
            q /= 1 + (dt * G * MANNING2 * Math.abs(q)) / (hE * hE * Math.cbrt(hE));
            const m = UMAX * hE;
            qx[k] = q > m ? m : q < -m ? -m : q;
          }
        } else qx[k] = 0;
        if (j < rows - 1) {
          const k2 = k + cols;
          const eB = b[k2] + d[k2];
          const hE = Math.max(eA, eB) - Math.max(b[k], b[k2]);
          if (hE <= 1e-4 || (d[k] < EPS && d[k2] < EPS)) qz[k] = 0;
          else {
            let q = qz[k] + dt * G * hE * ((eA - eB) / cell);
            q /= 1 + (dt * G * MANNING2 * Math.abs(q)) / (hE * hE * Math.cbrt(hE));
            const m = UMAX * hE;
            qz[k] = q > m ? m : q < -m ? -m : q;
          }
        } else qz[k] = 0;
      }
    }
    // 2) ninguém entrega mais do que tem
    for (let j = j0; j <= j1; j++) {
      const row = j * cols;
      for (let i = i0; i <= i1; i++) {
        const k = row + i;
        let out = 0;
        if (qx[k] > 0) out += qx[k];
        if (qz[k] > 0) out += qz[k];
        if (i > 0 && qx[k - 1] < 0) out -= qx[k - 1];
        if (j > 0 && qz[k - cols] < 0) out -= qz[k - cols];
        K[k] = out * dt > d[k] * cell ? (d[k] * cell) / (out * dt) : 1;
      }
    }
    for (let j = j0; j <= j1; j++) {
      const row = j * cols;
      for (let i = i0; i <= i1; i++) {
        const k = row + i;
        if (qx[k] > 0) qx[k] *= K[k];
        else if (qx[k] < 0 && i < cols - 1) qx[k] *= K[k + 1];
        if (qz[k] > 0) qz[k] *= K[k];
        else if (qz[k] < 0 && j < rows - 1) qz[k] *= K[k + cols];
      }
    }
    // 3) profundidade, velocidade, molhado, espuma; nova caixa ativa
    let ni0 = cols;
    let ni1 = -1;
    let nj0 = rows;
    let nj1 = -1;
    let vol = 0;
    const soak = this.soak * dt;
    const k0 = dt / cell;
    for (let j = j0; j <= j1; j++) {
      const row = j * cols;
      for (let i = i0; i <= i1; i++) {
        const k = row + i;
        const l = i > 0 ? qx[k - 1] : 0;
        const up = j > 0 ? qz[k - cols] : 0;
        let dn = d[k] + k0 * (l - qx[k] + up - qz[k]);
        if (dn < 0) dn = 0;
        // o chão bebe a lâmina fina (senão toda a área fica com um filme eterno)
        if (dn < 0.006 && dn > 0) dn = Math.max(0, dn - soak);
        if (this.open && (i === 0 || j === 0 || i === cols - 1 || j === rows - 1)) dn = 0;
        d[k] = dn;
        if (dn > 0.002) {
          const inv = 1 / Math.max(dn, 0.02);
          const vx = (l + qx[k]) * 0.5 * inv;
          const vz = (up + qz[k]) * 0.5 * inv;
          ux[k] += (vx - ux[k]) * 0.35;
          uz[k] += (vz - uz[k]) * 0.35;
          const sp = Math.hypot(ux[k], uz[k]);
          // espuma: nasce na correnteza forte e onde a água despenca; some sozinha
          const f = foam[k] + dt * (Math.max(0, sp - 1.1) * 0.9 - 0.45);
          foam[k] = f < 0 ? 0 : f > 1 ? 1 : f;
          wet[k] = 1;
          vol += dn;
          if (i < ni0) ni0 = i;
          if (i > ni1) ni1 = i;
          if (j < nj0) nj0 = j;
          if (j > nj1) nj1 = j;
        } else {
          ux[k] = uz[k] = 0;
          foam[k] = 0;
          if (dn > 0) {
            vol += dn;
            wet[k] = 1;
            if (i < ni0) ni0 = i;
            if (i > ni1) ni1 = i;
            if (j < nj0) nj0 = j;
            if (j > nj1) nj1 = j;
          }
        }
      }
    }
    this.volume = vol * cell * cell;
    if (ni1 < ni0) this.i1 = this.i0 - 1;
    else {
      this.i0 = Math.max(0, ni0 - 2);
      this.i1 = Math.min(cols - 1, ni1 + 2);
      this.j0 = Math.max(0, nj0 - 2);
      this.j1 = Math.min(rows - 1, nj1 + 2);
    }
  }

  /** textura B: chão (16 bits), molhado, espuma */
  private bakeB(i0: number, j0: number, i1: number, j1: number): void {
    const { cols, b, dataB, wet, foam } = this;
    const s = 65535 / this.ySpan;
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const k = j * cols + i;
        const v = Math.max(0, Math.min(65535, Math.round((b[k] - this.yMin) * s)));
        dataB[k * 4] = v >> 8;
        dataB[k * 4 + 1] = v & 255;
        dataB[k * 4 + 2] = Math.round(wet[k] * 255);
        dataB[k * 4 + 3] = Math.round(foam[k] * 255);
      }
    this.texB.needsUpdate = true;
  }
  /** textura A: nível d'água (16 bits; no seco, o nível da água vizinha) e velocidade */
  private pack(): void {
    const { cols, rows, b, d, dataA, ux, uz } = this;
    const s = 65535 / this.ySpan;
    const vs = 127.5 / UMAX;
    // fora da caixa ativa: seco (nível 5 cm abaixo do chão). Só regrava a caixa (com 1 de margem) e a anterior.
    const i0 = Math.max(0, Math.min(this.i0, this.pi0) - 1);
    const i1 = Math.min(cols - 1, Math.max(this.i1, this.pi1) + 1);
    const j0 = Math.max(0, Math.min(this.j0, this.pj0) - 1);
    const j1 = Math.min(rows - 1, Math.max(this.j1, this.pj1) + 1);
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const k = j * cols + i;
        let eta: number;
        if (d[k] > 0.002) eta = b[k] + d[k];
        else {
          // nível da água ao lado (para a margem ser o encontro com o chão), nunca acima do próprio chão
          let sum = 0;
          let n = 0;
          if (i > 0 && d[k - 1] > 0.002) (sum += b[k - 1] + d[k - 1]), n++;
          if (i < cols - 1 && d[k + 1] > 0.002) (sum += b[k + 1] + d[k + 1]), n++;
          if (j > 0 && d[k - cols] > 0.002) (sum += b[k - cols] + d[k - cols]), n++;
          if (j < rows - 1 && d[k + cols] > 0.002) (sum += b[k + cols] + d[k + cols]), n++;
          eta = n ? Math.min(sum / n, b[k] - 0.004) : b[k] - 0.05;
        }
        const v = Math.max(0, Math.min(65535, Math.round((eta - this.yMin) * s)));
        const o = k * 4;
        dataA[o] = v >> 8;
        dataA[o + 1] = v & 255;
        dataA[o + 2] = Math.max(0, Math.min(255, Math.round(ux[k] * vs + 127.5)));
        dataA[o + 3] = Math.max(0, Math.min(255, Math.round(uz[k] * vs + 127.5)));
      }
    this.pi0 = this.i0;
    this.pi1 = this.i1;
    this.pj0 = this.j0;
    this.pj1 = this.j1;
    this.texA.needsUpdate = true;
  }
  private pi0 = 0;
  private pi1 = 1e9;
  private pj0 = 0;
  private pj1 = 1e9;

  /**
   * Por quadro: anda a simulação em passos fixos (no máximo 3 por quadro) e atualiza as texturas.
   * Sem água e sem nascente/chuva não faz nada e a malha nem é desenhada.
   */
  update(dt: number, _camera?: THREE.Camera, fogDensity?: number): void {
    this.time += dt;
    const live = this.i1 >= this.i0 || this.sources.length > 0 || this.rain > 0;
    if (live) {
      const h = 1 / 60;
      this.acc = Math.min(this.acc + dt, h * 3);
      let ran = false;
      while (this.acc >= h) {
        this.step(h);
        this.acc -= h;
        ran = true;
      }
      if (ran) this.pack();
    }
    // molhado seca devagar; a textura do chão/molhado/espuma vai a 10 Hz
    this.bT += dt;
    if (this.bT > 0.1) {
      const { wet, d } = this;
      let any = this.dirtyB;
      const dry = this.bT / 40;
      for (let k = 0; k < wet.length; k++)
        if (wet[k] > 0 && d[k] <= 0.002) {
          wet[k] = Math.max(0, wet[k] - dry);
          any = true;
        }
      if (any || live) this.bakeB(0, 0, this.cols - 1, this.rows - 1);
      this.dirtyB = false;
      this.bT = 0;
    }
    this.mesh.visible = this.i1 >= this.i0;
    if (this.mesh.visible) syncWater(this.material, this.sky, this.time, fogDensity);
  }

  dispose(): void {
    this.mesh.parent?.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.texA.dispose();
    this.texB.dispose();
    this.sources.length = 0;
  }
}

/**
 * Chão que escurece e brilha onde a lâmina passou (e continua úmido uns 40 s depois). Serve em qualquer
 * material do three (Standard, Lambert, Phong) do terreno. `darken` 0..1.
 */
export function shallowWet<T extends THREE.Material>(mat: T, water: ShallowWater, o: { darken?: number } = {}): T {
  const prev = mat.onBeforeCompile;
  const dk = o.darken ?? 0.45;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    Object.assign(sh.uniforms, water.uniforms);
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec3 vShW;\nvoid main() {').replace(
      '#include <project_vertex>',
      `#include <project_vertex>
  {
    vec4 shP = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
    shP = instanceMatrix * shP;
    #endif
    vShW = (modelMatrix * shP).xyz;
  }`,
    );
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `${SHALLOW_GLSL}\nvarying vec3 vShW;\nfloat gShWet = 0.0;\nvoid main() {`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  {
    vec2 shS = gfxShallow(vShW.xz);
    gShWet = max(shS.y, smoothstep(-0.03, 0.0, shS.x));
    diffuseColor.rgb *= 1.0 - ${dk.toFixed(3)} * gShWet;
  }`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor *= 1.0 - 0.65 * gShWet;');
  };
  const key = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => key() + `shwet${dk}`;
  mat.needsUpdate = true;
  return mat;
}

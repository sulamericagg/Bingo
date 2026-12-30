/* ============================================================
 *  GFX · mud — estrada de terra viva (Transamazônica): o sulco afunda e guarda a marca da roda
 *
 *  Tudo é medido NA PISTA: `s` = metros ao longo, `lat` = metros para o lado do eixo. Nada preso no mundo,
 *  então a origem do desenho pode andar à vontade.
 *
 *    const mud = createMud(q, env.sky, { at: [-1.02, 1.02] });
 *    mud.patch(material, { lat: 'vRd.x', along: 'vRd.y', mask: 'gBarro' });   // remenda o material da pista
 *    // por quadro:
 *    mud.update(dt, chuva 0..1, sDoCaminhao);
 *    // por roda, por quadro (lê o chão E grava a marca):
 *    const p = mud.roll(s, lat, larguraDoPneu, carga 0..1, dt, out);
 *    //   p.h = altura do barro (m), p.water = lâmina d'água, p.grip = aderência, p.drag = resistência, p.soft
 *    mud.sample(s, lat, out)   // só ler (câmera, outro veículo, poeira)
 *
 *  Custo: uma textura RG8 (128×1024 nos níveis 1–3, 64×512 no Mínimo) reenviada só quando alguma roda gravou,
 *  no máximo 15 vezes por segundo; no fragmento, 1 leitura de textura + ~7 ruídos de valor.
 * ============================================================ */
import * as THREE from 'three';
import type { GfxQ } from './quality';
import type { Sky } from './sky';
import { groundState, groundSurface, mudMaterial, mudProfile, tickMud, MUD_PERIOD, type GroundState, type MudOptions, type MudSample } from './surface';

export interface MudFieldOptions {
  /** meia largura coberta, a partir do eixo (m, padrão 6,4) */
  half?: number;
  /** fundo máximo que a roda cava além do sulco antigo (m, padrão 0,22) */
  depth?: number;
}

/** campo de marcas de roda: janela de 204,8 m que anda com o veículo (R = afundado, G = marca fresca) */
export class MudField {
  readonly texture: THREE.DataTexture;
  readonly uMk = { value: new THREE.Vector4() };
  readonly half: number;
  readonly length = MUD_PERIOD / 8;
  readonly depth: number;
  private readonly nl: number;
  private readonly ns: number;
  private readonly data: Uint8Array<ArrayBuffer>;
  private row0 = 0; // primeira fileira (absoluta) da janela
  private started = false;
  private dirty = false;
  private wait = 0;
  private fadeRow = 0;

  constructor(q: GfxQ, o: MudFieldOptions = {}) {
    this.half = o.half ?? 6.4;
    this.depth = o.depth ?? 0.22;
    this.nl = q.tier >= 1 ? 128 : 64;
    this.ns = q.tier >= 1 ? 1024 : 512;
    this.data = new Uint8Array(new ArrayBuffer(this.nl * this.ns * 2));
    const t = new THREE.DataTexture(this.data, this.nl, this.ns, THREE.RGFormat, THREE.UnsignedByteType);
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    t.needsUpdate = true;
    this.texture = t;
  }

  private rowOf(s: number): number {
    return Math.floor((s / this.length) * this.ns);
  }
  private clearRows(a: number, b: number): void {
    const n = this.ns;
    const w = this.nl * 2;
    for (let r = a; r < b; r++) {
      const k = ((r % n) + n) % n;
      this.data.fill(0, k * w, (k + 1) * w);
    }
    this.dirty = true;
  }

  /** centro da janela (s do veículo) + envelhecimento da marca fresca + envio para a GPU quando mudou */
  update(dt: number, s: number): void {
    const r0 = this.rowOf(s) - (this.ns >> 1);
    if (!this.started) {
      this.started = true;
      this.row0 = r0;
    } else if (r0 !== this.row0) {
      const d = r0 - this.row0;
      if (Math.abs(d) >= this.ns) this.clearRows(0, this.ns);
      else if (d > 0) this.clearRows(this.row0 + this.ns, r0 + this.ns);
      else this.clearRows(r0, this.row0);
      this.row0 = r0;
    }
    this.uMk.value.x = ((s % MUD_PERIOD) + MUD_PERIOD) % MUD_PERIOD;
    // a marca fresca (G) apaga em ~40 s: um pedaço das fileiras por quadro
    const rows = Math.max(1, Math.round(this.ns * dt * 0.5));
    const w = this.nl * 2;
    const cut = Math.max(1, Math.round((255 * (this.ns / rows) * dt) / 40));
    for (let i = 0; i < rows; i++) {
      const base = ((this.fadeRow + i) % this.ns) * w;
      for (let c = 1; c < w; c += 2) {
        const v = this.data[base + c];
        if (v > 0) {
          this.data[base + c] = v > cut ? v - cut : 0;
          this.dirty = true;
        }
      }
    }
    this.fadeRow = (this.fadeRow + rows) % this.ns;
    this.wait -= dt;
    if (this.dirty && this.wait <= 0) {
      this.texture.needsUpdate = true;
      this.dirty = false;
      this.wait = 1 / 15;
    }
  }

  private inside(s: number, lat: number): boolean {
    const r = this.rowOf(s) - this.row0;
    return this.started && r >= 2 && r < this.ns - 2 && Math.abs(lat) < this.half;
  }

  /** a roda grava: afunda `amount` metros (somado, até `depth`) numa faixa de `width` m por `len` m ao longo e deixa a marca fresca */
  press(s: number, lat: number, width: number, amount: number, fresh = 1, len = 0.4): void {
    if (!this.inside(s, lat) || (amount <= 0 && fresh <= 0)) return;
    const cl = ((lat + this.half) / (this.half * 2)) * this.nl - 0.5;
    const rs = (s / this.length) * this.ns - 0.5;
    const hwT = Math.max(0.75, (width / (this.half * 2)) * this.nl * 0.5);
    const add = (amount / this.depth) * 255;
    const n = this.ns;
    const c0 = Math.max(0, Math.floor(cl - hwT - 1));
    const c1 = Math.min(this.nl - 1, Math.ceil(cl + hwT + 1));
    const hr = Math.max(0.5, ((len * 0.5) / this.length) * this.ns);
    for (let r = Math.floor(rs - hr); r <= Math.ceil(rs + hr); r++) {
      const kr = Math.min(1, Math.max(0, hr + 0.5 - Math.abs(r - rs)));
      if (kr <= 0) continue;
      const row = (((r % n) + n) % n) * this.nl * 2;
      for (let c = c0; c <= c1; c++) {
        const d = Math.abs(c - cl) / hwT;
        const k = (d < 0.7 ? 1 : Math.max(0, 1 - (d - 0.7) / 0.6)) * kr;
        if (k <= 0) continue;
        const o = row + c * 2;
        // arredondamento estocástico: afundar menos de 1/255 por quadro ainda soma na média
        const a = add * k;
        const ai = Math.floor(a) + (Math.random() < a - Math.floor(a) ? 1 : 0);
        if (ai > 0) this.data[o] = Math.min(255, this.data[o] + ai);
        const g = Math.round(255 * fresh * k);
        if (g > this.data[o + 1]) this.data[o + 1] = g;
      }
    }
    this.dirty = true;
  }

  /** quanto a roda já afundou em (s, lat), em metros (bilinear, igual à GPU) */
  mark(s: number, lat: number): number {
    if (!this.inside(s, lat)) return 0;
    const cl = Math.min(this.nl - 1.001, Math.max(0, ((lat + this.half) / (this.half * 2)) * this.nl - 0.5));
    const rs = (s / this.length) * this.ns - 0.5;
    const c = Math.floor(cl);
    const r = Math.floor(rs);
    const fc = cl - c;
    const fr = rs - r;
    const n = this.ns;
    const ra = (((r % n) + n) % n) * this.nl * 2;
    const rb = ((((r + 1) % n) + n) % n) * this.nl * 2;
    const d = this.data;
    const a = d[ra + c * 2] * (1 - fc) + d[ra + c * 2 + 2] * fc;
    const b = d[rb + c * 2] * (1 - fc) + d[rb + c * 2 + 2] * fc;
    return ((a * (1 - fr) + b * fr) / 255) * this.depth;
  }

  /** apaga tudo (troca de rota, teleporte) */
  reset(): void {
    this.data.fill(0);
    this.started = false;
    this.texture.needsUpdate = true;
  }
  dispose(): void {
    this.texture.dispose();
  }
}

export interface MudRoadOptions extends Omit<MudOptions, 'field' | 'displace'>, MudFieldOptions {
  /** onde passam as rodas dos sulcos antigos, em metros a partir do eixo (até 4) */
  at: number[];
  /** largura do sulco antigo (m, padrão 0,62) */
  width?: number;
  /** quanto o sulco serpenteia (padrão 1) */
  meandro?: number;
}
export interface MudPatchOptions {
  /** expressões GLSL (fragmento) de lado e distância ao longo, em metros; `along` pode vir reduzido por múltiplos de MUD_PERIOD */
  lat: string;
  along: string;
  /** as mesmas no vértice (só com `displace`) */
  latV?: string;
  alongV?: string;
  /** expressão GLSL 0..1 de onde é barro (padrão: tudo) */
  mask?: string;
  /** expressão GLSL 0..1 do molhado de cada ponto (padrão: o do estado, igual em todo lugar) */
  wet?: string;
  /** desloca os vértices (a malha precisa de colunas no sulco: `mudLateral`); sem isso o sulco é só luz e cor */
  displace?: boolean;
}
export interface Mud {
  readonly state: GroundState;
  readonly field: MudField;
  /** material liso já remendado, para uma malha só de barro */
  material(o: MudPatchOptions): THREE.Material;
  /** remenda um material existente (encadeia no onBeforeCompile dele) */
  patch<T extends THREE.Material>(mat: T, o: MudPatchOptions): T;
  /** por quadro: chuva molha, sol seca, janela das marcas anda com `s` */
  update(dt: number, rain: number, s: number): void;
  /** lê o chão em (s, lat) */
  sample(s: number, lat: number, out?: MudSample): MudSample;
  /** molhado do lugar da roda, quando não é o do estado */
  molhado?: number;
  /** por roda e por quadro: lê o chão e grava a marca (afunda mais onde é mole, com carga e patinando) */
  roll(s: number, lat: number, width: number, load: number, dt: number, out?: MudSample, slip?: number, speed?: number): MudSample;
  dispose(): void;
}

export function createMud(q: GfxQ, sky: Sky | null, o: MudRoadOptions): Mud {
  const state = groundState();
  const field = new MudField(q, o);
  const prof = { at: o.at, width: o.width, rut: o.rut, meandro: o.meandro };
  const mats: THREE.Material[] = [];
  const patch = <T extends THREE.Material>(mat: T, p: MudPatchOptions): T =>
    groundSurface(mat, q, sky, state, {
      mask: p.mask,
      wet: p.wet,
      tracks: { lat: p.lat, along: p.along, latV: p.latV, alongV: p.alongV, at: o.at, width: o.width, meandro: o.meandro },
      mud: { rut: o.rut, color: o.color, wetColor: o.wetColor, water: o.water, displace: p.displace, field },
    });
  const sample = (s: number, lat: number, out?: MudSample): MudSample => mudProfile(lat, s, eu.molhado ?? state.wet.value, prof, out, field.mark(s, lat));
  const eu: Mud = {
    state,
    field,
    patch,
    material: (p) => {
      const m = patch(mudMaterial(q), p);
      mats.push(m);
      return m;
    },
    update: (dt, rain, s) => {
      tickMud(state, dt, rain);
      field.update(dt, s);
    },
    sample,
    roll: (s, lat, width, load, dt, out, slip = 0, speed = 0) => {
      const p = sample(s, lat, out);
      // a roda carregada cede na hora até onde o chão deixa (`soft`); patinando cava mais, até o fundo do campo
      const room = Math.max(0, p.soft * (0.5 + 0.5 * load) - field.mark(s, lat));
      field.press(s, lat, width, room * 0.7 + slip * p.wet * dt * 0.2, p.wet > 0.12 ? 1 : 0.25, 0.35 + Math.abs(speed) * dt);
      return p;
    },
    dispose: () => {
      field.dispose();
      for (const m of mats) m.dispose();
    },
  };
  return eu;
}

/* ============================================================
 *  GENTE — DADOS: malha base, ajustes de corpo e rosto, roupas e peles (tudo CC0, ver docs/PESSOAS.md).
 *  base.bin (corpo, rosto e ajustes) + um .bin e uma imagem por roupa ou cabelo. Só carrega o que alguém veste.
 * ============================================================ */
/** números de um arquivo, em colunas: início, linhas, colunas */
export type Arr = [offset: number, rows: number, cols: number];
export interface PieceD {
  id: string;
  kind: 'skin' | 'mouth' | 'eye' | 'teeth' | 'cloth' | 'hair';
  /** pontos no espaço e vértices de desenho */
  n: number;
  nv: number;
  tex: [number, number];
  body: boolean;
  /** cada ponto se prende a 3 pontos da base (índice, peso, afastamento) */
  bi: Arr;
  bw?: Arr;
  bo?: Arr;
  sc?: [number, number, number][];
  /** pontos do corpo que a roupa esconde */
  del?: Arr;
  p: Arr;
  uv: Arr;
  si: Arr;
  sw: Arr;
  /** triângulos: perto, médio, longe */
  ix: Arr[];
}
export interface TargetD {
  n: string;
  k: number;
  i?: Arr;
  d: Arr;
  /** guardado como diferença deste outro */
  of?: string;
}
export interface BoneD {
  n: string;
  p: number;
  h: number[];
  t: number[];
}
interface Head {
  nu: number;
  nb: number;
  base: Arr;
  pieces: PieceD[];
  targets: TargetD[];
  morphs: TargetD[];
  bones: BoneD[];
}
/** ajuste aberto: só os pontos que mexem */
export interface Target {
  ix: Uint16Array | null;
  d: Float32Array;
}
/** peça aberta */
export interface Piece extends Omit<PieceD, 'bi' | 'bw' | 'bo' | 'del' | 'p' | 'uv' | 'si' | 'sw' | 'ix'> {
  bi: Uint16Array;
  /** dois pesos em 1/256 (o terceiro é o que falta) e afastamento em 0,1 mm */
  bw: Int16Array | null;
  bo: Int16Array | null;
  del: Uint8Array | null;
  p: Uint16Array;
  /** 0..4095 */
  uv: Uint16Array;
  si: Uint8Array;
  sw: Uint8Array;
  ix: Uint16Array[];
}
const zig = (v: number): number => (v >> 1) ^ -(v & 1);
/** um arquivo .bin aberto */
class Bin<H> {
  readonly head: H;
  private b: Uint8Array;
  constructor(buf: ArrayBuffer) {
    const n = new DataView(buf).getUint32(0, true);
    this.head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as H;
    this.b = new Uint8Array(buf, 4 + n);
  }
  /** colunas somadas de volta (cada número foi guardado como diferença do de cima) */
  u16([at, n, c]: Arr): Uint16Array {
    const o = new Uint16Array(n * c);
    for (let k = 0; k < c; k++) {
      const p = at + k * n * 2;
      let s = 0;
      for (let i = 0; i < n; i++) o[i * c + k] = s += zig(this.b[p + i] | (this.b[p + n + i] << 8));
    }
    return o;
  }
  i16 = (a: Arr): Int16Array => new Int16Array(this.u16(a).buffer);
  u8([at, n, c]: Arr): Uint8Array {
    const o = new Uint8Array(n * c);
    for (let k = 0; k < c; k++) for (let i = 0; i < n; i++) o[i * c + k] = this.b[at + k * n + i];
    return o;
  }
  tri([at, n]: Arr): Uint16Array {
    const o = new Uint16Array(n * 3);
    let s = 0;
    const r = (i: number, k: number): number => zig(this.b[at + k * n * 2 + i] | (this.b[at + k * n * 2 + n + i] << 8));
    for (let i = 0; i < n; i++) {
      o[i * 3] = s += r(i, 0);
      o[i * 3 + 1] = s + r(i, 1);
      o[i * 3 + 2] = s + r(i, 2);
    }
    return o;
  }
  piece(p: PieceD): Piece {
    return {
      ...p, bi: this.u16(p.bi), bw: p.bw ? this.i16(p.bw) : null, bo: p.bo ? this.i16(p.bo) : null, del: p.del ? this.u8(p.del) : null,
      p: this.u16(p.p), uv: this.u16(p.uv), si: this.u8(p.si), sw: this.u8(p.sw), ix: p.ix.map((a) => this.tri(a)),
    };
  }
}

// o que ninguém do elenco veste ainda fica fora do aplicativo: ao usar uma peça nova, tire o nome dela destas duas listas
const BINS = import.meta.glob(['./data/*.bin', '!./data/{afro,blusa,bob01,bob02,calca,jaqueta,oculos,paleto,polo,saia,short01,short02,short03,tee,work}.bin'], { query: '?url', import: 'default', eager: true }) as Record<string, string>;
async function bin<H>(name: string): Promise<Bin<H>> {
  const u = BINS[`./data/${name}.bin`];
  if (!u) throw new Error('peça sem dados: ' + name);
  const r = await fetch(u);
  if (!r.ok || !r.body) throw new Error(`${name}.bin ${r.status}`);
  return new Bin<H>(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
export class Pack {
  readonly head: Head;
  readonly base: Float32Array;
  readonly piece = new Map<string, Piece>();
  private open = new Map<TargetD, Target>();
  private raw = new Map<string, Int16Array>();
  private byName = new Map<string, TargetD>();
  private wait = new Map<string, Promise<void>>();
  constructor(private bin: Bin<Head>) {
    this.head = bin.head;
    this.base = Float32Array.from(bin.i16(this.head.base), (v) => v / 10000);
    for (const p of this.head.pieces) this.piece.set(p.id, bin.piece(p));
    for (const t of this.head.targets) this.byName.set(t.n, t);
  }
  /** carrega as peças que faltam (as do corpo já vêm na base) */
  async need(ids: string[]): Promise<void> {
    await Promise.all(ids.filter((n) => !this.piece.has(n)).map((n) => {
      let w = this.wait.get(n);
      if (!w) {
        w = bin<PieceD>(n).then((b) => void this.piece.set(n, b.piece(b.head)));
        w.catch(() => this.wait.delete(n)); // tenta de novo na próxima vez
        this.wait.set(n, w);
      }
      return w;
    }));
  }
  target(n: string): Target | null {
    const t = this.byName.get(n);
    return t ? this.read(t) : null;
  }
  /** passos inteiros de um ajuste do corpo todo, já somado o parente */
  private steps(t: TargetD): Int16Array {
    let q = this.raw.get(t.n);
    if (q) return q;
    q = this.bin.i16(t.d);
    if (t.of) {
      const o = this.steps(this.byName.get(t.of)!);
      for (let i = 0; i < q.length; i++) q[i] += o[i];
    }
    this.raw.set(t.n, q);
    return q;
  }
  read(t: TargetD): Target {
    let r = this.open.get(t);
    if (!r) this.open.set(t, (r = { ix: t.i ? this.bin.u16(t.i) : null, d: Float32Array.from(t.i ? this.bin.i16(t.d) : this.steps(t), (v) => v * t.k) }));
    return r;
  }
  /** solta os ajustes abertos (cada um do corpo todo pesa uns 170 KB); o próximo uso abre de novo */
  rest(): void {
    this.open.clear();
    this.raw.clear();
  }
}

let packP: Promise<Pack> | null = null;
export function loadPack(): Promise<Pack> {
  return (packP ??= bin<Head>('base').then((b) => new Pack(b)).catch((e: unknown) => {
    packP = null; // tenta de novo na próxima vez
    throw e;
  }));
}

const URLS = import.meta.glob(['./data/*.webp', '!./data/{blusa,cab-afro,cab-bob01,cab-bob02,cab-macio,cab-short01,cab-short03,calca,camiseta,jaqueta,paleto,polo,saia,trabalho}{,-n}.webp'], { query: '?url', import: 'default', eager: true }) as Record<string, string>;
const pics = new Map<string, Promise<ImageBitmap | null>>();
/** imagem de uma peça; nulo se não existir */
export function pic(name: string): Promise<ImageBitmap | null> {
  let p = pics.get(name);
  if (!p) {
    const u = URLS[`./data/${name}.webp`];
    p = u ? fetch(u).then((r) => r.blob()).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })) : Promise.resolve(null);
    p.catch(() => pics.delete(name));
    pics.set(name, p);
  }
  return p;
}
/** devolve a memória das imagens e dos ajustes abertos (depois de montar o elenco) */
export function dropPics(): void {
  for (const p of pics.values()) void p.then((b) => b?.close()).catch(() => 0);
  pics.clear();
  void packP?.then((p) => p.rest());
}

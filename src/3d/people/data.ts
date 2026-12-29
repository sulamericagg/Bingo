/* ============================================================
 *  GENTE — DADOS: malha base, ajustes de corpo e rosto, roupas e peles (tudo CC0, ver docs/PESSOAS.md).
 *  Um arquivo só (gente.bin, comprimido) + uma imagem por peça. Nada carrega antes de alguém pedir uma pessoa.
 * ============================================================ */
export type Arr = [offset: number, size: number];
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
export class Pack {
  readonly head: Head;
  readonly base: Float32Array;
  readonly piece = new Map<string, PieceD>();
  private at: number;
  private open = new Map<TargetD, Target>();
  private byName = new Map<string, TargetD>();
  constructor(private buf: ArrayBuffer) {
    const n = new DataView(buf).getUint32(0, true);
    this.head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as Head;
    this.at = 4 + n;
    this.base = Float32Array.from(this.i16(this.head.base), (v) => v / 20000);
    for (const p of this.head.pieces) this.piece.set(p.id, p);
    for (const t of this.head.targets) this.byName.set(t.n, t);
  }
  u8 = (a: Arr): Uint8Array => new Uint8Array(this.buf, this.at + a[0], a[1]);
  u16 = (a: Arr): Uint16Array => new Uint16Array(this.buf, this.at + a[0], a[1]);
  i16 = (a: Arr): Int16Array => new Int16Array(this.buf, this.at + a[0], a[1]);
  target(n: string): Target | null {
    const t = this.byName.get(n);
    return t ? this.read(t) : null;
  }
  read(t: TargetD): Target {
    const old = this.open.get(t);
    if (old) return old;
    const q = this.i16(t.d);
    const n = q.length / 3;
    const d = new Float32Array(n * 3);
    for (let c = 0; c < 3; c++) {
      let s = 0;
      for (let i = 0; i < n; i++) {
        s = ((s + q[c * n + i]) << 16) >> 16;
        d[i * 3 + c] = s * t.k;
      }
    }
    let ix: Uint16Array | null = null;
    if (t.i) {
      ix = this.u16(t.i).slice();
      for (let i = 1; i < ix.length; i++) ix[i] += ix[i - 1];
    }
    const r = { ix, d };
    this.open.set(t, r);
    return r;
  }
}

let packP: Promise<Pack> | null = null;
export function loadPack(): Promise<Pack> {
  return (packP ??= (async () => {
    const r = await fetch(new URL('./data/gente.bin', import.meta.url));
    if (!r.ok || !r.body) throw new Error('gente.bin ' + r.status);
    return new Pack(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  })().catch((e: unknown) => {
    packP = null; // tenta de novo na próxima vez
    throw e;
  }));
}

const URLS = import.meta.glob('./data/*.webp', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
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
/** devolve a memória das imagens abertas (depois de montar o elenco) */
export function dropPics(): void {
  for (const p of pics.values()) void p.then((b) => b?.close()).catch(() => 0);
  pics.clear();
}

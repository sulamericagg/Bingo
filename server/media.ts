/**
 * Fotos e vídeos enviados: o tipo é conferido pelos BYTES (nunca pelo nome ou pelo content-type) e os
 * metadados saem (GPS, modelo do aparelho, miniatura escondida, vídeo colado no fim da foto).
 * Sem dependências: roda no Worker e no Node (scripts/test-ugc.mjs).
 */
export interface Media {
  kind: 'image' | 'video';
  mime: 'image/jpeg' | 'image/png' | 'image/webp' | 'video/mp4' | 'video/webm';
  /** foto: tamanho em pixels (vídeo: 0) */
  w: number;
  h: number;
  /** o arquivo já limpo */
  data: Uint8Array<ArrayBuffer>;
}

/** maior lado e total de pixels de uma foto (uma imagem "bomba" travaria o celular de quem abre) */
const MAX_SIDE = 8192;
const MAX_PIXELS = 40_000_000;

const ascii = (b: Uint8Array, at: number, n: number): string => String.fromCharCode(...b.subarray(at, at + n));
const u16 = (b: Uint8Array, i: number): number => (b[i] << 8) | b[i + 1];
const u32 = (b: Uint8Array, i: number): number => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
const le24 = (b: Uint8Array, i: number): number => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);
const le32 = (b: Uint8Array, i: number): number => (le24(b, i) | (b[i + 3] << 24)) >>> 0;

function join(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const o = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of parts) o.set(p, i), (i += p.length);
  return o;
}

/** null = não é um dos formatos aceitos, está cortado ou é grande demais. */
export function readMedia(b: Uint8Array): Media | null {
  if (b.length < 32) return null;
  let m: Media | null = null;
  try {
    if (b[0] === 0xff && b[1] === 0xd8) m = jpeg(b);
    else if (ascii(b, 0, 8) === '\x89PNG\r\n\x1a\n') m = png(b);
    else if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') m = webp(b);
    else if (ascii(b, 4, 4) === 'ftyp') m = mp4(b);
    else if (u32(b, 0) === 0x1a45dfa3) m = webm(b);
  } catch {
    return null;
  }
  if (m?.kind === 'image' && (m.w < 1 || m.h < 1 || m.w > MAX_SIDE || m.h > MAX_SIDE || m.w * m.h > MAX_PIXELS)) return null;
  return m;
}

/* ---------------- fotos ---------------- */

/** Rotação guardada no EXIF (1..8): sem ela a foto do celular ficaria deitada depois da limpeza. */
function orientation(seg: Uint8Array): number {
  if (seg.length < 22 || ascii(seg, 4, 6) !== 'Exif\0\0') return 1;
  const t = seg.subarray(10);
  const le = t[0] === 0x49;
  const r16 = (i: number) => (le ? t[i] | (t[i + 1] << 8) : u16(t, i));
  const r32 = (i: number) => (le ? le32(t, i) : u32(t, i));
  const at = r32(4);
  const n = r16(at);
  for (let i = 0; i < n && at + 2 + i * 12 + 12 <= t.length; i++) {
    const e = at + 2 + i * 12;
    if (r16(e) === 0x0112) {
      const v = r16(e + 8);
      return v >= 1 && v <= 8 ? v : 1;
    }
  }
  return 1;
}
const orientSeg = (v: number) => new Uint8Array([0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, v, 0, 0, 0, 0, 0, 0]);

function jpeg(b: Uint8Array): Media | null {
  const head: Uint8Array[] = [];
  let ori = 1;
  let w = 0;
  let h = 0;
  let scans = 0;
  let i = 2;
  while (i + 1 < b.length) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m === 0xff) {
      i++;
      continue;
    }
    if (m === 0xd9) {
      if (!scans || !w) return null;
      const mid = ori > 1 ? [orientSeg(ori)] : [];
      return { kind: 'image', mime: 'image/jpeg', w, h, data: join([b.subarray(0, 2), ...mid, ...head, new Uint8Array([0xff, 0xd9])]) };
    }
    const len = u16(b, i + 2);
    let end = i + 2 + len;
    if (len < 2 || end > b.length) return null;
    const seg = b.subarray(i, end);
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) (h = u16(b, i + 5)), (w = u16(b, i + 7));
    if (m === 0xda) {
      // dados da imagem: vão até o próximo marcador de verdade
      scans++;
      while (end + 1 < b.length && !(b[end] === 0xff && b[end + 1] !== 0 && !(b[end + 1] >= 0xd0 && b[end + 1] <= 0xd7))) end++;
      head.push(b.subarray(i, end));
    } else if (m === 0xe1) ori = Math.max(ori, orientation(seg));
    // ficam JFIF, perfil de cor e o marcador Adobe; o resto dos APPn e os comentários saem
    else if (m === 0xe0 || m === 0xee || (m === 0xe2 && ascii(seg, 4, 11) === 'ICC_PROFILE') || !((m >= 0xe0 && m <= 0xef) || m === 0xfe)) head.push(seg);
    i = end;
  }
  return null;
}

const PNG_KEEP = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'iCCP', 'sBIT', 'bKGD', 'pHYs']);
function png(b: Uint8Array): Media | null {
  const out: Uint8Array[] = [b.subarray(0, 8)];
  if (ascii(b, 12, 4) !== 'IHDR') return null;
  let data = false;
  for (let i = 8; i + 12 <= b.length; ) {
    const end = i + 12 + u32(b, i);
    const type = ascii(b, i + 4, 4);
    if (end > b.length) return null;
    if (PNG_KEEP.has(type)) out.push(b.subarray(i, end));
    if (type === 'IDAT') data = true;
    if (type === 'IEND') return data ? { kind: 'image', mime: 'image/png', w: u32(b, 16), h: u32(b, 20), data: join(out) } : null;
    i = end;
  }
  return null;
}

const WEBP_KEEP = new Set(['VP8 ', 'VP8L', 'VP8X', 'ALPH', 'ICCP', 'ANIM', 'ANMF']);
function webp(b: Uint8Array): Media | null {
  const total = 8 + le32(b, 4);
  if (total > b.length) return null;
  const out: Uint8Array[] = [];
  let w = 0;
  let h = 0;
  let image = false;
  for (let i = 12; i + 8 <= total; ) {
    const type = ascii(b, i, 4);
    const size = le32(b, i + 4);
    const end = i + 8 + size + (size & 1);
    if (i + 8 + size > total) return null;
    const p = i + 8;
    const c = b.slice(i, Math.min(end, total));
    if (type === 'VP8X') {
      w = le24(b, p + 4) + 1;
      h = le24(b, p + 7) + 1;
      c[8] &= ~0x0c; // avisa que não há mais EXIF nem XMP
    } else if (type === 'VP8 ') {
      image = true;
      if (ascii(b, p + 3, 3) !== '\x9d\x01\x2a') return null;
      if (!w) (w = (b[p + 6] | (b[p + 7] << 8)) & 0x3fff), (h = (b[p + 8] | (b[p + 9] << 8)) & 0x3fff);
    } else if (type === 'VP8L') {
      image = true;
      if (b[p] !== 0x2f) return null;
      const v = le32(b, p + 1);
      if (!w) (w = (v & 0x3fff) + 1), (h = ((v >>> 14) & 0x3fff) + 1);
    } else if (type === 'ANMF') image = true;
    if (WEBP_KEEP.has(type)) out.push(c);
    i = end;
  }
  if (!image) return null;
  const body = join(out);
  const n = body.length + 4;
  const head = new Uint8Array([0x52, 0x49, 0x46, 0x46, n & 255, (n >>> 8) & 255, (n >>> 16) & 255, n >>> 24, 0x57, 0x45, 0x42, 0x50]);
  return { kind: 'image', mime: 'image/webp', w, h, data: join([head, body]) };
}

/* ---------------- vídeos ---------------- */

const MP4_BRANDS = /^(isom|iso[2-9]|mp4[12]|avc1|M4V |MSNV|dash|mmp4)$/;

function mp4(b: Uint8Array): Media | null {
  if (!MP4_BRANDS.test(ascii(b, 8, 4))) return null; // foto HEIC, áudio M4A e .mov também começam com "ftyp"
  const d = new Uint8Array(b); // cópia: as caixas de metadados viram espaço vazio no lugar
  let video = false;
  let moov = false;
  let mdat = false;
  const walk = (from: number, to: number, path: string): boolean => {
    for (let i = from; i < to; ) {
      if (i + 8 > to) return false;
      let size = u32(d, i);
      const type = ascii(d, i + 4, 4);
      let hd = 8;
      if (size === 1) (size = u32(d, i + 8) * 2 ** 32 + u32(d, i + 12)), (hd = 16);
      else if (size === 0) size = to - i;
      if (size < hd || i + size > to) return false;
      if (!path && type === 'moov') moov = true;
      if (!path && type === 'mdat') mdat = true;
      if (type === 'udta' || type === 'meta' || type === 'uuid') {
        d.set([0x66, 0x72, 0x65, 0x65], i + 4); // "free"
        d.fill(0, i + hd, i + size);
      } else if ((!path && type === 'moov') || (path === 'moov' && type === 'trak') || (path === 'trak' && type === 'mdia')) {
        if (!walk(i + hd, i + size, type)) return false;
      } else if (path === 'mdia' && type === 'hdlr' && ascii(d, i + hd + 8, 4) === 'vide') video = true;
      i += size;
    }
    return true;
  };
  return walk(0, d.length, '') && moov && mdat && video ? { kind: 'video', mime: 'video/mp4', w: 0, h: 0, data: d } : null;
}

function webm(b: Uint8Array): Media | null {
  const head = new TextDecoder('latin1').decode(b.subarray(0, 65536));
  if (!head.slice(0, 80).includes('webm') || !/V_(VP8|VP9|AV1)/.test(head)) return null;
  return { kind: 'video', mime: 'video/webm', w: 0, h: 0, data: new Uint8Array(b) };
}

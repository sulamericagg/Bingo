/* FOTO DE PERFIL SOB MEDIDA — o mesmo motorista fotografado de novo com boné, óculos, cabelo, barba e roupa escolhidos,
 * na frente de um fundo desenhado aqui. Cabe em 12 letras ('m12-0a3…'), que é como viaja para os outros jogadores. */
import { t } from '../i18n';
import { DRIVERS } from '../3d/people/cast';
import type { Look } from '../3d/people/look';
import { rosto } from '../3d/people/rostos';
import { esc } from '../ui/dom';

/** ordem das letras do código */
const OP = ['fundo', 'aro', 'corte', 'bone', 'oculos', 'cabelo', 'cor', 'barba', 'roupa', 'pano', 'riso', 'selfie'] as const;
type Op = (typeof OP)[number];
type Foto = Record<Op, number>;
const LADO = 320;
const CHAVE = 'bw-ouro-foto';
const RE = /^m(\d{1,2})-([0-9a-z]{11,12})$/;

const BONES: [string, string, string][] = [['#1f3d7a', '#e9e4d6', '#14264c'], ['#a3221f', '#f0ead9', '#5e1412'], ['#1c1d20', '#c9a24a', '#101113'], ['#2f6b3f', '#e8c84a', '#1c4026'], ['#e9e6dd', '#a3221f', '#b9b4a6'], ['#c56a1c', '#20222a', '#7a3f0f'], ['#6b5a44', '#d8cbb0', '#3f3426'], ['#5b2f7a', '#e9e4d6', '#371b4c'], ['#c23b78', '#f4ede4', '#7d2149'], ['#3b8fa8', '#f0ead9', '#22566a']];
const OCULOS = ['#17181a', '#7a4a24', '#b98f3c', '#9aa0a6', '#a3221f', '#1f4d9a', '#2f6b3f', '#c23b78', '#e9e6dd'];
const COR = ['#17110e', '#3a261a', '#5e3d25', '#8b6b47', '#c79a52', '#e2c98e', '#a8441f', '#8d8a86', '#d9d6cf', '#7a1f3d', '#1f4d9a', '#2f7a55'];
const PANO = ['#a3221f', '#1f3d7a', '#2f6b3f', '#c9992e', '#e9e6dd', '#1c1d20', '#c56a1c', '#6b7f8c', '#5b2f7a', '#c23b78', '#7a5a3a', '#3b8fa8'];
const PANO2 = ['#1c1d20', '#e9e6dd', '#1c2a20', '#5a3a1c', '#7a8794', '#6d7278', '#2a2320', '#2b343c', '#e2c98e', '#f4ede4', '#d8cbb0', '#173c48'];
const CABELO: Record<'m' | 'f', string[]> = { m: ['', 'short01', 'short03', 'short04', 'curto', 'macio', 'afro', 'ponytail'], f: ['', 'long01', 'ponytail', 'coque', 'bob01', 'bob02', 'afro', 'short03'] };
const BARBAS: (Look['beard'] extends infer B ? Omit<NonNullable<B>, 'color'> : never)[] = [{ stubble: 0.45 }, { mous: 1, stubble: 0.2, len: 0.0105 }, { mous: 0.9, chin: 0.95, stubble: 0.5, len: 0.008 }, { mous: 0.95, chin: 1, side: 0.95, stubble: 0.9, len: 0.0095 }, { mous: 1, chin: 1, side: 1, stubble: 0.9, len: 0.016 }];
const ARO = ['', '#e0a92e', '#d8dbe0', '#a3221f', '#2f8f57', '#2a6fd0', '#8a45c9', '#e2701d', '#17181a'];
const RISOS = [0, 0.45, 1];

/* ---------------- fundos ---------------- */
type X = CanvasRenderingContext2D;
const N = LADO;
const degrade = (x: X, ...c: string[]): void => {
  const g = x.createLinearGradient(0, 0, 0, N);
  c.forEach((q, i) => g.addColorStop(i / (c.length - 1), q));
  x.fillStyle = g;
  x.fillRect(0, 0, N, N);
};
const clarao = (a: string, b: string) => (x: X): void => {
  const g = x.createRadialGradient(N * 0.5, N * 0.4, N * 0.05, N * 0.5, N * 0.5, N * 0.78);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  x.fillStyle = g;
  x.fillRect(0, 0, N, N);
};
const dado = (s: number) => (): number => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const luzes = (x: X, n: number, s: number, y0: number, y1: number, cor: string[], r0: number, r1: number): void => {
  const r = dado(s);
  for (let i = 0; i < n; i++) {
    const px = r() * N, py = y0 + r() * (y1 - y0), k = r0 + r() * (r1 - r0), g = x.createRadialGradient(px, py, 0, px, py, k), c = cor[Math.floor(r() * cor.length)];
    g.addColorStop(0, c);
    g.addColorStop(0.75, c);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.globalAlpha = 0.25 + r() * 0.4;
    x.fillStyle = g;
    x.fillRect(px - k, py - k, k * 2, k * 2);
  }
  x.globalAlpha = 1;
};
const morro = (x: X, y: number, h: number, f: number, cor: string): void => {
  x.fillStyle = cor;
  x.beginPath();
  x.moveTo(0, N);
  for (let i = 0; i <= N; i += 4) x.lineTo(i, y + Math.sin(i / f) * h + Math.sin(i / (f * 0.37) + 2) * h * 0.35);
  x.lineTo(N, N);
  x.fill();
};
const pista = (x: X, y: number, asf: string, linha: string): void => {
  x.fillStyle = asf;
  x.beginPath();
  x.moveTo(N * 0.72, y);
  x.lineTo(N * 0.75, y);
  x.lineTo(N * 1.15, N);
  x.lineTo(N * 0.2, N);
  x.fill();
  x.fillStyle = linha;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) ** 1.8, b = ((i + 0.5) / 6) ** 1.8, px = (k: number): number => N * (0.735 - 0.06 * k), w = (k: number): number => 0.6 + k * 7;
    x.beginPath();
    x.moveTo(px(a) - w(a), y + (N - y) * a);
    x.lineTo(px(a) + w(a), y + (N - y) * a);
    x.lineTo(px(b) + w(b), y + (N - y) * b);
    x.lineTo(px(b) - w(b), y + (N - y) * b);
    x.fill();
  }
};
const FUNDOS: ((x: X) => void)[] = [
  clarao('#3d4c5c', '#161d26'),
  // sol se pondo na estrada
  (x) => { degrade(x, '#2b3a67', '#b5527a', '#f08a4b', '#ffd27a', '#ffd27a'); const g = x.createRadialGradient(N * 0.24, N * 0.5, 4, N * 0.24, N * 0.5, N * 0.4); g.addColorStop(0, '#fff6d8'); g.addColorStop(0.16, '#ffe39a'); g.addColorStop(1, 'rgba(255,190,90,0)'); x.fillStyle = g; x.fillRect(0, 0, N, N); morro(x, N * 0.6, 8, 60, '#6d3b4c'); morro(x, N * 0.68, 7, 42, '#3d2a35'); pista(x, N * 0.67, '#241f28', '#e9b75a'); },
  // campo aberto de dia
  (x) => { degrade(x, '#4f93cf', '#a9d3ee', '#e4f1f5', '#e4f1f5'); const r = dado(9); x.fillStyle = 'rgba(255,255,255,.55)'; for (let i = 0; i < 26; i++) { x.beginPath(); x.ellipse((i % 3) * N * 0.4 + r() * 70, 40 + Math.floor(i / 9) * 38 + r() * 14, 16 + r() * 22, 6 + r() * 7, 0, 0, 7); x.fill(); } morro(x, N * 0.56, 9, 70, '#7fa15d'); morro(x, N * 0.64, 8, 48, '#5f8a42'); morro(x, N * 0.76, 6, 38, '#4a7434'); },
  // noite de estrelas e farol
  (x) => { degrade(x, '#070b1c', '#13224a', '#2c3f6e', '#0d1220'); const r = dado(4); x.fillStyle = '#fff'; for (let i = 0; i < 130; i++) { x.globalAlpha = 0.2 + r() * 0.8; const k = 0.4 + r() * 1.1; x.beginPath(); x.arc(r() * N, r() * N * 0.62, k, 0, 7); x.fill(); } x.globalAlpha = 1; morro(x, N * 0.66, 9, 55, '#0a0f1c'); luzes(x, 7, 13, N * 0.7, N * 0.74, ['#ffe7a8', '#ff5a3c'], 4, 10); },
  // cidade desfocada
  (x) => { degrade(x, '#1b1530', '#3a2347', '#201a2c'); luzes(x, 46, 21, N * 0.1, N, ['#ffb84d', '#ff6a4a', '#7fd0ff', '#ffe9b0', '#d56bff'], 9, 26); },
  // chuva no vidro
  (x) => { degrade(x, '#56636e', '#7d8b95', '#444f58'); luzes(x, 14, 5, N * 0.4, N * 0.9, ['#ffd08a', '#ff7a5a', '#dfeaf2'], 14, 34); const r = dado(17); for (let i = 0; i < 170; i++) { const px = r() * N, py = r() * N, k = 1 + r() ** 3 * 6; x.fillStyle = 'rgba(20,28,36,.35)'; x.beginPath(); x.ellipse(px, py + k * 0.25, k, k * 1.2, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(240,248,255,.55)'; x.beginPath(); x.ellipse(px, py - k * 0.1, k * 0.75, k * 0.9, 0, 0, 7); x.fill(); } },
  // lavoura madura
  (x) => { degrade(x, '#8fc3e6', '#dcebea', '#e9c15a', '#b5822c'); const r = dado(31); for (let i = 0; i < 900; i++) { const py = N * 0.52 + (i / 900) * N * 0.5, h = 5 + (i / 900) * 24, px = r() * N; x.strokeStyle = ['#e8bf55', '#c9952f', '#f3d57e', '#9c6f22'][i % 4]; x.lineWidth = 0.8 + (i / 900) * 1.6; x.beginPath(); x.moveTo(px, py + h * 0.3); x.quadraticCurveTo(px + 1, py - h * 0.5, px + (r() - 0.3) * 8, py - h); x.stroke(); } },
  // chapa xadrez
  (x) => { degrade(x, '#8a9096', '#5d6369'); x.lineCap = 'round'; for (let i = 0; i < 15; i++) for (let j = 0; j < 15; j++) { const px = i * 24, py = j * 24, a = (i + j) % 2 ? 0.8 : -0.8; for (const [d, c, w] of [[1.6, 'rgba(20,24,28,.55)', 6], [0, '#a9b0b6', 5], [-1, 'rgba(255,255,255,.4)', 1.6]] as const) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.moveTo(px - Math.cos(a) * 8, py - Math.sin(a) * 8 + d); x.lineTo(px + Math.cos(a) * 8, py + Math.sin(a) * 8 + d); x.stroke(); } } clarear(x); },
  // arte de para-choque: filetes dourados no vermelho
  (x) => { clarao('#b3322a', '#4f0f0e')(x); x.lineWidth = 3; for (let i = 0; i < 9; i++) { x.strokeStyle = i % 2 ? '#e2b54a' : '#f3e2b0'; x.lineWidth = i % 2 ? 4 : 1.6; for (const g of [1, -1]) { x.beginPath(); x.moveTo(N / 2 - g * N * 0.6, N * (0.05 + i * 0.12)); x.bezierCurveTo(N / 2 - g * N * 0.3, N * (0.2 + i * 0.1), N / 2 - g * N * 0.42, N * (i * 0.12 - 0.06), N / 2 - g * N * 0.14, N * (0.1 + i * 0.11)); x.stroke(); } } },
  clarao('#ffb35c', '#c2491d'),
  clarao('#6fd0a0', '#14553a'),
  clarao('#7db4f2', '#1b3f8a'),
  clarao('#d79af0', '#542a83'),
  clarao('#ff9fb8', '#a12a57'),
  clarao('#f3efe4', '#b8ae9a'),
];
function clarear(x: X): void {
  const g = x.createRadialGradient(N * 0.5, N * 0.35, 10, N * 0.5, N * 0.5, N * 0.75);
  g.addColorStop(0, 'rgba(255,255,255,.25)');
  g.addColorStop(1, 'rgba(10,14,18,.55)');
  x.fillStyle = g;
  x.fillRect(0, 0, N, N);
}

/* ---------------- montagem ---------------- */
const zero = (): Foto => Object.fromEntries(OP.map((o) => [o, 0])) as Foto;
const codigo = (f: Foto): string => OP.map((o) => f[o].toString(36)).join('');
const le = (c: string): Foto => Object.fromEntries(OP.map((o, i) => [o, parseInt(c[i], 36) || 0])) as Foto;
/** só o que muda a pessoa (o resto é moldura e fundo): é isto que pede foto nova */
const soGente = (f: Foto): string => codigo({ ...f, fundo: 0, aro: 0, corte: 0 });
/** 0 = como a pessoa é; nos que dá para tirar, 1 = sem */
function veste(n: number, f: Foto): Look {
  const l = structuredClone(DRIVERS[n].look), oc = l.wear.findIndex((w) => w.id === 'oculos');
  if (f.bone === 1) delete l.cap;
  else if (BONES[f.bone - 2]) l.cap = { a: BONES[f.bone - 2][0], b: BONES[f.bone - 2][1], c: BONES[f.bone - 2][2] };
  if (f.oculos) {
    if (oc >= 0) l.wear.splice(oc, 1);
    if (OCULOS[f.oculos - 2]) l.wear.push({ id: 'oculos', a: OCULOS[f.oculos - 2] });
  }
  const cab = CABELO[l.sex][f.cabelo - 1], cor = COR[f.cor - 1] ?? l.hair?.color ?? l.brow.color;
  if (f.cabelo) l.hair = cab ? { id: cab, color: cor } : null;
  else if (f.cor && l.hair) l.hair = { id: l.hair.id, color: cor };
  if (l.sex === 'm') {
    const cb = f.cor ? cor : (l.beard?.color ?? l.brow.color);
    if (f.barba === 1) delete l.beard;
    else if (BARBAS[f.barba - 2]) l.beard = { color: cb, ...BARBAS[f.barba - 2] };
    else if (l.beard && f.cor) l.beard = { ...l.beard, color: cor, grey: 0 };
  }
  // a peça de cima muda de cor; camisa também muda de estampa
  const i = l.wear.findIndex((w) => !/jeans|calca|shoes|bota|oculos/.test(w.id));
  if (i >= 0) {
    const w = l.wear[i];
    if (PANO[f.roupa - 1]) (w.a = PANO[f.roupa - 1]), (w.b = PANO2[f.roupa - 1]), (w.c = '#cfc6b4');
    if (f.pano && (w.id === 'shirt' || w.id === 'teef' || w.id === 'camisetam')) (w.print = (['liso', 'xadrez', 'listra'] as const)[f.pano - 1]), (w.b ??= '#2b2e33');
  }
  if (f.riso) l.smile = RISOS[f.riso - 1];
  return l;
}
const prontas = new Map<string, Promise<string>>();
async function monta(n: number, f: Foto): Promise<string> {
  const { portrait } = await import('../3d/people/portrait');
  const im = new Image();
  const self = f.selfie > 0;
  im.src = await portrait(`pf${n}-${soGente(f)}`, veste(n, f), f.selfie - 1);
  await im.decode();
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const x = c.getContext('2d')!;
  (FUNDOS[f.fundo] ?? FUNDOS[0])(x);
  // corte: 0 a 2 aproxima; 3 a 5 a mesma coisa virado para o outro lado
  const z = (self ? [1, 1.2, 1] : [1.12, 1.32, 0.98])[f.corte % 3], w = N * z, h = (w * im.height) / im.width;
  if (f.corte > 2) x.translate(N, 0), x.scale(-1, 1);
  x.imageSmoothingQuality = 'high';
  x.shadowColor = 'rgba(0,0,0,.35)';
  x.shadowBlur = 14;
  x.drawImage(im, (N - w) / 2, self ? (N - h) * 0.3 : N * [0.03, -0.03, 0.08][f.corte % 3], w, h);
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.shadowBlur = 0;
  if (ARO[f.aro]) {
    // vale para foto redonda: o aro acompanha o círculo
    x.lineWidth = N * 0.055;
    x.strokeStyle = ARO[f.aro];
    x.beginPath();
    x.arc(N / 2, N / 2, N / 2 - x.lineWidth / 2, 0, 7);
    x.stroke();
    x.lineWidth = N * 0.008;
    x.strokeStyle = 'rgba(255,255,255,.45)';
    x.beginPath();
    x.arc(N / 2, N / 2, N / 2 - N * 0.012, 0, 7);
    x.stroke();
  }
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(URL.createObjectURL(b)) : no(new Error('foto'))), 'image/webp', 0.9));
}
const foto = (n: number, f: Foto): Promise<string> => {
  const k = `${n}-${codigo(f)}`;
  let p = prontas.get(k);
  if (!p) {
    p = monta(n, f);
    p.catch(() => prontas.delete(k));
    prontas.set(k, p);
    // guarda as últimas; o endereço das que saem é devolvido
    if (prontas.size > 40) { const [v, q] = prontas.entries().next().value!; prontas.delete(v); setTimeout(() => void q.then(URL.revokeObjectURL, () => 0), 20000); }
  }
  return p;
};
/** rosto do elenco na hora; a foto sob medida entra por cima quando fica pronta */
function quadro(n: number, f: Foto | null, z: number): HTMLElement {
  const e = rosto(n, z);
  if (f && codigo(f) !== codigo(zero())) void foto(n, f).then((u) => (e.style.background = `url("${u}") center/cover`), () => 0);
  return e;
}
const salva = (): Foto | null => {
  try {
    const c = localStorage.getItem(CHAVE) ?? '';
    return /^[0-9a-z]{11,12}$/.test(c) ? le(c) : null;
  } catch {
    return null;
  }
};
export const minhaFoto = (n: number, z: number): HTMLElement => quadro(n, salva(), z);
/** o que vai para a rede junto do número do motorista */
export const sufixo = (): string => { const f = salva(); return f && codigo(f) !== codigo(zero()) ? `-${codigo(f)}` : ''; };
export function fotoDe(skin: string, z: number): HTMLElement | null {
  const m = RE.exec(skin);
  return m && Number(m[1]) < DRIVERS.length ? quadro(Number(m[1]), le(m[2]), z) : null;
}

/* ---------------- editor, dentro do telefone ---------------- */
const CSS = `.pfe{display:flex;flex-direction:column;height:100%;min-height:0}.pfe-v{flex:none;display:flex;align-items:center;justify-content:center;gap:14px;padding:4px 0 8px}.pfe-f{position:relative;width:96px;height:96px;border-radius:50%;overflow:hidden;background:#1d2631 center/cover}.pfe-f>span{width:100%!important;height:100%!important}.pfe-f.vai::after{content:'';position:absolute;inset:0;background:linear-gradient(100deg,transparent 35%,rgba(255,255,255,.35) 50%,transparent 65%) 0/250% 100%;animation:pfe 1s linear infinite}@keyframes pfe{from{background-position:120% 0}to{background-position:-60% 0}}
.tl .pfe-v button{width:36px;height:36px;border-radius:50%;background:rgba(255,255,255,.1);display:grid;place-items:center;padding:0}.pfe-v svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.pfe-a{flex:none;display:flex;gap:5px;overflow-x:auto;padding:0 10px 7px;scrollbar-width:none}.pfe-a::-webkit-scrollbar{display:none}.tl .pfe-a button{flex:none;width:auto;height:27px;padding:0 11px;border-radius:14px;font-size:11px;background:rgba(255,255,255,.09);white-space:nowrap}.tl .pfe-a button.on{background:#f0f2f5;color:#14181d}
.pfe-o{flex:1;min-height:0;overflow-y:auto;display:flex;flex-wrap:wrap;align-content:flex-start;gap:9px;padding:6px 12px 20px}.pfe-o h5{width:100%;margin:2px 0 -3px;font-size:10.5px;font-weight:600;opacity:.65}.tl .pfe-o button{flex:none;width:38px;height:38px;border-radius:50%;padding:0;background:#2a3038 center/cover;box-shadow:inset 0 0 0 1px rgba(255,255,255,.16)}.tl .pfe-o button.t{width:auto;height:30px;padding:0 12px;border-radius:15px;font-size:11px}.tl .pfe-o button.on{box-shadow:0 0 0 2px #101317,0 0 0 4px #f0f2f5}`;
const DADO = '<svg viewBox="0 0 24 24"><path d="M3 7h3.5c5 0 6 10 11 10H21M3 17h3.5c1.8 0 3-1.3 4-3M13.5 10c1-1.7 2.2-3 4-3H21M18.5 4.5 21 7l-2.5 2.500M18.5 14.5 21 17l-2.5 2.5"/></svg>';
const LIMPA = '<svg viewBox="0 0 24 24"><path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.500M4.5 4.500v4h4"/></svg>';
let amostras: string[] | null = null;
/** miniaturas dos fundos, desenhadas uma vez */
const mini = (): string[] => (amostras ??= FUNDOS.map((f) => {
  const c = document.createElement('canvas'), m = document.createElement('canvas');
  c.width = c.height = N;
  m.width = m.height = 76;
  f(c.getContext('2d')!);
  m.getContext('2d')!.drawImage(c, 0, 0, 76, 76);
  return m.toDataURL('image/webp', 0.8);
}));
export function editor(el: HTMLElement, n: number): void {
  const f = salva() ?? zero(), homem = DRIVERS[n].look.sex === 'm';
  const cores = (l: string[], base: number) => l.map((c, i): [number, string, string] => [i + base, '', c]);
  const eu = t('otapp.pf.eu', 'Natural'), sem = t('otapp.pf.sem', 'Sem');
  const nomeCab: Record<string, string> = { '': t('otapp.pf.raspado', 'Raspado'), short01: t('otapp.pf.c1', 'Curto'), short03: t('otapp.pf.c2', 'Repicado'), short04: t('otapp.pf.c3', 'Penteado'), curto: t('otapp.pf.c4', 'Bem curto'), macio: t('otapp.pf.c5', 'Ondulado'), afro: t('otapp.pf.c6', 'Black'), ponytail: t('otapp.pf.c7', 'Rabo de cavalo'), long01: t('otapp.pf.c8', 'Comprido'), coque: t('otapp.pf.c9', 'Coque'), bob01: t('otapp.pf.c10', 'Chanel'), bob02: t('otapp.pf.c11', 'Franja') };
  type Linha = [Op, string, [number, string, string][]];
  const ABAS: [string, Linha[]][] = [
    [t('otapp.pf.fundo', 'Fundo'), [['fundo', '', mini().map((u, i): [number, string, string] => [i, '', `url(${u})`])]]],
    [t('otapp.pf.bone', 'Boné'), [['bone', '', [[0, eu, ''], [1, sem, ''], ...cores(BONES.map((b) => b[0]), 2)]]]],
    [t('otapp.pf.oculos', 'Óculos'), [['oculos', '', [[0, eu, ''], [1, sem, ''], ...cores(OCULOS, 2)]]]],
    [t('otapp.pf.cabelo', 'Cabelo'), [['cabelo', t('otapp.pf.corteC', 'Corte'), [[0, eu, ''], ...CABELO[homem ? 'm' : 'f'].map((c, i): [number, string, string] => [i + 1, nomeCab[c], ''])]], ['cor', t('otapp.pf.cor', 'Cor'), [[0, eu, ''], ...cores(COR, 1)]]]],
    ...(homem ? [[t('otapp.pf.barba', 'Barba'), [['barba', '', [[0, eu, ''], [1, sem, ''], ...[t('otapp.pf.b1', 'Por fazer'), t('otapp.pf.b2', 'Bigode'), t('otapp.pf.b3', 'Cavanhaque'), t('otapp.pf.b4', 'Cheia'), t('otapp.pf.b5', 'Barbudo')].map((b, i): [number, string, string] => [i + 2, b, ''])]]]] as [string, Linha[]]] : []),
    [t('otapp.pf.roupa', 'Roupa'), [['roupa', t('otapp.pf.cor', 'Cor'), [[0, eu, ''], ...cores(PANO, 1)]], ['pano', t('otapp.pf.estampa', 'Estampa'), [[0, eu, ''], [1, t('otapp.pf.liso', 'Liso'), ''], [2, t('otapp.pf.xadrez', 'Xadrez'), ''], [3, t('otapp.pf.listra', 'Listrado'), '']]]]],
    [t('otapp.pf.pose', 'Pose'), [['selfie', t('otapp.pf.selfie', 'Selfie'), [[0, t('otapp.pf.estudio', 'Sem selfie'), ''], ...[t('otapp.pf.s1', 'Cara séria'), t('otapp.pf.s2', 'Sorrindo'), t('otapp.pf.s3', 'Paz'), t('otapp.pf.s4', 'Joinha'), t('otapp.pf.s5', 'Piscada'), t('otapp.pf.s6', 'Paz e piscada'), t('otapp.pf.s7', 'Punho no rosto')].map((q, i): [number, string, string] => [i + 1, q, ''])]], ['riso', t('otapp.pf.riso', 'Expressão'), [[0, eu, ''], [1, t('otapp.pf.serio', 'Cara séria'), ''], [2, t('otapp.pf.leve', 'De leve'), ''], [3, t('otapp.pf.sorriso', 'Sorrisão'), '']]], ['corte', t('otapp.pf.quadro', 'Enquadramento'), [0, 1, 2, 3, 4, 5].map((i): [number, string, string] => [i, `${[t('otapp.pf.z1', 'Normal'), t('otapp.pf.z2', 'De perto'), t('otapp.pf.z3', 'De longe')][i % 3]}${i > 2 ? ` ${t('otapp.pf.vira', '(virado)')}` : ''}`, ''])]]],
    [t('otapp.pf.aro', 'Moldura'), [['aro', '', [[0, sem, ''], ...cores(ARO.slice(1), 1)]]]],
  ];
  let aba = 0, vez = 0, espera = 0;
  el.innerHTML = `<style>${CSS}</style><div class="pfe"><div class="pfe-v"><button data-l aria-label="${esc(t('otapp.pf.limpa', 'Voltar ao natural'))}">${LIMPA}</button><div class="pfe-f"></div><button data-d aria-label="${esc(t('otapp.pf.sorte', 'Sortear'))}">${DADO}</button></div><div class="pfe-a">${ABAS.map(([k], i) => `<button data-a="${i}">${esc(k)}</button>`).join('')}</div><div class="pfe-o"></div></div>`;
  const q = <T extends HTMLElement>(s: string): T => el.querySelector<T>(s)!, v = q('.pfe-f');
  v.append(minhaFoto(n, 96));
  const mostra = (ms: number): void => {
    const eu = ++vez;
    clearTimeout(espera);
    v.classList.add('vai');
    espera = window.setTimeout(() => void foto(n, { ...f }).then(async (u) => {
      // só troca com a imagem já aberta: a de antes fica até lá
      const im = new Image();
      im.src = u;
      await im.decode().catch(() => 0);
      if (eu !== vez) return;
      v.classList.remove('vai');
      v.replaceChildren();
      v.style.backgroundImage = `url("${u}")`;
    }, () => eu === vez && v.classList.remove('vai')), ms);
  };
  const guarda = (): void => {
    try {
      localStorage.setItem(CHAVE, codigo(f));
    } catch { /* sem armazenamento: vale só enquanto a tela está aberta */ }
  };
  const lista = (): void => {
    el.querySelectorAll<HTMLElement>('[data-a]').forEach((b, i) => b.classList.toggle('on', i === aba));
    q('.pfe-o').innerHTML = ABAS[aba][1].map(([o, titulo, l]) => (titulo ? `<h5>${esc(titulo)}</h5>` : '') + l.map(([i, nome, c]) => `<button data-o="${o}" data-i="${i}" class="${nome ? 't ' : ''}${f[o] === i ? 'on' : ''}" ${c ? `style="background:${c.startsWith('url') ? `${c} center/cover` : c}" aria-label="${esc(ABAS[aba][0])} ${i}"` : ''}>${esc(nome)}</button>`).join('')).join('');
  };
  el.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>('button');
    if (!b) return;
    if (b.dataset.a) (aba = +b.dataset.a), lista(), b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    else if (b.dataset.o) {
      const o = b.dataset.o as Op;
      f[o] = +b.dataset.i!;
      el.querySelectorAll<HTMLElement>(`[data-o="${o}"]`).forEach((k) => k.classList.toggle('on', k === b));
      guarda();
      mostra(o === 'fundo' || o === 'aro' || o === 'corte' ? 0 : 260);
    } else if ('l' in b.dataset || 'd' in b.dataset) {
      const s = 'd' in b.dataset, r = (k: number): number => Math.floor(Math.random() * k);
      Object.assign(f, zero(), s ? { fundo: 1 + r(FUNDOS.length - 1), aro: r(ARO.length), corte: r(6), bone: r(2 + BONES.length), oculos: Math.random() < 0.5 ? 1 : 2 + r(OCULOS.length), cabelo: r(8), cor: r(9), barba: homem ? r(7) : 0, roupa: 1 + r(PANO.length), pano: r(4), riso: 1 + r(3), selfie: Math.random() < 0.6 ? 1 + r(7) : 0 } : {});
      guarda();
      lista();
      mostra(0);
    }
  });
  lista();
}

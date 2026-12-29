// Testes dos adesivos, sem navegador: formato, limites, filtro, frases e contagem das listas. node scripts/test-adesivos.mjs
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const dir = mkdtempSync(join(tmpdir(), 'adesivos-'));
const out = join(dir, 'a.mjs');
await build({
  stdin: { contents: `export * from './src/3d/vehicle/skin/data'; export * from './src/3d/vehicle/skin/guard'; export { SURFS } from './src/3d/vehicle/skin/surf'; export { FIG_N, BAND_N, TILE_N } from './src/3d/vehicle/skin/lib'; export { STICKERS } from './src/3d/vehicle/skin/stickers'; export { EMOJI } from './src/3d/vehicle/skin/emoji'; export { FONTS } from './src/3d/vehicle/skin/fonts'; export { PHRASES } from './src/games/ouro/skin/phrases'; export { PACKS } from './src/games/ouro/skin/packs';`, resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', loader: { '.woff2': 'empty' }, define: { 'import.meta.env': '{}' },
});
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const a = await import(pathToFileURL(out));
rmSync(dir, { recursive: true });
let n = 0, bad = 0;
const ok = (c, m) => (n++, c || (bad++, console.log('FALHOU', m)));
const R = (k) => Math.floor(Math.random() * k);
const { layer, writeSkin, readSkin, toCode, fromCode, KINDS, COUNT, SURFS, MAX } = a;
// listas
ok(COUNT.txt === a.FONTS.length && COUNT.emo === a.EMOJI.length && COUNT.adv === a.STICKERS.length && COUNT.fig === a.FIG_N && COUNT.fx === a.BAND_N && COUNT.tex === a.TILE_N, 'contagem das listas ' + JSON.stringify([COUNT, a.FONTS.length, a.EMOJI.length, a.STICKERS.length, a.FIG_N, a.BAND_N, a.TILE_N]));
ok(a.COLORS.length === 64 && new Set(a.COLORS).size === 64, 'cores');
ok(new Set(a.CHARS).size === [...a.CHARS].length && a.CHARS.length <= 128, 'letras');
// ida e volta
const kinds = KINDS.filter((k) => COUNT[k]);
const any = () => { const k = kinds[R(kinds.length)]; return layer(k, { i: R(COUNT[k]), t: k === 'txt' ? 'AÇÃO ' + R(99) : '', x: R(1024), y: R(1024), s: R(128), w: R(32), r: R(256), m: R(4), ...(k === 'emo' ? {} : { c: R(64), d: R(64) }), e: R(8), a: R(8), b: R(7), g: R(8) }); };
let hurt = 0, seen = 0;
for (let i = 0; i < 400; i++) {
  const s = { flap: R(2), s: {}, ...(R(2) ? { full: 1 } : null) };
  for (const q of SURFS) if (Math.random() < 0.35) s.s[q] = Array.from({ length: 1 + R(6) }, any);
  const c = writeSkin(s);
  ok(c.length <= MAX.code && JSON.stringify(readSkin(c)) === JSON.stringify(s) || (!Object.keys(s.s).length && !s.flap && !s.full), 'ida e volta');
  ok(writeSkin(readSkin(c)) === c, 'estável');
  if (c) ok(writeSkin(fromCode('oi, usa este:\n ' + toCode(s).replace(/(.{40})/g, '$1\n'))) === c, 'troca por código');
const t = toCode(s); if (t.length > 9) { const p = 3 + R(t.length - 5); hurt += 2; seen += fromCode(t.slice(0, p) + (t[p] === 'A' ? 'B' : 'A') + t.slice(p + 1)) === null; seen += fromCode(t.slice(0, -3)) === null; }
}
ok(hurt > 300 && seen / hurt > 0.99, `código estragado é recusado ${seen}/${hurt}`);
// lado repetido custa quase nada
const L = Array.from({ length: 8 }, any).map((l) => ({ ...l, r: 0 }));
ok(writeSkin({ flap: 0, s: { bauE: L, bauD: a.mirrored(L) } }).length - writeSkin({ flap: 0, s: { bauE: L } }).length <= 2, 'espelho curto');
// lixo não estoura
const B = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
for (let i = 0; i < 6000; i++) {
  let c = '1'; for (let k = R(300); k > 0; k--) c += B[R(64)];
  const s = readSkin(c);
  ok(Object.values(s.s).every((l) => l.length <= MAX.layers && l.every((q) => q.i < COUNT[q.k] && q.t.length <= MAX.text)), 'lixo');
}
for (const v of [null, undefined, 5, {}, [], '', '2abc', '1', '1é', '1' + 'A'.repeat(5000), '<script>']) ok(JSON.stringify(readSkin(v)) === '{"flap":0,"s":{}}', 'entrada ruim ' + String(v).slice(0, 9));
// filtro
for (const p of a.PHRASES) ok(a.textOk(p) === 'ok' && a.cleanText(p) === p && p.length <= MAX.text, 'frase: ' + p + ' ' + a.textOk(p));
for (const p of ['11 98765-4321', 'ligue 987654321', 'www.site', 'meusite.com', 'site ponto com', '@fulano', 'zap 9999', 'me chama no whats', 'insta fulano', 'nove oito sete seis cinco quatro']) ok(a.textOk(p) !== 'ok', 'devia barrar: ' + p);
for (const p of ['FUI!', 'BR-101', 'KM 1000', 'DESDE 1998', 'ROTA 2026', '100% LAMA']) ok(a.textOk(p) === 'ok', 'devia passar: ' + p);
for (const p of a.PACKS) {
  const k = p.make(), c = writeSkin(k);
  ok(c.length <= MAX.code && writeSkin(readSkin(c)) === c && SURFS.every((q) => JSON.stringify(readSkin(c).s[q]) === JSON.stringify(k.s[q])), `pacote ${p.id}: ${c.length} sinais, ida e volta`);
  ok(a.safeSkin(k).hit.length === 0, `pacote ${p.id}: texto reprovado ${a.safeSkin(k).hit}`);
}
const T = (t, x = 512, y = 512, o = {}) => layer('txt', { t, x, y, ...o });
ok(a.surfaceOk([T('9876', 300), T('5432', 700)]) === 'pii', 'telefone repartido');
ok(a.surfaceOk([T('PO', 300), T('RRA', 700)]) !== 'ok' && a.surfaceOk([T('RRA', 700), T('PO', 300)]) !== 'ok', 'palavra repartida');
ok(a.surfaceOk([T('REI', 300), T('DA SERRA', 700)]) === 'ok', 'duas linhas boas');
const dirty = writeSkin({ flap: 1, s: { barro: [layer('emo', { i: 3 }), T('zap 9999')], bauT: [T('FUI!')] } });
const clean = readSkin(a.readForeign(dirty));
ok(clean.s.barro.length === 1 && clean.s.barro[0].k === 'emo' && clean.s.bauT[0].t === 'FUI!' && clean.flap === 1, 'reprovado chega liso');
ok(a.readForeign({ a: 1 }) === '' && a.readForeign('x'.repeat(9999)) === '', 'rede: tipo errado');
console.log(`${n - bad}/${n} ok`);
process.exit(bad ? 1 : 0);

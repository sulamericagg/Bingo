// Monta src/ouro-app/arte/sinais.webp e src/ouro-app/brasil/sinais-lista.ts: as placas de trânsito num desenho só.
//   npm pack mapillary_sprite_source && tar xzf mapillary_sprite_source-*.tgz -C <pasta>      (licença MIT, ver docs/OURO-LICENCAS.md)
//   node scripts/ouro-app/sinais.mjs <pasta>/package/package_signs
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const P = process.argv[2];
const R = 'regulatory--', W = 'warning--', I = 'information--';
const vel = (n) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><circle cx="100" cy="100" r="98" fill="#fff"/><circle cx="100" cy="100" r="85" fill="#fff" stroke="#c4161c" stroke-width="24"/><text x="100" y="132" font-family="Barlow Condensed,Arial Narrow,Liberation Sans Narrow,Arial" font-weight="700" font-size="${n > 99 ? 78 : 94}" text-anchor="middle" fill="#111">${n}</text></svg>`;
const oct = (r) => Array.from({ length: 8 }, (_, i) => [100 + Math.cos(((i + 0.5) * Math.PI) / 4) * r, 100 + Math.sin(((i + 0.5) * Math.PI) / 4) * r].map((v) => v.toFixed(1)).join()).join(' ');
const pare = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><polygon points="${oct(104)}" fill="#c4161c"/><polygon points="${oct(99)}" fill="#fff"/><polygon points="${oct(92)}" fill="#c4161c"/><text x="100" y="123" font-family="Arial,Liberation Sans" font-weight="700" font-size="62" textLength="152" lengthAdjust="spacingAndGlyphs" text-anchor="middle" fill="#fff">PARE</text></svg>`;
// nome no jogo → arquivo do pacote, ou desenho nosso. forma: d disco, l losango, o octógono, t triângulo, q quadro
const L = [
  ['pare', 'o', pare], ['preferencia', 't', R + 'yield--g1'], ['naoPassa', 'd', R + 'no-overtaking--g5'], ['proibido', 'd', R + 'no-entry--g1'],
  ['naoEsquerda', 'd', R + 'no-left-turn--g5'], ['naoDireita', 'd', R + 'no-right-turn--g2'], ['naoRetorna', 'd', R + 'no-u-turn--g3'], ['naoEstaciona', 'd', R + 'no-parking--g5'],
  ['naoCaminhao', 'd', R + 'no-heavy-goods-vehicles--g4'], ['direita', 'd', R + 'keep-right--g2'], ['rotatoriaR', 'd', R + 'roundabout--g3'],
  ...[30, 40, 50, 60, 70, 80, 90, 100, 110].map((n) => ['v' + n, 'd', vel(n)]),
  ['esq', 'l', W + 'curve-left--g2'], ['dir', 'l', W + 'curve-right--g2'], ['sinuosa', 'l', W + 'winding-road-first-left--g1'], ['cruzamento', 'l', W + 'crossroads--g3'],
  ['lateralDir', 'l', W + 'junction-with-a-side-road-perpendicular-right--g3'], ['lateralEsq', 'l', W + 'junction-with-a-side-road-perpendicular-left--g3'], ['rotatoria', 'l', W + 'roundabout--g2'],
  ['lombada', 'l', W + 'road-bump--g2'], ['irregular', 'l', W + 'uneven-road--g2'], ['desce', 'l', W + 'steep-descent--g2'], ['sobe', 'l', W + 'steep-ascent--g2'], ['pedra', 'l', W + 'falling-rocks-or-debris-right--g2'],
  ['escorrega', 'l', W + 'slippery-road-surface--g2'], ['boi', 'l', W + 'domestic-animals--g3'], ['bicho', 'l', W + 'wild-animals--g4'], ['estreita', 'l', W + 'road-narrows--g2'], ['ponte', 'l', W + 'narrow-bridge--g1'],
  ['obra', 'l', W + 'roadworks--g2'], ['maoDupla', 'l', W + 'two-way-traffic--g2'], ['gente', 'l', W + 'pedestrians-crossing--g4'], ['crianca', 'l', W + 'children--g2'], ['trem', 'l', W + 'railroad-crossing-without-barriers--g2'],
  ['tremCancela', 'l', W + 'railroad-crossing-with-barriers--g4'], ['semaforo', 'l', W + 'traffic-signals--g4'], ['perigo', 'l', W + 'other-danger--g3'],
  ['posto', 'q', I + 'gas-station--g2'], ['hospital', 'q', I + 'hospital--g1'], ['comida', 'q', I + 'food--g2'],
];
const C = 8, T = 192, B = 8, H = Math.ceil(L.length / C);
const b = await chromium.launch();
const p = await b.newPage();
const src = L.map(([, , f]) => 'data:image/svg+xml;base64,' + Buffer.from(f.startsWith('<') ? f : readFileSync(`${P}/${f}.svg`)).toString('base64'));
const url = await p.evaluate(async ({ src, C, T, B, H }) => {
  const c = document.createElement('canvas');
  c.width = C * T; c.height = H * T;
  const x = c.getContext('2d');
  for (let i = 0; i < src.length; i++) {
    const im = new Image();
    im.src = src[i];
    await im.decode();
    const w = im.naturalWidth || 200, h = im.naturalHeight || 200, k = (T - 2 * B) / Math.max(w, h);
    x.drawImage(im, (i % C) * T + (T - w * k) / 2, Math.floor(i / C) * T + (T - h * k) / 2, w * k, h * k);
  }
  return c.toDataURL('image/webp', 0.82);
}, { src, C, T, B, H });
await b.close();
writeFileSync('src/ouro-app/arte/sinais.webp', Buffer.from(url.split(',')[1], 'base64'));
writeFileSync('src/ouro-app/brasil/sinais-lista.ts', `/* gerado por scripts/ouro-app/sinais.mjs: casa de cada placa em arte/sinais.webp (${C} por linha, ${H} linhas) e a forma da chapa */
export const COLUNAS = ${C};
export const LINHAS = ${H};
/** quanto da casa o desenho ocupa */
export const CHEIO = ${((T - 2 * B) / T).toFixed(4)};
export type Forma = 'd' | 'l' | 'o' | 't' | 'q';
export const SINAIS = {
${L.map(([n, f], i) => `  ${n}: [${i}, '${f}'],`).join('\n')}
} satisfies Record<string, [number, Forma]>;
export type Nome = keyof typeof SINAIS;
`);
console.log(L.length, 'placas', H, 'linhas');

/* ARTE DO APLICATIVO: ícone, abertura do Android e foto do menu, fotografados do caminhão do jogo.
 *   npm run ouro:arte              refaz tudo (rode de novo quando o caminhão dourado mudar) */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { letreiros } from './vite.ts';
const req = createRequire(import.meta.url);
const { chromium } = req('playwright');
const sharp = req('sharp');
const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
const RES = RAIZ + 'android-ouro/app/src/main/res/';
const so = process.argv[2];

const srv = await createServer({ root: RAIZ, configFile: RAIZ + 'vite.config.ts', logLevel: 'warn', plugins: [letreiros()], server: { port: 5461, strictPort: true, hmr: false, watch: null } });
await srv.listen();
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const p = await b.newPage({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1 });
  p.on('pageerror', (e) => console.log('erro', e.message));
  await p.goto('http://localhost:5461/scripts/ouro-app/arte.html');
  await p.waitForFunction(() => window.arte, null, { timeout: 90000 });
  const foto = async (nome, args) => {
    const r = await p.evaluate(async ([n, a]) => ({ i: await window.arte[n](...a), d: document.querySelector('canvas').toDataURL('image/png') }), [nome, args]);
    if (r.i) console.log(nome, JSON.stringify(r.i));
    return Buffer.from(r.d.split(',')[1], 'base64');
  };
  if (so === 'abertura') {
    // prova da abertura: node scripts/ouro-app/arte.mjs abertura <pasta>   NIVEL=0..3 · INST=0.9,1.8 (segundos)
    const [L, A] = [1220, 550];
    await p.setViewportSize({ width: L, height: A });
    p.on('console', (m) => m.type() === 'error' && console.log('console', m.text().slice(0, 900)));
    mkdirSync(process.argv[3], { recursive: true });
    for (const t of (process.env.INST ?? '0.7,1.9,2.95,4.1,5.2,6.4').split(',').map(Number)) {
      const n = Number(process.env.NIVEL ?? 2);
      const r = await p.evaluate(async ([a]) => ({ i: await window.arte.abertura(...a), d: document.querySelector('canvas').toDataURL('image/png') }), [[L, A, n, t]]);
      console.log(JSON.stringify(r.i));
      let f = sharp(Buffer.from(r.d.split(',')[1], 'base64')).flatten({ background: '#000' });
      if (r.i.borrao > 0.03) f = f.blur(Math.max(0.3, r.i.borrao * 7));
      await f.jpeg({ quality: 93 }).toFile(`${process.argv[3]}/n${n}-${t.toFixed(2)}.jpg`);
    }
  }
  // logo: recorte justo, usada no menu, no carregamento, no ícone e na abertura do Android
  const logo = so !== 'abertura' && await sharp(await foto('logo', [3200, 1600])).trim({ threshold: 4 }).toBuffer();
  const larga = (l) => sharp(logo).resize({ width: Math.round(l) }).toBuffer();
  if (!so || so === 'logo') {
    await sharp(await foto('pista', [560, 800])).flatten({ background: '#000' }).webp({ quality: 74 }).toFile(RAIZ + 'src/ouro-app/arte/pista.webp');
    await sharp(await larga(1000)).webp({ quality: 90, alphaQuality: 95 }).toFile(RAIZ + 'src/ouro-app/arte/logo.webp');
    if (process.env.PROVA) await sharp(await larga(1800)).flatten({ background: process.env.FUNDO ?? '#14100c' }).png().toFile(process.env.PROVA);
  }
  if (so !== 'menu' && so !== 'logo' && so !== 'abertura') {
    // recorta no contorno e centraliza: a pose pode mudar sem refazer conta de margem
    const cam = await sharp(await foto('estudio', [2048, 2048, { de: [4.7, 1.15, 13.2], para: [0, 1.95, 3.4], fov: 32 }])).trim({ threshold: 4 }).toBuffer();
    const cabe = (lado, k) => sharp(cam).resize(Math.round(lado * k), Math.round(lado * k), { fit: 'inside' }).toBuffer();
    // fundo: sol baixo atrás do caminhão, estrada escura
    const fundo = (l) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${l}" viewBox="0 0 108 108"><defs><linearGradient id="c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1330"/><stop offset=".38" stop-color="#a8352a"/><stop offset=".62" stop-color="#f58a1f"/><stop offset=".7" stop-color="#ffc85a"/></linearGradient><linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a2a1c"/><stop offset="1" stop-color="#140d0a"/></linearGradient><radialGradient id="s"><stop offset="0" stop-color="#fff3cf"/><stop offset=".42" stop-color="#ffe08a"/><stop offset=".46" stop-color="#ffd06a" stop-opacity=".55"/><stop offset="1" stop-color="#ffb040" stop-opacity="0"/></radialGradient></defs><path fill="url(#c)" d="M0 0H108V76H0z"/><circle cx="66" cy="50" r="42" fill="url(#s)"/><path d="M0 70Q22 58 44 66T84 62T108 66V80H0z" fill="#5c2620"/><path fill="url(#a)" d="M0 73H108V108H0z"/></svg>`);
    const grava = async (nome, fazer) => { mkdirSync(RES + nome.split('/')[0], { recursive: true }); await fazer.toFile(RES + nome); };
    const [w, h] = await sharp(cam).metadata().then((m) => [m.width, m.height]);
    console.log('caminhão recortado', w, h);
    const sombra = (l, k) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${l}"><defs><radialGradient id="g"><stop offset=".3" stop-color="#000" stop-opacity=".6"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs><ellipse cx="${l / 2}" cy="${l * (0.5 + (k / 2) * 0.86)}" rx="${l * k * 0.56}" ry="${l * k * 0.1}" fill="url(#g)"/></svg>`);
    // no ícone a logo vai sem as estrelas: sobra largura para as letras
    const curta = await sharp(await foto('logo', [3200, 1600, 0.33, 11.2, false])).trim({ threshold: 4 }).toBuffer();
    /** caminhão em cima, logo embaixo por cima do para-choque; `k` = quanto do quadro os dois ocupam */
    const marca = async (l, k) => {
      const cm = await sharp(cam).resize({ height: Math.round(l * k * 0.86) }).toBuffer();
      const lg = await sharp(curta).resize({ width: Math.round(l * k) }).toBuffer();
      const f = Math.round(l * 0.02);
      const [a, b] = await Promise.all([cm, lg].map((x) => sharp(x).metadata()));
      const topo = Math.round((l * (1 - k)) / 2);
      // sombra da logo sobre o caminhão
      const escura = await sharp(lg).ensureAlpha().linear([0, 0, 0, 0.75], [0, 0, 0, 0]).extend({ top: f, bottom: f, left: f, right: f, background: '#0000' }).blur(Math.max(0.6, l * 0.012)).toBuffer();
      const x = Math.round((l - b.width) / 2), y = Math.round(l - topo - b.height);
      return [{ input: sombra(l, k * 0.8) }, { input: cm, left: Math.round((l - a.width) / 2), top: topo }, { input: escura, left: x - f, top: Math.min(l - b.height - 2 * f, y - f + Math.round(l * 0.012)) }, { input: lg, left: x, top: y }];
    };
    const vazio = (l) => sharp({ create: { width: l, height: l, channels: 4, background: '#0000' } });
    for (const [d, l] of [['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192]]) {
      const g = (l * 108) / 48;
      // adaptativo: 108 dp com 66 dp garantidos; o caminhão ocupa 62 dp
      await grava(`mipmap-${d}/ic_frente.webp`, vazio(g).composite(await marca(g, 0.6)).webp({ quality: 92 }));
      await grava(`mipmap-${d}/ic_fundo.webp`, sharp(fundo(g)).webp({ quality: 92 }));
      const r = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${l}"><rect width="${l}" height="${l}" rx="${l * 0.22}"/></svg>`);
      const miolo = await sharp(fundo(Math.round(l * 1.3))).extract({ left: Math.round(l * 0.15), top: Math.round(l * 0.15), width: l, height: l }).composite(await marca(l, 0.92)).png().toBuffer();
      await grava(`mipmap-${d}/ic_launcher.webp`, sharp(miolo).composite([{ input: r, blend: 'dest-in' }]).webp({ quality: 92 }));
    }
    // ficha da loja: 512, sem transparência
    mkdirSync(RAIZ + 'src/ouro-app/arte/loja', { recursive: true });
    const m = await sharp(fundo(666)).extract({ left: 77, top: 77, width: 512, height: 512 }).composite(await marca(512, 0.92)).png().toBuffer();
    await sharp(m).flatten({ background: '#140d0a' }).png().toFile(RAIZ + 'src/ouro-app/arte/loja/icone-512.png');
    // abertura do sistema: 288 dp, com o desenho dentro do círculo de 192 dp
    await grava('drawable-nodpi/abertura.webp', vazio(864).composite([{ input: await larga(864 * 0.62) }]).webp({ quality: 92 }));
  }
  if (so !== 'icone' && so !== 'logo' && so !== 'abertura') {
    await p.setViewportSize({ width: 1920, height: 900 });
    const s = Number(process.env.KM ?? 900);
    const f = await foto('estrada', [1920, 900, JSON.parse(process.env.POSE ?? '{"de":[8.2,1.35,16.5],"para":[-13.3,2.9,0],"fov":36}'), Number(process.env.HORA ?? 17.8), s]);
    await sharp(f).flatten({ background: '#0c0906' }).webp({ quality: 82 }).toFile(RAIZ + 'src/ouro-app/arte/menu.webp');
  }
} finally {
  await b.close();
  await srv.close();
}

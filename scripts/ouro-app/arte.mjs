/* ARTE DO APLICATIVO: ícone, abertura do Android e foto do menu, fotografados do caminhão do jogo.
 *   npm run ouro:arte              refaz tudo (rode de novo quando o caminhão dourado mudar) */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
const req = createRequire(import.meta.url);
const { chromium } = req('playwright');
const sharp = req('sharp');
const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
const RES = RAIZ + 'android-ouro/app/src/main/res/';
const so = process.argv[2];

const srv = await createServer({ root: RAIZ, configFile: RAIZ + 'vite.config.ts', logLevel: 'warn', plugins: [{ name: 'letreiros', enforce: 'pre', transform: (c, id) => (/\/src\/.*\.ts$/.test(id) && c.includes("'BLOOP") ? { code: c.replace(/'BLOOP\b/g, "'ROSS"), map: null } : null) }], server: { port: 5461, strictPort: true, hmr: false, watch: null } });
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
  if (so !== 'menu') {
    // recorta no contorno e centraliza: a pose pode mudar sem refazer conta de margem
    const cam = await sharp(await foto('estudio', [2048, 2048, { de: [4.7, 1.15, 13.2], para: [0, 1.95, 3.4], fov: 32 }])).trim({ threshold: 4 }).toBuffer();
    const cabe = (lado, k) => sharp(cam).resize(Math.round(lado * k), Math.round(lado * k), { fit: 'inside' }).toBuffer();
    // fundo: sol baixo atrás do caminhão, estrada escura
    const fundo = (l) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${l}" viewBox="0 0 108 108"><defs><linearGradient id="c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1330"/><stop offset=".38" stop-color="#a8352a"/><stop offset=".62" stop-color="#f58a1f"/><stop offset=".7" stop-color="#ffc85a"/></linearGradient><linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a2a1c"/><stop offset="1" stop-color="#140d0a"/></linearGradient><radialGradient id="s"><stop offset="0" stop-color="#fff3cf"/><stop offset=".42" stop-color="#ffe08a"/><stop offset=".46" stop-color="#ffd06a" stop-opacity=".55"/><stop offset="1" stop-color="#ffb040" stop-opacity="0"/></radialGradient></defs><path fill="url(#c)" d="M0 0H108V76H0z"/><circle cx="66" cy="50" r="42" fill="url(#s)"/><path d="M0 70Q22 58 44 66T84 62T108 66V80H0z" fill="#5c2620"/><path fill="url(#a)" d="M0 73H108V108H0z"/></svg>`);
    const grava = async (nome, fazer) => { mkdirSync(RES + nome.split('/')[0], { recursive: true }); await fazer.toFile(RES + nome); };
    const [w, h] = await sharp(cam).metadata().then((m) => [m.width, m.height]);
    console.log('caminhão recortado', w, h);
    const sombra = (l, k) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${l}"><defs><radialGradient id="g"><stop offset=".3" stop-color="#000" stop-opacity=".6"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs><ellipse cx="${l / 2}" cy="${l * (0.5 + (k / 2) * Math.min(1, h / w) - 0.02)}" rx="${l * k * 0.56}" ry="${l * k * 0.1}" fill="url(#g)"/></svg>`);
    const vazio = (l) => sharp({ create: { width: l, height: l, channels: 4, background: '#0000' } });
    for (const [d, l] of [['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192]]) {
      const g = (l * 108) / 48;
      // adaptativo: 108 dp com 66 dp garantidos; o caminhão ocupa 62 dp
      await grava(`mipmap-${d}/ic_frente.webp`, vazio(g).composite([{ input: sombra(g, 0.6) }, { input: await cabe(g, 0.6) }]).webp({ quality: 92 }));
      await grava(`mipmap-${d}/ic_fundo.webp`, sharp(fundo(g)).webp({ quality: 92 }));
      const r = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${l}"><rect width="${l}" height="${l}" rx="${l * 0.22}"/></svg>`);
      const miolo = await sharp(fundo(Math.round(l * 1.3))).extract({ left: Math.round(l * 0.15), top: Math.round(l * 0.15), width: l, height: l }).composite([{ input: sombra(l, 0.84) }, { input: await cabe(l, 0.84) }]).png().toBuffer();
      await grava(`mipmap-${d}/ic_launcher.webp`, sharp(miolo).composite([{ input: r, blend: 'dest-in' }]).webp({ quality: 92 }));
    }
    // ficha da loja: 512, sem transparência
    mkdirSync(RAIZ + 'src/ouro-app/arte/loja', { recursive: true });
    const m = await sharp(fundo(666)).extract({ left: 77, top: 77, width: 512, height: 512 }).composite([{ input: sombra(512, 0.86) }, { input: await cabe(512, 0.86) }]).png().toBuffer();
    await sharp(m).flatten({ background: '#140d0a' }).png().toFile(RAIZ + 'src/ouro-app/arte/loja/icone-512.png');
    // abertura do sistema: 288 dp, com o desenho dentro do círculo de 192 dp
    await grava('drawable-nodpi/abertura.webp', vazio(864).composite([{ input: await cabe(864, 0.56) }]).webp({ quality: 92 }));
  }
  if (so !== 'icone') {
    await p.setViewportSize({ width: 1920, height: 900 });
    const s = Number(process.env.KM ?? 900);
    const f = await foto('estrada', [1920, 900, JSON.parse(process.env.POSE ?? '{"de":[8.2,1.35,16.5],"para":[-13.3,2.9,0],"fov":36}'), Number(process.env.HORA ?? 17.8), s]);
    await sharp(f).flatten({ background: '#0c0906' }).webp({ quality: 82 }).toFile(RAIZ + 'src/ouro-app/arte/menu.webp');
  }
} finally {
  await b.close();
  await srv.close();
}

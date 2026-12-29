/* TEXTURA DAS EMPRESAS DO UNIVERSO (baús e outdoors): usa a marca, a cor e a foto de capa de cada jogo.
 *   node scripts/ouro-app/universo.mjs      refaz src/ouro-app/arte/universo.webp (o jogo leva só a figura, nenhum código deles) */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
const req = createRequire(import.meta.url);
const { chromium } = req('playwright');
const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
const srv = await createServer({ root: RAIZ, configFile: RAIZ + 'vite.config.ts', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] }, server: { port: 5467, strictPort: true } });
await srv.listen();
const b = await chromium.launch();
try {
  const p = await b.newPage();
  await p.goto('http://localhost:5467/privacy.html');
  const d = await p.evaluate(async () => {
    const M = await import('/src/games/pink/brand.ts');
    const { gameFont } = await import('/src/i18n/font.ts');
    // a letra dos jogos
    for (const w of [500, 700]) document.fonts.add(await new FontFace('Fredoka', `url(/node_modules/@fontsource/fredoka/files/fredoka-latin-${w}-normal.woff2)`, { weight: String(w) }).load());
    await Promise.all([500, 700].map((w) => document.fonts.load(gameFont(w, 80), 'Bloop')));
    const temLetra = [...document.fonts].some((f) => /fredoka/i.test(f.family) && f.status === 'loaded');
    const W = 1024, H = 336;
    const c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2;
    const x = c.getContext('2d');
    const img = async (u) => { const i = new Image(); i.src = u; await i.decode(); return i; };
    const L = [
      { m: 'beauty', t: 'shop', bg: ['#fff4f8', '#ffd3e6'], foto: '/capas/pink.webp', y: 0.55 },
      { m: 'factory', t: 'factory', bg: ['#f3f8ff', '#cfe2f8'], foto: '/capas/fabrica.webp', y: 0.5 },
      { m: 'grocery', t: 'grocery', bg: ['#f6fbf1', '#d3ecc8'], foto: '/capas/mercadinho.webp', y: 0.62 },
      { bg: ['#8a3ff0', '#3a1590'], foto: '/icon.png', y: 0.5 },
    ];
    for (const [i, q] of L.entries()) {
      x.save(); x.translate((i % 2) * W, i < 2 ? 0 : H); x.beginPath(); x.rect(0, 0, W, H); x.clip();
      const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, q.bg[0]); g.addColorStop(1, q.bg[1]); x.fillStyle = g; x.fillRect(0, 0, W, H);
      // a capa do jogo à direita, com o corte inclinado
      const f = await img(q.foto); const x0 = q.m ? 610 : 660; const w = W - x0 + 60; const k = Math.max(w / f.width, H / f.height);
      x.save(); x.beginPath(); x.moveTo(x0 + 60, 0); x.lineTo(W, 0); x.lineTo(W, H); x.lineTo(x0, H); x.closePath(); x.clip();
      x.drawImage(f, x0 + (w - f.width * k) / 2, (H - f.height * k) * q.y, f.width * k, f.height * k); x.restore();
      x.strokeStyle = q.m ? '#ffffff' : '#ff8ccc'; x.lineWidth = 12; x.beginPath(); x.moveTo(x0 + 62, -8); x.lineTo(x0 - 2, H + 8); x.stroke();
      if (q.m) { M.setBrandMode(q.m); M.setTheme(q.t); M.fitLogo(x, 318, H / 2, 190, 560); }
      else {
        x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = gameFont(700, 128); x.lineJoin = 'round';
        for (const [t, y, a, z] of [['BLOOP', 104, '#ffd3ee', '#ff7cc4'], ['WORLD', 232, '#b9f4ff', '#46c8f2']]) { const h = x.createLinearGradient(0, y - 50, 0, y + 50); h.addColorStop(0, a); h.addColorStop(1, z); x.strokeStyle = '#2a0d66'; x.lineWidth = 16; x.strokeText(t, 330, y + 5); x.fillStyle = h; x.fillText(t, 330, y); }
      }
      x.restore();
    }
    return { u: c.toDataURL('image/png'), temLetra };
  });
  if (!d.temLetra) console.log('AVISO: a letra Fredoka não carregou');
  const s = await req('sharp')(Buffer.from(d.u.split(',')[1], 'base64')).webp({ quality: 84 }).toFile(RAIZ + 'src/ouro-app/arte/universo.webp');
  console.log('universo.webp', Math.round(s.size / 1024), 'KB');
} finally { await b.close(); await srv.close(); }

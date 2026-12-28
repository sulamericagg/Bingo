// Prova da oclusão por salas (src/games/pink/salas.ts): em N posições sorteadas compara o quadro COM e SEM
// oclusão, ponto a ponto. Diferença = algo sumiu que devia aparecer. Também mede triângulos e chamadas.
// Uso: node scripts/dev/pink-oclusao.mjs [n=200] [tier] [shop|grocery] [pasta para gravar os quadros ruins]
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , n = '200', tier = '3', modo = 'shop', dir = ''] = process.argv;
const BASE = process.env.PINK_URL || 'http://127.0.0.1:5414/scripts/dev/pink.html';
const FULL = {
  shop: [
    ...[-2.6, -3.9, -5.2, -6.5, -7.8, -9.1].flatMap((z) => [['shelfLux', -4.72, z, 1], ['shelf', 4.72, z, 3]]),
    ['gondola', -1.9, -5, 1], ['gondola', -1.9, -7.4, 1], ['gondola', 1.9, -5, 1], ['gondola', 1.9, -7.4, 1],
    ['tableRound', -2.5, -2.3, 0], ['table', 2.4, -2.6, 0], ['testPerfume', 0, -4.4, 0], ['testMakeup', -1.6, -11.5, 0], ['testNails', 0.4, -11.3, 0], ['checkout2', 2.9, -10.4, 2], ['plant', -4.4, -0.8, 0], ['flowers', 4.4, -0.8, 0],
  ],
  grocery: [
    ...[-2.6, -3.9, -5.2].map((z) => ['fridge', 4.6, z, 3]), ['shelf', 4.72, -6.6, 3], ['shelf', 4.72, -7.9, 3],
    ...[-5.2, -6.5, -7.8, -9.1].map((z) => ['shelf', -4.72, z, 1]),
    ['crate', -4.4, -1.9, 1], ['crate', -4.4, -3.5, 1], ['crate', -2.0, -2.2, 0], ['freezer', 0.2, -5, 1], ['freezer', 0.2, -7, 1],
    ['gondola', -2.3, -6, 1], ['gondola', -2.3, -8.2, 1], ['gondola', 2.5, -6, 1], ['butcher', -2.6, -11.3, 0], ['butcher', -0.6, -11.3, 0], ['checkout2', 2.2, -2.2, 2],
  ],
};

if (dir) mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await b.newPage({ viewport: { width: 400, height: 225 } });
  await page.routeWebSocket(/./, () => {});
  page.on('pageerror', (e) => console.log('ERRO', e.message.slice(0, 300)));
  await page.goto(`${BASE}?debug&intro=0&pktier=${tier}`);
  await page.waitForFunction(() => window.__pinkGame, null, { timeout: 120000 });
  await page.evaluate((m) => window.__pinkGame.start(m, 0, true), modo);
  await page.waitForFunction(() => window.__pink, null, { timeout: 120000 });
  await page.evaluate((list) => {
    const p = window.__pink, e = p.shop.e;
    p.s.lvl = 40; p.s.tut = 9;
    p.renov({ walls: true, window: true, door: true, floor: 'tile', sign: 'box', light: 2, sz: 4, op: 4, hits: 0 });
    for (const [k, x, z, r] of list) p.place(k, x, z, r);
    (p.fillGood ?? p.fill)();
    p.hour(11); p.sim(0.5); p.cust(6); p.sim(4);
    e.paused = true;
    let s = 12345;
    window.__rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  }, FULL[modo]);
  const tot = { ca: 0, cb: 0, ta: 0, tb: 0, bad: 0, max: 0, n: 0 };
  const por = {};
  for (let i = 0; i < +n; i += 10) {
    const r = await page.evaluate(({ i, k, grava }) => {
      const p = window.__pink, S = p.shop, e = S.e, R = window.__rnd, out = [];
      const cv = document.createElement('canvas'); cv.width = 200; cv.height = 112;
      const cx = cv.getContext('2d', { willReadFrequently: true });
      const foto = (on) => {
        S.salas.on = on; S.lookRooms(); S.field.update(e.camera); e.draw(0);
        const st = e.env.stats();
        cx.drawImage(e.cv, 0, 0, 200, 112);
        return { d: cx.getImageData(0, 0, 200, 112).data, c: st.calls, t: st.triangles, url: () => e.cv.toDataURL('image/jpeg', 0.85) };
      };
      for (let j = 0; j < k; j++) {
        const q = (i + j) % 10;
        // salão, estoque, calçada/rua, beco; portas abertas e fechadas
        const [x, z] = q < 4 ? [-4.4 + R() * 8.8, -0.5 - R() * 11] : q < 6 ? [-4.4 + R() * 8.8, -12.7 - R() * 2.9] : q < 9 ? [-14 + R() * 28, 0.7 + R() * 13] : [-12 + R() * 24, -17.4 - R() * 8];
        const yaw = R() * 6.283, pitch = -0.5 + R() * 0.8;
        p.tp(x, z, yaw, pitch); e.fpc.apply(e.camera, 0.016, e.fp, e.col);
        S.store.update(5, 1, R() < 0.5, R() < 0.5 ? 1 : 0);
        S.skyAt(11); e.env.setTime(11, 0); e.env.setWeather({}, 0); e.draw(0);
        const a = foto(false), ua = grava ? a.url() : '';
        const c = foto(true);
        let bad = 0;
        for (let o = 0; o < a.d.length; o += 4) if (Math.abs(a.d[o] - c.d[o]) + Math.abs(a.d[o + 1] - c.d[o + 1]) + Math.abs(a.d[o + 2] - c.d[o + 2]) > 60) bad++;
        out.push({ sala: S.salas.sala, x, z, yaw, pitch, bad, ca: a.c, cb: c.c, ta: a.t, tb: c.t, ua: bad > 6 ? ua : '', ub: bad > 6 && grava ? c.url() : '' });
      }
      return out;
    }, { i, k: Math.min(10, +n - i), grava: !!dir });
    for (const q of r) {
      tot.n++; tot.ca += q.ca; tot.cb += q.cb; tot.ta += q.ta; tot.tb += q.tb;
      const P = (por[q.sala] ??= { n: 0, ca: 0, cb: 0, ta: 0, tb: 0 });
      P.n++; P.ca += q.ca; P.cb += q.cb; P.ta += q.ta; P.tb += q.tb;
      tot.max = Math.max(tot.max, q.bad);
      if (q.bad > 6) {
        tot.bad++;
        console.log(`DIFERENTE ${q.sala} x${q.x.toFixed(2)} z${q.z.toFixed(2)} yaw${q.yaw.toFixed(2)} pitch${q.pitch.toFixed(2)}: ${q.bad} de 22400 pontos`);
        if (dir) for (const [k, u] of [['sem', q.ua], ['com', q.ub]]) writeFileSync(`${dir}/${String(tot.bad).padStart(2, '0')}-${k}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
      }
    }
  }
  const f = (P) => `chamadas ${(P.ca / P.n).toFixed(0)} → ${(P.cb / P.n).toFixed(0)} · triângulos ${(P.ta / P.n / 1000).toFixed(0)}k → ${(P.tb / P.n / 1000).toFixed(0)}k`;
  for (const [k, P] of Object.entries(por)) console.log(`${k} (${P.n}): ${f(P)}`);
  console.log(`${tot.n} posições · ${tot.bad} diferentes · pior ${tot.max} pontos · média ${f(tot)}`);
  process.exitCode = tot.bad ? 1 : 0;
} finally { await b.close(); }

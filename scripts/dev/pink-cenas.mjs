// Montagens de loja usadas pelos scripts pink-*.mjs, e a página pronta com a loja montada.
/** montagem de uma loja cheia no salão 10×12 (op 4) */
export const FULL = {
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

/** abre a página, começa um save novo e monta a loja cheia (a página fica com o quadro parado) */
export async function loja(b, mode, tier, { W = 960, H = 540, url = process.env.PINK_URL || 'http://127.0.0.1:5414/scripts/dev/pink.html' } = {}) {
  const page = await b.newPage({ viewport: { width: W, height: H } });
  await page.routeWebSocket(/./, () => {}); // sem recarregar quando um arquivo muda no meio
  page.on('pageerror', (e) => console.log('ERRO', e.message.slice(0, 300)));
  await page.goto(`${url}?debug&intro=0&pktier=${tier}`);
  await page.waitForFunction(() => window.__pinkGame, null, { timeout: 90000 });
  await page.evaluate((m) => window.__pinkGame.start(m, 0, true), mode);
  await page.waitForFunction(() => window.__pink, null, { timeout: 60000 });
  await page.evaluate((list) => {
    const p = window.__pink;
    p.s.lvl = 40; p.s.tut = 9; p.s.money = 9999;
    p.s.lic = ['face', 'skin', 'hair', 'supl', 'acc', 'gift', 'dairy', 'bakery', 'meat', 'clean', 'frozen'];
    for (const t of [...p.shop.trashL]) p.shop.e.removeLoose(t); p.shop.trashL.length = 0;
    for (const d of [...p.shop.e.dirt]) p.shop.e.cleanAt(d.x, d.z, 9);
    p.renov({ walls: true, window: true, door: true, floor: 'tile', sign: 'box', light: 2, sz: 4, op: 4, hits: 0 });
    for (let i = 0; i < 90; i++) p.shop.store.pele.update(0.1);
    for (const [k, x, z, r] of list) p.place(k, x, z, r);
    p.fill(); p.hour(11); p.sim(0.5); p.shop.e.paused = true;
  }, FULL[mode]);
  return page;
}

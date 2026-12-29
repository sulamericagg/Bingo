/* Prova por toque de verdade: colocar, mover e girar o caixa; medidores que abrem; repor prateleira; atender até o fim.
 * uso: node scripts/dev/pink-mexer.mjs [pasta dos prints] [shop|grocery] [LxA]   (vite dev em PINK_URL ou 5414) */
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2];
const modo = process.argv[3] ?? 'shop';
const [W, H] = (process.argv[4] ?? '915x412').split('x').map(Number);
const url = process.env.PINK_URL ?? 'http://127.0.0.1:5414/scripts/dev/pink.html';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
await page.routeWebSocket(/./, () => {});
let bad = 0;
const ok = (c, m) => (c ? console.log('  ok  ', m) : (bad++, console.log('  FALHA', m)));
page.on('pageerror', (e) => ok(false, 'erro de página: ' + e.message));
page.on('console', (m) => m.text().startsWith('[pink]') && ok(false, m.text()));
await page.goto(`${url}?debug&intro=0&pktier=${process.env.TIER ?? 2}`);
await page.waitForFunction(() => window.__pinkGame, null, { timeout: 120000 });
await page.evaluate((m) => window.__pinkGame.start(m, 0, true), modo);
await page.waitForFunction(() => window.__pink, null, { timeout: 90000 });
const cdp = await ctx.newCDPSession(page);
const toque = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
const espera = (ms) => page.waitForTimeout(ms);
const tap = async (x, y, ms = 60) => {
  await toque('touchStart', x, y);
  await espera(ms);
  await toque('touchEnd');
  await espera(250);
};
const centro = (sel) => page.evaluate((s) => {
  const e = [...document.querySelectorAll(s)].find((q) => !q.hidden && q.getClientRects().length);
  if (!e) return null;
  const r = e.getBoundingClientRect();
  return [r.x + r.width / 2, r.y + r.height / 2, r.width, r.height];
}, sel);
const tapSel = async (sel, ms) => {
  const c = await centro(sel);
  if (!c) return false;
  // o que está em cima naquele ponto é mesmo o botão?
  const top = await page.evaluate(([s, x, y]) => !!document.elementFromPoint(x, y)?.closest(s), [sel, c[0], c[1]]);
  if (!top) ok(false, `${sel} está coberto`);
  await tap(c[0], c[1], ms);
  return true;
};
const foto = async (n) => out && page.screenshot({ path: `${out}/${n}-${W}.png` });
const ck = () => page.evaluate(() => { const f = window.__pink.s.furn.find((q) => q.k === 'checkout'); return f && { x: +f.x.toFixed(2), z: +f.z.toFixed(2), r: f.r, id: f.id }; });
const olha = (x, y, z, d = 1.9) => page.evaluate(([x, y, z, d]) => {
  const p = window.__pink, e = p.shop.e;
  const px = x, pz = Math.min(-0.5, z + d);
  e.fp.place(px, pz);
  e.fpc.lookAt(px, 1.5, pz, x, y, z);
}, [x, y, z, d]);
await page.addStyleTag({ content: '#bw-dev,.vite-error-overlay{display:none!important}' });
await page.evaluate(() => {
  const p = window.__pink;
  p.s.tut = 9;
  p.s.money = 50000;
  for (const t of [...p.shop.trashL]) p.shop.e.removeLoose(t);
  p.shop.trashL.length = 0;
  for (const f of [...p.shop.furn]) p.shop.removeFurn(f);
});
await espera(600);

if (!process.env.PARTE) {
console.log('P9 medidores');
for (const m of ['clean', 'stock']) {
  await page.waitForFunction((m) => !document.querySelector(`[data-m=${m}]`).hidden, m, { timeout: 20000 }).catch(() => {});
  const c = await centro(`[data-m=${m}]`);
  ok(!!c, `${m}: na tela`);
  if (!c) continue;
  // canto da área de 44 px, fora do desenho
  await tap(c[0], c[1] - 21);
  ok(await page.evaluate(() => !document.querySelector('.pk-mcard').hidden), `${m}: tocar abre o cartão`);
  await foto('p9-' + m);
}
await tapSel('.pk-mcard');
ok(await page.evaluate(() => document.querySelector('.pk-mcard').hidden), 'tocar no cartão fecha');

console.log('P6 caixa: colocar, mover, girar, guardar');
await olha(0, 0, -2.4, 1.8);
await page.evaluate(() => window.__pink.shop.buyFurniture('checkout'));
await espera(900);
await foto('p6-colocar');
await tapSel('[data-a=use]');
let a = await ck();
ok(!!a, 'colocado ' + JSON.stringify(a));
await olha(a.x, 0.7, a.z, 1.9);
await espera(700);
const segura = async () => {
  const p = await page.evaluate(([x, z]) => window.__pink.shop.e.toScreen(x, 0.7, z), [a.x, a.z]);
  const q = [Math.max(W * 0.46, p[0]), p[1]];
  await toque('touchStart', q[0], q[1]);
  for (let i = 0; i < 40 && !(await page.$('.pk-ring')); i++) await espera(100);
  await toque('touchEnd');
  await espera(200);
  return !!(await page.$('.pk-ring'));
};
ok(await segura(), 'segurar o dedo abre o menu do móvel');
await foto('p6-menu');
await tapSel('.pk-ring [data-id=turn]');
await espera(500);
let c1 = await ck();
ok(c1.r !== a.r, `girou ${a.r} → ${c1.r}`);
a = c1;
await olha(a.x, 0.7, a.z, 1.9);
await espera(500);
ok(await segura(), 'menu de novo');
await tapSel('.pk-ring [data-id=move]');
await espera(300);
// arrasta o olhar para a direita: o móvel acompanha a mira
await toque('touchStart', W * 0.6, H * 0.4);
for (let i = 1; i <= 8; i++) {
  await toque('touchMove', W * 0.6 + i * 9, H * 0.4);
  await espera(40);
}
await toque('touchEnd');
await espera(700);
await foto('p6-mover');
await tapSel('[data-a=use]');
c1 = await ck();
ok(Math.hypot(c1.x - a.x, c1.z - a.z) > 0.2, `moveu (${a.x}, ${a.z}) → (${c1.x}, ${c1.z})`);
// em todo canto e em todo giro que o jogo aceita, os 4 primeiros da fila chegam a pé e na frente do caixa
const filas = await page.evaluate(() => {
  const S = window.__pink.shop;
  const f = S.furn.find((q) => q.sv.k === 'checkout');
  const ctx = S.fitCtx('checkout', f);
  const bad = [];
  let n = 0;
  for (let x = -5; x <= 5; x += 0.5) for (let z = -7; z <= -0.5; z += 0.5) for (let r = 0; r < 4; r++) {
    const q = S.fitBuild(ctx, x, z, r);
    if (q.why) continue;
    n++;
    const g = S.relocate(S.furn.find((k) => k.sv.k === 'checkout'), q.x, q.z, r);
    S.refreshCollision();
    const reach = S.nav.flood(0, 1.3, null);
    const yaw = (r * Math.PI) / 2;
    for (let i = 0; i < 4; i++) {
      const [a, b] = S.queueSpot(g, i);
      const front = (a - q.x) * Math.sin(yaw) + (b - q.z) * Math.cos(yaw);
      if (!S.nav.near(reach, a, b, 0.3) || (i < 2 && front < 0.3)) bad.push([q.x.toFixed(2), q.z.toFixed(2), r, i, a.toFixed(2), b.toFixed(2)].join(' '));
    }
    const [s, t] = S.cashierSpot(g);
    if (!S.nav.near(reach, s, t, 0.3)) bad.push(`atendente ${q.x} ${q.z} ${r}`);
    ctx.move = g;
  }
  return { n, bad: [...new Set(bad)] };
});
ok(filas.n > 50 && !filas.bad.length, `${filas.n} lugares de caixa: fila e atendente sempre alcançam ${filas.bad.slice(0, 4).join(' | ')}`);
// jogo antigo: caixa virado para a parede conserta sozinho
const conserto = await page.evaluate(() => {
  const S = window.__pink.shop;
  const f = S.furn.find((q) => q.sv.k === 'checkout');
  const zb = S.stageZB;
  const g = S.relocate(f, 0, zb + 0.6, 2);
  S.refreshCollision();
  S.fixCheckouts();
  const h = S.furn.find((q) => q.sv.k === 'checkout');
  return [g.sv.r, h.sv.r, +h.sv.z.toFixed(2)];
});
ok(conserto[1] !== 2, 'caixa antigo de cara para a parede foi virado: ' + conserto);
// guardar e colocar de novo de graça
a = await ck();
await olha(a.x, 0.7, a.z, 1.9);
await espera(500);
ok(await segura(), 'menu para guardar');
await tapSel('.pk-ring [data-id=keep]');
await espera(300);
let st = await page.evaluate(() => [window.__pink.s.furn.length, window.__pink.s.kept, window.__pink.s.money]);
ok(st[0] === 0 && st[1]?.checkout === 1, 'guardado: ' + JSON.stringify(st));
await olha(0, 0, -2.6, 1.9);
await page.evaluate(() => window.__pink.shop.buyFurniture('checkout'));
await espera(800);
await tapSel('[data-a=use]');
const st2 = await page.evaluate(() => [window.__pink.s.furn.length, window.__pink.s.kept, window.__pink.s.money]);
ok(st2[0] === 1 && st2[2] === st[2], 'colocado de volta sem pagar');

console.log('P4 prateleira');
const prod = await page.evaluate((m) => {
  const p = window.__pink, S = p.shop;
  const zb = S.stageZB;
  p.place('shelf', -1.6, zb + 0.35, 0);
  const cat = window.__pinkCat.filter((q) => q.kind === (m === 'grocery' ? 'grocery' : 'beauty') && q.lvl <= 1 && !['fruit', 'veg', 'bakery', 'dairy', 'meat', 'frozen'].includes(q.cat));
  p.carry(cat[0].id);
  return cat[0].id;
}, modo);
await page.evaluate(() => {
  const S = window.__pink.shop;
  const f = S.furn.find((q) => q.sv.k === 'shelf');
  const sl = f.slots[9].pos;
  S.e.fp.place(sl.x, sl.z + 1.5);
  S.e.fpc.lookAt(sl.x, 1.5, sl.z + 1.5, sl.x, sl.y + 0.1, sl.z);
});
await espera(900);
await foto('p4-previa');
// segura Repor até a caixa acabar
const u = await centro('[data-a=use]');
await toque('touchStart', u[0], u[1]);
await espera(1500);
await foto('p4-repondo');
for (let i = 0; i < 60; i++) {
  const n = await page.evaluate(() => window.__pink.shop.e.carry?.data.n ?? 0);
  if (!n) break;
  await espera(250);
}
await toque('touchEnd');
await espera(900);
const pr = await page.evaluate((id) => {
  const S = window.__pink.shop;
  const f = S.furn.find((q) => q.sv.k === 'shelf');
  return { n: f.sv.s.reduce((a, v) => a + (v && v[0] === id ? v[1] : 0), 0), vagas: f.sv.s.filter((v) => v).length, sobra: S.e.carry?.data.n };
}, prod);
ok(pr.n > 0 && !pr.sobra, `repôs ${pr.n} de ${prod} em ${pr.vagas} vaga(s), sobrou ${pr.sobra}`);
await foto('p4-cheia');
await page.evaluate(() => window.__pink.shop.e.consumeCarry());
} else await page.evaluate(() => { const p = window.__pink; p.place('checkout', 0, -2.4, 0); p.place('shelf', -1.6, p.shop.stageZB + 0.4, 0); });
if (!process.env.PARTE || process.env.PARTE === 'P1') {
  console.log('P1 loja de móveis');
  await tapSel('[data-a=tablet]');
  await espera(1500);
  await tapSel('.pk-nav [data-t=furn]');
  await espera(4000);
  const v = () => page.evaluate(() => { const t = window.__pink.shop.tablet; return t?.vit ? t.vit.state : null; });
  const itens = await page.evaluate(() => document.querySelectorAll('.pk-loja .fi').length);
  ok(itens > 10 && !!(await v()), `${itens} móveis e painel 3D`);
  await foto('p1-loja');
  await tap(...(await page.evaluate(() => { const r = document.querySelectorAll('.pk-loja .fi')[3].getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })));
  const a1 = await v();
  const c = await centro('.pk-vit');
  await toque('touchStart', c[0] - 40, c[1]);
  for (let i = 1; i <= 8; i++) { await toque('touchMove', c[0] - 40 + i * 10, c[1]); await espera(30); }
  await toque('touchEnd');
  await tapSel('.pk-loja [data-v=in]');
  const a2 = await v();
  ok(a1.k !== 'shelf' && a2.k === a1.k && Math.abs(a2.yaw - a1.yaw) > 0.3 && a2.zoom > a1.zoom, `escolheu ${a1.k}, girou ${(a2.yaw - a1.yaw).toFixed(2)} e aproximou ${a2.zoom}`);
  await tapSel('.pk-loja [data-v=full]');
  await espera(900);
  ok(await page.evaluate(() => !!document.querySelector('.pk-loja.full')), 'tela cheia');
  await foto('p1-cheia');
  await tapSel('.pk-loja [data-v=full]');
  await espera(400);
  ok(await page.evaluate(() => !document.querySelector('.pk-loja.full') && !!document.querySelector('.pk-loja')), 'voltar sai só da tela cheia');
  await page.evaluate(() => { window.__pink.s.lvl = 30; window.__pink.tp(0.6, -1.2, 0, -0.3); });
  const d0 = await page.evaluate(() => window.__pink.s.money);
  await page.evaluate(() => window.__pink.shop.tablet.refresh());
  await espera(300);
  await tapSel('.pk-loja [data-v=buy]');
  await espera(600);
  const d1 = await page.evaluate(() => [window.__pink.s.money, window.__pink.shop.build?.k]);
  ok(d1[0] < d0 && d1[1] === a1.k, `comprou e já posiciona (${d1})`);
  // P2: cofre encaixa certinho nos quadradinhos
  const cof = await page.evaluate(() => {
    const S = window.__pink.shop;
    S.cancelBuild();
    const out = [];
    for (const k of ['safe', 'shelf', 'checkout', 'plant', 'desk']) for (const r of [0, 1]) {
      const c = S.fitCtx(k, null), g = c.grids[0];
      for (let i = 0; i < 12; i++) {
        const f = S.fitBuild(c, -2 + i * 0.33, -1.5 - i * 0.21, r);
        const F = S.furnBox(k, f.x, f.z, r);
        const w = F.x1 - F.x0, h = F.z1 - F.z0;
        const nx = Math.max(1, Math.ceil((w - 0.03) / g.cx)), nz = Math.max(1, Math.ceil((h - 0.03) / g.cz));
        const u = (f.x - (nx * g.cx) / 2 - g.x0) / g.cx, v = (f.z - (nz * g.cz) / 2 - g.z0) / g.cz;
        if (Math.abs(u - Math.round(u)) > 0.01 || Math.abs(v - Math.round(v)) > 0.01) out.push([k, r, u.toFixed(2), v.toFixed(2)].join(' '));
      }
    }
    return out;
  });
  ok(!cof.length, 'cofre e outros móveis sempre em quadradinhos inteiros ' + cof.slice(0, 3).join(' | '));
  await page.evaluate(() => { const S = window.__pink.shop; window.__pink.tp(0.8, -1, 0.2, -0.35); S.startBuild('safe', null, 0); });
  await espera(900);
  await foto('p2-cofre');
  await page.evaluate(() => window.__pink.shop.cancelBuild());
}
if (!process.env.PARTE || process.env.PARTE === 'P3') {
  console.log('P3 lixeira');
  const lx = () => page.evaluate(() => { const S = window.__pink.shop; const g = S.bin; return { x: +S.binPos.x.toFixed(2), z: +S.binPos.y.toFixed(2), ry: +g.rotation.y.toFixed(2), y: g.position.y, save: window.__pink.s.bin ?? null }; });
  const pega = async () => {
    const l = await lx();
    await olha(l.x, 0.55, l.z, 1.7);
    await espera(900);
    const p = await page.evaluate(([x, z]) => window.__pink.shop.e.toScreen(x, 0.55, z), [l.x, l.z]);
    await toque('touchStart', Math.max(W * 0.46, p[0]), p[1]);
    for (let i = 0; i < 40 && !(await page.$('.pk-ring')); i++) await espera(100);
    await toque('touchEnd');
    await espera(200);
    return !!(await page.$('.pk-ring'));
  };
  const l0 = await lx();
  ok(await pega(), 'segurar o dedo na lixeira abre o menu');
  ok((await page.evaluate(() => [...document.querySelectorAll('.pk-ring [data-id]')].map((q) => q.dataset.id).join())) === 'move,turn', 'menu só com mover e girar');
  await foto('p3-menu');
  await tapSel('.pk-ring [data-id=move]');
  await espera(300);
  // para dentro da loja, no meio do caminho
  await olha(l0.x > 0 ? 1.4 : -1.4, 0, l0.z / 2, 1.8);
  await espera(900);
  await tapSel('[data-a=use]');
  await espera(500);
  const l1 = await lx();
  ok(l1.save && Math.hypot(l1.x - l0.x, l1.z - l0.z) > 0.3 && l1.y === 0, `mudou de lugar ${JSON.stringify([l0.x, l0.z])} → ${JSON.stringify([l1.x, l1.z])} e ficou salvo`);
  ok(await pega(), 'menu de novo');
  await tapSel('.pk-ring [data-id=turn]');
  await espera(400);
  const l2 = await lx();
  ok(l2.ry !== l1.ry, `girou ${l1.ry} → ${l2.ry}`);
  // para fora
  ok(await pega(), 'menu para levar para fora');
  await tapSel('.pk-ring [data-id=move]');
  await espera(300);
  await page.evaluate(() => { const S = window.__pink.shop; const a = S.sidewalk()[1]; const e = S.e; const x = a.x0 + 0.6; e.fp.place(x, 2.9); e.fpc.lookAt(x, 1.5, 2.9, x, 0, 0.8); });
  await espera(1000);
  await foto('p3-fora-previa');
  await tapSel('[data-a=use]');
  await espera(600);
  const l3 = await lx();
  ok(l3.z > 0.3 && !!l3.save, `na calçada ${JSON.stringify([l3.x, l3.z])}`);
  await page.evaluate(() => { const S = window.__pink.shop; const e = S.e; const x = S.binPos.x - 0.6; e.fp.place(x, 2.4); e.fpc.lookAt(x, 1.5, 2.4, S.binPos.x, 0.4, S.binPos.y); });
  await espera(900);
  await foto('p3-fora');
  // jogar caixa lá fora também funciona, e a porta segue com caminho
  await page.evaluate(() => window.__pink.carry(window.__pinkCat.find((p) => p.lvl <= 1 && p.kind === (window.__pink.s.kind === 'grocery' ? 'grocery' : 'beauty')).id));
  await espera(600);
  await tapSel('[data-a=use]');
  await espera(400);
  ok(await page.evaluate(() => !window.__pink.shop.e.carry), 'joga fora na calçada');
  ok(await page.evaluate(() => { const S = window.__pink.shop; S.refreshCollision(); return S.nav.near(S.nav.flood(0, 1.3, null), 8, 2.6); }), 'cliente ainda chega à porta');
  await page.evaluate(() => { delete window.__pink.s.bin; window.__pink.shop.rebuildColliders(); });
}
if (!process.env.PARTE || process.env.PARTE === 'P5') await import('./pink-caixas.mjs').then((m) => m.caixas({ page, tap, tapSel, espera, foto, ok }));
globalThis.fim = { page, tap, tapSel, centro, espera, foto, ok, toque, olha };
if (!process.env.PARTE || process.env.PARTE === 'P7') await import('./pink-atender.mjs').then((m) => m.atender(globalThis.fim)).catch((e) => ok(false, 'atender: ' + e.message));
console.log(bad ? `${bad} falha(s)` : 'tudo ok');
await b.close();
process.exit(bad ? 1 : 0);

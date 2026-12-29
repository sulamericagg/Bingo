/* Atende um cliente de cada forma de pagamento, do começo ao fim, só com toque (usado por pink-mexer.mjs). */
export async function atender({ page, tapSel, centro, espera, foto, ok, tap, toque }) {
  console.log('P7 atender');
  await page.evaluate(() => {
    const p = window.__pink, S = p.shop;
    p.fill();
    const f = S.furn.find((q) => q.sv.k === 'checkout');
    // mercadoria de sobra e porta aberta
    if (S.phase === 'prep') p.open();
    S.spawnT = 1e9;
    window.__ck0 = f.sv.id;
  });
  for (const pay of ['card', 'pix', 'cash']) {
    const antes = await page.evaluate(() => [window.__pink.shop.day.cust, window.__pink.s.totalCust]);
    const na = await page.evaluate((pay) => {
      const p = window.__pink, S = p.shop;
      p.cust(1);
      const c = S.custs[S.custs.length - 1];
      c.pay = pay;
      const ck = S.furn.find((q) => q.sv.k === 'checkout');
      // cesta pronta: vai direto para a fila andando
      const have = S.furn.flatMap((f) => f.sv.s.filter((v) => v)).map((v) => v[0]);
      c.basket = [0, 1, 2].map((i) => window.__pinkCat.find((q) => q.id === have[i % have.length]));
      S.goQueue(c);
      for (let i = 0; i < 40 && c.st !== 'queue'; i++) p.sim(1);
      window.__cli = c;
      return [c.st, ck.queue.length];
    }, pay);
    ok(na[0] === 'queue', `${pay}: cliente andou até o caixa (${na})`);
    if (na[0] !== 'queue') continue;
    await page.evaluate(() => {
      const S = window.__pink.shop, ck = S.furn.find((q) => q.sv.k === 'checkout'), e = S.e;
      const [x, z] = S.cashierSpot(ck);
      e.fp.place(x, z);
      e.fpc.lookAt(x, 1.5, z, ck.sv.x, 0.9, ck.sv.z);
    });
    await espera(500);
    await tapSel('[data-a=use]');
    await espera(900);
    ok(!!(await page.$('.pk-ck')), `${pay}: tocar em Atender abre o caixa`);
    await foto('p7-passar-' + pay);
    for (let i = 0; i < 12 && (await page.$('.pk-ck[data-st=scan]')); i++) {
      const alvo = await page.evaluate(() => {
        const S = window.__pink.shop;
        const b = [...S.vivos.belts.values()][0];
        const it = b?.items.find((q) => q.out < 0);
        if (!it) return null;
        const v = it.o.getWorldPosition(new it.o.position.constructor());
        return S.e.toScreen(v.x, v.y + 0.04, v.z);
      });
      await tap(...(alvo ?? [300, 250]));
      await espera(250);
    }
    await espera(500);
    await foto('p7-pagar-' + pay);
    if (pay === 'cash') {
      // troco certo com o que há na gaveta, tocando peça por peça
      const pecas = await page.evaluate(() => {
        const k = window.__pink.shop.ck;
        const d = { ...k.job.drawer };
        const v = Object.keys(d).map(Number).sort((a, b) => b - a);
        const acha = (falta, i) => {
          if (!falta) return [];
          if (i >= v.length) return null;
          for (let n = Math.min(d[v[i]], Math.floor(falta / v[i])); n >= 0; n--) {
            const r = acha(falta - n * v[i], i + 1);
            if (r) return [...Array(n).fill(v[i]), ...r];
          }
          return null;
        };
        return acha(k.change, 0);
      });
      if (pecas) {
        for (const c of pecas) await tapSel(`.pk-ck [data-m="${c}"]`);
        ok(await page.evaluate(() => { const k = window.__pink.shop.ck; return k.change === k.givenSum; }), `troco certo com ${pecas.length} peças`);
      } else {
        ok(await tapSel('.pk-ck [data-a=ask]'), 'sem troco na gaveta: pede trocado');
        await espera(300);
      }
      await foto('p7-troco');
      await tapSel('.pk-ck [data-a=give]');
    }
    if (await page.$('.pk-ck .mv')) {
      const a = await centro('.pk-ck .mv');
      const g = await centro('.pk-ck .goal');
      ok(!!a && !!g, `${pay}: cartão/celular e leitor na tela`);
      if (a && g) {
        const fim = g[0] + g[2] * 0.75;
        await toque('touchStart', a[0], a[1]);
        for (let i = 1; i <= 10; i++) {
          await toque('touchMove', a[0] + ((fim - a[0]) * i) / 10, a[1]);
          await espera(30);
        }
        await toque('touchEnd');
      }
    }
    for (let i = 0; i < 20 && (await page.$('.pk-ck')); i++) await espera(200);
    const fimv = await page.evaluate(() => [window.__cli.st, window.__cli.basket.length, !!document.querySelector('.pk-ck')]);
    ok(!fimv[2] && ['leave', 'gone'].includes(fimv[0]), `${pay}: venda fechada, cliente foi embora (${fimv})`);
    await page.evaluate(() => window.__pink.sim(6));
    const dep = await page.evaluate(() => [window.__pink.shop.day.cust, window.__pink.s.totalCust]);
    ok(dep[1] === antes[1] + 1, `${pay}: contou 1 cliente atendido`);
  }
}

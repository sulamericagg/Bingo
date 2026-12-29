/* Caixas de papelão: nunca atravessam parede, voltam do vazio, dá para desfazer o lixo, e 200 continuam leves. */
export async function caixas({ page, tapSel, espera, foto, ok }) {
  console.log('P5 caixas');
  const id = await page.evaluate(() => window.__pinkCat.find((p) => p.lvl <= 1 && p.kind === (window.__pink.s.kind === 'grocery' ? 'grocery' : 'beauty')).id);
  // tropeça e solta rente a todas as paredes e móveis, em 16 direções
  const r = await page.evaluate((id) => {
    const p = window.__pink, S = p.shop, e = S.e;
    e.phys.world.allowSleep = true;
    const fb = { x0: 1e9, x1: -1e9 };
    for (const c of S.store.colliders) { fb.x0 = Math.min(fb.x0, c.x0); fb.x1 = Math.max(fb.x1, c.x1); }
    let lost = 0;
    const old = e.phys.onLost;
    e.phys.onLost = (l) => { lost++; old(l); };
    const bad = [];
    let n = 0;
    for (const f of S.furn) f.busy = 0;
    for (let x = fb.x0; x <= fb.x1; x += 0.7) for (let z = S.stageZB; z < 0; z += 0.7) {
      if (!S.nav.freeAt(x, z) || S.outOfMap(x, z)) continue;
      for (let a = 0; a < 8; a++) {
        p.tp(x, z, (a * Math.PI) / 4, 0);
        const l = e.spawnBox(id, 6, x, 1, z, { open: a % 2 === 0 });
        e.pickUp(l);
        e.tripT = 0;
        if (a % 3) e.trip(); else e.dropCarry();
        for (let i = 0; i < 70; i++) e.phys.step(1 / 60);
        for (const q of [...e.phys.items]) {
          const b = q.body.position;
          if (S.outOfMap(b.x, b.z) || b.y < -0.2 || e.phys.solidAt(b.x, b.y, b.z)) bad.push([x.toFixed(1), z.toFixed(1), a, q.kind, b.x.toFixed(2), b.y.toFixed(2), b.z.toFixed(2)].join(' '));
          e.removeLoose(q);
        }
        n++;
      }
    }
    e.phys.onLost = old;
    e.tripT = 0;
    return { n, lost, bad };
  }, id);
  ok(r.n > 100 && !r.bad.length, `${r.n} tropeços e solturas junto de parede e móvel: nada atravessou (${r.lost} devolvidos) ${r.bad.slice(0, 3).join(' | ')}`);
  const v = await page.evaluate((id) => {
    const p = window.__pink, e = p.shop.e;
    const S = p.shop, [ni, nj] = S.nav.nearestFree(1.2, -1.2);
    p.tp(S.nav.x0 + (ni + 0.5) * 0.25, S.nav.z0 + (nj + 0.5) * 0.25, 0, 0);
    const l = e.spawnBox(id, 6, 0, 1, -2);
    l.body.position.set(3, -9, -40);
    e.phys.step(1 / 60);
    const b = l.body.position;
    const d = Math.hypot(b.x - e.fp.x, b.z - e.fp.z);
    e.removeLoose(l);
    return [d, b.y, b.z < e.fp.z];
  }, id);
  ok(v[0] < 1.3 && v[1] > 0 && v[2], `caiu no vazio: voltou na frente do jogador (${v.map((q) => (typeof q === 'number' ? q.toFixed(2) : q))})`);
  // lixo por engano
  await page.evaluate((id) => {
    const p = window.__pink, S = p.shop;
    for (const l of [...S.e.phys.items]) S.e.removeLoose(l);
    p.carry(id);
    const x = S.binPos.x, z = S.binPos.y;
    const [i, j] = S.nav.nearestFree(x, z + 1.1);
    const px = S.nav.x0 + (i + 0.5) * S.nav.cell, pz = S.nav.z0 + (j + 0.5) * S.nav.cell;
    S.e.fp.place(px, pz);
    S.e.fpc.lookAt(px, 1.5, pz, x, 0.7, z);
  }, id);
  await espera(700);
  const n0 = await page.evaluate(() => window.__pink.shop.e.carry?.data.n);
  await tapSel('[data-a=use]');
  await espera(400);
  ok(await page.evaluate(() => !window.__pink.shop.e.carry && !!document.querySelector('.pk-undo')), 'jogou fora: aparece Desfazer');
  await foto('p5-desfazer');
  await tapSel('.pk-undo');
  await espera(500);
  const n1 = await page.evaluate(() => window.__pink.shop.e.carry?.data.n);
  ok(n0 > 0 && n1 === n0, `desfazer devolveu a caixa na mão (${n0} → ${n1})`);
  await page.evaluate(() => window.__pink.shop.e.consumeCarry());
  // 200 caixas
  const mede = () => page.evaluate(async () => {
    const S = window.__pink.shop, e = S.e, R = e.r;
    e.paused = true;
    const auto = R.info.autoReset;
    R.info.autoReset = false;
    let cpu = 0, all = 0, calls = 0, tri = 0;
    const gl = R.getContext();
    const px = new Uint8Array(4);
    const N = 40;
    for (let i = 0; i < N; i++) {
      R.info.reset();
      const a = performance.now();
      S.frame(1 / 60);
      const b = performance.now();
      e.draw(1 / 60);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const c = performance.now();
      cpu += b - a;
      all += c - b;
      calls += R.info.render.calls;
      tri += R.info.render.triangles;
    }
    R.info.autoReset = auto;
    e.paused = false;
    return { logica: +(cpu / N).toFixed(2), desenho: +(all / N).toFixed(1), chamadas: Math.round(calls / N), tri: Math.round(tri / N) };
  });
  await page.evaluate(() => { const S = window.__pink.shop; const z = Math.max(-0.6, S.stageZB + 4); window.__pink.tp(0, z, 0, -0.25); });
  await espera(500);
  const m0 = await mede();
  await page.evaluate(() => {
    const S = window.__pink.shop, e = S.e;
    const cat = window.__pinkCat.filter((p) => p.lvl <= 3 && p.kind === (window.__pink.s.kind === 'grocery' ? 'grocery' : 'beauty'));
    let k = 0;
    // pilhas de 5 encostadas no fundo
    for (let j = 0; k < 200; j++) for (let i = 0; i < 9 && k < 200; i++) for (let y = 0; y < 5 && k < 200; y++) {
      const p = cat[k % cat.length];
      e.spawnBox(p.id, 6, -2.4 + i * 0.58, 0.18 + y * 0.35, S.stageZB + 0.5 + j * 0.45, { open: y === 4, ry: 0 });
      k++;
    }
  });
  const acordado = await mede();
  await page.evaluate(() => { for (let i = 0; i < 900; i++) window.__pink.shop.e.phys.step(1 / 60); });
  await espera(500);
  const m1 = await mede();
  const dorme = await page.evaluate(() => { const l = window.__pink.shop.e.phys.items; return [l.length, l.filter((q) => q.body.sleepState === 2).length]; });
  console.log('   sem caixas ', JSON.stringify(m0));
  console.log('   200 caindo ', JSON.stringify(acordado));
  console.log('   200 paradas', JSON.stringify(m1), 'dormindo', dorme.join('/'));
  ok(dorme[0] >= 200 && m1.chamadas - m0.chamadas < 90 && m1.logica < 6, '200 caixas leves');
  await foto('p5-200');
  await page.evaluate(() => { for (const l of [...window.__pink.shop.e.phys.items]) window.__pink.shop.e.removeLoose(l); });
}

// Noites com 2: líder escolhe → começam juntos → minijogo protegido, lobos e resgate → os dois caem e voltam com as mesmas coisas
export default async function (T, A, B) {
  const ps = [A, B];
  await T.launch(A, 'noites');
  T.ok('o amigo vê o menu do líder', await T.wait(B, () => document.querySelectorAll('.lp-lead').length === 1 && document.querySelectorAll('[data-pg] .sm-face, [data-pg] .sm-card').length >= 3, 60000));
  await T.wait(A, () => !document.querySelector('.on-start, .i3-root') && !!document.querySelector('.sm-play'), 60000);
  T.ok('botão no canto no menu do grupo', await T.all(ps, () => !!document.querySelector('.on-pill:not(.hid)'), 6000));
  await T.shots(ps, 'noites-menu');
  await T.ev(A, () => document.querySelector('.sm-play').click());
  T.ok('os dois montam o acampamento e contam juntos', await T.all(ps, () => (window.__sync || []).some((s) => s.key.startsWith('noite-')), 90000));
  T.spread('noites', await T.syncs(ps, await T.ev(A, () => window.__sync.at(-1).key)));
  T.ok('a abertura toca nos dois', await T.all(ps, () => document.documentElement.classList.contains('cine-on'), 30000));
  for (const p of ps) await T.ev(p, () => window.__online.mt.currentMatch().voteSkip(window.__sync.at(-1).key));
  T.ok('dentro do acampamento, os dois', await T.all(ps, () => { const g = window.__noites; return !!g.view && !g.hold && g.sim?.players.filter((p) => !p.bot).length === 2 && !document.querySelector('.on-start, .on-band'); }, 60000));
  await A.page.waitForTimeout(1500);
  await T.shots(ps, 'noites');
  const id = await T.ev(B, () => window.__noites.myId);
  // 1ª pista já lida; B abre o baú da chave com um lobo caçando ele
  await T.ev(A, () => { const s = window.__noites.sim; s.babies[0].q = 1; });
  await T.wait(B, () => window.__noites.sim.babies[0].q === 1, 6000);
  await T.ev(B, () => { const g = window.__noites; const d = g.sim.w.dens[0]; g.me.x = d.c2.x + 1; g.me.z = d.c2.z + 1; void g.openPuzzle(0, 1); });
  T.ok('B abriu o minijogo', await T.wait(B, () => window.__noites.puzzleOpen, 5000));
  await B.page.waitForTimeout(800);
  const h0 = await T.ev(A, (id) => { const g = window.__noites; const s = g.sim; const p = s.player(id); const w = s.rescue.wolves.find((w) => w.b === 0); w.x = p.x + 0.8; w.z = p.z; w.st = 1; w.cd = 0; w.t = 5; window.__h = []; window.__iv = setInterval(() => { w.x = p.x + 0.8; w.z = p.z; window.__h.push([p.hearts, p.safeT > 0]); }, 200); return p.hearts; }, id);
  await T.shots(ps, 'noites-minijogo');
  await A.page.waitForTimeout(4500);
  const hs = await T.ev(A, () => (clearInterval(window.__iv), window.__h));
  T.ok('B fica protegido do lobo enquanto resolve', hs.length > 5 && hs.every((x) => x[1] && x[0] === h0), JSON.stringify([h0, hs.length, hs.at(-1)]));
  T.ok('o mundo não para para o A enquanto isso', await T.ev(A, () => new Promise((r) => { const s = window.__noites.sim; const a = s.time; setTimeout(() => r(s.time > a), 600); })));
  await T.ev(B, () => { const x = document.querySelector('.mg-x, .pz-x, [data-mg-close], .mg-close'); x?.click(); });
  // resolve (a resposta certa manda 'puz')
  await T.ev(B, () => { const g = window.__noites; const d = g.sim.w.dens[0]; g.me.x = d.c2.x + 1; g.me.z = d.c2.z + 1; });
  await B.page.waitForTimeout(500);
  await T.ev(B, () => window.__noites.send({ a: 'puz', i: 0, s: 1 }));
  T.ok('a chave do B vale para os dois', await T.all(ps, () => window.__noites.sim.babies[0].q === 2, 5000));
  // lobos: iguais nas duas telas; de guarda, a jaula não abre
  await T.ev(A, () => { const s = window.__noites.sim; const d = s.w.dens[0]; for (const w of s.rescue.wolves) if (w.b === 0) (w.st = 0), (w.x = d.x + 2), (w.z = d.z), (w.t = 9); });
  await B.page.waitForTimeout(500);
  const wv = await Promise.all(ps.map((p) => T.ev(p, () => window.__noites.sim.rescue.wolves.map((w) => [w.id, w.b, w.st]).sort().join())));
  T.ok('os lobos são os mesmos nas duas telas', wv[0] === wv[1], wv.join(' || ').slice(0, 160));
  await T.ev(B, () => { const g = window.__noites; const d = g.sim.w.dens[0]; g.me.x = d.x + 2; g.me.z = d.z + 2; });
  await B.page.waitForTimeout(400);
  await T.ev(B, () => window.__noites.send({ a: 'puz', i: 0, s: 2 }));
  await B.page.waitForTimeout(700);
  T.ok('com lobo de guarda a jaula não abre', await T.ev(A, () => window.__noites.sim.babies[0].q === 2));
  await T.ev(A, () => { for (const w of window.__noites.sim.rescue.wolves) if (w.b === 0) w.st = 5; window.__noites.sim.rescue.wolves = window.__noites.sim.rescue.wolves.filter((w) => w.b !== 0); });
  await T.ev(B, () => { const g = window.__noites; const d = g.sim.w.dens[0]; g.me.x = d.x + 1.5; g.me.z = d.z + 1.5; });
  await B.page.waitForTimeout(400);
  await T.ev(B, () => window.__noites.send({ a: 'puz', i: 0, s: 2 }));
  T.ok('sem lobo, a jaula abre para os dois', await T.all(ps, () => window.__noites.sim.babies[0].q === 3, 5000));
  await T.ev(B, () => { const g = window.__noites; const b = g.sim.babies[0]; g.me.x = b.x + 0.5; g.me.z = b.z + 0.5; });
  await B.page.waitForTimeout(400);
  await T.ev(B, () => window.__noites.send({ a: 'baby', i: 0 }));
  T.ok('o A vê o bebê no colo do B', await T.wait(A, (id) => window.__noites.sim.player(id).carry === 0, 5000, id));
  await T.ev(B, () => { const g = window.__noites; g.me.x = 2; g.me.z = 2; });
  T.ok('bebê no acampamento: conta para os dois', await T.all(ps, () => window.__noites.sim.rescued === 1, 9000));
  // B cai com coisas na mochila
  await T.ev(A, (id) => { const s = window.__noites.sim; const p = s.player(id); p.slots[3] = { id: 'wood', n: 5 }; }, id);
  await T.ev(B, () => { const g = window.__noites; g.me.x = 6; g.me.z = -4; });
  await B.page.waitForTimeout(700);
  const bag = await T.ev(A, (id) => JSON.stringify(window.__noites.sim.player(id).slots), id);
  const st0 = await T.ev(A, () => window.__noites.sim.stash.wood ?? 0);
  await T.ev(B, () => window.dispatchEvent(new Event('pagehide')));
  await B.page.goto('about:blank');
  T.ok('A continua jogando sem o B', await T.wait(A, () => window.__noites.sim.players.filter((p) => !p.bot).length === 1, 9000));
  T.ok('as coisas do B não foram para o baú (não dobram)', (await T.ev(A, () => window.__noites.sim.stash.wood ?? 0)) === st0);
  const back = async (p) => {
    await p.go();
    await T.q.waitHub(p.page);
    const ok = await T.wait(p, () => !!document.querySelector('.on-back .on-go'), 15000);
    await T.ev(p, () => document.querySelector('.on-back .on-go')?.click());
    return ok;
  };
  T.ok('B vê "Voltar para a partida"', await back(B));
  T.ok('B voltou ao acampamento', await T.wait(B, () => { const g = window.__noites; return !!g?.view && !g.hold; }, 90000));
  await B.page.waitForTimeout(800);
  const bb = await T.ev(B, () => { const m = window.__noites.me; return { s: JSON.stringify(m.slots), x: m.x, z: m.z }; });
  T.ok('B: mesma mochila, mesmo lugar', bb.s === bag && Math.hypot(bb.x - 6, bb.z + 4) < 1, JSON.stringify([bag, bb]));
  // o anfitrião cai: o B espera; ele volta com o acampamento
  await T.ev(A, () => { const g = window.__noites; g.sim.stash.stone = 7; g.me.x = -5; g.me.z = 3; });
  await A.page.waitForTimeout(300);
  const a0 = await T.ev(A, () => { const s = window.__noites.sim; return { seed: s.seed, night: s.night, resc: s.rescued, slots: JSON.stringify(window.__noites.me.slots) }; });
  await T.ev(A, () => window.dispatchEvent(new Event('pagehide')));
  await A.page.goto('about:blank');
  T.ok('B espera o anfitrião (sem sair do jogo)', await T.wait(B, () => !!window.__noites.retry && !!window.__noites.view && !!document.querySelector('.on-pill.link'), 9000));
  await T.shots([B], 'noites-espera');
  T.ok('A vê "Voltar para a partida"', await back(A));
  T.ok('A voltou como anfitrião', await T.wait(A, () => { const g = window.__noites; return !!g?.view && !g.hold && g.net?.isHost; }, 90000));
  const a1 = await T.ev(A, () => { const s = window.__noites.sim; return { seed: s.seed, night: s.night, resc: s.rescued, slots: JSON.stringify(window.__noites.me.slots) }; });
  T.ok('mesmo acampamento, mesmos itens', JSON.stringify(a0) === JSON.stringify(a1), JSON.stringify([a0, a1]));
  T.ok('B reconectou sozinho', await T.wait(B, () => !window.__noites.retry && !document.querySelector('.on-pill.link'), 25000));
  T.ok('B continua com a mochila', await T.wait(A, ([id, bag]) => JSON.stringify(window.__noites.sim.player(id)?.slots) === bag, 9000, [id, bag]));
  await T.shots(ps, 'noites-volta');
}

// Pink: loja do líder abre junto → o convidado cai e volta no lugar → a dona cai com caixa na mão, os outros esperam, ela volta igual
export default async function (T, A, B, C) {
  const ps = [A, B, C];
  await T.launch(A, 'pink');
  T.ok('sala da loja nos três', await T.all(ps, () => window.__pinkGame?.online()?.peers.length === 3 && !document.querySelector('.on-start, .i3-root'), 90000));
  T.ok('B e C veem as lojas da líder', await T.all([B, C], () => document.querySelectorAll('.lp-lead').length === 1 && document.querySelectorAll('[data-pg] .sm-card').length >= 3, 9000), JSON.stringify(await Promise.all([B, C].map((p) => T.ev(p, () => { const m = window.__online.mt.currentMatch(); return { m: !!m, on: m?.online, lead: m?.leader === m?.you, pick: m?.pick?.g?.length, others: m?.others().map((o) => o.name + o.on), lp: document.querySelectorAll('.lp-lead').length, cards: document.querySelectorAll('[data-pg] .sm-card').length }; })))));
  await T.shots(ps, 'pink-sala');
  // cada aparelho anota por conta própria um ponto do filme (as fotos demoram demais para comparar na hora)
  for (const p of ps) await T.ev(p, () => { const iv = setInterval(() => { const c = window.__cine; if (c && c.playing && c.time > 0.3) { window.__film = [...c.mark, window.__sync.at(-1).in, performance.timeOrigin + c.party[2], c.id]; if ((window.__fn = (window.__fn ?? 0) + 1) > 3) clearInterval(iv); } }, 60); });
  // C trava 1,4 s dentro dos quadros do filme (aparelho engasgando): o filme dele continua no ponto certo
  await T.ev(C, () => { const f = () => { if (!window.__cine?.playing) return requestAnimationFrame(f); const t = performance.now(); while (performance.now() - t < 1400); if ((window.__trava = (window.__trava ?? 0) + 1) < 12) requestAnimationFrame(f); }; requestAnimationFrame(f); });
  await T.ev(A, () => window.__pinkGame.host());
  T.ok('3-2-1 da loja nos três', await T.all(ps, () => !!document.querySelector('.on-big b'), 60000));
  T.ok('a abertura (loja nova) toca nos três', await T.all(ps, () => document.documentElement.classList.contains('cine-on') || !!document.querySelector('.on-band.film'), 20000));
  await T.all(ps, () => !!window.__film, 30000);
  const ft = await Promise.all(ps.map((p) => T.ev(p, () => window.__film ?? null)));
  const zero = ft.map((x) => (x ? x[1] / 1000 - x[0] : NaN));
  const gap = Math.max(...zero) - Math.min(...zero);
  T.ok('os três no mesmo ponto do filme (±0,6 s)', gap < 0.6 && ft.every((x) => x[2] === 3), JSON.stringify(ft.map((x) => x && [Math.round(x[0] * 10) / 10, x[2], x[3], x[4]])) + ` diferença ${gap.toFixed(2)} s (pelo início do quadro: ${((z) => (Math.max(...z) - Math.min(...z)).toFixed(2))(ft.map((x) => x[3] / 1000 - x[0]))} s)`);
  await T.shots(ps, 'pink-filme');
  T.spread('loja', await T.syncs(ps, await T.ev(A, () => window.__sync.at(-1).key)));
  for (const p of [A, B]) await T.ev(p, () => window.__online.mt.currentMatch().voteSkip(window.__sync.at(-1).key));
  T.ok('dentro da loja', await T.all(ps, () => !!window.__pinkGame.game() && !document.querySelector('.on-start, .on-band'), 60000));
  await A.page.waitForTimeout(2500);
  await T.shots(ps, 'pink-loja');
  // B anda e cai
  await T.ev(B, () => { const g = window.__pinkGame.game(); g.e.fp.place(-1.2, 3.1); g.e.fpc.yaw = 1.1; });
  await B.page.waitForTimeout(400);
  await T.ev(B, () => window.dispatchEvent(new Event('pagehide')));
  await B.page.goto('about:blank');
  await B.go();
  await T.q.waitHub(B.page);
  T.ok('B vê "Voltar para a partida"', await T.wait(B, () => !!document.querySelector('.on-back .on-go'), 15000));
  await T.ev(B, () => document.querySelector('.on-back .on-go').click());
  T.ok('B voltou para o mesmo lugar da loja', await T.wait(B, () => { const g = window.__pinkGame?.game(); return !!g && Math.hypot(g.e.fp.x + 1.2, g.e.fp.z - 3.1) < 0.5; }, 90000), JSON.stringify(await T.ev(B, () => window.__pinkGame?.game()?.spot())));
  // a dona, com uma caixa na mão, cai
  await T.ev(A, () => { const g = window.__pinkGame.game(); const l = g.e.spawnBox('lip-red' in {} ? 'lip-red' : Object.keys(g.s.prices ?? {})[0] ?? g.s.boxes[0]?.p ?? 'lipstick', 7, 0.5, 0.5, 3); g.e.pickUp(l); g.e.fp.place(1.4, 2.6); });
  await A.page.waitForTimeout(400);
  const a0 = await T.ev(A, () => window.__pinkGame.game().spot());
  await T.ev(A, () => window.dispatchEvent(new Event('pagehide')));
  await A.page.goto('about:blank');
  T.ok('os outros esperam a dona (continuam na loja)', await T.all([B, C], () => !!document.querySelector('.on-pill.link') && !!window.__pinkGame.game(), 15000));
  await T.shots([B, C], 'pink-espera');
  await A.go();
  await T.q.waitHub(A.page);
  await T.wait(A, () => !!document.querySelector('.on-back .on-go'), 15000);
  await T.ev(A, () => document.querySelector('.on-back .on-go').click());
  T.ok('a dona voltou com a loja aberta', await T.wait(A, () => !!window.__pinkGame?.game()?.e.carry, 90000));
  const a1 = await T.ev(A, () => window.__pinkGame?.game()?.spot());
  T.ok('mesma caixa na mão, mesmo lugar', a1?.c && a1.c.p === a0.c.p && a1.c.n === a0.c.n && Math.hypot(a1.x - a0.x, a1.z - a0.z) < 0.6, JSON.stringify([a0, a1]));
  T.ok('caixa não foi duplicada', await T.ev(A, (c) => window.__pinkGame.game().e.phys.items.filter((l) => l.kind === 'box' && l.data.p === c.p && l.data.n === c.n).length === 0, a0.c));
  T.ok('o aviso some para os outros', await T.all([B, C], () => !document.querySelector('.on-pill.link'), 9000));
  await A.page.waitForTimeout(1500);
  await T.shots(ps, 'pink-volta');
}

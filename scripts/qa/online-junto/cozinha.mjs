// Cozinha: turno começa junto → um cai com item na mão e volta com ele → o ANFITRIÃO cai, outro assume, ele volta e segue
const st = () => { const c = window.__cz; return c && { T: c.sim.time, client: !!c.sim.o.client, x: c.me.x, y: c.me.y, hold: c.me.hold ? c.me.hold.k + ':' + c.me.hold.c : '', n: c.sim.players.filter((p) => !p.bot).length, ended: c.sim.ended, cash: c.sim.cash }; };
export default async function (T, A, B, C) {
  const ps = [A, B, C];
  if (!(await T.ev(A, () => !!document.querySelector('.sm-root')))) await T.launch(A, 'cozinha');
  T.ok('menu nos três', await T.all(ps, () => !document.querySelector('.on-start, .i3-root') && !!document.querySelector('.sm-root'), 90000));
  await T.all([B, C], () => !!document.querySelector('.lp-lead'), 9000);
  for (const p of ps) await T.ev(p, () => { document.querySelector('.sm-card[data-id="2d"]')?.click(); });
  // fase curta sem treino: o líder abre a fase 4 (com ela liberada)
  await T.ev(A, () => window.__czPlay(5));
  T.ok('3-2-1 da cozinha nos três', await T.all(ps, () => !!document.querySelector('.on-big b'), 40000));
  await T.ev(A, () => { window.__sk = 1; });
  T.ok('turno rodando nos três', await T.all(ps, () => { for (const e of document.querySelectorAll('.cine-skip, .st-skip, .i2-skip')) e.click(); return !!window.__cz && window.__cz.sim.time > 0.5; }, 60000));
  const key = await T.ev(A, () => window.__sync.at(-1).key);
  T.spread('turno', await T.syncs(ps, key));
  T.ok('os 3 na mesma cozinha', await T.all(ps, () => window.__cz.sim.players.filter((p) => !p.bot).length === 3, 9000), JSON.stringify(await Promise.all(ps.map((p) => T.ev(p, st)))));
  await T.shots(ps, 'cozinha');
  // B pega um item (o anfitrião põe na mão dele) e cai (recarrega a página = app fechado à força)
  await T.ev(A, () => { const { sim } = window.__cz; const p = sim.players.find((q) => q.remote && q.name.startsWith('Beto')) ?? sim.players.find((q) => q.remote); p.hold = sim.newItem(0, 2); });
  T.ok('B está com o item na mão', await T.wait(B, () => !!window.__cz.me.hold, 5000));
  await T.ev(B, () => { const m = window.__cz.me; m.x += 0.6; });
  await B.page.waitForTimeout(700);
  const b0 = await T.ev(B, st);
  await T.ev(B, () => document.dispatchEvent(new Event('visibilitychange')) || window.dispatchEvent(new Event('pagehide')));
  await B.page.goto('about:blank');
  T.ok('A continua sem o B', await T.wait(A, () => window.__cz.sim.players.filter((p) => !p.bot).length === 2, 9000));
  await B.go();
  await T.q.waitHub(B.page);
  T.ok('hub do B mostra "Voltar para a partida"', await T.wait(B, () => !!document.querySelector('.on-back .on-go'), 15000));
  await T.shots([B], 'voltar');
  await T.ev(B, () => document.querySelector('.on-back .on-go').click());
  T.ok('B voltou ao turno em andamento', await T.wait(B, () => !!window.__cz && window.__cz.sim.time > 1 && !!window.__cz.me.hold, 60000));
  const b1 = await T.ev(B, st);
  T.ok('mesmo item e mesmo lugar', b1 && b1.hold === b0.hold && Math.hypot(b1.x - b0.x, b1.y - b0.y) < 0.6, JSON.stringify([b0, b1]));
  T.ok('A vê os 3 de novo', await T.wait(A, () => window.__cz.sim.players.filter((p) => !p.bot).length === 3, 9000));
  // o anfitrião cai
  await T.ev(A, () => { const { sim, me } = window.__cz; me.hold = sim.newItem(0, 3); });
  await A.page.waitForTimeout(900);
  const t0 = (await T.ev(A, st)).T;
  await T.ev(A, () => window.dispatchEvent(new Event('pagehide')));
  await A.page.goto('about:blank');
  const who = await Promise.race([B, C].map((p) => T.wait(p, () => window.__cz && !window.__cz.sim.o.client, 20000).then((ms) => ms && [p.nick, ms])));
  T.ok('outro jogador assumiu o turno', who, String(who));
  const t1 = await Promise.all([B, C].map((p) => T.ev(p, st)));
  T.ok('o turno continua de onde estava', t1.every((x) => x.T >= t0 - 1.5), `${t0.toFixed(1)} → ${t1.map((x) => x.T.toFixed(1))}`);
  T.ok('a coroa passou', await T.all([B, C], () => { const s = window.__online.sq.squad(); return s.leader !== s.members.find((m) => m.name === 'Ana')?.id; }, 12000));
  await A.go();
  await T.q.waitHub(A.page);
  T.ok('A vê "Voltar para a partida"', await T.wait(A, () => !!document.querySelector('.on-back .on-go'), 15000));
  await T.ev(A, () => document.querySelector('.on-back .on-go').click());
  T.ok('A voltou seguindo quem assumiu, com o item dele', await T.wait(A, () => !!window.__cz && window.__cz.sim.o.client && window.__cz.me.hold?.c === 3, 60000), JSON.stringify(await T.ev(A, st)));
  T.ok('a coroa voltou para a A', await T.wait(B, () => { const s = window.__online.sq.squad(); return s.leader === s.members.find((m) => m.name === 'Ana')?.id; }, 9000));
  T.ok('só um manda no turno', (await Promise.all(ps.map((p) => T.ev(p, st)))).filter((x) => !x.client).length === 1);
  await T.shots(ps, 'cozinha-volta');
}

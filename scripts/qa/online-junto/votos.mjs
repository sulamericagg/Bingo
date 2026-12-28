// Só o líder aperta jogar; os outros votam (hub e menu do jogo) e veem as escolhas dele na hora
export default async function (T, A, B, C) {
  const ps = [A, B, C];
  await T.ev(A, () => { const i = [...document.querySelectorAll('#hub-track > .hub-card')].findIndex((c) => c.dataset.game === 'cozinha'); document.querySelectorAll('.hub-dot')[i]?.click(); });
  const diz = async () => JSON.stringify(await Promise.all(ps.map((p) => T.ev(p, () => { const s = window.__online.sq.squad(); return { n: s?.members.map((m) => m.name + (m.on ? '' : ' off') + (m.id === s.leader ? '*' : '')).join(), foco: s?.focus, jogo: s?.play?.game, votos: Object.values(s?.votes ?? {}), carta: document.querySelector('#hub-track .hub-card.active')?.dataset.game, dentro: !!document.querySelector('#game-host.on') }; }))));
  T.ok('carrossel dos outros segue o líder', await T.all([B, C], () => document.querySelector('#hub-track .hub-card.active')?.dataset.game === 'cozinha', 9000), await diz());
  T.ok('botão dos outros é "Votar"', await T.all([B, C], () => document.querySelector('.hub-card.active .hub-play')?.classList.contains('pf-vote'), 3000));
  T.ok('o do líder continua "JOGAR"', await T.ev(A, () => !document.querySelector('.hub-card.active .hub-play')?.classList.contains('pf-vote')));
  await T.ev(B, () => document.querySelector('.hub-card.active .hub-play').click());
  T.ok('voto do B aparece na carta do líder', await T.wait(A, () => !!document.querySelector('.hub-card[data-game=cozinha] .pf-votes canvas, .hub-card[data-game=cozinha] .pf-votes img'), 4000), await diz());
  await T.ev(B, () => { window.dispatchEvent(new Event('offline')); window.__online.sq.voteFor(''); });
  T.ok('voto mudado sem sinal chega quando o B volta', await T.wait(A, () => !document.querySelector('.pf-votes'), 9000));
  await T.ev(B, () => window.__online.sq.voteFor('cozinha'));
  await T.wait(A, () => !!document.querySelector('.pf-votes'), 4000);
  T.ok('B continua no hub (não abriu nada)', await T.ev(B, () => !document.querySelector('#game-host.on')));
  await A.page.waitForTimeout(500);
  await T.shots(ps, 'voto-hub');
  await T.launch(A, 'cozinha');
  T.ok('menu da cozinha nos três', await T.all(ps, () => !document.querySelector('.on-start, .i3-root') && !!document.querySelector('.sm-root'), 90000));
  T.ok('quem não é líder vê "está escolhendo" e não tem JOGAR ativo', await T.all([B, C], () => !!document.querySelector('.lp-lead') && !document.querySelector('.sm-play:not(.wait)') && document.querySelectorAll('.sm-card').length > 1, 9000));
  await T.ev(B, () => document.querySelector('.sm-card[data-po="3d"]')?.click());
  const ms = await T.wait(A, () => !!document.querySelector('.sm-card[data-po="3d"] .lp-v'), 4000);
  T.ok('voto do B no 3D aparece no menu do líder', ms, `${ms} ms`);
  const was = await T.ev(C, () => document.querySelector('.sm-card.sel')?.dataset.po);
  const to = was === '3d' ? '2d' : '3d';
  await T.ev(A, (to) => document.querySelector(`.sm-card[data-po="${to}"]`).click(), to);
  const ms2 = await T.wait(C, (to) => document.querySelector('.sm-card.sel')?.dataset.po === to, 4000, to);
  T.ok('escolha do líder muda na tela dos outros', ms2, `${ms2} ms`);
  await A.page.waitForTimeout(600);
  await T.shots(ps, 'voto-menu');
}

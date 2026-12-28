// Painel único (Turma/Falar/Chamar) e figurinha que chega nos outros, dentro de um jogo
export default async function (T, A, B, C) {
  const ps = [A, B, C];
  await T.launch(A, 'disaster');
  await T.all(ps, () => !!document.querySelector('#game-host.on') && !document.querySelector('.on-start, .i3-root'), 90000);
  T.ok('botão de convidar no canto nos três', await T.all(ps, () => { const p = document.querySelector('.on-pill'); return !!p && !p.classList.contains('hid'); }, 9000));
  for (const p of ps) await T.ev(p, () => document.querySelector('.on-pill').click());
  await T.all(ps, () => !!document.querySelector('.on-panel nav'), 5000);
  for (const [p, t] of [[A, 'say'], [B, 'team'], [C, 'call']]) await T.ev(p, (t) => document.querySelector(`.on-panel nav [data-t=${t}]`).click(), t);
  await A.page.waitForTimeout(700);
  await T.shots(ps, 'painel');
  T.ok('sem texto livre para quem não pode (perfil novo)', await T.ev(A, () => !document.querySelector('.on-type')));
  for (const p of [B, C]) await T.ev(p, () => document.querySelector('.on-x').click());
  await A.page.waitForTimeout(400);
  await T.ev(A, () => document.querySelector('.on-phr button').click());
  T.ok('frase chega em balão ao lado do botão', await T.all([B, C], () => !!document.querySelector('.on-say canvas'), 4000));
  await T.shots(ps, 'frase');
}

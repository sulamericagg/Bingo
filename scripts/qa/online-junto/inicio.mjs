// Líder abre um jogo → todos veem "todos prontos?" → 3-2-1 igual → abertura junto → voto para pular
export default async function (T, A, B, C) {
  const ps = [A, B, C];
  await T.launch(A, 'disaster');
  T.ok('todos veem a tela de "todos prontos?"', await T.all(ps, () => !!document.querySelector('.on-start .on-p'), 10000));
  await A.page.waitForTimeout(500);
  await T.shots(ps, 'prontos');
  T.ok('contagem 3-2-1 em todos', await T.all(ps, () => !!document.querySelector('.on-big b'), 40000));
  await T.shots(ps, 'contagem');
  T.ok('abertura nos três', await T.all(ps, () => !!document.querySelector('.i3-root') && document.querySelectorAll('.on-w').length === 3, 9000));
  T.spread('início', await T.syncs(ps, 'hub'));
  const tap = (p) => T.ev(p, () => document.querySelector('.i3-root')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })));
  await tap(A);
  T.ok('1 voto não pula (os outros veem 1/2)', await T.wait(B, () => !!document.querySelector('.i3-root') && /1\/2/.test(document.querySelector('.on-skips b')?.textContent ?? ''), 2500));
  await tap(C);
  T.ok('2 de 3 pula para todos', await T.all(ps, () => !document.querySelector('.i3-root'), 2500));
  await A.page.waitForTimeout(1500);
  await T.shots(ps, 'no-jogo');
  // de novo, só para as fotos da abertura (a foto demora mais que a abertura nesta máquina)
  for (const p of [A, B, C]) {
    await T.home(ps);
    await A.page.waitForTimeout(600);
    for (const x of ps) await T.ev(x, (h) => (window.__i3manual = h), x === p);
    await T.launch(A, 'disaster');
    await T.wait(p, () => document.querySelectorAll('.on-w').length === 3 && !!window.__i3frame, 40000);
    await p.page.waitForTimeout(1200);
    await T.ev(p, () => void window.__i3frame(0.05)); // um quadro no tempo do grupo, e para
    await p.page.waitForTimeout(700);
    await T.shots([p], 'abertura');
    await T.ev(p, () => { for (let i = 0; i < 9 && window.__i3frame; i++) window.__i3frame(9); window.__i3manual = false; });
    await T.all(ps, () => !document.querySelector('.i3-root, .on-start'), 15000);
  }
}

// Duelo (Queda Giratória): o sinal do B cai no meio da rodada → a rodada continua, ele volta sozinho; se o fim aconteceu sem ele, vê o pódio
export default async function (T, A, B) {
  const ps = [A, B];
  await T.launch(A, 'tubo');
  const play = () => ['count', 'play'].includes(window.__duel?.state()?.phase) && Date.now() > window.__duel.state().at + 300;
  T.ok('a rodada começa para os dois', await T.all(ps, play, 90000));
  const bOn = (on) => T.wait(A, ([on]) => window.__duel.state().players.filter((p) => p.on).length === (on ? 2 : 1), 12000, [on]);
  await T.ev(B, () => { window.__duel.progress(5, 0.1); window.dispatchEvent(new Event('offline')); });
  T.ok('A vê o B sem sinal', await bOn(false));
  T.ok('B volta sozinho para a mesma rodada', await bOn(true));
  T.ok('B continua no jogo', await T.ev(B, () => !!window.__duel.state() && !!document.querySelector('.game-host, .gh-root, canvas') && window.__duel.state().phase !== 'lobby'));
  // B termina bem na hora em que está sem sinal
  await T.ev(B, () => { window.dispatchEvent(new Event('offline')); window.__duel.finish(9); });
  T.ok('o resultado do B chega depois que ele volta', await T.wait(A, () => window.__duel.state().players.some((p) => p.done && p.s === 9), 12000));
  await T.ev(A, () => window.__duel.finish(7));
  T.ok('pódio para os dois', await T.all(ps, () => !!document.querySelector('.dl-res'), 9000));
  await T.shots(ps, 'duelo-podio');
  // revanche: o A termina enquanto o B está fora
  await T.ev(A, () => document.querySelector('.dl-res [data-again]').click());
  await T.wait(A, () => window.__duel.state().phase !== 'done', 9000);
  T.ok('revanche começa', await T.all(ps, play, 40000));
  await T.ev(A, () => window.__duel.finish(3));
  await T.wait(A, () => window.__duel.state().players.filter((p) => p.done).length === 1, 5000);
  await T.ev(B, () => window.dispatchEvent(new Event('offline')));
  T.ok('o fim que aconteceu sem o B aparece quando ele volta', await T.all(ps, () => !!document.querySelector('.dl-res'), 15000));
}

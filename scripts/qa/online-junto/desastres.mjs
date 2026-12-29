// Desastres em grupo (2D: o 3D é jogo solo): mesmo cenário para os dois, um vê o outro andar e o placar do grupo conta
export default async function (T, A, B) {
  const ps = [A, B];
  await T.launch(A, 'disaster');
  T.ok('os dois entram na rodada', await T.all(ps, () => !!window.__dz?.presence && !!window.__dz.sc, 90000));
  T.ok('um vê o outro', await T.all(ps, () => window.__dz.peers.length === 1, 30000));
  const sc = await Promise.all(ps.map((p) => T.ev(p, () => { const s = window.__dz.sc; return JSON.stringify([s.map.id, s.disasters, s.seed]); })));
  T.ok('mesmo mapa, desastre e sorteio', sc[0] === sc[1], sc.join(' | '));
  const x0 = await T.ev(B, () => window.__dz.peers[0]?.x ?? null);
  await A.page.keyboard.down('ArrowRight');
  T.ok('B vê o A andar', await T.wait(B, (x) => Math.abs((window.__dz.peers[0]?.x ?? x) - x) > 25, 15000, x0), `saiu de ${x0}`);
  await A.page.keyboard.up('ArrowRight');
  await T.shots(ps, 'desastres');
  await T.ev(B, () => window.dispatchEvent(new Event('offline')));
  T.ok('B sai e volta sem travar', await T.wait(B, () => !!window.__dz && document.querySelector('canvas'), 15000));
  T.ok('A continua na rodada', await T.ev(A, () => !!window.__dz.sc));
}

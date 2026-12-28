// O botão de convidar não cobre nada: mede contra botões/textos do jogo em 3 tamanhos (sozinho, sem grupo). QA_GAMES=lista
export default async function (T, A, B, C) {
  const ps = [A, B, C];
  for (const p of ps) await T.ev(p, () => window.__online.sq.leaveSquad());
  const games = (process.env.QA_GAMES || 'pink,cozinha,disaster,cor,rally,band,floresta,tycoon,noites,mundo,voo,garimpo,jangada,cavafala').split(',');
  for (const g of games) {
    for (const p of ps) await T.launch(p, g);
    const on = await T.all(ps, () => !!document.querySelector('#game-host.on') && !document.querySelector('.i3-root') && !!document.querySelector('.on-pill'), 60000);
    await A.page.waitForTimeout(4500);
    const r = await Promise.all(ps.map((p) => T.ev(p, () => {
      const e = document.querySelector('.on-pill');
      if (!e) return 'sem botão';
      if (e.classList.contains('hid')) {
        return 'escondido ' + window.__pill().join(' ; ');
      }
      const q = e.getBoundingClientRect();
      const hit = [...document.querySelectorAll('#game-host button, #game-host input, #game-host [role=button]')].filter((x) => x !== e && x.checkVisibility({ opacityProperty: true, visibilityProperty: true })).find((x) => { const s = x.getBoundingClientRect(); return s.width && s.width < innerWidth * 0.8 && s.left < q.right && s.right > q.left && s.top < q.bottom && s.bottom > q.top; });
      return hit ? 'cobre ' + (hit.className || hit.tagName) : 'ok ' + Math.round(q.left) + ',' + Math.round(q.top);
    })));
    T.ok(`[${g}] botão num canto livre`, on && r.every((x) => x.startsWith('ok')), r.join(' | '));
    await T.shots(ps, 'canto-' + g);
    await T.home(ps);
    await A.page.waitForTimeout(500);
  }
}

// Diagnóstico: mostra as exceções (mesmo as engolidas) e as conexões de sala ao abrir o Ouro Truck em grupo.
export default async function (T, A, B) {
  const ps = [A, B], t0 = Date.now(), ms = () => ((Date.now() - t0) / 1000).toFixed(1) + 's';
  for (const p of ps) {
    p.page.on('websocket', (w) => { if (!/room/.test(w.url())) return; const u = w.url().replace(/^ws:..[^/]+/, '').replace(/name=[^&]*/, ''); console.log(ms(), p.nick, 'WS', u); w.on('framereceived', (f) => console.log(ms(), p.nick, '<', String(f.payload).slice(0, 110))); w.on('close', () => console.log(ms(), p.nick, 'WS fim')); });
    const c = await p.page.context().newCDPSession(p.page);
    await c.send('Debugger.enable');
    c.on('Debugger.paused', (e) => { const d = e.data?.description ?? JSON.stringify(e.data); console.log(ms(), p.nick, 'EXC', String(d).split('\n').slice(0, 4).join(' | ').slice(0, 420)); c.send('Debugger.resume').catch(() => {}); });
    await c.send('Debugger.setPauseOnExceptions', { state: 'all' });
  }
  await T.launch(A, 'ouro');
  await T.all(ps, () => { const o = window.__ouro; return o && (o.stage === 'patio' || !!o.menuEl); }, 60000);
  for (const p of ps) console.log(ms(), p.nick, JSON.stringify(await T.ev(p, () => { const o = window.__ouro; return { etapa: o?.stage, menu: !!o?.menuEl, gente: o?.net?.peers?.length }; })));
}

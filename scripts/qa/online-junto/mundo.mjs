// Mundo com 2: o líder cria um servidor, o amigo entra junto; circuitos valem para os dois; quem cai volta com as mesmas coisas
export default async function (T, A, B) {
  const ps = [A, B];
  await T.launch(A, 'mundo');
  T.ok('os dois na lista de servidores', await T.all(ps, () => !!document.querySelector('.sv-root') && !document.querySelector('.on-start, .i3-root'), 90000));
  T.ok('botão no canto na lista', await T.all(ps, () => !!document.querySelector('.on-pill:not(.hid)'), 6000));
  await T.shots(ps, 'mundo-lista');
  await T.ev(A, () => document.querySelector('.sv-root [data-new]').click());
  await A.page.waitForTimeout(400);
  await T.ev(A, () => document.querySelector('[data-world]')?.click());
  await A.page.waitForTimeout(300);
  for (const s of ['[data-mode=criativo]', '[data-type=plano]', '[data-make]']) { await T.ev(A, (s) => document.querySelector(s)?.click(), s); await A.page.waitForTimeout(300); }
  T.ok('o amigo entrou no servidor do líder', await T.all(ps, () => window.__mundo?.world?.sb?.net?.peers.size === 1, 120000));
  await A.page.waitForTimeout(4000);
  const o = await T.ev(A, () => { const g = window.__mundo.world; return [Math.floor(g.px) + 4, Math.floor(g.py) + 6, Math.floor(g.pz)]; });
  const get = (p) => T.ev(p, async ([x, y, z]) => { const w = window.__mundo.world.sb.blocks; const r = []; for (let i = 0; i < 9; i++) r.push(w.getBlock(x + i, y, z)); return r.join(); }, o);
  // A monta: alavanca, fio, fio, lâmpada ... e pistão com um bloco na frente
  const nums = await T.ev(A, ([x, y, z]) => {
    const sb = window.__mundo.world.sb; const n = sb.circ.n;
    sb.setBlock(x, y, z, n.alavanca, 0); sb.setBlock(x + 1, y, z, n.fio, 0); sb.setBlock(x + 2, y, z, n.fio, 0); sb.setBlock(x + 3, y, z, n.lampada_faisca, 0);
    sb.setBlock(x + 6, y, z, n.botao, 0); sb.setBlock(x + 7, y, z, n.lampada_faisca, 0);
    sb.setBlock(x + 2, y, z + 1, n.pistao, 0); sb.setBlock(x + 2, y, z + 2, n.bateria - 0 ? n.fio : 0, 0);
    return n;
  }, o);
  await A.page.waitForTimeout(1200);
  const same = async () => { const [a, b] = await Promise.all([get(A), get(B)]); return [a === b, a, b]; };
  let r = await same();
  T.ok('B vê o circuito do A', r[0] && r[1].split(',')[0] == nums.alavanca, r.join(' | '));
  // o CONVIDADO puxa a alavanca
  await T.ev(B, ([x, y, z]) => window.__mundo.world.sb.useCirc(x, y, z), o);
  const lit = (p, on) => T.wait(p, ([o, on]) => { const sb = window.__mundo.world.sb; return sb.blocks.getBlock(o[0] + 3, o[1], o[2]) === (on ? sb.circ.n.lampada_faisca_on : sb.circ.n.lampada_faisca); }, 6000, [o, on]);
  T.ok('B liga a alavanca: a lâmpada acende para os dois', (await lit(A, true)) && (await lit(B, true)));
  r = await same(); T.ok('todos os blocos iguais com o circuito ligado', r[0], r.join(' | '));
  const pist = (p) => T.wait(p, (o) => { const sb = window.__mundo.world.sb; return sb.blocks.getBlock(o[0] + 2, o[1], o[2] + 1) === sb.circ.n.pistao_on; }, 5000, o);
  T.ok('o pistão empurra nos dois', (await pist(A)) && (await pist(B)));
  await T.shots(ps, 'mundo-circuito');
  await T.ev(A, ([x, y, z]) => window.__mundo.world.sb.useCirc(x, y, z), o);
  T.ok('A desliga: apaga para os dois', (await lit(A, false)) && (await lit(B, false)));
  // botão apertado pelo convidado: 1 s aceso e apaga
  const l2 = (p, on) => T.wait(p, ([o, on]) => { const sb = window.__mundo.world.sb; return sb.blocks.getBlock(o[0] + 7, o[1], o[2]) === (on ? sb.circ.n.lampada_faisca_on : sb.circ.n.lampada_faisca); }, 5000, [o, on]);
  const w1 = Promise.all([l2(A, true), l2(B, true)]);
  await T.ev(B, ([x, y, z]) => window.__mundo.world.sb.useCirc(x + 6, y, z), o);
  T.ok('B aperta o botão: acende nos dois', (await w1).every(Boolean));
  T.ok('e apaga sozinho nos dois', (await l2(A, false)) && (await l2(B, false)));
  // liga de novo; a rede do B cai por uns segundos, ele cava/constrói sem rede e volta sozinho
  await T.ev(A, ([x, y, z]) => window.__mundo.world.sb.useCirc(x, y, z), o);
  await lit(B, true);
  await T.ev(B, () => window.dispatchEvent(new Event('offline'))); // Wi-Fi caiu
  await T.wait(B, () => !!window.__mundo.world.sb.net.retry, 3000);
  await T.ev(B, ([x, y, z]) => window.__mundo.world.sb.setBlock(x + 8, y, z, window.__mundo.world.sb.circ.n.bateria, 0), o);
  T.ok('B reconecta sozinho sem sair do mundo', await T.wait(B, () => { const n = window.__mundo.world.sb.net; return !n.retry && n.ws?.readyState === 1 && n.peers.size === 1; }, 20000), JSON.stringify(await T.ev(B, () => { const n = window.__mundo?.world?.sb?.net; return { g: !!window.__mundo?.world, retry: !!n?.retry, rs: n?.ws?.readyState, peers: n?.peers.size, closed: n?.closed, host: n?.host === n?.you, rec: localStorage.getItem('bw-cache-rejoin') }; })) + ' ' + B.errs.slice(-4).join(' | '));
  T.ok('o que B construiu sem rede chega no A', await T.wait(A, (o) => { const sb = window.__mundo.world.sb; return sb.blocks.getBlock(o[0] + 8, o[1], o[2]) === sb.circ.n.bateria; }, 6000, o));
  await B.page.waitForTimeout(800);
  r = await same(); T.ok('B reconectado: circuito ainda ligado e igual', r[0] && (await lit(B, true)), r.join(' | '));
  // B fecha o app com coisas na mochila
  await T.ev(B, () => { const g = window.__mundo.world; g.sb.give('bateria', 3); g.px += 3; });
  await B.page.waitForTimeout(400);
  const b0 = await T.ev(B, () => { const g = window.__mundo.world; return { inv: JSON.stringify(g.sb.toJSON().inv ?? g.sb.inv), x: g.px, z: g.pz, code: g.sb.net.code }; });
  await T.ev(B, () => window.dispatchEvent(new Event('pagehide')));
  await B.page.goto('about:blank');
  await B.go();
  await T.q.waitHub(B.page);
  T.ok('B vê "Voltar para a partida"', await T.wait(B, () => !!document.querySelector('.on-back .on-go'), 15000), await T.ev(B, () => localStorage.getItem('bw-cache-rejoin')) + ' A na partida: ' + (await T.ev(A, () => JSON.stringify([window.__online.mt.currentMatch()?.room, window.__online.mt.currentMatch()?.online, window.__online.mt.currentMatch()?.players.map((p) => p.name + p.on)]))));
  await T.shots([B], 'mundo-voltar');
  await T.ev(B, () => document.querySelector('.on-back .on-go')?.click());
  T.ok('B voltou ao mesmo mundo', await T.wait(B, (c) => window.__mundo?.world?.sb?.net?.code === c, 120000, b0.code));
  await B.page.waitForTimeout(3000);
  const b1 = await T.ev(B, () => { const g = window.__mundo.world; return { inv: JSON.stringify(g.sb.toJSON().inv ?? g.sb.inv), x: g.px, z: g.pz, code: g.sb.net.code }; });
  T.ok('mesma mochila, mesmo lugar', b0.inv === b1.inv && Math.hypot(b0.x - b1.x, b0.z - b1.z) < 3, JSON.stringify([b0.inv.slice(0, 120), b1.inv.slice(0, 120), b0.x, b1.x, b0.z, b1.z]));
  T.ok('quem entra depois recebe o circuito como está', await lit(B, true));
  await T.shots(ps, 'mundo-volta');
}

// Ouro Truck com 2: líder escolhe o frete → nascem lado a lado, já carregados e engatados → posição lisa → batida que não
// arremessa → parado muito tempo vira fantasma → pausa vira fantasma → o líder sai e o outro assume.
export default async function (T, A, B) {
  const ps = [A, B];
  await T.launch(A, 'ouro');
  T.ok('os dois entram no comboio e no pátio', await T.all(ps, () => { const o = window.__ouro; return o?.net?.peers.length === 2 && o.stage === 'patio' && !!document.querySelector('.oe-row'); }, 180000));
  for (const p of ps) console.log(' ', p.nick, JSON.stringify(await T.ev(p, () => { const o = window.__ouro; return { jogo: !!o, etapa: o?.stage, gente: o?.net?.peers?.length, lider: o?.net?.lead, linhas: document.querySelectorAll('.oe-row').length, abrindo: !!document.querySelector('.ot-shut'), tela: [...document.querySelectorAll('.ot-ov,.pa-overlay,.sq-root')].map((e) => e.className) }; })));
  await T.shots(ps, 'ouro-entrada');
  T.ok('o líder tem o mural e o amigo espera por ele', (await T.ev(A, () => !document.querySelector('.ot-await'))) && (await T.ev(B, () => !!document.querySelector('.ot-await'))));
  await T.shots(ps, 'ouro-patio');
  await T.ev(A, () => { document.querySelectorAll('.oe-row:not(.auc) .oe-take')[1].click(); });
  await T.wait(A, () => !!document.querySelector('.oe-go'), 5000);
  await T.ev(A, () => document.querySelector('.oe-go').click());
  T.ok('os dois na mesma estrada', await T.all(ps, () => window.__ouro.stage === 'dirigir' && !document.querySelector('.ot-shut'), 180000));
  // relógio próprio: anda em tempo real sem depender do desenho (dois navegadores na mesma máquina)
  for (const p of ps)
    await T.ev(p, () => {
      const o = window.__ouro;
      o.hold = true;
      const P = [0, 0, 0, 0, 0];
      const me = (window.__D = { v: 0, lat: null, log: [] });
      const read = o.hud.read.bind(o.hud);
      o.hud.read = () => {
        const r = read(), g = o.drive.rig;
        if (me.v > 0) {
          const go = 7 + g.v;
          o.drive.road.sample(g.s + go, P);
          const tx = P[0] + Math.cos(P[3]) * me.lat, tz = P[2] - Math.sin(P[3]) * me.lat;
          const a = Math.atan2(tx - g.tr.x, tz - g.tr.z) - g.tr.yaw, e = Math.atan2(Math.sin(a), Math.cos(a));
          r.steer = Math.max(-1, Math.min(1, -e * 3));
        }
        r.gas = me.v > g.v + 0.3;
        r.brake = me.v < g.v - 0.8 || me.v === 0;
        return r;
      };
      o.drive.traffic.step = () => {};
      o.drive.traffic.cars.forEach((c) => (c.s = -9999));
      let last = performance.now(), n = 0;
      setInterval(() => { const now = performance.now(); let dt = Math.min(0.5, (now - last) / 1000); last = now; if (!o.drive) return; while (dt > 0) { o.step(Math.min(dt, 1 / 30)); dt -= 1 / 30; } const m = [...(o.drive.mates?.all.values() ?? [])][0]; if (m) me.log.push([now, m.track.s, m.ghost]); if (n++ % 40 === 0) o.paint(0.02); }, 25);
    });
  const st = await Promise.all(ps.map((p) => T.ev(p, () => { const o = window.__ouro, g = o.drive.rig; return { seed: o.job.seed, cargo: o.job.cargo, s: g.s, lat: g.lat, eng: g.coupled, load: o.drive.load }; })));
  T.ok('mesmo frete, lado a lado, já carregados e engatados', st[0].seed === st[1].seed && Math.abs(st[0].lat - st[1].lat) > 4.4 && Math.abs(st[0].s - st[1].s) < 1 && st.every((q) => q.eng && q.load === 1), JSON.stringify(st));
  T.ok('cada um vê o caminhão do outro, na vaga dele', await T.all(ps, () => { const o = window.__ouro, m = [...o.drive.mates.all.values()][0]; return !!m?.on && m.pal.root.visible && Math.abs(m.track.x[0] - o.drive.rig.lat) > 4.4; }, 20000));
  T.ok('perto da base todos são fantasmas', await T.ev(A, () => { const m = window.__ouro.drive.mates; return m.ghost && [...m.all.values()][0].ghost; }));
  await T.shots(ps, 'ouro-lado');
  // B anda: na tela do A ele só vai para a frente
  await T.ev(A, () => { window.__D.log.length = 0; });
  await T.ev(B, () => { window.__D.lat = -1.9; window.__D.v = 12; });
  T.ok('B saiu na frente', await T.wait(B, () => window.__ouro.drive.rig.s > 170, 45000));
  const lo = await T.ev(A, () => { const l = window.__D.log; let back = 0, jump = 0; for (let i = 1; i < l.length; i++) { const d = l[i][1] - l[i - 1][1], dt = Math.max(0.02, (l[i][0] - l[i - 1][0]) / 1000); back = Math.min(back, d); jump = Math.max(jump, d / dt); } return { n: l.length, back, jump: +jump.toFixed(1), s: l.at(-1)[1] }; });
  T.ok('na tela do A, B nunca volta nem salta', lo.s > 100 && lo.back === 0 && lo.jump < 40, JSON.stringify(lo));
  const errS = await (async () => { const [a, b] = await Promise.all([T.ev(A, () => [...window.__ouro.drive.mates.all.values()][0].track.s), T.ev(B, () => window.__ouro.drive.rig.s)]); return Math.abs(a - b); })();
  T.ok('posição mostrada perto da real', errS < 9, errS.toFixed(1) + ' m');
  // longe da base: sólidos. A na faixa andando devagar; B chega por trás a 50 km/h
  const put = (p, s, lat) => T.ev(p, ([s, lat]) => { const d = window.__ouro.drive; window.__D.v = 0; window.__D.lat = lat; d.rig.placeAt(s, lat); d.feel.snap(); }, [s, lat]);
  await put(A, 700, -1.9);
  await put(B, 640, -1.9);
  await T.ev(A, () => { window.__D.v = 3; });
  await T.ev(B, () => { window.__D.v = 14; const m = window.__ouro.drive.mates; m.hits = m.kick = 0; });
  T.ok('na estrada ficam sólidos', await T.all(ps, () => ![...window.__ouro.drive.mates.all.values()][0].ghost, 15000));
  const hit = await T.wait(B, () => window.__ouro.drive.mates.hits > 0, 25000);
  await B.page.waitForTimeout(2500);
  await T.shots(ps, 'ouro-encosta');
  const b1 = await T.ev(B, () => { const o = window.__ouro, m = [...o.drive.mates.all.values()][0], g = o.drive.rig; return { v: +g.v.toFixed(1), lat: +g.lat.toFixed(2), vao: +(m.parts[1].s - m.parts[1].aft - g.s - 6.1).toFixed(2), kick: +o.drive.mates.kick.toFixed(1), dano: +g.dmg.toFixed(1), fantasma: m.ghost }; });
  const a1 = await T.ev(A, () => { const g = window.__ouro.drive.rig; return { v: +g.v.toFixed(1), lat: +g.lat.toFixed(2) }; });
  T.ok('encostar não arremessa ninguém', !!hit && b1.kick < 60 && Math.abs(b1.lat + 1.9) < 1 && Math.abs(a1.lat + 1.9) < 1 && a1.v < 6 && b1.v < 6 && !b1.fantasma && b1.vao > -1.5, JSON.stringify([b1, a1]));
  // A para e tranca a pista: vira fantasma e B atravessa
  await T.ev(A, () => { window.__D.v = 0; });
  T.ok('parado trancando: vira fantasma sozinho', await T.wait(B, () => [...window.__ouro.drive.mates.all.values()][0].ghost, 25000));
  const from = await T.ev(B, () => window.__ouro.drive.rig.s);
  T.ok('B atravessa e segue', await T.wait(B, (s) => window.__ouro.drive.rig.s > s + 45, 25000, from));
  // pausa no meio da pista
  await put(A, 1000, -1.9);
  await T.ev(A, () => { window.__D.v = 8; });
  T.ok('de novo sólido ao andar', await T.wait(B, () => ![...window.__ouro.drive.mates.all.values()][0].ghost, 15000));
  await T.ev(A, () => window.__ouro.pause(true));
  T.ok('quem pausa vira fantasma e o jogo do outro continua', await T.wait(B, () => [...window.__ouro.drive.mates.all.values()][0].ghost, 6000));
  await T.shots([A], 'ouro-pausa');
  await T.ev(A, () => window.__bloop.closeHost());
  T.ok('o líder saiu: B segue a viagem e passa a escolher', await T.wait(B, () => { const o = window.__ouro; return o.net?.peers.length === 1 && o.net.lead && o.stage === 'dirigir' && !o.drive.mates.all.size; }, 15000));
}

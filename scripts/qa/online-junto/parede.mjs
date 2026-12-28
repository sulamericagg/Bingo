// Pink: limpar a parede vale para todos; quem entra no meio (ou volta de uma queda) recebe a parede como está
export default async function (T, A, B) {
  const ps = [A, B];
  await T.launch(A, 'pink');
  await T.all(ps, () => window.__pinkGame?.online()?.peers.length === 2 && !document.querySelector('.on-start, .i3-root'), 90000);
  await T.ev(A, () => window.__pinkGame.host());
  await T.all(ps, () => !!window.__cine?.playing, 90000);
  for (const p of ps) await T.ev(p, () => window.__online.mt.currentMatch()?.voteSkip(window.__sync.at(-1).key));
  T.ok('dentro da loja', await T.all(ps, () => !!window.__pinkGame.game() && !document.querySelector('.on-start, .on-band'), 60000));
  // tamanho do que o anfitrião manda (o relé descarta acima de 16 mil letras)
  await T.ev(A, () => { const n = window.__pinkGame.game().net.net; const s = n.send.bind(n); window.__mx = {}; n.send = (e, to) => { const l = JSON.stringify(e).length + 60; if (l > (window.__mx[e.t + (e.sk ? '+sk' : '')] ?? 0)) window.__mx[e.t + (e.sk ? '+sk' : '')] = l; return s(e, to); }; });
  const suja = (p) => T.ev(p, () => { const k = window.__pinkGame.game().store.pele; return k.mask.mean(0, k.walls); });
  // a parede viaja numa grade de 0,5 m: compara os mesmos pontos nos dois aparelhos (média e pior diferença, 0..1)
  const grade = (p) => T.ev(p, () => { const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'; const o = []; for (const c of window.__pinkGame.game().store.pele.encode(0.5).split(';')) for (const m of c.split(':')[2].matchAll(/([\w-])(?:\.([0-9a-z]+)\.)?/g)) for (let i = 0; i < (m[2] ? parseInt(m[2], 36) : 1); i++) o.push(A.indexOf(m[1]) / 63); return o; });
  const iguais = async (nome) => { let med = 9, pior = 9, n = 0; for (let i = 0; i < 60; i++) { const [a, b] = await Promise.all(ps.map(grade)); n = a.length; const d = a.map((x, k) => Math.abs(x - b[k])); med = a.length === b.length ? d.reduce((x, y) => x + y, 0) / n : 9; pior = Math.max(...d); if (med < 0.01) break; await A.page.waitForTimeout(500); } T.ok(nome, med < 0.01, `${n} pontos, diferença média ${med.toFixed(4)}, pior ${pior.toFixed(2)}`); return suja(A); };
  const esfrega = (p, de, n, rede) => T.ev(p, ([de, n, rede]) => { const g = window.__pinkGame.game(); const k = g.store.pele; const cs = k.mask.charts.filter((c) => k.walls.includes(c.id)); let i = 0; for (const c of cs) for (let u = 0.3; u < c.w; u += 0.5) for (let v = 0.4; v < Math.min(c.h, 2.6); v += 0.5) { if (i++ < de || i > de + n) continue; const q = c.O.clone().addScaledVector(c.U, u).addScaledVector(c.V, v); k.scrub(q, null, 0.4); if (rede) g.wipes.push([q.x, q.y, q.z].map((x) => Math.round(x * 100) / 100)); } return i; }, [de, n, rede]);
  const s0 = await iguais('começam com a mesma parede suja');
  await esfrega(B, 0, 40, true);
  await T.wait(A, (s0) => { const k = window.__pinkGame.game().store.pele; return k.mask.mean(0, k.walls) < s0 - 0.01; }, 15000, s0);
  const s1 = await iguais('o convidado limpa: fica limpa para os dois');
  T.ok('limpou mesmo', s1 < s0 - 0.01, `${s0.toFixed(3)} → ${s1.toFixed(3)}`);
  // queda curta do B enquanto o A limpa
  await T.ev(B, () => window.dispatchEvent(new Event('offline')));
  await esfrega(A, 40, 40, false);
  await T.wait(B, () => window.__pinkGame.game().net.net.online, 15000);
  const s2 = await iguais('A limpa com o B sem sinal: chega quando ele volta');
  T.ok('limpou mais', s2 < s1 - 0.01, `${s1.toFixed(3)} → ${s2.toFixed(3)}`);
  // B sai de vez; A limpa mais; B entra no meio
  await T.ev(B, () => window.dispatchEvent(new Event('pagehide')));
  await B.page.goto('about:blank');
  await esfrega(A, 80, 40, false);
  await B.go();
  await T.q.waitHub(B.page);
  await T.wait(B, () => !!document.querySelector('.on-back .on-go'), 15000);
  await T.ev(B, () => document.querySelector('.on-back .on-go').click());
  await T.wait(B, () => !!window.__pinkGame?.game(), 90000);
  const s3 = await iguais('quem entra no meio recebe a parede como está');
  T.ok('limpou mais ainda', s3 < s2 - 0.01, `${s2.toFixed(3)} → ${s3.toFixed(3)}`);
  const mx = await T.ev(A, () => window.__mx);
  T.ok('mensagens cabem no relé (< 16 mil)', Object.values(mx).every((x) => x < 16000), JSON.stringify(mx));
  await T.shots(ps, 'pink-parede');
}

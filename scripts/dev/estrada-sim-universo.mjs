// Empresas dos outros jogos: baú pintado raro e variado, outdoors e fretes no mural (ver estrada-sim.mjs)
export default async function ({ M, road, check, corpo, DT }) {
  const { THREE } = M;
  for (const [n, nome] of [[8, 'nível 0'], [15, 'nível 3']]) {
    const tr = new M.Traffic(road, new THREE.Group(), n, () => 22, 200, n === 8 ? 550 : 870); tr.marcas = 4;
    const b = corpo(200, 20); const viu = []; const dentro = new Set(); let t = 0, juntos = 0, some = 0;
    for (; t < 1260 && b[0].s < road.L - 900; t += DT) {
      for (const q of b) (q.s += 20 * DT), (q.v = 20);
      tr.step(DT, b);
      const l = tr.cars.filter((c) => c.marca >= 0); if (l.length > 1) juntos++;
      for (const c of l) { const perto = Math.abs(c.s - b[0].s) < 60; if (perto && !dentro.has(c)) (dentro.add(c), viu.push([t, c.marca])); if (Math.abs(c.s - b[0].s) > 200) dentro.delete(c); }
    }
    const g = viu.slice(1).map((v, i) => v[0] - viu[i][0]);
    check(`baú pintado a cada poucos minutos (${nome})`, viu.length >= 3 && Math.min(...g) > 45 && Math.max(...g) < 480, `${viu.map(([q, m]) => `${(q / 60).toFixed(1)}min=${['pink', 'fabrica', 'mercadinho', 'mundo'][m]}`).join(' ')} em ${(t / 60).toFixed(0)} min`);
    check(`nunca dois juntos nem repetido em seguida (${nome})`, !juntos && viu.every((v, i) => !i || v[1] !== viu[i - 1][1]));
  }
  const V = M.viagem(['livramento', 'rosario', 'santamaria', 'poa'], 20, 0, 7); const o = V.lugares.outdoors;
  check('outdoors espalhados', o.length >= 3 && o.every((q, i) => !i || (q.s - o[i - 1].s > 2900 && q.i !== o[i - 1].i)), o.map((q) => `${(q.s / 1000).toFixed(1)}km/${q.i}`).join(' '));
  M.useTowns(M.mapa); console.log('cidades', M.mapa.cidades.map((q) => q.nome).join()); const c = {}; let com = 0, tot = 0, igual = 0;
  for (let now = 1.78e9; now < 1.78e9 + 86400; now += 97) for (let town = 0; town < M.mapa.cidades.length; town++) { const l = [0, 1, 2, 3, 4].map((s) => M.lotAt(town, s, now, () => undefined)?.job).filter((j) => /Mercadinho|Pink/.test(j?.firm ?? '')); tot++; com += l.length > 0; if (new Set(l.map((j) => j.firm)).size < l.length) igual++; for (const j of l) c[`${j.firm}: ${j.leva ?? j.cargo}`] = (c[`${j.firm}: ${j.leva ?? j.cargo}`] ?? 0) + 1; }
  check('as três empresas pedem frete no mural', Object.keys(c).length === 3 && !igual, `${((100 * com) / tot).toFixed(0)}% das vezes há um — ${JSON.stringify(c)}`);
}

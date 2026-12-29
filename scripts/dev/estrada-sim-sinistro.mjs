// Sinistro: raridade, espera, fila, pare e siga sem choque, guincho do quebrado (ver estrada-sim.mjs)
export default async function ({ M, road, rota, check, corpo, nota, lat, DT }) {
  const { THREE } = M; const IDS = 'livramento,rosario,santamaria,poa'.split(',');
  // quantas viagens têm um, e onde
  const cont = {}; const lug = new Map(); let perto = 0;
  const mundo = (rd) => ({ ahead: 480, green: { sol: { dx: 0.4, dz: 0.3, yaw: 0 } }, place(g, o, s, l, r = 0) { const O = [0, 0, 0, 0, 0]; rd.sample(s, O); o.position.set(O[0] + Math.cos(O[3]) * l, O[1], O[2] - Math.sin(O[3]) * l); g.add(o); } });
  let relogio = 0;
  const abre = (rd, look, tr, eu) => new M.Acontece(new THREE.Group(), mundo(rd), rd, look, { extra: new Map() }, 0, { fx: null, hora: () => 10, chuva: () => 0, trafego: () => tr, relogio: () => relogio, eu }, ['sinistro', 'quebrado', 'obra', 'blitz']);
  for (let seed = 1; seed <= 300; seed++) {
    const ids = [IDS.slice(0, 2), IDS.slice(1, 3), IDS.slice(2, 4)][seed % 3];
    const k = ids.join(); const v = (cont[k] ??= { V: M.viagem(ids, 20, 0, 7), n: 0, t: 0 });
    v.V.road.tudo(); Object.defineProperty(v.V.road, 'seed', { value: seed * 7919, configurable: true, writable: true });
    const a = abre(v.V.road, v.V.look, null); v.t++; if (a.sinistros.length) v.n++;
    a.sinistros.forEach((q, i) => { lug.set(k + Math.round(q.s / 60), (lug.get(k + Math.round(q.s / 60)) ?? 0) + 1); if (i && q.s - a.sinistros[i - 1].s < 5000) perto++; });
    a.dispose();
  }
  const T = Object.values(cont).reduce((p, q) => [p[0] + q.n, p[1] + q.t], [0, 0]);
  check('raro: aparece em menos de metade das viagens', T[0] / T[1] > 0.1 && T[0] / T[1] < 0.5, `${T[0]} de ${T[1]} (${Object.entries(cont).map(([k, v]) => `${k} ${v.n}/${v.t}`).join(' · ')})`);
  check('lugares variados e nunca dois perto', !perto && Math.max(...lug.values()) < 8, `${lug.size} lugares, o mais repetido ${Math.max(...lug.values())}×`);
  // o jogador chega, obedece a placa e passa: 24 acidentes com o relógio em qualquer ponto
  let pior = 0, bate = 0, ruim = [], fila = 0, alerta = 0, n = 0, passou = 0, vaza = 0, fechou = 0;
  const V = M.viagem(IDS, 20, 0, 7); const rd = V.road;
  for (let k = 0; k < 24; k++) {
    Object.defineProperty(rd, 'seed', { value: 1000 + k * 37, configurable: true, writable: true }); rd.tudo();
    const s0 = (() => { const a = abre(rd, V.look, null); const q = a.sinistros[0]; a.dispose(); return q; })(); if (!s0) continue;
    const at = s0.s - 1200; const tr = new M.Traffic(rd, new THREE.Group(), 8, (s) => (Math.abs(s - s0.s) < 210 ? 11 : 22), at, 550); relogio = k * 97;
    const a = abre(rd, V.look, tr); if (k % 3 === 0) Object.assign(a.sinistros[0], { fechada: true, t0: 900 - ((relogio + 55) % 900) }), fechou++; const b = corpo(at, 18); let v = 18, esp = 0, t = 0; const notas = new Set(); n++;
    for (; t < 700 && b[0].s < s0.s + 260; t += DT) {
      relogio += DT; let vv = 18; const nos = tr.segura.find((q) => q.way > 0);
      if (nos && nos.s > b[0].s + 4) vv = Math.min(vv, Math.sqrt(2 * 2 * Math.max(0, nos.s - 3 - b[0].s - 6)));
      const alvo = s0.lado < 0 && b[0].s > s0.s - 62 && b[0].s < s0.s + 32 ? 1.9 : -1.9;
      for (const c of tr.cars) { const d = c.s - c.len / 2 - b[0].s - 6; if (c.way > 0 && d > -4 && d < 60 && (Math.abs(lat(c) - b[0].lat) < 2.2 || Math.abs(lat(c) - alvo) < 2.2)) vv = Math.min(vv, Math.max(0, c.v + (d - 5) * 0.4)); }
      if (b[0].s > s0.s - 80 && b[0].s < s0.s + 60) vv = Math.min(vv, 9);
      v = Math.max(v - 6 * DT, Math.min(v + DT, vv)); if (v < 0.5) esp += DT;
      for (const q of b) (q.s += v * DT), (q.v = v), (q.lat += Math.max(-1.5 * DT, Math.min(1.5 * DT, alvo - q.lat)) * Math.min(1, v / 4));
      a.update(DT, t, { s: b[0].s, lat: b[0].lat, v }); tr.step(DT, b);
      if (tr.cars.filter((c) => c.v < 0.5 && Math.abs(c.s - s0.s) < 200).length > 3) fila = Math.max(fila, k + 1);
      if (tr.cars.some((c) => c.alerta && c.v < 1)) alerta++;
      for (const c of tr.cars) {
        for (const q of b) if (c.s + c.len / 2 > q.s - q.aft && c.s - c.len / 2 < q.s + q.fore && Math.abs(lat(c) - q.lat) < 2) (bate += DT), notas.add(`${c.way}${c.extra ? 'x' : ''} ds ${(c.s - s0.s).toFixed(0)} lat ${lat(c).toFixed(1)}/${q.lat.toFixed(1)}`);
        for (const o of tr.cars) if (o !== c && c.s < o.s && o.s - c.s < (o.len + c.len) / 2 - 0.3 && Math.abs(lat(o) - lat(c)) < 1.75) (bate += DT), notas.add(`carros ${c.way}${c.extra ? 'x' : ''}/${o.way}${o.extra ? 'x' : ''} ds ${(c.s - s0.s).toFixed(0)} ${lat(c).toFixed(1)}/${lat(o).toFixed(1)} v${c.v.toFixed(0)}/${o.v.toFixed(0)}`);
      }
    }
    pior = Math.max(pior, esp); if (b[0].s >= s0.s + 260) passou++; if (notas.size) ruim.push(`${k} lado ${s0.lado}: ${[...notas].slice(0, 2).join(' | ')}`);
    a.dispose(); if (tr.segura.length || tr.desvio.length) vaza++;
  }
  check('chega, espera a vez e passa em todos', passou === n && n > 10, `${passou} de ${n}`);
  check('espera de no máximo 5 minutos', pior < 300, `pior ${pior.toFixed(0)} s, ${fechou} com a pista toda fechada na chegada`);
  check('ninguém bate no pare e siga', bate < 0.05, `${bate.toFixed(1)} s ${ruim.slice(0, 5).join(' // ')}`);
  check('fila com pisca-alerta', fila > 0 && alerta > 1000, `${alerta}`);
  check('o fim do sinistro solta o trânsito', !vaza);
  // quebrado: comunica, espera, o guincho leva
  let ok = 0, tent = 0, dem = 0;
  for (let s = 2600; s < rd.L - 2000 && tent < 6; s += 2300) {
    rd.tudo(); const tr = new M.Traffic(rd, new THREE.Group(), 8, () => 22, s, 550); const a = abre(rd, V.look, tr); a.sinistros.length = 0; a.feito = 1e6; for (const _ of a.monta('quebrado', s, tent * 91237 + 5)); const q = a.vivos[0]; const b = corpo(s - 60, 0, -5.4); tent++;
    const eu = { s: s - 60, lat: -5.4, v: 0 }; const pediu = a.pede(eu); a.chama(); let t = 0; for (; t < 220 && q.grp.visible && a.vivos.length; t += DT) { a.update(DT, t, eu); tr.step(DT, b); }
    if (pediu === s && (!q.grp.visible || !a.vivos.length) && !tr.corpos.length && a.pede(eu) === null) (ok++, (dem = Math.max(dem, t))); else console.log('    ', s, pediu, q.grp.visible, t.toFixed(0), JSON.stringify(tr.corpos), a.vivos.length); a.dispose();
  }
  check('comunicou e esperou: o guincho carrega e vai embora', ok === tent && ok > 2, `${ok} de ${tent}, até ${dem.toFixed(0)} s`);
}

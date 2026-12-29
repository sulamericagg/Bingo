// Regras do trânsito e do sinistro (ver estrada-sim.mjs)
const DT = 1 / 60;
const cam = { distanceTo: () => 50 };
export default async function ({ M, road, check, MODE }) {
  const { Traffic, THREE } = M;
  const lim = () => 80 / 3.6;
  const novo = (s, n = 15, larga) => new Traffic(road, new THREE.Group(), n, lim, s, 870, larga);
  const corpo = (s, v, lat = -1.9) => [{ s, lat, v, fore: 6, aft: 1.2 }, { s: s - 9, lat, v, fore: 9, aft: 2.2 }];
  const anda = (b, v) => b.forEach((q) => ((q.s += v * DT), (q.v = v)));
  const lat = (c) => -c.way * 1.9 + c.off;
  /** roda `seg` segundos e devolve o que aconteceu; f(t, b) muda o jogador */
  function roda(tr, b, seg, v, f) {
    const r = { bate: 0, perto: 0, aparece: 0, some: 0, contramao: 0, proibida: 0, vista: 0, meio: 0, buz: 0, parado: 0, flash: 0, notas: new Set() };
    tr.onBuzina = () => r.buz++;
    for (let t = 0; t < seg; t += DT) {
      let vv = f?.(t, b, r) ?? v;
      // o jogador de mentira freia atrás de quem está na faixa dele
      for (const c of tr.cars) { const d = c.s - c.len / 2 - b[0].s - 6; if (c.way > 0 && d > -4 && d < 60 && Math.abs(lat(c) - b[0].lat) < 2.2) vv = Math.min(vv, Math.max(0, c.v + (d - 8) * 0.4)); }
      vv = Math.max(b[0].v - 6 * DT, Math.min(b[0].v + 1 * DT, vv));
      const antes = tr.cars.map((c) => c.s);
      anda(b, vv);
      tr.step(DT, b);
      tr.cars.forEach((c, i) => {
        const salto = Math.abs(c.s - antes[i]) > 5;
        if (salto) {
          for (const [q, k] of [[antes[i], 'some'], [c.s, 'aparece']]) { const d = q - b[0].s; if (d > -555 && d < 860 && M.enxerga(road, b[0].s, q, 4, 3, 40)) (r[k]++, r.notas.add(`${k} a ${d.toFixed(0)} m`)); }
        }
        if (c.passa?.fase === 'indo') { r.contramao += DT; if (!c.passa.mau && !road.faixas.pode(c.s, c.way)) r.proibida += DT; }
        for (const o of tr.cars) if (o !== c && c.s < o.s && o.s - c.s < (o.len + c.len) / 2 && Math.abs(lat(o) - lat(c)) < 1.75) { r.bate += DT; r.notas.add(`t${t.toFixed(1)} v${c.v.toFixed(0)}/${o.v.toFixed(0)} mau ${c.passa?.mau ?? o.passa?.mau} encosta ${c.car.pesado ? 'P' : 'c'}${c.way}/${c.passa?.fase}/${c.cede > 0} com ${o.car.pesado ? 'P' : 'c'}${o.way}/${o.passa?.fase}/${o.cede > 0} lat ${lat(c).toFixed(1)} ${lat(o).toFixed(1)}`); }
        for (const q of b) if (c.s + c.len / 2 > q.s - q.aft && c.s - c.len / 2 < q.s + q.fore && Math.abs(lat(c) - q.lat) < 2.2) { r.bate += DT; r.notas.add(`no jogador ${c.way}/${c.passa?.fase}/cede ${c.cede.toFixed(1)} lat ${lat(c).toFixed(1)} d ${(c.s - q.s).toFixed(0)}`); }
        if (c.v < 0.3 && Math.abs(c.s - b[0].s) < 600) r.parado = Math.max(r.parado, (c.__p = (c.__p ?? 0) + DT)); else c.__p = 0;
      });
      if (Number.isNaN(tr.cars[0].s)) { r.notas.add('NaN'); break; }
    }
    return r;
  }
  const nota = (r) => [...r.notas].slice(0, 6).join(' | ');
  if (MODE === 'transito') {
    // 1. viagem inteira a 72 km/h
    const tr = novo(400); const b = corpo(400, 20);
    const t0 = performance.now(); const r = roda(tr, b, (road.L - 1500) / 20, 20); const ms = performance.now() - t0;
    check('viagem inteira sem encostar em ninguém', r.bate < 0.05, `${r.bate.toFixed(2)} s; ${nota(r)}`);
    check('ultrapassam e às vezes desistem', tr.conta.passou > 4 && tr.conta.desistiu > 0, JSON.stringify(tr.conta));
    check('na pontilhada quando a ultrapassagem é boa', r.proibida < r.contramao * 0.06, `${r.proibida.toFixed(1)} de ${r.contramao.toFixed(0)} s`);
    check('ninguém nasce nem some à vista', !r.aparece && !r.some, nota(r));
    check('sem trânsito parado à toa', r.parado < 4, `${r.parado.toFixed(1)} s`);
    console.log(`     ${(ms / ((road.L - 1500) / 20) * DT).toFixed(4)} ms por passo com 15 veículos`);
    // 2. a 45 km/h: fila atrás, buzina, ultrapassam o jogador
    const t2 = novo(3000); const r2 = roda(t2, corpo(3000, 12.5), 900, 12.5);
    check('devagar na pista: passam o caminhão sem raspar nele', t2.conta.passou > 4 && r2.bate < 0.05, JSON.stringify(t2.conta) + ' ' + nota(r2));
    const t3 = novo(3000); const r3 = roda(t3, corpo(3000, 5), 400, 5);
    check('trancou: buzinam', r3.buz > 0 && r3.bate < 0.05, `${r3.buz} buzinas ${nota(r3)}`);
    // 3. farol alto: o da frente abre passagem
    let abriu = 0, vezes = 0;
    for (const s of [2400, 5200, 9000, 14000, 20000]) {
      const t = novo(s); const p = corpo(s, 21); const c = t.cars.find((q) => q.way > 0 && !q.car.pesado);
      c.s = s + 40; c.k = 0.7; c.v = 15; t.cars.forEach((q) => q !== c && q.way > 0 && (q.s = s + 1500)); t.farolAlto = true;
      let ok = false; roda(t, p, 30, 0, () => { const d = c.s - p[0].s - 6 - c.len / 2; if (Math.abs(lat(c)) > 4.2) ok = true; return ok && Math.abs(lat(c)) > 4.1 ? 21 : Math.min(21, Math.max(0, d * 0.5)); });
      vezes++; if (ok && p[0].s > c.s) abriu++;
    }
    check('farol alto atrás: abre passagem e o caminhão passa', abriu >= 4, `${abriu} de ${vezes}`);
    // 4. jogador ocupa a esquerda: desiste
    let des = 0, tent = 0;
    for (let k = 0; k < 26; k++) {
      const s = 1500 + k * 900; const t = novo(s); const p = corpo(s, 14); let viu = 0; let fora = 0;
      const r4 = roda(t, p, 150, 0, (_, q) => { const c = t.cars.find((x) => x.way > 0 && x.passa && x.s < q[0].s - 14 && x.s > q[0].s - 60); if (c && !viu) { viu = 1; } if (viu && viu < 60 * 8) { viu++; for (const e of q) e.lat += (1.9 - e.lat) * 0.02; if (c?.passa?.fase === 'indo' && viu > 200) fora++; } else if (!t.cars.some((x) => x.way > 0 && x.s > q[0].s - 40 && x.s < q[0].s + 25 && lat(x) < 0.5)) for (const e of q) e.lat += (-1.9 - e.lat) * 0.02; return 14; });
      if (viu) { tent++; if (!fora || t.conta.desistiu) des++; } if (r4.bate > 0.1 && viu) { des--; console.log('     bateu:', nota(r4)); }
    }
    check('jogador fecha a esquerda: desistem sem bater', tent > 2 && des === tent, `${des} de ${tent}`);
    // 5. de noite
    const t5 = novo(4000); t5.noite = 1; let alto = 0, baixo = 0, erra = 0, pisca = 0;
    const p5 = corpo(4000, 20); roda(t5, p5, 200, 20, (t) => { t5.farolAlto = t > 100; for (const c of t5.cars) if (c.way < 0 && c.s > p5[0].s) { const d = c.s - p5[0].s; if (c.alto) { alto++; if (d < 200) erra++; } else if (d < 200) baixo++; if (t > 100 && c.lampejo > 0) pisca++; } return 20; });
    check('de noite: alto longe, baixo perto', alto > 100 && baixo > 100 && !erra, `${alto} ${baixo} ${erra}`);
    check('jogador no alto leva sinal de luz', pisca > 60, `${pisca}`);
    // 6. comboio de quatro caminhões com vaga de 30 m entre eles: ninguém entra no meio
    const t6 = novo(6000); const cc = [0, 1, 2, 3].flatMap((k) => corpo(6000 - k * 48, 16)); let meio = 0;
    const r6 = roda(t6, cc, 700, 16, () => { for (const c of t6.cars) if (c.way > 0 && Math.abs(lat(c) + 1.9) < 0.8 && c.s < cc[0].s && c.s > cc[6].s) meio += DT; return 16; });
    check('ninguém se mete no comboio', meio < 0.1 && r6.bate < 0.05, `${meio.toFixed(1)} s; ${JSON.stringify(t6.conta)} ${nota(r6)}`);
    // 7. pista larga (lógica pronta, sem trecho marcado na largura da pista)
    const t7 = novo(5000, 15, () => 2); t7.cars.forEach((c) => { c.off = -c.way * 3.6; }); let dir = 0, esq = 0;
    const p7 = corpo(5000, 17, -5.5); const r7 = roda(t7, p7, 300, 17, () => { for (const c of t7.cars) if (Math.abs(c.off) > 3) dir++; else if (Math.abs(c.off) < 0.6) esq++; return 17; });
    check('pista larga: lenta à direita, passam pela esquerda, ninguém na contramão', dir > esq * 2 && esq > 100 && t7.conta.passou > 2 && r7.bate < 0.05 && t7.cars.every((c) => lat(c) * c.way < 0.1), `${dir} ${esq} ${JSON.stringify(t7.conta)} ${nota(r7)}`);
    // 8. mesma semente, mesmo trânsito
    const A = novo(1000), B = novo(1000); roda(A, corpo(1000, 19), 120, 19); roda(B, corpo(1000, 19), 120, 19);
    check('mesma semente e mesmo caminho: trânsito idêntico', A.cars.every((c, i) => c.s === B.cars[i].s && c.off === B.cars[i].off));
  }
  if (MODE === 'sinistro') await (await import('./estrada-sim-sinistro.mjs')).default({ M, road, check, corpo, nota, lat, DT });
  if (MODE === 'universo') await (await import('./estrada-sim-universo.mjs')).default({ M, road, check, corpo, DT });
}

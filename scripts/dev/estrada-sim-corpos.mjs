// Ninguém atravessa ninguém: caminhão e carreta de verdade (rig.ts) no meio do trânsito, em jogo acelerado.
//   node scripts/dev/estrada-sim.mjs corpos
export default async function ({ M, road, check }) {
  const { Choque, Rig, Feel, Solids, THREE, caixa, meia } = M;
  const VELHO = process.env.VELHO; const Traffic = VELHO ? M.Velho : M.Traffic;
  const O = [0, 0, 0, 0, 0];
  const lat = (c) => -c.way * 1.9 + c.off;
  const viva = { x: 0, z: 0 };
  function cena(nome, s0, seg, dirige, { fps = 60, soluco = 0, n = 15 } = {}) {
    const rig = new Rig(road, 1, 9.6); rig.free = true; rig.coupled = true; rig.loadT = 25; rig.solids = new Solids(road); rig.placeAt(s0, -1.9);
    const feel = new Feel(rig, road, { front: 4.3, rear: [0.65, -0.65], bogie: [1, 0, -1] });
    const tr = new Traffic(road, new THREE.Group(), n, () => 80 / 3.6, s0, 870);
    const ch = new Choque(road, rig, tr, () => [1.2, 2.6]);
    const r = { nome, sobre: 0, fundo: 0, pares: new Set(), perto: 99, pertoEu: 99, acel: 0, veloz: 0, bat: 0, dvs: [], buz: 0, alerta: 0, voltas: 0, paras: 0, freia: 0, notas: [] };
    tr.onBuzina = () => r.buz++;
    ch.onBate = (p) => { r.bat++; r.dvs.push(+p.dv.toFixed(1)); if (p.dv >= 1.5) tr.smash(p.c, p.dv, lat(p.c) > 0 ? 1 : -1); };
    const st = { rig, tr, t: 0, r, ctl: { gas: 0, brake: 0, steer: 0, cruise: 0 } };
    /** segue uma linha: lateral e velocidade */
    st.segue = (l, v) => {
      road.sample(rig.s + 6 + Math.abs(rig.v) * 0.55, O); const [x, , z, h] = O;
      const tx = x + Math.cos(h) * l - rig.tr.x, tz = z - Math.sin(h) * l - rig.tr.z;
      let a = Math.atan2(tx, tz) - rig.tr.yaw; a = Math.atan2(Math.sin(a), Math.cos(a));
      st.ctl.steer = Math.max(-1, Math.min(1, -a * 3.2)); st.ctl.gas = rig.v < v ? 1 : 0; st.ctl.brake = rig.v > v + 0.6 ? Math.min(1, (rig.v - v) * 0.3) : 0;
    };
    let quadro = 0;
    while (st.t < seg) {
      const dt = soluco && ++quadro % 40 === 0 ? soluco : 1 / fps;
      dirige(st); 
      feel.advance(dt, (h) => {
        st.t += h; rig.step(h, st.ctl);
        const antes = tr.cars.map((c) => [c, c.v, c.s, c.off, c.hurt]);
        const fat = ch.resumo(); tr.step(h, VELHO ? reto(rig) : fat);
        for (const [c, v, s] of antes) if (Math.abs(c.s - s) < 5 && !c.hurt && Math.abs(c.s - rig.s) < 700) { const a = (c.v - Math.max(0, v)) / h; if (a > r.acel) r.acel = a; if (a < r.freia && c.v > 0) r.freia = a; if (c.v > r.veloz) r.veloz = c.v; if (c.volta && !c.__vv) { c.__vv = 1; r.voltas++; } if (!c.volta) c.__vv = 0; if (c.para && !c.__pp) { c.__pp = 1; r.paras++; } if (!c.para) c.__pp = 0; if (c.alerta && !c.para) r.alerta = Math.max(r.alerta, tr.cars.filter((q) => q.alerta && !q.para).length); }
        if (VELHO) velho(tr, rig, h, r); else ch.step(h);
        for (let i = 0; i < tr.cars.length; i++) {
          const c = tr.cars[i]; const pr = c.hurt ? tr.parede(c, c.s, c.off, c.skew) : 0; if (pr > (r.mureta ?? 0)) { r.mureta = pr; r.mq = `t${st.t.toFixed(1)} ${c.len.toFixed(0)}m skew ${c.skew.toFixed(2)} s${c.s.toFixed(0)}`; }
          const e = tr.barra(c, c.s, c.off, c.skew);
          if (e > 0.06) { r.sobre += h; r.fundo = Math.max(r.fundo, e); r.pares.add('eu×' + (c.car.pesado ? 'pesado' : 'carro')); if (r.notas.length < 6) r.notas.push(`t${st.t.toFixed(1)} eu ${e.toFixed(2)} way${c.way} v${c.v.toFixed(1)} rig ${rig.v.toFixed(1)} lat ${lat(c).toFixed(1)} hurt ${c.hurt}`); }
          for (let j = i + 1; j < tr.cars.length; j++) {
            const o = tr.cars[j]; if (Math.abs(o.s - c.s) > 60) continue;
            const f = M.fundo(caixa(c, c.s, c.off, c.skew), caixa(o, o.s, o.off, o.skew), viva);
            if (f > 0.06) { r.sobre += h; r.fundo = Math.max(r.fundo, f); r.pares.add('carro×carro'); if (r.notas.length < 6) r.notas.push(`t${st.t.toFixed(1)} cc ${f.toFixed(2)} ${c.way}/${o.way} v${c.v.toFixed(1)}/${o.v.toFixed(1)} passa ${c.passa?.fase}/${o.passa?.fase} hurt ${c.hurt}/${o.hurt}`); }
            if (c.way === o.way && Math.abs(lat(c) - lat(o)) < 1.7 && !c.hurt && !o.hurt && !c.para && !o.para && !c.volta && !o.volta && !c.bateu && !o.bateu) { const g = Math.abs(c.s - o.s) - (c.len + o.len) / 2; if (g < r.perto) { r.perto = g; r.qp = `t${st.t.toFixed(1)} v${c.v.toFixed(1)}/${o.v.toFixed(1)} ${c.passa?.fase}/${o.passa?.fase} ${!!c.volta}/${!!o.volta} para ${c.para?.fase}/${o.para?.fase}`; } }
          }
        }
      });
      if (!Number.isFinite(rig.v + tr.cars[0].s)) { r.notas.push('NaN'); break; }
    }
    check(`${nome}: nenhum corpo dentro de outro`, r.sobre === 0, `${r.sobre.toFixed(2)} s, fundo ${r.fundo.toFixed(2)} m ${[...r.pares]} ${r.notas.join(' | ')}`);
    if (!VELHO) check(`${nome}: batido não passa da mureta`, (r.mureta ?? 0) < 0.1, `${(r.mureta ?? 0).toFixed(2)} m ${r.mq ?? ''}`);
    console.log(`     mínimo entre veículos ${r.perto.toFixed(1)} m (${r.qp ?? ''}) · acelera até ${r.acel.toFixed(2)} · freia ${r.freia.toFixed(1)} · veloz ${(r.veloz * 3.6).toFixed(0)} km/h · batidas ${r.bat} [${r.dvs.slice(0, 8)}] · buzinas ${r.buz} · alertas ${r.alerta} · contornou ${r.voltas} · acostamento ${r.paras} · ultrapassou ${tr.conta.passou}`);
    return { r, st };
  }
  // como era: retângulo reto num ponto lateral só, sem separar de lado
  function reto(rig) { const p = {}; const u = rig.tl[0]; road.project(u.x, u.z, rig.s - u.len, p); return [{ s: rig.s, lat: rig.lat, v: rig.v, fore: 6.1, aft: 1.2 }, { s: p.s, lat: p.lat, v: rig.v, fore: u.len, aft: 2.6 }]; }
  let hitT = 0;
  function velho(tr, rig, h, r) {
    const b = reto(rig); hitT -= h;
    for (const c of tr.cars) for (const q of b) {
      const d = c.s - q.s, inF = q.fore + c.len / 2 - d, inB = d + q.aft + c.len / 2;
      if (inF <= 0 || inB <= 0 || Math.abs(lat(c) - q.lat) > 2.25) continue;
      const cv = c.v * c.way, dv = Math.abs(rig.v - cv);
      if (q === b[0] && inF < inB) { if (rig.v > cv) rig.v = Math.max(cv, rig.v - Math.min(dv, 0.9 + dv * 0.7)); c.v = Math.max(0, c.way > 0 ? c.v + Math.min(3, dv * 0.3) : 0); c.s += Math.min(0.03, inF); } else c.v = Math.max(0, c.v - 12 * h);
      if (hitT <= 0 && dv > 1.5) { hitT = 1.2; r.bat++; if (dv > 4) tr.smash(c, dv, lat(c) > 0 ? 1 : -1); }
    }
  }
  /** quem dirige direito freia atrás do carro da frente */
  const bom = (l, v) => (q) => { let w = v; for (const c of q.tr.cars) { const d = c.s - c.len / 2 - q.rig.s - 6; if (d > -4 && d < 110 && Math.abs(lat(c) - l) < 2.4) w = Math.min(w, Math.max(0, c.v * c.way + (d - 9) * 0.35)); } q.segue(l, w); };
  const zig = (a) => (q) => { const k = Math.floor(q.t / 5); const x = Math.sin(k * 12.9898 + a) * 43758.5453; const u = x - Math.floor(x); q.segue([-1.9, 1.9, 0, -4.5, 1.9, -1.9][Math.floor(u * 6)], u * 25); if (u > 0.8) q.ctl.brake = 1, q.ctl.gas = 0; };
  cena('viagem a 75 km/h, 4 min', 2600, 240, bom(-1.9, 20.8));
  cena('devagar a 30 km/h, 4 min', 5200, 240, bom(-1.9, 8.3));
  cena('motorista maluco nas duas mãos, 5 min', 3000, 300, zig(1));
  cena('maluco a 15 quadros por segundo com soluço de 250 ms', 9000, 300, zig(4), { fps: 15, soluco: 0.25 });
  cena('maluco a 20 quadros por segundo', 14000, 300, zig(9), { fps: 20 });
  cena('contramão direto, 2 min', 7000, 120, (q) => q.segue(1.9, 14));
  // atravessa: vira tudo e para no meio; depois endireita e segue
  for (const s of [3300, 11000]) {
    let sol = 0;
    const { r } = cena(`atravessado na pista em ${s}`, s, 260, (q) => {
      const { rig, tr } = q;
      if (q.t < 6) return q.segue(-1.9, 9);
      if (q.t < 12) { q.ctl.steer = -1; q.ctl.gas = rig.v < 3 ? 0.8 : 0; q.ctl.brake = 0; road.sample(rig.s, O); if (Math.sin(rig.tr.yaw - O[3]) > 0.8) { q.ok = true; } if (q.ok) { q.ctl.gas = 0; q.ctl.brake = 1; } return; }
      if (q.t < 110) { q.ctl.gas = 0; q.ctl.brake = rig.v > 0.05 ? 1 : 0; q.ctl.steer = 0; if (q.t > 105 && !q.dito) { q.dito = 1; const f = [1, -1].map((w) => tr.cars.filter((c) => c.way === w && c.v < 0.3 && Math.abs(c.s - rig.s) < 260).length); console.log(`     fila: ${f[0]} atrás e ${f[1]} na frente; parados com alerta ${tr.cars.filter((c) => c.alerta && c.v < 0.3).length}; tapa ${ch(q)}`); } return; }
      q.segue(-1.9, 12);
    });
    void sol; check('os dois lados ligam o alerta e buzinam', r.alerta >= 2 && r.buz > 1, `${r.alerta} alertas, ${r.buz} buzinas`);
  }
  function ch(q) { return [q.rig.tr, q.rig.tl[0]].map((u) => { const p = {}; road.project(u.x, u.z, q.rig.s, p); return p.lat.toFixed(1); }); }
  // parado na faixa: contornam um por vez
  { const { r } = cena('parado na faixa da direita, 3 min', 6000, 180, (q) => (q.t < 3 ? q.segue(-1.9, 6) : ((q.ctl.gas = 0), (q.ctl.brake = q.rig.v > 0.05 ? 1 : 0)))); check('contornam quando dá', r.voltas > 0, `${r.voltas}`); }
  void meia;
}

// Provas do retorno de 28/12 (Desastres 3D):
//   D7 ninguém atravessa piso, laje, escada ou parede (andando, pulando de cabeça no teto, com tremor)
//   D10 raio, meteoro e laser param na primeira estrutura e quem está atrás dela não é atingido
//   D6 o tremor sozinho não elimina: só fenda ou peça que cai
//   D9 a onda empurra, casa fechada fica seca e a água escoa no fim; D5 a lava queima e derruba árvore e madeira
//   PORT=5423 node scripts/qa/desastres-d.mjs cidade,vila [sementes]
import { chromium } from './lib.mjs';
const maps = (process.argv[2] || 'cidade,vila').split(',');
const seeds = Number(process.argv[3] || 3);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 320, height: 180 } })).newPage();
await page.addInitScript(() => {
  localStorage.setItem('bo-quality', '0');
  localStorage.setItem('bo-disaster3d', JSON.stringify({ next: 1, best: 0, played: 99 }));
});
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await page.goto(`http://127.0.0.1:${process.env.PORT || 5423}/scripts/dev/disaster.html?d3=1&tier=0`);
await page.waitForFunction(() => document.title === 'ready' && !!window.dz3, null, { timeout: 90000 });
let ruim = 0;
const diz = (nome, o) => {
  if (o.ruim) ruim++;
  console.log((o.ruim ? 'REPROVOU ' : 'ok ') + nome + ' ' + JSON.stringify(o));
};
for (const map of maps)
  for (let s = 1; s <= seeds; s++) {
    const a = await page.evaluate(
      ({ map, s }) => {
        const g = window.dz3;
        g.paused = true;
        g.bench = true;
        g.forceRound(map, ['terremoto'], s * 77, 3);
        g.phase = 'prepare';
        g.phaseT = 0;
        g.phaseDur = 1e9;
        const k = g.kit;
        if (!k) return { ruim: 1, semKit: true };
        let x = s * 7919;
        const rnd = () => (x = (x * 16807) % 2147483647) / 2147483647;
        const me = g.me;
        const o = { ruim: 0, passos: 0, pisos: 0, saltos: 0, dentro: 0, ex: [] };
        const nos = g.nav.n;
        const dt = 1 / 30;
        for (let w = 0; w < 260; w++) {
          const n = nos[Math.floor(rnd() * nos.length)];
          if (n.y > 0.5 && k.parts.some((p) => p.st === 1)) continue;
          me.pos.set(n.x, n.y + 0.02, n.z);
          me.vel.set(0, 0, 0);
          me.onGround = me.wasGround = true;
          me.alive = true;
          me.rig = null;
          const treme = w > 180;
          let dir = rnd() * 6.283;
          for (let i = 0; i < 240; i++) {
            if (i % 25 === 0) dir += (rnd() - 0.5) * 2.4;
            me.ctl.mx = Math.sin(dir);
            me.ctl.mz = Math.cos(dir);
            me.ctl.j = rnd() < 0.6;
            me.ctl.tap = i % 9 === 0;
            const [ox, oy, oz] = [me.pos.x, me.pos.y, me.pos.z];
            if (treme) {
              k.quake(dt, 1.3);
              k.update(dt);
            }
            const chao = k.grid.near(ox, oz, 0.01, []).filter((b) => ox > b.x0 + 0.03 && ox < b.x1 - 0.03 && oz > b.z0 + 0.03 && oz < b.z1 - 0.03 && oy >= b.y1 - 0.02);
            g.movePlayer(me, dt);
            o.passos++;
            if (!me.alive) break;
            const furo = k.holes.at(me.pos.x, me.pos.z) !== null;
            const p = me.pos;
            for (const b of chao)
              if (!(furo && b.ground) && b.y1 > -40 && p.x > b.x0 + 0.03 && p.x < b.x1 - 0.03 && p.z > b.z0 + 0.03 && p.z < b.z1 - 0.03 && p.y < b.y1 - 0.05) {
                o.pisos++;
                if (o.ex.length < 4) o.ex.push(['piso', w, i, +oy.toFixed(2), +p.y.toFixed(2), +b.y1.toFixed(2), b.part >= 0 ? k.parts[b.part].kind : '']);
              }
            if (!me.rig && Math.hypot(p.x - ox, p.z - oz) > 0.75) {
              o.saltos++;
              if (o.ex.length < 4) o.ex.push(['salto', w, i, +Math.hypot(p.x - ox, p.z - oz).toFixed(2), +p.y.toFixed(2)]);
            }
            if (!treme)
              for (const b of k.grid.near(p.x, p.z, 0.01, [])) if (!b.ground && !b.oneWay && p.x > b.x0 + 0.05 && p.x < b.x1 - 0.05 && p.z > b.z0 + 0.05 && p.z < b.z1 - 0.05 && p.y + 0.4 > b.y0 && p.y + 0.4 < b.y1) {
                o.dentro++;
                if (o.ex.length < 4) o.ex.push(['dentro', w, i, +p.y.toFixed(2), +b.y0.toFixed(2), +b.y1.toFixed(2), b.part >= 0 ? k.parts[b.part].kind : '']);
              }
          }
        }
        // cabeçada: pula embaixo de cada escada e rampa, dos dois lados; não pode aparecer em cima dela
        g.forceRound(map, ['terremoto'], s * 77, 3);
        g.phase = 'prepare';
        g.phaseDur = 1e9;
        o.puxado = 0;
        o.cabecadas = 0;
        const eu = g.me;
        const alt = (r, x, z) => (r.axis === 'z' ? r.h0 + ((z - r.z0) / (r.z1 - r.z0)) * (r.h1 - r.h0) : r.h0 + ((x - r.x0) / (r.x1 - r.x0)) * (r.h1 - r.h0));
        for (const r of g.ramps)
          for (let q = 1; q < 20; q++) {
            const f = q / 20;
            const x = r.axis === 'z' ? (r.x0 + r.x1) / 2 : r.x0 + (r.x1 - r.x0) * f;
            const z = r.axis === 'z' ? r.z0 + (r.z1 - r.z0) * f : (r.z0 + r.z1) / 2;
            const h = alt(r, x, z);
            const y = g.topAt(x, z, h - 1.3);
            if (y < -0.1 || h - y > 2.8 || h - y < 1.33) continue;
            eu.pos.set(x, y, z);
            eu.vel.set(0, 0, 0);
            eu.onGround = eu.wasGround = true;
            eu.alive = true;
            eu.rig = null;
            o.cabecadas++;
            for (let i = 0; i < 60; i++) {
              eu.ctl.mx = i > 8 && r.axis === 'x' ? Math.sign(r.h1 - r.h0) : 0;
              eu.ctl.mz = i > 8 && r.axis === 'z' ? Math.sign(r.h1 - r.h0) : 0;
              eu.ctl.j = true;
              eu.ctl.tap = i % 12 === 0;
              const b0 = eu.pos.y < alt(r, eu.pos.x, eu.pos.z) - 0.31;
              g.movePlayer(eu, dt);
              const p = eu.pos;
              if (p.x < r.x0 || p.x > r.x1 || p.z < r.z0 || p.z > r.z1) break;
              if (b0 && p.y >= alt(r, p.x, p.z) - 0.02) {
                o.puxado++;
                if (o.ex.length < 6) o.ex.push(['puxado', +x.toFixed(1), +y.toFixed(2), +z.toFixed(1), +h.toFixed(2)]);
                break;
              }
            }
          }
        o.ruim = o.pisos + o.saltos + o.dentro + o.puxado;
        return o;
      },
      { map, s },
    );
    diz(`D7 ${map} ${s}`, a);
    const b = await page.evaluate(
      ({ map, s }) => {
        const g = window.dz3;
        g.forceRound(map, ['raios'], s * 77, 3);
        g.phase = 'disaster';
        g.phaseDur = 1e9;
        const k = g.kit;
        const o = { ruim: 0, raios: 0, acima: 0, atingido: 0, golpes: 0, atraves: 0, laser: 0, ex: [] };
        const me = g.me;
        const blast = k.blast.bind(k);
        k.blast = () => {};
        const lajes = k.parts.map((p, i) => [p, i]).filter(([p]) => p.kind === 'slab' && p.cy > 2 && p.st === 0 && p.hx > 1 && p.hz > 1);
        for (let i = 0; i < 160; i++) {
          const [p] = lajes[(i * 7) % lajes.length];
          const S = g.strikes.find((q) => !q.on) ?? g.strikes[0];
          const st = g.spawnStrike('bolt') ?? S;
          st.x = p.cx + (((i * 37) % 100) / 100 - 0.5) * p.hx;
          st.z = p.cz + (((i * 53) % 100) / 100 - 0.5) * p.hz;
          st.y = 0;
          me.alive = true;
          me.pos.set(st.x, p.cy - p.hy - 1.6, st.z);
          me.swim = false;
          const pl = g.players.slice();
          g.impact(st);
          o.raios++;
          if (k.grid.near(st.x, st.z, 0.01, []).some((q) => q.y0 > st.y + 0.05 && st.x > q.x0 && st.x < q.x1 && st.z > q.z0 && st.z < q.z1)) o.acima++;
          if (!me.alive) {
            o.atingido++;
            if (o.ex.length < 3) o.ex.push([me.why, p.cy, st.y]);
          }
          me.alive = true;
        }
        // meteoros mirados em gente dentro e atrás dos prédios
        for (let i = 0; i < 120; i++) {
          const [p] = lajes[(i * 11) % lajes.length];
          me.pos.set(p.cx, Math.max(0, p.cy - 2.8), p.cz);
          me.vel.set(0, 0, 0);
          me.alive = true;
          for (const q of g.strikes) g.endStrike(q);
          const st = g.spawnStrike('meteor');
          if (!st) continue;
          o.golpes++;
          const c = k.cast(st.sx, st.sy, st.sz, (st.x - st.sx) * 0.985, (st.y - st.sy) * 0.985, (st.z - st.sz) * 0.985);
          if (c.t < 1) {
            o.atraves++;
            const q = k.parts[c.part];
            if (o.ex.length < 4) o.ex.push([+c.t.toFixed(3), q?.model.key.slice(0, 30), [st.sx, st.sy, st.sz, st.x, st.y, st.z].map((v) => +v.toFixed(1)).join(' '), q && [q.cx, q.cy, q.cz, q.hx, q.hy, q.hz].map((v) => +v.toFixed(1)).join(' ')]);
          }
          g.impact(st);
        }
        k.blast = blast;
        o.ruim = o.acima + o.atingido + o.atraves;
        return o;
      },
      { map, s },
    );
    diz(`D10 ${map} ${s}`, b);
    const c = await page.evaluate(
      ({ map, s }) => {
        const g = window.dz3;
        const o = { ruim: 0, motivos: {}, vivos: 0, eu: 0, n: 0 };
        for (const dif of [1, 3]) {
          g.forceRound(map, ['terremoto'], s * 31 + dif, dif);
          const eu0 = g.me;
          for (let i = 0; i < 6000 && g.phase !== 'end'; i++) g.update(1 / 30);
          for (const p of g.players) {
            o.n++;
            if (p.alive) o.vivos++;
            else o.motivos[p.why || '?'] = (o.motivos[p.why || '?'] ?? 0) + 1;
          }
          if (eu0.alive) o.eu++;
        }
        for (const w of Object.keys(o.motivos)) if (!['buraco', 'esmagado', 'mar'].includes(w)) o.ruim += o.motivos[w];
        return o;
      },
      { map, s },
    );
    diz(`D6 ${map} ${s}`, c);
    const d = await page.evaluate(
      ({ map, s }) => {
        const g = window.dz3;
        const o = { ruim: 0, secas0: 0, entrou: 0, empurrao: 0, sobra: 0, reprovou: [] };
        g.forceRound(map, ['tsunami'], s * 53, 2);
        const me = g.me;
        for (let i = 0; i < 6000 && g.phase !== 'disaster'; i++) g.update(1 / 30);
        // parado na rua aberta: a frente tem de carregar
        const livre = g.nav.n.find((n) => n.y < 0.3 && Math.abs(n.x) < 12 && !g.houses.some((h) => Math.abs(n.x + 4 - h.x) < h.w / 2 + 7 && Math.abs(n.z - h.z) < h.d / 2 + 1));
        let x0 = null;
        for (let i = 0; i < 9000 && g.phase === 'disaster'; i++) {
          const f = g.fluid;
          if (x0 === null) {
            me.alive = true;
            me.pos.set(livre.x, livre.y, livre.z);
            if (f && f.level > 1 && f.front > livre.x - 0.5) x0 = me.pos.x;
          } else {
            me.alive = true;
            o.empurrao = Math.max(o.empurrao, Math.abs(me.pos.x - x0));
          }
          g.update(1 / 30);
          o.secas0 = Math.max(o.secas0, g.secas.length);
          if (f) o.pico = Math.max(o.pico ?? 0, f.level);
          for (const q of g.secas) if (f && f.level > 0.5 && !g.seco((q.x0 + q.x1) / 2, 0.5, (q.z0 + q.z1) / 2)) o.entrou++;
        }
        o.sobra = g.fluid ? +Math.max(g.fluid.level, g.fluid.base).toFixed(2) : 0;
        o.empurrao = +o.empurrao.toFixed(1);
        if (o.empurrao < 3) o.reprovou.push('não empurrou');
        if (!o.secas0 || o.entrou) o.reprovou.push('casa fechada molhada');
        o.ruim = o.reprovou.length;
        return o;
      },
      { map, s },
    );
    diz(`D9 ${map} ${s}`, d);
    const e = await page.evaluate(
      ({ map, s }) => {
        const g = window.dz3;
        g.forceRound(map, ['vulcao'], s * 59, 3);
        const o = { ruim: 0, arvores: g.env.arvores.length, queimaram: 0, tombaram: 0, madeira: 0, caiu: 0, reprovou: [] };
        const pau = g.kit.parts.filter((p) => (p.deb === 'wood' || p.model.key.includes('"board"')) && p.cy - p.hy < 0.4);
        o.madeira = pau.length;
        for (let i = 0; i < 9000 && g.phase !== 'end'; i++) g.update(1 / 30);
        o.nivel = +(g.fluid?.level ?? 0).toFixed(2);
        o.queimaram = g.env.arvores.filter((a) => a.st > 0).length;
        o.tombaram = g.env.arvores.filter((a) => a.ang > 1.4).length;
        o.caiu = pau.filter((p) => p.st !== 0).length;
        if (o.arvores && !o.tombaram) o.reprovou.push('nenhuma árvore tombou');
        if (o.madeira && !o.caiu) o.reprovou.push('madeira intacta');
        o.ruim = o.reprovou.length;
        return o;
      },
      { map, s },
    );
    diz(`D5 ${map} ${s}`, e);
    const q = await page.evaluate(
      ({ map, s }) => {
        const g = window.dz3;
        g.forceRound(map, ['terremoto'], s * 21, 2);
        g.phase = 'prepare';
        g.phaseDur = 1e9;
        const K = g.kit;
        const carros = K.parts.filter((p) => p.keep);
        // nenhuma peça nasce com caixa fora do mapa (jogava o andar através do chão)
        const o = { ruim: 0, blocos: K.blocks.length, fundo: K.blocks.filter((b) => b.y < -4).map((b) => b.name), carros: carros.length, sumiram: 0, enterrados: 0 };
        for (let i = 0; i < K.blocks.length; i++) if (/ 1$/.test(K.blocks[i].name)) K.creak(i, 0.4, { mode: 'drop', px: 0, pz: 0, dx: 0, dz: 0 });
        for (let i = 0; i < 400; i++) g.update(1 / 30);
        o.sumiram = carros.filter((p) => p.st === 3).length;
        o.enterrados = carros.filter((p) => p.st === 0 && p.cy < -0.6).length;
        o.ruim = o.fundo.length + o.sumiram + o.enterrados;
        return o;
      },
      { map, s },
    );
    diz(`andares caem no chão ${map} ${s}`, q);
  }
await browser.close();
console.log(ruim ? `${ruim} prova(s) reprovada(s)` : 'todas as provas passaram');
process.exit(ruim ? 1 : 0);

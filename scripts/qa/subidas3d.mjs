// Robô das subidas do "Desastres" 3D: sobe (e desce) TODA escada, rampa e degrau de TODO mapa, em 1ª e 3ª pessoa,
// pelos mesmos comandos do jogador (câmera + "para a frente" + pulo), também torto e fora do centro.
//   node scripts/qa/subidas3d.mjs [url do disaster.html de desenvolvimento] [mapas,separados] [sementes]
import { chromium } from './lib.mjs';
const BASE = process.argv[2] || 'http://127.0.0.1:5423/scripts/dev/disaster.html?d3=1&tier=0';
const ONLY = process.argv[3] || '';
const SEEDS = Number(process.argv[4] || 2);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 320, height: 180 } });
await ctx.addInitScript(() => {
  localStorage.setItem('bo-quality', '0');
  localStorage.setItem('bo-disaster3d', JSON.stringify({ next: 1, best: 0, played: 99 }));
});
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await page.goto(BASE);
await page.waitForFunction(() => document.title === 'ready' && !!window.dz3, null, { timeout: 90000 });
const maps = ONLY ? ONLY.split(',') : await page.evaluate(() => window.dz3.mapIds());
let bad = 0;
let total = 0;
for (const map of maps) {
  const r = await page.evaluate(
    ({ map, SEEDS }) => {
      const g = window.dz3;
      g.paused = true;
      g.bench = true;
      const fails = [];
      let n = 0;
      const S = 1 / 60;
      const walk = (path, skew) => {
        const me = g.me;
        let i = 1;
        let t = 0;
        let still = 0;
        let preso = 0; // encostado sem sair do lugar: o jogador acerta a mira (até 4 vezes)
        let voltas = 0;
        let px = me.pos.x;
        let py = me.pos.y;
        let pz = me.pos.z;
        let [ax, az] = [px, pz];
        while (i < path.length && t < 14 * path.length) {
          const w = path[i];
          const dx = w.x - me.pos.x;
          const dz = w.z - me.pos.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.5 && Math.abs(me.pos.y - w.y) < 0.2 && (me.onGround || i < path.length - 1)) {
            i++;
            continue;
          }
          g.yaw = Math.atan2(dx, dz) + skew;
          g.keys.clear();
          g.keys.add('KeyW');
          still = Math.hypot(me.pos.x - px, me.pos.y - py, me.pos.z - pz) < 0.01 ? still + S : 0;
          px = me.pos.x;
          py = me.pos.y;
          pz = me.pos.z;
          const embaixo = d < 0.8 && Math.abs(me.pos.y - w.y) > 0.6 && Math.abs(me.pos.y - w.y) - 1.1 < 3; // rodando embaixo (ou em cima) do ponto
          preso = embaixo || Math.abs(me.pos.x - ax) + Math.abs(me.pos.z - az) < 0.25 ? preso + S : 0;
          if (!preso) [ax, az] = [me.pos.x, me.pos.z];
          if (preso > 1.2 && voltas < 4 && me.onGround) {
            voltas++;
            skew = 0;
            preso = 0;
            // caiu para o andar de baixo ou passou da boca da escada: volta ao último ponto da altura em que está
            let k = i;
            while (k > 0 && Math.abs(path[k].y - me.pos.y) > 0.3) k--;
            // já voltou e continua preso: dá a volta por um ponto antes
            if (voltas > 1 && k > 1) k--;
            i = Math.max(1, k);
            if (g.__log) g.__log.push([voltas, i, +t.toFixed(1), +me.pos.x.toFixed(2), +me.pos.y.toFixed(2), +me.pos.z.toFixed(2)]);
          }
          if (still > 0.15 && me.onGround) {
            g.jumpTap = true;
            still = 0;
          }
          g.phase = 'prepare';
          g.phaseT = 0;
          g.phaseDur = 1e9;
          g.update(S);
          t += S;
          if (!me.alive) return `morreu no ponto ${i} t=${t.toFixed(1)}`;
        }
        g.keys.clear();
        const nm = (q) => (q.part !== undefined && g.kit ? g.kit.parts[q.part].model.key.slice(0, 26) : 'estático');
        const o = path[Math.min(i, path.length - 1)];
        const [fx, fz] = [me.pos.x + 0.15 * Math.sign(o.x - me.pos.x), me.pos.z + 0.15 * Math.sign(o.z - me.pos.z)];
        const quem = g.near(fx, fz, 0.34, []).filter((q) => !q.ground && !q.oneWay && q.y1 > me.pos.y + 0.05 && q.y0 < me.pos.y + 1.1).map(nm).join(' + ') + (g.underRamp(fx, me.pos.y, fz, true) ? ' + escada' : '');
        return i >= path.length ? '' : `[${quem}] parou no ponto ${i} em (${me.pos.x.toFixed(2)}, ${me.pos.y.toFixed(2)}, ${me.pos.z.toFixed(2)}) queria (${path[i].x.toFixed(2)}, ${path[i].y.toFixed(2)}, ${path[i].z.toFixed(2)})`;
      };
      for (let s = 0; s < SEEDS; s++) {
        g.forceRound(map, ['terremoto'], 4242 + s * 517, 1 + s * 2);
        g.players.length = 1;
        for (const c of g.climbs)
          for (const cam of ['fp', 'tp'])
            for (const [skew, off] of [[0, 0], [0.3, 0.25], [-0.3, -0.25]]) {
              n++;
              g.cv.mode = cam;
              const a = c.path[0];
              const b = c.path[1];
              const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
              const place = (p, o) => {
                g.me.pos.set(p.x - ((b.z - a.z) / l) * o, p.y + 0.02, p.z + ((b.x - a.x) / l) * o);
                g.me.vel.set(0, 0, 0);
                g.me.climbing = false;
                g.me.mount = 0;
                g.me.alive = true;
              };
              g.__log = [];
              place(a, off);
              let e = walk(c.path, skew);
              if (e) fails.push(`s${s} ${c.name} ${cam} torto=${skew} SUBIR: ${e} voltas=${JSON.stringify(g.__log)}`);
              else if (!c.up) {
                e = walk([...c.path].reverse(), 0);
                if (e) fails.push(`s${s} ${c.name} ${cam} DESCER: ${e}`);
              }
            }
      }
      return { n, fails, climbs: g.climbs.map((c) => c.name) };
    },
    { map, SEEDS },
  );
  total += r.n;
  bad += r.fails.length;
  console.log(`${r.fails.length ? 'FALHOU' : 'ok    '} ${map.padEnd(10)} ${String(r.climbs.length).padStart(2)} subidas, ${r.n} tentativas, ${r.fails.length} falhas`);
  for (const f of r.fails.slice(0, 40)) console.log('   ', f);
}
console.log(bad ? `REPROVADO: ${bad} de ${total}` : `APROVADO: ${total} tentativas`);
await browser.close();
process.exit(bad ? 1 : 0);

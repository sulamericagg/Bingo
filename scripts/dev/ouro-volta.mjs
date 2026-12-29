// Frete salvo: pega um frete, para no meio da estrada, FECHA a página de repente e volta. Confere carga, dano, combustível,
// sujeira, desgaste, hora e lugar; depois entrega e confere a conta (gorjeta de caminhão limpo, multa de placa, parcela de multa).
//   node scripts/dev/ouro-volta.mjs <pasta> [url]   VISTA=915x412 · SUJO=0..1 (sujeira na chegada) · MULTA=valor devido
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , dir, url = 'http://127.0.0.1:5430/'] = process.argv;
mkdirSync(dir, { recursive: true });
const E = process.env;
const [W, H] = (E.VISTA ?? '915x412').split('x').map(Number);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let nok = 0;
const ok = (n, v, d = '') => { if (!v) nok++; console.log(`${v ? '✓' : '✗'} ${n}${d ? ' · ' + d : ''}`); };
try {
  const cx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'pt-BR' });
  await cx.addInitScript((VER) => {
    localStorage.setItem('bo-quality', '1');
    localStorage.setItem('bo-quality-detect', JSON.stringify({ v: VER, tier: 1, at: Date.now() }));
    addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '.ads-dbg,.ob-root,.bo-intro,.gfxc{display:none!important}'; document.head.appendChild(s); });
    window.WebSocket = class extends EventTarget { send() {} close() {} };
  }, JSON.parse(readFileSync('package.json')).version);
  const open = async () => {
    const p = await cx.newPage();
    p.on('pageerror', (e) => ok('sem erro na página', false, e.message.slice(0, 300)));
    await p.goto(url + '?debug&intro=0');
    await p.waitForFunction(() => window.__bloop, null, { timeout: 90000 });
    await p.waitForTimeout(1200);
    await p.evaluate(() => { document.querySelectorAll('.ob-root').forEach((e) => e.remove()); void window.__bloop.launchGame(window.__bloop.listGames().find((g) => g.id === 'ouro')); });
    await p.waitForFunction(() => window.__ouro && document.querySelector('.ot-root .sm-play'), null, { timeout: 200000 });
    await p.waitForTimeout(600);
    await p.evaluate(() => document.querySelector('.ot-root .sm-play').click());
    return p;
  };
  const read = (p) => p.evaluate(() => { const o = window.__ouro, d = o.drive, f = o.sv.fleet[o.sv.cur]; return { s: d.rig.s, dano: d.rig.dmg, comb: d.fuel, carga: d.load, job: JSON.stringify(o.job), sec: o.sec, hora: d.hour, chuva: d.rain, sujo: f.dirt, agua: f.wear.agua, motor: f.wear.motor, grana: o.sv.money, est: o.stage, km: Math.round((d.road.L - d.rig.s) / 100) / 10 }; });
  let p = await open();
  await p.waitForFunction(() => window.__ouro.stage === 'patio' && document.querySelector('.oe-row:not(.auc) .oe-take'), null, { timeout: 240000 });
  await p.evaluate(async () => {
    [...document.querySelectorAll('.oe-row:not(.auc)')].filter((e) => !/\d\/6/.test(e.textContent))[0].querySelector('.oe-take').click();
    await new Promise((r) => setTimeout(r, 1500));
    document.querySelector('.oe-go').click();
  });
  await p.waitForFunction(() => window.__ouro.stage === 'dirigir', null, { timeout: 300000 });
  await p.evaluate(async () => {
    const o = window.__ouro, d = o.drive;
    d.rig.placeAt(d.road.L * 0.45, -1.9);
    d.fuel = 0.62;
    d.rig.dmg = 17;
    d.hour = 17.5;
    o.hud.held.gas = true;
    o.speedup = 4;
    await new Promise((r) => setTimeout(r, 9000));
    o.hud.held.gas = false;
    o.speedup = 1;
  });
  await p.waitForTimeout(7500);
  await p.screenshot({ path: `${dir}/volta-1.jpg`, type: 'jpeg', quality: 90 });
  const a = await read(p);
  await p.close({ runBeforeUnload: false });
  p = await open();
  await p.waitForFunction(() => window.__ouro.stage === 'dirigir', null, { timeout: 300000 });
  const c = await read(p);
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${dir}/volta-2.jpg`, type: 'jpeg', quality: 90 });
  const near = (k, tol) => ok(`voltou com ${k} igual`, Math.abs(a[k] - c[k]) <= tol, `${(+a[k]).toFixed(3)} → ${(+c[k]).toFixed(3)}`);
  // o jogo grava a cada 6 s: no máximo 6 s de estrada se perdem
  ok('voltou no mesmo lugar', a.s - c.s >= -5 && a.s - c.s < 170, `${Math.round(a.s)} → ${Math.round(c.s)} m`);
  ok('mesmo frete', a.job === c.job);
  near('carga', 0.02); near('dano', 0.6); near('comb', 0.02); near('sujo', 0.02); near('agua', 0.02); near('motor', 0.6); near('hora', 0.1); near('grana', 0);
  ok('tempo do frete continua', a.sec - c.sec >= -1 && a.sec - c.sec < 8, `${a.sec.toFixed(1)} → ${c.sec.toFixed(1)}`);
  // entrega
  for (const sujo of [Number(E.SUJO ?? 0)]) {
    await p.evaluate(async ([sujo, due]) => {
      const { BAY } = await import('/src/3d/road/bay.ts'), { HALF } = await import('/src/3d/road/road.ts');
      const o = window.__ouro, d = o.drive;
      o.sv.fleet[o.sv.cur].dirt = sujo;
      if (due) o.sv.fines.push({ id: 9, why: 'radar', due, at: 'RS', part: due / 4 });
      d.rig.placeAt(d.road.L + BAY.along, -(HALF + BAY.lat));
      d.rig.v = 0;
      o.hud.held.brake = true;
    }, [sujo, Number(E.MULTA ?? 0)]);
    await p.waitForFunction(() => window.__ouro.arrived, null, { timeout: 60000 }).catch(async () => { await p.screenshot({ path: `${dir}/volta-x.jpg` }); console.log('não chegou', await p.evaluate(() => { const o = window.__ouro, r = o.drive.rig; return JSON.stringify({ s: r.s, L: o.drive.road.L, v: r.v, lat: r.lat, st: o.stage, pausa: o.paused }); })); });
    await p.evaluate(() => window.__ouro.act());
    await p.waitForFunction(() => window.__ouro.stage === 'conta', null, { timeout: 120000 });
    await p.waitForTimeout(1200);
    await p.screenshot({ path: `${dir}/volta-3.jpg`, type: 'jpeg', quality: 90 });
    const r = await p.evaluate(() => ({ txt: document.querySelector('.ot-clip').innerText.replace(/\s+/g, ' '), grana: window.__ouro.sv.money, trip: window.__ouro.sv.trip }));
    ok('recebeu', r.grana > c.grana, `${c.grana} → ${r.grana} · ${r.txt}`);
    ok('viagem encerrada no save', r.trip === null);
  }
  console.log(nok ? `${nok} falha(s)` : 'tudo certo');
} finally {
  await b.close();
}
process.exitCode = nok ? 1 : 0;

// QA do módulo gráfico (src/3d/gfx) pela página dev-gfx.html.
//   npx vite --port 5401 --strictPort            (a demo é página de dev: não entra no vite build)
//   QA_URL=http://127.0.0.1:5401/ node scripts/qa/gfx.mjs [níveis=0,1,2,3] [grupos=sky,clouds,mats,geo,fx,water,post,alt]
// Em cada nível: abre a demo, confere erros de console/shader e gl.getError, tira prints
// (céu em 4 horas, nuvens, materiais, geometria, partículas, água, motion blur) e mede
// chamadas de desenho, triângulos, passes e texturas. Também exercita os caminhos sem
// alvo float (?gfxnofloat) e sem textura 3D (?gfxno3d), e confere o dispose (sem vazamento).
// Sai com código 1 se houver erro. Relatório: <QA_SHOTS>/gfx-report.json + folhas gfx-*.png.
import * as q from './lib.mjs';
import { readFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const tiers = (process.argv[2] || '0,1,2,3').split(',').map(Number);
const groups = (process.argv[3] || 'sky,clouds,mats,geo,fx,water,post,alt').split(',');
const W = 844, H = 390;
mkdirSync(q.SHOTS, { recursive: true });
const BASE = q.URL.replace(/\/?$/, '/') + 'dev-gfx.html';
const TIER_NAME = ['minimo', 'baixo', 'medio', 'alto'];
const report = { url: BASE, size: [W, H], tiers: {}, alt: {}, errors: [] };
const files = {}; // grupo -> [{ label, path }]
const add = (g, label, path) => (files[g] ||= []).push({ label, path });

async function openDemo(query) {
  // abre por conta própria (a `q.open` espera o evento load por no máximo 30 s; com a máquina cheia a demo
  // do nível Alto leva mais que isso só para assar as texturas)
  const b = await q.getBrowser();
  const ctx = await b.newContext({ ...q.PROFILES.land844, locale: 'pt-BR' });
  const page = await ctx.newPage();
  const errs = [];
  const warns = [];
  page.on('console', (m) => {
    const t = m.text();
    if (/GPU stall due to ReadPixels|\[vite\]/.test(t)) return;
    if (m.type() === 'error') errs.push('console.error: ' + t.slice(0, 400));
    else if (m.type() === 'warning') warns.push(t.slice(0, 300));
  });
  page.on('pageerror', (e) => errs.push('PAGEERROR: ' + String(e.stack || e.message).slice(0, 600)));
  await page.goto(`${BASE}?debug&ui=0${query}`, { waitUntil: 'commit', timeout: 120000 });
  await page.waitForFunction(() => window.__gfx && window.__gfx.ready, null, { timeout: 240000 });
  await page.evaluate(() => window.__gfx.freeze(true));
  return { ctx, page, errs, warns };
}
/** Põe hora/clima/vista na hora, avança n quadros e tira o print. */
async function snap(page, name, o = {}) {
  const stats = await page.evaluate((o) => {
    const g = window.__gfx;
    if (o.view) g.setView(o.view);
    if (o.hour != null) g.env.setTime(o.hour, 0);
    if (o.weather) g.env.setWeather(o.weather, 0);
    if (o.fx) g.env.particles.setWeather(o.fx);
    if (o.fire) g.fireSet(...o.fire);
    if (o.road) { g.advance(2); g.roadSet(...o.road); }
    if (o.spray != null) g.mudSpray(o.spray, 40);
    if (o.flow) o.vol = g.flowRun(...o.flow);
    g.seaAmp(o.amp ?? 1);
    g.setSpin(!!o.spin);
    g.advance(o.frames ?? 14, o.dt ?? 1 / 30);
    return g.stats();
  }, o);
  const path = join(q.SHOTS, `gfx-${name}.png`);
  await page.screenshot({ path, timeout: 150000 });
  return { stats, path };
}
const brief = (s) => ({ calls: s.calls, triangles: s.triangles, passes: s.passes, textures: s.textures, geometries: s.geometries, programs: s.programs, clouds: s.clouds, scene: [s.post.width, s.post.height], particles: s.particles, gl: s.gl });

async function runTier(t) {
  const tn = `t${t}`;
  const { ctx, page, errs, warns } = await openDemo(`&tier=${t}&hour=10.5&weather=fair`);
  const R = (report.tiers[t] = { name: TIER_NAME[t], views: {}, errs, warns: warns.slice(0, 12) });
  const take = async (group, label, name, o) => {
    const r = await snap(page, `${tn}-${name}`, o);
    R.views[name] = brief(r.stats);
    add(group, `${TIER_NAME[t]} · ${label}`, r.path);
    add(`tier${t}`, label, r.path);
  };
  R.bakeMs = await page.evaluate(() => Object.values(window.__gfx.pbrBakeMs).reduce((a, b) => a + b, 0));
  if (groups.includes('sky')) {
    await take('sky', '6h20', 'sky-06', { view: 'sky', hour: 6.33, weather: 'fair' });
    await take('sky', '12h', 'sky-12', { view: 'sky', hour: 12, weather: 'fair' });
    await take('sky', '17h50', 'sky-18', { view: 'sky', hour: 17.85, weather: 'fair' });
    await take('sky', '22h30', 'sky-22', { view: 'sky', hour: 22.5, weather: 'clear' });
    await take('sky', 'olhos 13h', 'eye-13', { view: 'eye', hour: 13, weather: 'fair' });
    await take('sky', 'olhos 22h30', 'eye-22', { view: 'eye', hour: 22.5, weather: 'clear' });
  }
  if (groups.includes('clouds')) {
    await take('clouds', 'nublado 15h', 'cl-cloudy', { view: 'sky', hour: 15, weather: 'cloudy', frames: 20 });
    await take('clouds', 'tempestade', 'cl-storm', { view: 'sky', hour: 14, weather: 'storm', frames: 20 });
    await take('clouds', 'pôr do sol nublado', 'cl-sunset', { view: 'sky', hour: 17.6, weather: 'cloudy', frames: 20 });
    await take('clouds', 'neve', 'cl-snow', { view: 'all', hour: 11, weather: 'snow', frames: 40 });
  }
  if (groups.includes('mats')) {
    await take('mats', 'materiais 10h', 'mats', { view: 'mats', hour: 10.5, weather: 'fair' });
    await take('mats', 'close', 'mats-close', { view: 'matsClose', hour: 10.5, weather: 'fair' });
    await take('mats', 'lava', 'mats-lava', { view: 'lava', hour: 18.4, weather: 'fair', frames: 30 });
  }
  if (groups.includes('geo')) {
    await take('geo', 'geometria 15h', 'geo', { view: 'geo', hour: 15.5, weather: 'fair' });
    await take('geo', 'vulcão 17h', 'volcano', { view: 'volcano', hour: 17.2, weather: 'cloudy', frames: 60 });
  }
  if (groups.includes('road')) {
    await take('road', 'asfalto seco 13h, do capô', 'road-dry', { view: 'road', hour: 13, weather: 'fair', road: [0, 0], frames: 8 });
    await take('road', 'asfalto seco, de perto (0,75 m)', 'road-dry-near', { view: 'roadNear', hour: 13, weather: 'fair', road: [0, 0], frames: 8 });
    await take('road', 'asfalto molhado, pôr do sol', 'road-wet', { view: 'road', hour: 17.7, weather: 'fair', road: [1, 0], frames: 8 });
    await take('road', 'molhado de perto, céu com nuvem', 'road-wet-near', { view: 'roadNear', hour: 15, weather: 'cloudy', road: [1, 0], frames: 8 });
    await take('road', 'chuva: poças com pingos', 'road-rain', { view: 'roadLow', hour: 15, weather: 'rain', road: [1, 0], frames: 8 });
    await take('road', 'noite: farol na pista molhada', 'road-night', { view: 'road', hour: 22, weather: 'clear', road: [1, 1], frames: 8 });
    await page.evaluate(() => window.__gfx.roadSet(0, 0));
  }
  if (groups.includes('mud')) {
    await page.evaluate(() => window.__gfx.mudReset());
    await take('mud', 'terra seca, do capô', 'mud-dry', { view: 'mud', hour: 13, weather: 'fair', road: [0, 0], frames: 8 });
    await take('mud', 'terra seca, de perto', 'mud-dry-near', { view: 'mudNear', hour: 13, weather: 'fair', road: [0, 0], frames: 8 });
    await take('mud', 'úmida (0,55): escurece em manchas, sulco sem água', 'mud-damp', { view: 'mud', hour: 15, weather: 'cloudy', road: [0.55, 0], frames: 8 });
    await take('mud', 'molhada (0,8): água no fundo do sulco', 'mud-mid', { view: 'mud', hour: 15, weather: 'cloudy', road: [0.8, 0], frames: 8 });
    await take('mud', 'barral (1,0): sulco cheio, do capô', 'mud-wet', { view: 'mud', hour: 15, weather: 'cloudy', road: [1, 0], frames: 8 });
    await take('mud', 'barral, de perto', 'mud-wet-near', { view: 'mudNear', hour: 15, weather: 'cloudy', road: [1, 0], frames: 8 });
    R.mudDrive = await page.evaluate(() => window.__gfx.mudDrive(26, 2.5));
    console.log('   roda no barral:', JSON.stringify(R.mudDrive));
    await take('mud', 'depois do caminhão: marca nova fora do sulco, patinou no fim', 'mud-marks', { view: 'mud', hour: 15, weather: 'cloudy', road: [1, 0], frames: 8 });
    await take('mud', 'marca nova de perto', 'mud-marks-near', { view: 'mudNear', hour: 15, weather: 'cloudy', road: [1, 0], frames: 8 });
    await take('mud', 'barral na chuva, fim de tarde', 'mud-rain', { view: 'mudNear', hour: 17.4, weather: 'rain', road: [1, 0], frames: 8 });
    await page.evaluate(() => window.__gfx.mudReset());
    await take('mud', 'seca com poeira da roda', 'mud-dust', { view: 'mud', hour: 13, weather: 'fair', road: [0, 0], spray: 0, frames: 10 });
    await page.evaluate(() => window.__gfx.roadSet(0, 0));
  }
  if (groups.includes('mudcost')) {
    await page.evaluate(() => { const g = window.__gfx; g.setView('mud'); g.env.setTime(15, 0); g.env.setWeather('cloudy', 0); g.roadSet(1, 0); g.mudDrive(26, 1); g.advance(4); });
    R.mudCost = await page.evaluate(() => window.__gfx.mudCost(30));
    console.log('   custo do barro (ms por quadro, vista mud):', JSON.stringify(R.mudCost));
    await page.evaluate(() => { window.__gfx.mudReset(); window.__gfx.roadSet(0, 0); });
  }
  if (groups.includes('surf')) {
    await take('surf', 'orla: da pista, onda chegando', 'surf-1', { view: 'surf', hour: 15.5, weather: 'fair', frames: 30 });
    await take('surf', 'orla +1,75 s', 'surf-2', { view: 'surf', hour: 15.5, frames: 52 });
    await take('surf', 'orla +3,5 s', 'surf-3', { view: 'surf', hour: 15.5, frames: 52 });
    await take('surf', 'orla +5,25 s', 'surf-4', { view: 'surf', hour: 15.5, frames: 52 });
    await take('surf', 'na areia', 'surf-near', { view: 'surfNear', hour: 16.5, frames: 30 });
    await take('surf', 'na areia +2,5 s', 'surf-near2', { view: 'surfNear', hour: 16.5, frames: 75 });
    await take('surf', 'de cima', 'surf-top', { view: 'surfTop', hour: 12, frames: 30 });
    await take('surf', 'de cima +3 s', 'surf-top2', { view: 'surfTop', hour: 12, frames: 90 });
  }
  if (groups.includes('mirage')) {
    await take('mirage', 'sem miragem', 'mirage-off', { view: 'road', hour: 13, weather: 'clear', road: [0, 0, 0], frames: 8 });
    await take('mirage', 'com miragem', 'mirage-on', { view: 'road', hour: 13, weather: 'clear', road: [0, 0, 1], frames: 8 });
    await page.evaluate(() => window.__gfx.roadSet(0, 0));
  }
  if (groups.includes('boat')) {
    await take('boat', 'barco: máscara medida do modelo', 'boat', { view: 'boat', hour: 15, weather: 'fair', amp: 1.5, frames: 20 });
    await take('boat', 'de dentro do casco', 'boat-in', { view: 'boatIn', hour: 15, weather: 'fair', amp: 1.5, frames: 20 });
  }
  if (groups.includes('beach')) {
    // a mesma praia em 4 momentos da onda (período 7 s): sobe, topo, volta, seca
    await take('beach', 'praia · onda subindo', 'beach-1', { view: 'beach', hour: 15.5, weather: 'fair', frames: 30 });
    await take('beach', 'praia · +1,75 s', 'beach-2', { view: 'beach', hour: 15.5, frames: 52 });
    await take('beach', 'praia · +3,5 s', 'beach-3', { view: 'beach', hour: 15.5, frames: 52 });
    await take('beach', 'praia · +5,25 s', 'beach-4', { view: 'beach', hour: 15.5, frames: 52 });
    await take('beach', 'rente à areia', 'beach-low', { view: 'beachLow', hour: 16.5, frames: 30 });
    await take('beach', 'rente à areia · +3,5 s', 'beach-low2', { view: 'beachLow', hour: 16.5, frames: 105 });
  }
  if (groups.includes('flow')) {
    await page.evaluate(() => window.__gfx.flow.clear());
    await take('flow', 'lâmina · 3 s de nascente', 'flow-1', { view: 'flow', hour: 15, weather: 'fair', flow: [0.12, 3], frames: 6 });
    await take('flow', 'lâmina · 12 s', 'flow-2', { view: 'flow', hour: 15, flow: [0.12, 9], frames: 6 });
    await take('flow', 'lâmina · 40 s (buraco cheio, transborda)', 'flow-3', { view: 'flow', hour: 15, flow: [0.12, 28], frames: 6 });
    await take('flow', 'buraco de perto', 'flow-pit', { view: 'flowPit', hour: 15, flow: [0.12, 1], frames: 6 });
    await take('flow', 'bacia rente ao chão', 'flow-low', { view: 'flowLow', hour: 15, flow: [0.12, 20], frames: 6 });
    await take('flow', 'fechou a nascente · 25 s depois', 'flow-4', { view: 'flow', hour: 15, flow: [0, 25], frames: 6 });
    await take('flow', 'pôr do sol', 'flow-5', { view: 'flowLow', hour: 17.6, flow: [0.02, 4], frames: 6 });
    R.flow = await page.evaluate(() => { const f = window.__gfx.flow; const t0 = performance.now(); for (let i = 0; i < 120; i++) f.update(1 / 60); return { stepMs: +((performance.now() - t0) / 120).toFixed(3), cells: f.cols * f.rows, volume: +f.volume.toFixed(2) }; });
    console.log('   lâmina:', JSON.stringify(R.flow));
  }
  if (groups.includes('hull')) {
    await take('hull', 'jangada · mar calmo', 'raft', { view: 'raft', hour: 15, weather: 'fair', frames: 30 });
    await take('hull', 'jangada · tempestade (1,9)', 'raft-storm', { view: 'raft', hour: 15, weather: 'storm', amp: 1.9, frames: 40 });
    await take('hull', 'em pé no convés · tempestade', 'raft-deck', { view: 'raftDeck', hour: 15, weather: 'storm', amp: 1.9, frames: 40 });
    await take('hull', 'em pé no convés · 0,8 s depois', 'raft-deck2', { view: 'raftDeck', hour: 15, weather: 'storm', amp: 1.9, frames: 24 });
    await take('hull', 'rente à água', 'raft-low', { view: 'raftLow', hour: 15, weather: 'fair', amp: 1.5, frames: 30 });
    await take('hull', 'por baixo', 'raft-under', { view: 'raftUnder', hour: 12, weather: 'fair', frames: 20 });
    await take('hull', 'abrigo seco · de dentro', 'dry-in', { view: 'dryIn', hour: 15, weather: 'fair', amp: 1.9, frames: 30 });
    await take('hull', 'abrigo seco · de dentro, 1 s depois', 'dry-in2', { view: 'dryIn', hour: 15, weather: 'fair', amp: 1.9, frames: 30 });
    await take('hull', 'abrigo seco · de fora', 'dry-out', { view: 'dryOut', hour: 15, weather: 'fair', amp: 1.9, frames: 20 });
    await take('hull', 'barco aberto', 'boat', { view: 'boat', hour: 15, weather: 'fair', amp: 1.5, frames: 20 });
    R.dry = await page.evaluate(() => { const g = window.__gfx; return [g.dryAt(-44, 0.2, 112), g.dryAt(-44, 3, 112), g.dryAt(-50, 0, 112), g.dryAt(9, 0.3, 106), g.dryAt(9 + 2.6, 0.3, 106 - 2.6)]; });
    if (R.dry.join() !== 'true,false,false,true,false') errs.push('dryAt errado: ' + R.dry.join());
  }
  if (groups.includes('fire')) {
    // fogueira em 4 quadros seguidos (as labaredas têm de mudar de forma), depois tamanhos, vento, chuva, noite
    await take('fire', 'fogueira 19h · quadro 1', 'fire-1', { view: 'fire', hour: 19.2, weather: 'clear', fire: [0.6, 0, 0], frames: 60 });
    await take('fire', 'quadro 2', 'fire-2', { view: 'fire', frames: 6 });
    await take('fire', 'quadro 3', 'fire-3', { view: 'fire', frames: 6 });
    await take('fire', 'quadro 4', 'fire-4', { view: 'fire', frames: 6 });
    await take('fire', 'de dia (12h)', 'fire-day', { view: 'fire', hour: 12, weather: 'fair', frames: 40 });
    await take('fire', 'fogueirão (1,0) à noite', 'fire-big', { view: 'fire', hour: 22, weather: 'clear', fire: [1, 0, 0], frames: 90 });
    await take('fire', 'brasa (0,05)', 'fire-ember', { view: 'fire', hour: 22, fire: [0.05, 0, 0], frames: 120 });
    await take('fire', 'vento 7 m/s', 'fire-wind', { view: 'fire', hour: 19.2, fire: [0.7, 7, 0], frames: 90 });
    await take('fire', 'chuva', 'fire-rain', { view: 'fire', hour: 15, weather: 'rain', fire: [0.7, 2, 1], frames: 90 });
    await take('fire', 'de cima', 'fire-top', { view: 'fireTop', hour: 19.2, weather: 'clear', fire: [0.6, 0, 0], frames: 60 });
    await take('fire', 'tocha, fogão, brasa, incêndio', 'fires', { view: 'fires', hour: 19.6, weather: 'clear', fire: [0.6, 0, 0], frames: 60 });
  }
  if (groups.includes('fx')) {
    await take('fx', 'partículas 17h', 'fx', { view: 'fx', hour: 17.2, weather: 'fair', frames: 90 });
    await take('fx', 'chuva', 'fx-rain', { view: 'fx', hour: 14, weather: 'rain', frames: 50 });
    await take('fx', 'noite + folhas + brasas', 'fx-night', { view: 'fx', hour: 21, weather: 'clear', frames: 50, fx: { leaves: 1, embers: 1 } });
  }
  if (groups.includes('water')) {
    await take('water', 'água 10h', 'water', { view: 'water', hour: 10, weather: 'fair', frames: 20 });
    await take('water', 'beira-mar (olhos)', 'shore', { view: 'shore', hour: 10, weather: 'fair', frames: 20 });
    await take('water', 'visão geral pôr do sol', 'all-sunset', { view: 'all', hour: 17.7, weather: 'fair', frames: 20 });
    await take('water', 'visão geral 13h', 'all', { view: 'all', hour: 13, weather: 'fair', frames: 20 });
    await take('water', 'barco: boia na onda, sem mar dentro', 'boat', { view: 'boat', hour: 15, weather: 'fair', frames: 20 });
    await take('water', 'de dentro do casco', 'boat-in', { view: 'boatIn', hour: 15, weather: 'fair', frames: 20 });
    // a onda da CPU (empuxo) é a mesma da GPU: erro máximo em metros
    R.waterCheck = await page.evaluate(() => window.__gfx.waterCheck());
    if (R.waterCheck.exact > 0.02) errs.push(`onda CPU ≠ GPU: ${JSON.stringify(R.waterCheck)}`);
  }
  if (groups.includes('post')) {
    await take('post', 'câmera girando (motion blur só no alto)', 'spin', { view: 'mats', hour: 16, weather: 'fair', frames: 8, spin: true, dt: 1 / 30 });
    R.motionBlur = await page.evaluate(() => window.__gfx.env.post.motionBlurActive);
  }
  // nada muda de repente: (a) clima limpo → tempestade em 6 s, quadro a quadro (30 fps); (b) o dia inteiro em passos de 0,02 h.
  // Mede o maior salto por passo na cor da névoa e na força das luzes.
  R.transition = await page.evaluate(() => {
    const g = window.__gfx;
    const e = g.env;
    g.setSpin(false);
    const read = () => [e.fog.color.r, e.fog.color.g, e.fog.color.b, e.sun.intensity * 0.5, e.hemi.intensity * 0.5];
    const run = (n, stepFn) => {
      let prev = read();
      let max = 0;
      for (let i = 0; i < n; i++) {
        stepFn(i);
        const v = read();
        max = Math.max(max, ...v.map((x, k) => Math.abs(x - prev[k])));
        prev = v;
      }
      return +max.toFixed(4);
    };
    e.setTime(13, 0);
    e.setWeather('clear', 0);
    g.advance(3);
    e.setWeather('storm', 6);
    const weather = run(200, () => e.update(1 / 30));
    e.setWeather('fair', 0);
    e.setTime(0, 0);
    g.advance(2);
    const day = run(1200, (i) => { e.setTime(((i + 1) * 0.02) % 24, 0); e.update(0.016); });
    return { weather, day, lutRebuilds: g.stats().lutRebuilds };
  });
  if (R.transition.weather > 0.04 || R.transition.day > 0.12) errs.push(`céu muda de repente: salto ${JSON.stringify(R.transition)}`);
  R.end = await page.evaluate(() => {
    const g = window.__gfx;
    const before = { textures: g.renderer.info.memory.textures, geometries: g.renderer.info.memory.geometries };
    const after = g.dispose();
    return { before, afterDispose: after };
  });
  if (R.end.afterDispose.textures > 0 || R.end.afterDispose.geometries > 0) errs.push(`vazamento depois do dispose: ${JSON.stringify(R.end.afterDispose)}`);
  if (R.waterCheck) console.log(`   onda CPU×GPU: ${JSON.stringify(R.waterCheck)}`);
  console.log(`nível ${t} (${TIER_NAME[t]}): erros=${errs.length} avisos=${warns.length} assar PBR=${R.bakeMs?.toFixed?.(0)}ms salto máx. clima=${R.transition.weather} dia=${R.transition.day} dispose: tex ${R.end.before.textures}→${R.end.afterDispose.textures} geo ${R.end.before.geometries}→${R.end.afterDispose.geometries}`);
  for (const [k, v] of Object.entries(R.views)) console.log(`   ${k.padEnd(12)} ${String(v.calls).padStart(4)} desenhos ${String(Math.round(v.triangles / 1000)).padStart(5)}k tri ${v.passes} passes ${v.textures} tex gl=${v.gl}`);
  for (const e of errs) report.errors.push(`t${t}: ${e}`);
  await ctx.close();
}

async function runAlt(key, query, label) {
  const { ctx, page, errs, warns } = await openDemo(query);
  const a = await snap(page, `alt-${key}-sky`, { view: 'sky', hour: 16.5, weather: 'cloudy', frames: 20 });
  const b = await snap(page, `alt-${key}-fx`, { view: 'fx', hour: 17.2, weather: 'fair', frames: 60 });
  report.alt[key] = { query, sky: brief(a.stats), fx: brief(b.stats), errs, warns: warns.slice(0, 8) };
  add('alt', `${label} · céu`, a.path);
  add('alt', `${label} · partículas`, b.path);
  console.log(`alternativo ${key}: erros=${errs.length} nuvens=${a.stats.clouds.mode} gl=${a.stats.gl}`);
  for (const e of errs) report.errors.push(`${key}: ${e}`);
  await ctx.close();
}

/** Junta prints numa folha só (grade com legenda). */
async function sheet(name, items, cols, cw = 560) {
  if (!items?.length) return null;
  const b = await q.getBrowser();
  const page = await b.newPage({ viewport: { width: cols * (cw + 8) + 8, height: 200 }, deviceScaleFactor: 1 });
  const cells = items.map((it) => `<figure><img src="data:image/png;base64,${readFileSync(it.path).toString('base64')}"><figcaption>${it.label}</figcaption></figure>`).join('');
  await page.setContent(`<style>body{margin:0;padding:8px;background:#14122a;display:grid;align-content:start;grid-template-columns:repeat(${cols},${cw}px);gap:8px;font:600 15px system-ui;color:#fff}figure{margin:0;position:relative}img{width:${cw}px;display:block;border-radius:6px}figcaption{position:absolute;left:6px;bottom:6px;background:rgba(0,0,0,.6);padding:2px 8px;border-radius:6px}</style>${cells}`);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete));
  const path = join(q.SHOTS, `gfx-${name}.png`);
  await page.screenshot({ path, fullPage: true });
  await page.close();
  return path;
}

(async () => {
  for (const t of tiers) await runTier(t);
  if (groups.includes('alt')) {
    await runAlt('nofloat', '&tier=3&gfxnofloat', 'alto sem alvo float');
    await runAlt('no3d', '&tier=3&gfxno3d', 'alto sem textura 3D');
    await runAlt('nomb', '&tier=3&mb=0', 'alto sem motion blur');
  }
  const sheets = {};
  const order = { sky: 3, clouds: 4, mats: 3, geo: 2, fx: 3, water: 4, post: 2, alt: 2 };
  const CW = { 4: 420, 3: 500, 2: 620 };
  for (const [g, cols] of Object.entries(order)) {
    const p = await sheet(`folha-${g}`, files[g], cols, CW[cols]);
    if (p) sheets[g] = p;
  }
  report.sheets = sheets;
  q.writeJSON('gfx-report.json', report);
  await q.closeBrowser();
  console.log('folhas:', Object.values(sheets).join('\n        '));
  if (report.errors.length) {
    console.log(`\nERROS (${report.errors.length}):\n` + report.errors.slice(0, 30).join('\n'));
    process.exit(1);
  }
  console.log('GFX: sem erros');
})().catch(async (e) => {
  console.error(e);
  await q.closeBrowser();
  process.exit(1);
});

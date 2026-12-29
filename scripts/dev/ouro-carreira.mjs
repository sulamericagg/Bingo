// COMEÇO DA CARREIRA: criar empresa no espaço vazio, passo a passo com o dedo; confere save, pátio, candidatos e a fachada na sede.
//   node --import ./scripts/ouro-app/aviao.mjs scripts/dev/ouro-carreira.mjs <pasta> http://ouro.local/     VISTA=915x412 · LINGUA=de · SOTELAS=1
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , dir, url = 'http://127.0.0.1:5398/'] = process.argv;
mkdirSync(dir, { recursive: true });
const E = process.env;
const [W, H] = (E.VISTA ?? '915x412').split('x').map(Number);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let nok = 0;
const ok = (n, v, d = '') => { if (!v) nok++; console.log(`${v ? '✓' : '✗'} ${n}${d ? ' — ' + d : ''}`); };
try {
  const cx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'pt-BR' });
  await cx.addInitScript(([v, l]) => {
    localStorage.setItem('bo-quality', '2');
    if (l) localStorage.setItem('bo-lang', l);
    localStorage.setItem('bo-quality-detect', JSON.stringify({ v, tier: 2, at: Date.now() }));
    addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '.ads-dbg,.ob-root,.bo-intro,.gfxc{display:none!important}'; document.head.appendChild(s); });
    window.WebSocket = class extends EventTarget { send() {} close() {} };
  }, [JSON.parse(readFileSync('package.json')).version, E.LINGUA]);
  const p = await cx.newPage();
  p.on('pageerror', (e) => ok('sem erro na página', false, e.message.slice(0, 300)));
  await p.goto(url + '?debug&intro=0&carreira');
  await p.waitForFunction(() => window.__bloop, null, { timeout: 90000 });
  await p.evaluate(() => { document.querySelectorAll('.ob-root').forEach((e) => e.remove()); void window.__bloop.launchGame(window.__bloop.listGames().find((g) => g.id === 'ouro')); });
  await p.waitForFunction(() => window.__ouro && document.querySelector('.ot-root .sm-play') && !document.querySelector('.oa-abre'), null, { timeout: 200000 });
  const foto = (n) => p.screenshot({ path: `${dir}/${n}.jpg`, type: 'jpeg', quality: 92, timeout: 90000 });
  const toca = (s) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) throw new Error('sem ' + s); e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); const em = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); if (!e.contains(em)) throw new Error('coberto: ' + s); e.click(); }, s);
  // texto cortado, botão fora da tela ou menor que 44 px
  const mede = () => p.evaluate(() => { const R = document.querySelector('.of-root'); const L = []; for (const e of R.querySelectorAll('button,b,li,p,h2,label')) { const r = e.getBoundingClientRect(); if (!r.width) continue; if (e.scrollWidth > e.clientWidth + 2 && e.tagName !== 'P') L.push('corta ' + (e.innerText || e.className)); if (r.right > innerWidth + 1 || r.left < -1) L.push('fora ' + e.innerText); if (e.tagName === 'BUTTON' && (r.height < 43.5)) L.push(`baixo ${Math.round(r.height)} ${e.innerText || e.className}`); } const a = R.querySelector('aside').getBoundingClientRect(), g = R.querySelector('.of-go').getBoundingClientRect(); if (g.bottom > innerHeight || a.bottom > innerHeight) L.push('lado passa da tela'); return [...new Set(L)]; });
  await p.evaluate(() => document.querySelector('.ot-root .sm-play').click());
  await p.waitForSelector('.of-root');
  await p.waitForTimeout(400);
  const passos = await p.evaluate(() => document.querySelectorAll('.of-root li').length);
  const cid = await p.evaluate(() => { const l = document.querySelectorAll('.of-grid.towns button'); const e = l[Math.min(6, l.length - 1)]; e.dataset.eu = 1; return [Number(e.dataset.v), e.innerText]; });
  await toca('.of-grid.towns [data-eu]');
  await foto('1-sede'); ok('sede: medidas', !(await mede()).length, (await mede()).join(' | '));
  await toca('[data-next]');
  let rosto = -1;
  if (passos === 4) {
    await toca('.of-grid.faces [data-v="9"]');
    rosto = 9;
    await foto('2-motorista'); ok('motorista: medidas', !(await mede()).length, (await mede()).join(' | '));
    await toca('[data-next]');
  } else console.log('  (o hospedeiro não deixa escolher o motorista: passo escondido)');
  await toca('.of-grid.logos [data-v="aguia"]');
  await toca('.of-grid.cores [data-v="#c2261c"]');
  await foto('3-logotipo'); ok('logotipo: medidas', !(await mede()).length, (await mede()).join(' | '));
  ok('trocar a cor mantém o logotipo', await p.evaluate(() => document.querySelector('.of-grid.logos .on')?.dataset.v === 'aguia'));
  await toca('[data-next]');
  ok('sem nome não cria', await p.evaluate(() => document.querySelector('.of-go').disabled));
  await toca('[data-dice]');
  ok('sortear dá um nome', await p.evaluate(() => document.querySelector('.of-name input').value.length > 3));
  await p.fill('.of-name input', '  Irmãos <b>Ross da Estrada  ');
  await foto('4-nome'); ok('nome: medidas', !(await mede()).length, (await mede()).join(' | '));
  // voltar anda um passo de cada vez e não perde nada
  await toca('[data-back]'); await toca('[data-next]');
  const nome = await p.evaluate(() => document.querySelector('.of-name input').value);
  ok('voltar e avançar mantém o nome, limpo', nome && !/[<>]/.test(nome) && nome.length <= 18, nome);
  if (E.SOTELAS) throw 0;
  await toca('[data-next]');
  await p.waitForFunction(() => window.__ouro.stage === 'patio' && !document.querySelector('.ot-shut') && document.querySelector('.oe-row .oe-take'), null, { timeout: 240000 });
  await p.waitForTimeout(2500);
  await foto('5-patio');
  // porta com o selo e o nome
  await p.evaluate(() => { const o = window.__ouro; o.office.go('oficina'); o.drive.truck.paint.grime(0); o.office.garage.look(1.45, 0.05, 7, 0, 1.9, 4.2); });
  await p.waitForTimeout(3500);
  await foto('5b-porta');
  await p.evaluate(() => window.__ouro.office.go('fretes'));
  const s = await p.evaluate(() => { const o = window.__ouro, f = JSON.parse(localStorage.getItem('bw-ouro')); return { firm: f.slots[f.sel].firm, town: f.slots[f.sel].town, topo: document.querySelector('.oe-side h2').innerText, logos: o.file.sel }; });
  ok('save e pátio com a empresa criada', s.firm.name === nome && s.town === cid[0] && s.firm.home === cid[0] && s.firm.logo === 'aguia' && s.firm.color === '#c2261c' && s.topo === nome && (rosto < 0 || s.firm.face === rosto), JSON.stringify(s));
  // sai da sede: o galpão leva o nome
  await p.evaluate(async () => { const f = window.__ouro.office.freights; const r = f.rows.filter((r) => r.key && f.jobOf(r.key) && !f.jobOf(r.key).crew)[0]; f.take(r.key); await new Promise((q) => setTimeout(q, 1000)); document.querySelector('.oe-go').click(); });
  await p.waitForFunction(() => window.__ouro.stage === 'carga' && !document.querySelector('.ot-shut'), null, { timeout: 300000 });
  await p.evaluate(() => {
    const o = window.__ouro, d = o.drive; o.hold = true;
    const V = d.camera.position.constructor, m = new V(); let alvo = null;
    d.scene.traverse((e) => { const im = e.material?.map?.image; if (e.isMesh && im?.width === 512 && im.height < 120 && im.height > 80 && e.visible) { e.updateWorldMatrix(true, false); const v = new V().setFromMatrixPosition(e.matrixWorld); if (!alvo || v.distanceTo(d.truck.root.position) < alvo[0].distanceTo(d.truck.root.position)) alvo = [v, e]; } });
    const [v, e] = alvo; const f = new V(0, 0, 1).transformDirection(e.matrixWorld);
    document.querySelectorAll('.ot-hud').forEach((h) => (h.style.visibility = 'hidden'));
    d.camera.clearViewOffset(); d.camera.fov = 50; d.camera.updateProjectionMatrix();
    d.camera.position.copy(v).addScaledVector(f, 17); d.camera.position.y = v.y - 1.5; d.camera.lookAt(v);
    d.camera.updateMatrixWorld();
    d.land.update(d.camera, 0.016, d.rig.s, 0);
    o.r.setRenderTarget(null); o.r.render(d.scene, d.camera);
  });
  await foto('6-fachada');
  console.log(nok ? `FALHOU (${nok})` : 'CARREIRA OK');
} catch (e) {
  if (e !== 0) { nok++; console.log('✗ roteiro parou —', String(e.message).slice(0, 500)); }
} finally {
  await b.close();
}
process.exitCode = nok ? 1 : 0;

#!/usr/bin/env node
/**
 * Conta de ponta a ponta no navegador: cria o jogador, joga, apaga TODO o armazenamento, volta por figuras,
 * entra em outro "aparelho" por QR e pelas 6 figuras, junta saves, apaga a conta.
 *
 *   npx vite build && node scripts/test-conta-e2e.mjs [pasta dos prints]
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { accountVars } from './test-account.mjs';
import { chromium, PROFILES } from './qa/lib.mjs';

const PORT = 8809;
const BASE = `http://localhost:${PORT}`;
const SHOTS = process.argv[2] ?? join(tmpdir(), 'conta-shots');
mkdirSync(SHOTS, { recursive: true });
const persist = mkdtempSync(join(tmpdir(), 'bw-conta-'));
const server = spawn('npx', ['wrangler', 'dev', '--local', '--port', String(PORT), '--ip', '127.0.0.1', '--persist-to', persist, '--var', 'ADMIN_PASSWORD:teste', ...accountVars(), '--show-interactive-dev-session=false'], { stdio: ['ignore', 'pipe', 'pipe'], detached: true, env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
let slog = '';
server.stdout.on('data', (d) => (slog += d));
server.stderr.on('data', (d) => (slog += d));

let bad = 0;
const ok = (n, c, x) => (console.log(c ? '  ✔' : '  ✘', n, c ? '' : (JSON.stringify(x) ?? '')), c || bad++);
let browser;
let n = 0;
const errs = [];

async function device(profile = 'pixel', init) {
  const ctx = await browser.newContext({ ...PROFILES[profile], locale: 'pt-BR', permissions: ['camera'], serviceWorkers: 'block' });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push(String(e.stack ?? e).slice(0, 400)));
  return { ctx, page };
}
const shot = (p, name) => p.screenshot({ path: join(SHOTS, `conta-${String(++n).padStart(2, '0')}-${name}.png`) });
const js = (p, f, a) => p.evaluate(f, a);
/** clique pelo DOM (o hub 3D por software deixa o toque simulado lento demais), mas só se um dedo alcançaria o botão */
const hit = async (p, sel) => {
  await p.waitForSelector(sel, { timeout: 30_000, state: 'attached' });
  const over = await js(p, (s) => {
    const el = document.querySelector(s);
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    el.click();
    return top && (el.contains(top) || top.contains(el)) && !top.matches('body,html') ? '' : (top?.className || top?.tagName || 'fora da tela');
  }, sel);
  if (over) ok(`${sel} alcançável com o dedo`, false, over);
  await p.waitForTimeout(500);
};
const hub = (p) => p.waitForFunction(() => window.__bloop && document.querySelector('#menu.on') && !document.querySelector('.ob-root, .bo-intro, .gfxc'), null, { timeout: 90_000 });
const go = (p, q = '') => p.goto(`${BASE}/?debug${q}`, { waitUntil: 'load' });
const state = (p) =>
  js(p, () => {
    const g = (k) => JSON.parse(localStorage.getItem(k) ?? 'null');
    const m = g('bloop-orbit-save-v1');
    return { pid: g('bo-player')?.id, coins: m?.coins, gems: m?.gems, runs: m?.runs, best: m?.best, skin: m?.skin, owned: m?.ownedSkins, avatar: m?.avatar, nick: g('bw-profile-v1')?.nick, handle: g('bw-profile-v1')?.handle, jangada: g('bw-jangada')?.slots?.map((x) => x?.day ?? null), names: g('bw-slotnames'), garimpo: g('bw-garimpo-1')?.ouro, live: window.__bloop?.save?.coins };
  });
const cloud = (p, k) => js(p, (key) => JSON.parse(localStorage.getItem('bw-acc-sync') ?? '{}').k?.[key]?.v ?? 0, k);
async function pushed(p) {
  await js(p, () => window.dispatchEvent(new Event('online')));
  await p.waitForTimeout(2500);
}
const openAcc = async (p) => {
  await hit(p, '.hub-gear');
  await hit(p, '[data-acc-open]');
  await p.waitForTimeout(700);
};
const pick = async (p, pics) => {
  for (const i of pics) await js(p, (x) => document.querySelector(`.ac-key[data-i="${x}"]`).click(), i);
};
const figs = (p) => js(p, () => [...document.querySelectorAll('.ac-pics .ac-pic')].map((x) => Number(x.dataset.f)));

async function main() {
  for (let i = 0; ; i++) {
    if (await fetch(BASE + '/api/account/config').then((r) => r.ok, () => false)) break;
    if (i > 120) throw new Error('wrangler não iniciou\n' + slog.slice(-2000));
    await new Promise((r) => setTimeout(r, 500));
  }
  browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });

  console.log('\nCriar o jogador e jogar');
  const a = await device();
  await go(a.page);
  await a.page.waitForSelector('#ob-nick', { timeout: 90_000 });
  await a.page.waitForTimeout(800);
  await shot(a.page, 'onboarding');
  await a.page.fill('#ob-nick', 'Nina');
  await a.page.fill('#ob-handle', 'nina_e2e');
  await a.page.waitForTimeout(1500);
  await hit(a.page, '#ob-go');
  await hub(a.page);
  const runs0 = (await state(a.page)).runs;
  // uma corrida de verdade do Bloop Orbit, até perder
  await js(a.page, () => {
    const { launchGame, listGames } = window.__bloop;
    void launchGame(listGames().find((g) => g.id === 'orbit'));
  });
  await a.page.waitForTimeout(2500);
  await js(a.page, () => window.__bloop.game.start());
  await a.page.waitForFunction(() => { const g = window.__bloop.game; if (g.runStats.planets < 2) g.input(); return g.state !== 'play'; }, null, { timeout: 120_000, polling: 700 }).catch(() => {});
  await a.page.waitForTimeout(2500);
  await shot(a.page, 'corrida');
  for (let i = 0; i < 30 && (await js(a.page, () => window.__bloop.save.runs)) <= runs0; i++) {
    await js(a.page, () => document.querySelector('#revive.on .link, #revive.on #revive-no, .modal-screen.on .link')?.click());
    await a.page.waitForTimeout(1000);
  }
  ok('jogou uma corrida até o fim', (await state(a.page)).runs > runs0 || (await js(a.page, () => window.__bloop.save.runs)) > runs0, await state(a.page));
  // o resto do progresso entra pelas mesmas gravações que os jogos fazem
  await js(a.page, () => {
    const { save } = window.__bloop;
    save.coins += 1234;
    save.gems += 7;
    save.ownedSkins.push('custom');
    save.skin = 'custom';
    save.avatar.colors.primary = '#12ab34';
    const w = (day) => ({ day, bag: { wood: day * 3 } });
    localStorage.setItem('bw-jangada', JSON.stringify({ v: 1, diff: 1, cam: 0, plays: 3, bestDay: 9, slot: 1, world: w(9), slots: [w(4), w(9), null], meta: [{ diff: 1, last: 1 }, { diff: 1, last: 2 }, null] }));
    localStorage.setItem('bw-garimpo-1', JSON.stringify({ ouro: 777, pad: 'x'.repeat(60000) }));
    localStorage.setItem('bw-slotnames', JSON.stringify({ 'jangada||1': 'Ilha da Nina' }));
    localStorage.setItem('bw-cavafala-phrase', 'frase falada pela criança');
  });
  await go(a.page); // recarregar = fechar o app: grava e sobe
  await hub(a.page);
  await pushed(a.page);
  await openAcc(a.page);
  await a.page.waitForTimeout(1500);
  await pushed(a.page);
  await shot(a.page, 'minha-conta');
  const before = await state(a.page);
  ok('moedas e itens no aparelho', before.coins >= 1234 && before.garimpo === 777 && before.jangada[1] === 9 && before.handle === 'nina_e2e', before);
  ok('subiu para a nuvem', (await cloud(a.page, 'bloop-orbit-save-v1')) > 0 && (await cloud(a.page, 'bw-garimpo-1')) > 0 && (await cloud(a.page, 'bw-jangada')) > 0);
  ok('frase falada não sobe', (await cloud(a.page, 'bw-cavafala-phrase')) === 0);

  console.log('\nFiguras');
  await hit(a.page, '#account [data-a=pics]');
  await shot(a.page, 'criar-figuras');
  await hit(a.page, '#account-pics .sc-btn.green');
  await a.page.waitForSelector('.ac-pic', { timeout: 20_000 });
  await a.page.waitForTimeout(500);
  const pics = await figs(a.page);
  ok('9 figuras', pics.length === 9, pics);
  await shot(a.page, 'minhas-figuras');

  console.log('\nApagar TODO o armazenamento e voltar por figuras');
  const wipe = async (p, ctx, cookies) => {
    await p.goto(BASE + '/privacy.html');
    await js(p, async () => {
      localStorage.clear();
      sessionStorage.clear();
      for (const d of await indexedDB.databases()) await new Promise((r) => { const q = indexedDB.deleteDatabase(d.name); q.onsuccess = q.onerror = q.onblocked = r; });
    });
    if (cookies) await ctx.clearCookies();
  };
  await wipe(a.page, a.ctx, true);
  await go(a.page);
  await a.page.waitForSelector('#ob-have', { timeout: 90_000 });
  ok('sem nada guardado, vira jogador novo', (await state(a.page)).pid !== before.pid);
  await hit(a.page, '#ob-have');
  await pick(a.page, [...pics.slice(0, 8), (pics[8] + 1) % 48]);
  await shot(a.page, 'ja-tenho-conta');
  await hit(a.page, '#account-have [data-x=go]');
  await a.page.waitForFunction(() => document.querySelector('#account-have .ac-msg')?.textContent, null, { timeout: 30_000 });
  ok('uma figura errada não entra', /certo/.test(await a.page.textContent('#account-have .ac-msg')));
  await shot(a.page, 'figura-errada');
  await js(a.page, () => document.querySelectorAll('.ac-slot')[8].click());
  await pick(a.page, [pics[8]]);
  await Promise.all([a.page.waitForNavigation({ timeout: 60_000 }), hit(a.page, '#account-have [data-x=go]')]);
  await go(a.page);
  await hub(a.page);
  await shot(a.page, 'voltou');
  const same = (s, r = before) => s.pid === r.pid && s.coins === r.coins && s.gems === r.gems && s.runs === r.runs && s.best === r.best && s.skin === 'custom' && s.avatar.colors.primary === '#12ab34' && JSON.stringify(s.avatar) === JSON.stringify(r.avatar) && s.owned.includes('custom') && s.nick === 'Nina' && s.handle === 'nina_e2e' && String(s.jangada) === String(r.jangada) && s.garimpo === 777 && s.names['jangada||1'] === 'Ilha da Nina' && s.live === r.coins;
  let s = await state(a.page);
  ok('voltou tudo: moedas, corrida, avatar, itens, vagas, nomes, @', same(s), { before, s });

  console.log('\nSafari apaga o armazenamento de script (sobra o cookie do servidor)');
  await wipe(a.page, a.ctx, false);
  await go(a.page);
  await hub(a.page);
  s = await state(a.page);
  ok('volta sozinho, sem perguntar nada', same(s), s);
  console.log('\nSó o localStorage sumiu (IndexedDB traz a credencial)');
  await a.page.goto(BASE + '/privacy.html');
  await js(a.page, () => localStorage.clear());
  await a.ctx.clearCookies();
  await go(a.page);
  await hub(a.page);
  s = await state(a.page);
  ok('volta sozinho', same(s), s);

  console.log('\nOutro aparelho');
  await openAcc(a.page);
  await hit(a.page, '#account [data-a=link]');
  await a.page.waitForSelector('.ac-pics.six .ac-pic', { timeout: 20_000 });
  await a.page.waitForTimeout(1200);
  await shot(a.page, 'outro-aparelho');
  const url = await a.page.getAttribute('.ac-qr', 'data-url');
  const six = await figs(a.page);
  ok('QR do próprio site e 6 figuras', url?.startsWith(BASE + '/?ligar=') && six.length === 6, { url, six });
  const b = await device('land844');
  await b.page.goto(url + '&debug');
  await hub(b.page);
  s = await state(b.page);
  ok('QR em aparelho novo: abre direto com tudo', same(s), s);
  ok('o código some do endereço', !b.page.url().includes('ligar'), b.page.url());
  const c = await device();
  await c.page.goto(url + '&debug');
  await c.page.waitForSelector('#ob-have', { timeout: 90_000 });
  ok('o QR usado não serve de novo', (await state(c.page)).pid !== before.pid);
  await hit(c.page, '#ob-have');
  await pick(c.page, six);
  await hit(c.page, '#account-have [data-x=go]');
  await c.page.waitForTimeout(3000);
  ok('as 6 figuras do mesmo convite também não', (await state(c.page)).pid !== before.pid);
  // convite novo, agora pelas 6 figuras
  await js(a.page, () => document.querySelectorAll('.sc-overlay').forEach((x) => x.remove()));
  await hit(a.page, '[data-acc-open]');
  await hit(a.page, '#account [data-a=link]');
  await a.page.waitForSelector('.ac-pics.six .ac-pic', { timeout: 20_000 });
  const six2 = await figs(a.page);
  await js(c.page, () => document.querySelectorAll('.ac-slot')[0].click());
  await pick(c.page, six2);
  await Promise.all([c.page.waitForNavigation({ timeout: 60_000 }), hit(c.page, '#account-have [data-x=go]')]);
  await go(c.page);
  await hub(c.page);
  s = await state(c.page);
  ok('6 figuras em aparelho novo: abre com tudo', same(s), s);
  await c.ctx.close();

  console.log('\nDois aparelhos jogando');
  await js(b.page, () => {
    window.__bloop.save.coins += 100;
    const j = JSON.parse(localStorage.getItem('bw-jangada'));
    j.slots[0].day = 30;
    localStorage.setItem('bw-jangada', JSON.stringify(j));
  });
  await go(b.page);
  await hub(b.page);
  await pushed(b.page);
  await a.ctx.setOffline(true);
  await js(a.page, () => {
    window.__bloop.save.coins -= 50;
    const j = JSON.parse(localStorage.getItem('bw-jangada'));
    j.slots[0].day = 5;
    j.slots[2] = { day: 2 };
    j.meta[2] = { diff: 0, last: 5 };
    localStorage.setItem('bw-jangada', JSON.stringify(j));
    window.dispatchEvent(new Event('pagehide'));
  });
  await a.page.waitForTimeout(800);
  await a.ctx.setOffline(false);
  await go(a.page);
  await hub(a.page);
  s = await state(a.page);
  ok('junta: soma moedas dos dois, fica a jangada mais avançada e a vaga nova', s.coins === before.coins + 50 && String(s.jangada) === '30,9,2', s);
  await pushed(a.page);
  await openAcc(a.page);
  await a.page.waitForTimeout(800);
  await shot(a.page, 'conta-com-aparelhos');
  await hit(a.page, '#account [data-a=copies]');
  await a.page.waitForTimeout(1500);
  await shot(a.page, 'copias');
  ok('a jangada que perdeu virou cópia', (await a.page.locator('#account-copies .ac-row').count()) >= 1);
  await go(b.page);
  await hub(b.page);
  s = await state(b.page);
  ok('o outro aparelho recebe a junção', s.coins === before.coins + 50 && String(s.jangada) === '30,9,2', s);

  console.log('\nTablet deitado');
  await openAcc(b.page);
  await shot(b.page, 'deitado-conta');
  await hit(b.page, '#account [data-a=have]');
  await shot(b.page, 'deitado-figuras');

  console.log('\nApagar minha conta');
  await go(a.page);
  await hub(a.page);
  await openAcc(a.page);
  await hit(a.page, '#account [data-a=del]');
  await a.page.waitForTimeout(400);
  await shot(a.page, 'apagar');
  await js(a.page, () => document.querySelector('.ac-hold').dispatchEvent(new PointerEvent('pointerdown')));
  await a.page.waitForTimeout(1000);
  await js(a.page, () => document.querySelector('.ac-hold').dispatchEvent(new PointerEvent('pointerup')));
  await a.page.waitForTimeout(3000);
  ok('soltar antes não apaga', (await state(a.page)).pid === before.pid);
  await Promise.all([a.page.waitForNavigation({ timeout: 60_000 }), js(a.page, () => document.querySelector('.ac-hold').dispatchEvent(new PointerEvent('pointerdown')))]);
  await a.page.waitForSelector('#ob-nick', { timeout: 90_000 });
  s = await state(a.page);
  ok('segurar 3 s apaga e recomeça do zero', s.pid !== before.pid && !s.jangada && !s.garimpo && s.handle !== 'nina_e2e', s);
  await go(b.page);
  await b.page.waitForFunction(() => window.__bloop, null, { timeout: 90_000 });
  await b.page.waitForTimeout(3000);
  s = await state(b.page);
  ok('o outro aparelho sai da conta apagada, sem perder o que está nele', s.pid !== before.pid && s.garimpo === 777, s);
  await b.ctx.close();

  console.log('\nQuem vem da v1.3.2 (só apelido)');
  const pid = crypto.randomUUID();
  const post = (u, d, h = {}) => fetch(BASE + u, { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(d) }).then((r) => r.json());
  await post('/api/player/register', { id: pid, name: 'Beto', platform: 'android', version: '1.3.2' });
  await post('/api/player/sync', { id: pid, best: 77, runs: 12, coins: 640, gems: 15 });
  const old = await device('pixel', `if (!localStorage.getItem('bo-player')) { localStorage.setItem('bo-player', ${JSON.stringify(JSON.stringify({ id: pid, name: 'Beto' }))}); localStorage.setItem('bloop-orbit-save-v1', '{"coins":640,"gems":15,"runs":12,"best":77,"firstSeen":1790000000000}'); localStorage.setItem('bw-profile-v1', '{"onboarded":true,"nick":"Beto"}'); }`);
  await go(old.page);
  await hub(old.page);
  await old.page.waitForTimeout(2000);
  s = await state(old.page);
  ok('atualizou no mesmo aparelho: mesma conta, sem perguntar nada', s.pid === pid && s.coins === 640 && (await js(old.page, () => JSON.parse(localStorage.getItem('bw-acc')).ok)) === true, s);
  await old.ctx.close();
  const pid2 = crypto.randomUUID();
  await post('/api/player/register', { id: pid2, name: 'Duda', platform: 'android', version: '1.3.2' });
  await post('/api/player/sync', { id: pid2, best: 88, runs: 20, coins: 900, gems: 25 });
  const { token } = await post('/api/admin/login', { password: 'teste' });
  const { code } = await post(`/api/admin/players/${pid2}/rescue`, {}, { authorization: 'Bearer ' + token });
  const neu = await device();
  await go(neu.page);
  await hit(neu.page, '#ob-have');
  await hit(neu.page, '#account-have [data-x=code]');
  await neu.page.fill('.ac-in', code);
  await shot(neu.page, 'codigo-do-bloop');
  await Promise.all([neu.page.waitForNavigation({ timeout: 60_000 }), hit(neu.page, '#account-code .sc-btn.green')]);
  await go(neu.page);
  await hub(neu.page);
  s = await state(neu.page);
  ok('reinstalou e usou o código do painel: mesmo jogador, com moedas e recorde', s.pid === pid2 && s.coins === 900 && s.gems === 25 && s.best === 88 && s.nick === 'Duda', s);
  await neu.ctx.close();

  console.log('\nService worker');
  const w = await browser.newContext({ ...PROFILES.pixel, permissions: ['notifications'] });
  const wp = await w.newPage();
  await go(wp);
  await wp.waitForSelector('#ob-nick', { timeout: 90_000 });
  const cdp = await w.newCDPSession(wp);
  let reg = '';
  cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => (reg = e.registrations.find((r) => !r.isDeleted)?.registrationId ?? reg));
  await cdp.send('ServiceWorker.enable');
  await js(wp, () => navigator.serviceWorker.ready.then(() => 1));
  await wp.reload();
  await wp.waitForTimeout(4000);
  ok('nenhuma resposta da API fica no cache', (await js(wp, async () => (await (await caches.open('bloop-orbit-v1')).keys()).filter((r) => new URL(r.url).pathname.startsWith('/api/')).length)) === 0);
  // com o jogo aberto na frente o aviso é dispensado de propósito; aqui ele está fechado
  await wp.goto('about:blank');
  // o Chromium sem janela nega notificações: anota o que o service worker mandaria mostrar
  const sw = w.serviceWorkers()[0];
  await sw.evaluate(() => { self.__shown = []; self.registration.showNotification = async (t, o) => void self.__shown.push([t, o.data.u]); });
  await cdp.send('ServiceWorker.deliverPushMessage', { origin: BASE, registrationId: reg, data: JSON.stringify({ t: 'Caio chamou você!', b: 'Toque para entrar', u: './?voo=ABCDE' }) });
  await wp.waitForTimeout(1500);
  const shown = await sw.evaluate(() => self.__shown);
  ok('aviso de convite aparece', shown[0]?.[0] === 'Caio chamou você!' && shown[0][1] === './?voo=ABCDE', { shown, reg });
  await w.close();
  ok('sem erro de JavaScript', errs.length === 0, errs.slice(0, 4));
}

await main()
  .catch((e) => (console.error(e), bad++))
  .finally(async () => {
    await browser?.close();
    try {
      process.kill(-server.pid, 'SIGTERM');
    } catch {
      /* já saiu */
    }
    await new Promise((r) => setTimeout(r, 800));
    rmSync(persist, { recursive: true, force: true });
  });
console.log(bad ? `\n${bad} falha(s)` : `\ntudo certo — prints em ${SHOTS}`);
process.exit(bad ? 1 : 0);

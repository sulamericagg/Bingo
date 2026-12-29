// MÚSICA SÓ FORA DA PARTIDA (ordem S1 do dono), em todos os jogos do menu:
//   tela de início → tem de estar tocando o tema do jogo · jogando → silêncio na saída de Música · menu do app → tema do app
// Mede o som de verdade que sai do barramento de Música (volume médio), não só a intenção do código.
//   QA_URL=... node scripts/qa/musica.mjs [id,id,...]
import * as q from './lib.mjs';

const START = '^(jogar|continuar|começar|voar|novo jogo|3d|ok|pular|embarcar|nova|servir|abrir|decolar|entrar|iniciar|fase 1|1)$|^(jogar|continuar|começar|voar|embarcar|pular)';
const only = process.argv[2]?.split(',');
const st = (page) => page.evaluate(() => window.__musica());
/** maior volume médio visto em `ms` */
async function ouvir(page, ms) {
  let top = 0, s;
  for (const t0 = Date.now(); Date.now() - t0 < ms; ) { s = await st(page); top = Math.max(top, s.rms); await page.waitForTimeout(250); }
  return { ...s, rms: top };
}
const db = (r) => (r < 1e-6 ? '-inf' : (20 * Math.log10(r)).toFixed(0)) + ' dB';

(async () => {
  await q.ensureBaseState();
  const { page, ctx } = await q.open('land844');
  await q.waitHub(page);
  await page.touchscreen.tap(5, 5);
  const ids = (await page.evaluate(() => window.__bloop.listGames().map((g) => g.id))).filter((id) => (only ? only.includes(id) : true));
  const themes = new Map();
  let bad = 0;
  const say = (ok, m) => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${m}`); };
  for (const id of ids) {
    try {
      await page.waitForFunction(() => !!window.__musica, null, { timeout: 30000 });
      await page.evaluate((id) => { try { localStorage.setItem('bloop-intro-' + id, '1'); } catch { /* ok */ } void window.__bloop.launchGame(window.__bloop.listGames().find((g) => g.id === id)); }, id);
      if (id !== 'orbit') {
        for (let k = 0; k < 100 && !(await page.$('.sm-root')); k++) { if (k === 6) await page.touchscreen.tap(30, 30).catch(() => {}); await page.waitForTimeout(300); }
        const m = await ouvir(page, 4500);
        const own = id === 'montaleva'; // trilha própria: não tem tema do app
        const dup = themes.get(m.tema);
        say(m.lugar === 'menu' && m.tocando && m.rms > 0.002 && (own || !!m.tema) && !(dup && !own), `${id} início: tema ${own ? 'próprio' : m.tema}${dup ? ' (igual ao de ' + dup + ')' : ''}, ${db(m.rms)}`);
        if (m.tema) themes.set(m.tema, id);
      }
      let quiet = 0;
      for (let k = 0; k < 14 && quiet < 3; k++) {
        const hit = await page.evaluate((re) => {
          const on = (b) => { const r = b.getBoundingClientRect(); return r.width > 4 && r.height > 4 && getComputedStyle(b).visibility !== 'hidden' && !b.disabled && b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); };
          const all = [...document.querySelectorAll('#game-host button, #game-host [role=button]')].filter(on);
          const b = all.find((b) => b.classList.contains('sm-play')) || all.find((b) => new RegExp(re, 'i').test((b.textContent || b.getAttribute('aria-label') || '').trim()));
          b?.click(); return b ? (b.textContent || b.getAttribute('aria-label') || b.className).trim().slice(0, 30) : '';
        }, START);
        quiet = hit ? 0 : quiet + 1;
        await page.waitForTimeout(hit ? 2000 : 900);
        if (!(await st(page)).lugar && !hit) break;
      }
      for (let k = 0; k < 60 && (await st(page)).lugar === 'abertura'; k++) await page.waitForTimeout(500);
      await page.waitForTimeout(3500);
      const g = await ouvir(page, 2500);
      if (g.lugar) { say(false, `${id}: não chegou na partida (parou em "${g.lugar}": ${g.quem})`); await q.shot(page, `musica-${id}`); }
      else say(!g.tocando && g.rms < 1e-4, `${id} jogando: ${g.tocando ? 'MÚSICA TOCANDO' : 'sem música'}, ${db(g.rms)}`);
    } catch (e) { say(false, `${id}: ${String(e).slice(0, 160)}`); }
    await page.evaluate(() => (window.__bloop?.closeHost(), document.querySelector('#menu.on') || window.__bloop?.ui?.back?.())).catch(() => null);
    let h = await ouvir(page, 3500).catch(() => ({}));
    if (id === 'orbit' && !h.lugar) { await page.reload({ waitUntil: 'load' }); await q.waitHub(page); await page.touchscreen.tap(5, 5); h = await ouvir(page, 3500); }
    say(!!h.lugar && h.tocando && h.tema === 'hub' && h.rms > 0.002, `${id} → menu do app (${h.lugar}: ${h.quem}): tema ${h.tema}, ${db(h.rms)}`);
  }
  await ctx.close();
  await q.closeBrowser();
  console.log(bad ? `${bad} problema(s)` : 'tudo certo');
  process.exitCode = bad ? 1 : 0;
})().catch(async (e) => { console.error(e); await q.closeBrowser(); process.exit(2); });

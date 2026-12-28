// ONLINE PADRÃO com 3 jogadores (3 contextos, 3 tamanhos de tela) — docs/ONLINE.md
//   npx vite build && node scripts/qa/online-junto.mjs [passos]     (padrão: inicio,votos,cozinha,pink,painel,cantos)
// C tem o relógio do aparelho 7 min adiantado de propósito: a contagem usa o do servidor.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as q from './lib.mjs';

const STEPS = (process.argv[2] || 'inicio,votos,cozinha,pink,painel,cantos').split(',');
const PORT = Number(process.env.QA_PORT || 8810);
const checks = [];
const ok = (name, pass, detail = '') => { checks.push({ name, pass: !!pass, detail }); console.log(`${pass ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`); };
q.PROFILES.tab = { ...q.PROFILES.land740, viewport: { width: 1024, height: 768 }, screen: { width: 1024, height: 768 } };
let child; let persist;
async function server() {
  if (process.env.QA_ONLINE_URL) return process.env.QA_ONLINE_URL;
  persist = mkdtempSync(join(tmpdir(), 'qa-on-'));
  child = spawn('npx', ['wrangler', 'dev', '--local', '--port', String(PORT), '--ip', '127.0.0.1', '--persist-to', persist, '--show-interactive-dev-session=false'], { cwd: q.ROOT, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, WRANGLER_SEND_METRICS: 'false' }, detached: true });
  let log = ''; child.stdout.on('data', (d) => (log += d)); child.stderr.on('data', (d) => (log += d));
  const base = `http://127.0.0.1:${PORT}`;
  for (let i = 0; i < 180; i++) { try { if ((await fetch(base + '/api/challenges')).ok) return base + '/'; } catch { /* espera */ } await q.sleep(500); }
  console.error(log.slice(-3000)); throw new Error('wrangler dev não iniciou');
}
function stop() { if (!child) return; try { process.kill(-child.pid, 'SIGTERM'); } catch { /* ok */ } try { rmSync(persist, { recursive: true, force: true }); } catch { /* ok */ } }

const SKINS = { Ana: 'mint', Beto: 'sunny', Caio: 'ocean' };
async function player(url, profile, nick, extra = '') {
  const p = await q.open(profile, { fresh: true, url: 'about:blank' }).catch(() => null) ?? null;
  if (!p) throw new Error('abrir');
  if (nick === 'Caio') await p.ctx.addInitScript(() => { const D = Date.now.bind(Date); Date.now = () => D() + 7 * 60000; });
  p.go = (qs = '') => p.page.goto(url + '?debug&intro=1' + extra + qs, { waitUntil: 'load' });
  await p.go();
  await q.waitHub(p.page, { nick });
  await p.page.evaluate((s) => { const b = window.__bloop; if (b?.save) (b.save.skin = s), Array.from({ length: 80 }, (_, i) => b.save.pass?.seen?.push('s' + String(i).padStart(2, '0'))), localStorage.setItem('qa-seen', '1'); document.querySelectorAll('.pa-overlay').forEach((e) => e.remove()); }, SKINS[nick]);
  p.nick = nick;
  await wait(p, () => !!window.__online, 15000);
  return p;
}
const LENTO = Number(process.env.QA_LENTO || 1); // máquina carregada: multiplica os prazos
async function wait(p, fn, ms = 15000, arg) { ms *= LENTO; const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await p.page.evaluate(fn, arg).catch(() => false)) return Date.now() - t0 || 1; await p.page.waitForTimeout(100); } return 0; }
const all = (ps, fn, ms, arg) => Promise.all(ps.map((p) => wait(p, fn, ms, arg))).then((r) => r.every(Boolean));
const shots = (ps, name) => Promise.all(ps.map((p) => q.shot(p.page, `online-${name}-${p.nick}`)));
const ev = (p, fn, arg) => p.page.evaluate(fn, arg);
const launch = (p, id) => ev(p, (id) => { const b = window.__bloop; void b.launchGame(b.listGames().find((g) => g.id === id)); }, id);
const syncs = async (ps, key) => (await Promise.all(ps.map((p) => ev(p, (k) => (window.__sync || []).filter((s) => s.key === k).at(-1) ?? null, key))));
function spread(name, s) {
  const has = s.filter(Boolean);
  const d = has.length ? Math.max(...has.map((x) => x.wall)) - Math.min(...has.map((x) => x.wall)) : -1;
  const same = has.every((x) => x.at === has[0].at);
  ok(`${name}: mesmo horário para todos`, has.length === s.length && same, has.map((x) => Math.round(x.fired - x.at)).join('/') + ' ms depois do já' + (same && has.length === s.length ? '' : ' ' + JSON.stringify(s)));
  ok(`${name}: diferença entre aparelhos < 250 ms`, d >= 0 && d < 250, `${d.toFixed(0)} ms (relógio de parede da mesma máquina)`);
}
const errs = (ps, step) => { const e = ps.flatMap((p) => p.errs.filter((x) => /PAGEERROR/.test(x)).map((x) => p.nick + ': ' + x)); ok(`[${step}] sem erros JS`, !e.length, e.slice(0, 2).join(' | ').slice(0, 400)); for (const p of ps) p.errs.length = 0; };
const home = async (ps) => { for (const p of ps) await ev(p, () => window.__bloop.closeHost()); await ps[0].page.waitForTimeout(900); };

const T = { q, ok, wait, all, shots, ev, launch, syncs, spread, errs, home };
(async () => {
  const url = await server();
  const A = await player(url, 'land915', 'Ana');
  const B = await player(url, 'land740', 'Beto');
  const C = process.env.QA_N === '2' ? null : await player(url, 'tab', 'Caio'); // QA_N=2: só dois (jogos pesados)
  const ps = [A, B, C].filter(Boolean);
  ok('A cria o grupo', await ev(A, () => window.__online.sq.createSquad()));
  const g = await ev(A, () => { const s = window.__online.sq.squad(); return { id: s.id, code: s.code }; });
  for (const p of ps.slice(1)) await ev(p, (g) => window.__online.sq.joinSquad(g.id, g.code), g);
  ok('todos no grupo, A é a líder', await all(ps, (n) => { const s = window.__online.sq.squad(); return s?.members.filter((m) => m.on).length === n; }, 15000, ps.length));
  for (const s of STEPS) {
    const m = await import(`./online-junto/${s}.mjs`);
    console.log(`\n— ${s}`);
    await m.default(T, A, B, C);
    errs(ps, s);
    await home(ps);
  }
  q.writeJSON('online-junto-report.json', checks);
})()
  .catch((e) => { console.error(e); process.exitCode = 2; })
  .finally(async () => {
    await q.closeBrowser(); stop();
    const f = checks.filter((c) => !c.pass);
    console.log(`\nONLINE JUNTO: ${checks.length - f.length}/${checks.length} ok`);
    if (f.length) process.exitCode = 1;
  });

/* SALA DE 20 — servidor local de verdade (wrangler): 20 entram, o 21º não; versão antiga no meio segura em 6; os outros jogos continuam em 4;
 * e a posição de quem está longe chega menos vezes.   node scripts/ouro-app/muitos-sala.mjs <dist> */
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
const PORTA = process.env.PORTA ?? '8998', B = `127.0.0.1:${PORTA}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ruim = 0;
const ok = (n, c, x = '') => { if (!c) ruim++; console.log(`${c ? '✓' : '✗'} ${n}${x ? ' — ' + x : ''}`); };
const srv = spawn('npx', ['wrangler', 'dev', '--local', '--port', PORTA, '--ip', '127.0.0.1', '--assets', resolve(process.argv[2]), '--persist-to', mkdtempSync(join(tmpdir(), 'ouro-sala-')), '--show-interactive-dev-session=false'], { stdio: 'ignore', detached: true, env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
const entra = (path, code, i, mais = '') => new Promise((res, rej) => {
  const w = new WebSocket(`ws://${B}/api/${path}/${code}?id=v${String(i).padStart(32, '0')}&name=P${i}&skin=ouro&auto=1${mais}`);
  w.L = []; w.b = 0; w.onmessage = (e) => { const m = JSON.parse(e.data); w.L.push(m); w.b += e.data.length; if (m.t === 'welcome' || m.t === 'reject') res(w); }; w.onerror = () => rej(new Error('não abriu'));
});
const foi = (w) => w.L[0].t === 'welcome';
try {
  for (let i = 0; i < 160 && !(await fetch(`http://${B}/api/ouro/config`).then((r) => r.ok, () => false)); i++) await sleep(400);
  for (const p of ['ouro/rota', 'ouro/room']) {
    const L = []; for (let i = 1; i <= 21; i++) L.push(await entra(p, 'ABCDE', i, '&gente=20'));
    ok(`${p}: 20 entram e o 21º não`, L.slice(0, 20).every(foi) && L[20].L[0].reason === 'full', L[20].L[0].reason ?? L[20].L[0].t);
    if (p === 'ouro/rota') {
      // 1 e 2 juntos, 3 a 300 m, 4 a 700 m, 5 em outra estrada
      const s = { 1: 1000, 2: 1010, 3: 1300, 4: 1700, 5: 1000 };
      for (const w of L) w.L.length = 0, (w.b = 0);
      for (let k = 0; k < 40; k++) { for (let i = 1; i <= 5; i++) { const d = [k * 100, s[i] * 100, 0, 0, 0, 0, 0, 1]; if (k % 20 === 0) d.push(i === 5 ? 9 : 7); L[i - 1].send(JSON.stringify({ t: 'q', d })); } await sleep(100); }
      await sleep(300);
      const n = [2, 3, 4, 5].map((i) => L[0].L.filter((m) => m.t === 'q' && Number(m.from.slice(1)) === i).length);
      ok('de perto chega tudo; longe, menos; outra estrada, menos ainda', n[0] === 40 && n[1] < 26 && n[1] > 14 && n[2] < 14 && n[2] > 6 && n[3] < 9 && n[3] >= 3, `em 4 s: a 10 m ${n[0]}, a 300 m ${n[1]}, a 700 m ${n[2]}, outra estrada ${n[3]}`);
      const um = JSON.stringify(L[0].L.find((m) => m.t === 'q')).length; console.log(`pacote curto com remetente: ${um} letras`);
    }
    for (const w of L) w.close();
    await sleep(500);
  }
  const V = []; V.push(await entra('ouro/rota', 'BCDEF', 1, '')); for (let i = 2; i <= 7; i++) V.push(await entra('ouro/rota', 'BCDEF', i, '&gente=20'));
  ok('com um aparelho antigo na sala o limite fica em 6', V.slice(0, 6).every(foi) && V[6].L[0].reason === 'full');
  const N = []; for (let i = 1; i <= 7; i++) N.push(await entra('ouro/rota', 'CDEFG', i, '&gente=20')); const velho = await entra('ouro/rota', 'CDEFG', 30, '');
  ok('aparelho antigo não entra em sala com mais de 6', velho.L[0].reason === 'full');
  const P = []; for (let i = 1; i <= 5; i++) P.push(await entra('pink/room', 'DEFGH', i, '&gente=20'));
  ok('salas dos outros jogos continuam com 4', P.slice(0, 4).every(foi) && P[4].L[0].reason === 'full');
} catch (e) { ruim++; console.log('parou:', e.stack?.slice(0, 400)); }
try { process.kill(-srv.pid); } catch { /* já saiu */ }
console.log(ruim ? `${ruim} FALHARAM` : 'TUDO CERTO'); process.exit(ruim ? 1 : 0);

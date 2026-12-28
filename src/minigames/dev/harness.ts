/* Página de desenvolvimento (dev-minigames.html) — NÃO faz parte do jogo.
 * Abre qualquer minijogo com dificuldade e semente escolhidas, resolve sozinho (ponteiro virtual)
 * e serve de alvo para o teste automático scripts/qa/minigames.mjs. */
import '@fontsource/fredoka/500.css';
import '@fontsource/fredoka/600.css';
import { listMinigames, openMinigame, type Diff, type MinigameResult } from '../index';
import type { TestHook } from '../stage';

interface Win {
  __mg?: TestHook;
  __mgLast: MinigameResult | null;
  __mgBusy: boolean;
  __mgSaid: string;
  __mgDev: { list: typeof listMinigames; open: (id: string, d?: number, seed?: number, auto?: boolean) => Promise<MinigameResult> };
}
const w = window as unknown as Win;
const app = document.getElementById('app')!;
const q = new URLSearchParams(location.search);
let diff = Number(q.get('d') ?? 1) as Diff;
let seed = Number(q.get('seed') ?? 1);
let auto = q.get('auto') === '1';
w.__mgLast = null;
w.__mgBusy = false;
w.__mgSaid = '';

const css = document.createElement('style');
css.textContent = `
h1{font-size:20px;margin:4px 0 8px}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0}
.row button,.row input{font:inherit;font-size:16px;padding:8px 14px;border-radius:12px;border:2px solid #2a0b5c;background:#fff;color:#2a0b5c;cursor:pointer}
.row button.on{background:#ffcf2e}
.row input{width:90px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
.grid button{font:inherit;font-size:17px;padding:14px 8px;border-radius:14px;border:3px solid #2a0b5c;background:#7a4ad8;color:#fff;cursor:pointer;box-shadow:0 4px 0 #120630}
.grid small{display:block;opacity:.75;font-size:12px}
#log{font:13px/1.5 ui-monospace,monospace;white-space:pre-wrap;opacity:.9;margin-top:10px}`;
document.head.appendChild(css);

const log = (s: string) => {
  const el = document.getElementById('log');
  if (el) el.textContent = s + '\n' + el.textContent;
};
async function run(id: string, d: number = diff, s = seed, a = auto): Promise<MinigameResult> {
  w.__mgLast = null;
  w.__mgBusy = true;
  const p = openMinigame(id, { seed: s, difficulty: d as Diff, say: (x) => (w.__mgSaid = x) });
  if (a) w.__mg?.auto(true);
  const r = await p;
  w.__mgLast = r;
  w.__mgBusy = false;
  log(`${r.ok ? '✓' : '×'} ${id} d${d} semente ${s} — ${r.time}s, dicas ${r.hints}`);
  return r;
}
w.__mgDev = { list: listMinigames, open: run };

function render(): void {
  const list = listMinigames();
  app.innerHTML = `<h1>Minijogos — ${list.length} mecânicas</h1>
<div class="row">Dificuldade ${[1, 2, 3].map((d) => `<button data-d="${d}" class="${d === diff ? 'on' : ''}">${['5–6 anos', '7–9 anos', '10–15 anos'][d - 1]}</button>`).join('')}
Semente <input id="seed" type="number" value="${seed}"><button id="rnd">sortear</button>
<button id="auto" class="${auto ? 'on' : ''}">resolver sozinho</button><button id="all">rodar todos</button></div>
<div class="grid">${list.map((m) => `<button data-id="${m.id}">${m.name}<small>${m.kind}</small></button>`).join('')}</div><div id="log"></div>`;
  app.querySelectorAll<HTMLButtonElement>('[data-d]').forEach((b) => b.addEventListener('click', () => ((diff = Number(b.dataset.d) as Diff), render())));
  app.querySelectorAll<HTMLButtonElement>('[data-id]').forEach((b) => b.addEventListener('click', () => void run(b.dataset.id!)));
  const si = app.querySelector<HTMLInputElement>('#seed')!;
  si.addEventListener('change', () => (seed = Number(si.value) || 0));
  app.querySelector('#rnd')!.addEventListener('click', () => ((seed = Math.floor(Math.random() * 99999)), render()));
  app.querySelector('#auto')!.addEventListener('click', () => ((auto = !auto), render()));
  app.querySelector('#all')!.addEventListener('click', async () => {
    for (const m of list) await run(m.id, diff, seed, true);
  });
}
render();
const first = q.get('id');
if (first) void run(first);

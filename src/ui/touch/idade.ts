/* ============================================================
 *  FAIXA DE IDADE — pergunta UMA vez (por ícones, dá para pular) e fica nos Ajustes.
 *  Serve só para a ergonomia dos controles (./ergo.ts): tamanho, posição, espaçamento,
 *  mira assistida, e para a Loja do Estúdio não mostrar jogos acima da idade. A idade não vai para
 *  servidor nenhum; fica em bw-controls junto das outras preferências de controle. Os pedidos da
 *  Loja levam só o teto da etiqueta (0, 7, 10 ou 13), que o servidor usa na hora e não guarda.
 *
 *    initAgeAsk()            — liga: pergunta na primeira entrada em jogo (bus 'host-open')
 *    askAge(force?, done?)   — abre a pergunta agora; `done` = pedida pela Loja, avisa ao fechar
 *    agePicker(onPick?)      — a fileira de 5 cartões, para embutir (Ajustes)
 * ============================================================ */
import { pushBack } from '../../core/back';
import { bus } from '../../core/events';
import { tap } from '../../core/haptics';
import { narrationOn } from '../../core/narration';
import { getLang, t } from '../../i18n';
import { AGE_BANDS, controls, onControlsChange, setControl, type AgeBand } from './settings';

type Band = Exclude<AgeBand, ''>;
const LABEL: Record<Band, string> = { a5: '5–6', a7: '7–9', a10: '10–12', a13: '13+', adult: '' };
const HEIGHT: Record<Band, number> = { a5: 0.5, a7: 0.62, a10: 0.76, a13: 0.9, adult: 1 };
const COLOR: Record<Band, string> = { a5: '#ffb03a', a7: '#4fd67a', a10: '#5ef0ff', a13: '#b48cff', adult: '#ff7aa8' };

/** bonequinho que cresce com a idade (o ícone É a informação: a criança escolhe pelo tamanho) */
function figure(b: Band): string {
  const h = HEIGHT[b];
  const c = COLOR[b];
  const H = 56 * h;
  const head = b === 'adult' ? 8.5 : 9.5 - h * 1.5;
  const top = 62 - H;
  const bodyTop = top + head * 2 + 1.5;
  const w = 9 + h * 6;
  return `<svg viewBox="0 0 48 64" width="48" height="64" aria-hidden="true"><ellipse cx="24" cy="62" rx="${(w * 0.9).toFixed(1)}" ry="2" fill="rgba(0,0,0,.25)"/><rect x="${(24 - w / 2).toFixed(1)}" y="${bodyTop.toFixed(1)}" width="${w.toFixed(1)}" height="${(61 - bodyTop).toFixed(1)}" rx="${(w / 2.6).toFixed(1)}" fill="${c}" stroke="#1a0b3d" stroke-width="2"/><circle cx="24" cy="${(top + head).toFixed(1)}" r="${head.toFixed(1)}" fill="#ffe1c4" stroke="#1a0b3d" stroke-width="2"/></svg>`;
}

function label(b: Band): string {
  return b === 'adult' ? t('idade.adult', 'Adulto') : LABEL[b];
}
function spoken(b: Band): string {
  return b === 'adult' ? t('idade.adult', 'Adulto') : b === 'a13' ? t('idade.s13', '13 anos ou mais') : t('idade.sN', '{0} anos').replace('{0}', LABEL[b].replace('–', ' ' + t('idade.to', 'a') + ' '));
}

const CSS = `
.tc-age-cards{display:flex;gap:var(--tc-gap,10px);justify-content:center;flex-wrap:wrap}
.tc-age-card{font:inherit;color:inherit;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:2px;width:84px;min-height:104px;padding:6px 4px 8px;box-sizing:border-box;border-radius:18px;border:3px solid rgba(255,255,255,.22);background:rgba(255,255,255,.08);cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;transition:transform .12s,border-color .12s,background .12s}
.tc-age-card b{font-weight:800;font-size:17px;line-height:1.1;white-space:nowrap}
.tc-age-card.on{border-color:#5ef0ff;background:rgba(94,240,255,.2)}
.tc-age-card:active{transform:scale(.94)}
.tc-age{position:fixed;inset:0;z-index:2147478000;display:grid;place-items:center;background:rgba(10,4,30,.72);padding:calc(var(--edge-t,8px) + 6px) calc(var(--edge-r,12px) + 8px) calc(var(--edge-b,8px) + 6px) calc(var(--edge-l,12px) + 8px);box-sizing:border-box;animation:tc-age-in .2s ease-out}
@keyframes tc-age-in{from{opacity:0}to{opacity:1}}
.tc-age-box{max-width:min(560px,100%);max-height:100%;overflow:auto;display:flex;flex-direction:column;align-items:center;gap:10px;padding:14px 16px 12px;border-radius:24px;background:linear-gradient(180deg,#3a1b7a,#24104f);color:#fff;font-family:var(--font,'Fredoka',system-ui,sans-serif);box-shadow:0 14px 50px rgba(0,0,0,.5);border:3px solid rgba(255,255,255,.16)}
.tc-age-box h2{margin:0;font-size:20px;font-weight:800;text-align:center;display:flex;align-items:center;gap:8px}
.tc-age-box p{margin:0;font-size:13px;opacity:.8;text-align:center}
.tc-age-skip{font:inherit;font-weight:700;font-size:14px;color:inherit;background:transparent;border:2px solid rgba(255,255,255,.28);border-radius:14px;padding:8px 18px;min-height:44px;cursor:pointer;touch-action:manipulation}
@media (max-height:380px){.tc-age-card{min-height:92px;width:78px}.tc-age-box{gap:7px;padding:10px 12px}}
`;
let cssDone = false;
function css(): void {
  if (cssDone) return;
  cssDone = true;
  const s = document.createElement('style');
  s.id = 'tc-age-css';
  s.textContent = CSS;
  document.head.appendChild(s);
}

const LANGS: Record<string, string> = { pt: 'pt-BR', en: 'en-US', es: 'es-ES', de: 'de-DE', fr: 'fr-FR', it: 'it-IT', ja: 'ja-JP', ko: 'ko-KR', ru: 'ru-RU', tr: 'tr-TR', id: 'id-ID', zh: 'zh-CN' };
function say(text: string): void {
  try {
    const ss = window.speechSynthesis;
    if (!narrationOn() || !ss || typeof SpeechSynthesisUtterance === 'undefined') return;
    ss.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = LANGS[getLang()] ?? 'pt-BR';
    u.pitch = 1.15;
    ss.speak(u);
  } catch {
    /* sem voz: fica o ícone */
  }
}

/** Fileira de cartões de idade (marca a atual; tocar escolhe e grava). */
export function agePicker(onPick?: (b: Band) => void): HTMLElement {
  css();
  const box = document.createElement('div');
  box.className = 'tc-age-cards';
  box.setAttribute('role', 'radiogroup');
  box.setAttribute('aria-label', t('idade.title', 'Quantos anos você tem?'));
  const cards = AGE_BANDS.map((b) => {
    const c = document.createElement('button');
    c.type = 'button';
    c.className = 'tc-age-card';
    c.dataset.age = b;
    c.setAttribute('role', 'radio');
    c.setAttribute('aria-label', spoken(b));
    c.innerHTML = figure(b) + `<b>${label(b)}</b>`;
    c.onclick = () => {
      tap('light');
      setControl('age', b);
      setControl('ageAsked', true);
      say(spoken(b));
      onPick?.(b);
    };
    box.appendChild(c);
    return c;
  });
  const sync = () => {
    for (const c of cards) {
      const on = c.dataset.age === controls.age;
      c.classList.toggle('on', on);
      c.setAttribute('aria-checked', String(on));
    }
  };
  sync();
  let seen = false;
  const off = onControlsChange(() => {
    if (box.isConnected) seen = true;
    else if (seen) return off();
    sync();
  });
  return box;
}

let open: HTMLElement | null = null;
/** Abre a pergunta (uma vez só, a não ser com force). Devolve false se não abriu. */
export function askAge(force = false, done?: () => void): boolean {
  if (open || (!force && controls.ageAsked)) return false;
  css();
  const root = document.createElement('div');
  root.className = 'tc-age';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.dataset.inputCtx = 'menu';
  const box = document.createElement('div');
  box.className = 'tc-age-box';
  const h = document.createElement('h2');
  h.innerHTML = `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M7 11V5.5a1.5 1.5 0 013 0V10m0 0V4a1.5 1.5 0 013 0v6m0 0V5.5a1.5 1.5 0 013 0V11m0 0V8.5a1.5 1.5 0 013 0V15a6 6 0 01-6 6h-1.6a6 6 0 01-4.6-2.2L4 15.2a1.6 1.6 0 012.5-2L7 13.8" fill="none" stroke="#5ef0ff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg><span></span>`;
  h.querySelector('span')!.textContent = t('idade.title', 'Quantos anos você tem?');
  const p = document.createElement('p');
  p.textContent = done ? t('idade.why2', 'É para mostrar só os jogos da sua idade.') : t('idade.why', 'É para os botões ficarem do tamanho da sua mão.');
  const skip = document.createElement('button');
  skip.type = 'button';
  skip.className = 'tc-age-skip';
  skip.textContent = t('idade.skip', 'Pular');
  let pop = (): void => undefined;
  const close = () => {
    if (!open) return;
    open = null;
    pop();
    setControl('ageAsked', true);
    root.remove();
    done?.();
  };
  const cards = agePicker(() => window.setTimeout(close, 380));
  cards.querySelector<HTMLElement>(`[data-age=a7]`)?.setAttribute('data-nav-default', '');
  skip.onclick = () => {
    tap('light');
    close();
  };
  box.append(h, cards, p, skip);
  root.appendChild(box);
  // toque/clique no jogo de baixo não passa
  for (const ev of ['pointerdown', 'pointerup', 'click', 'touchstart', 'mousedown', 'wheel']) root.addEventListener(ev, (e) => e.stopPropagation());
  document.body.appendChild(root);
  open = root;
  pop = pushBack(close);
  say(t('idade.title', 'Quantos anos você tem?'));
  return true;
}

let started = false;
/**
 * Pergunta na primeira entrada em um jogo. Em automação (navigator.webdriver) fica quieta para não
 * travar os roteiros de QA dos outros jogos — use `?ageask=1` para testar a pergunta.
 */
export function initAgeAsk(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  const auto = !!navigator.webdriver && !/[?&]ageask=1/.test(location.search);
  bus.on('host-open', () => {
    if (controls.ageAsked || auto) return;
    window.setTimeout(() => askAge(), 350);
  });
}

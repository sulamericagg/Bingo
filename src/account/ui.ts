/**
 * MINHA CONTA — por figuras e com pouco texto: minhas figuras · outro aparelho · já tenho conta · avisos ·
 * cópias guardadas · apagar tudo. Aberta em Ajustes, no onboarding ("Já tenho conta") e por ?ligar=.
 */
import './ui.css';
import { FIGURES, LINK_LEN, REC_LEN } from '../../shared/account';
import * as haptics from '../core/haptics';
import { audio } from '../core/audio';
import { isNative } from '../core/platform';
import { save } from '../core/storage';
import { ONLINE } from '../config';
import { t } from '../i18n';
import { profile } from '../services/profile';
import { getPlayer } from '../services/online';
import { openSheet, skinThumb, toast, type Sheet } from '../social/sheet';
import { icon } from '../ui/icons';
import { drawBloopQr, openScanner } from '../ui/scan';
import { backToPrev, eraseAccount, pendingLink, restored, switchTo } from './boot';
import { figureSvg } from './figures';
import { forcePushRefresh, pushCan, pushState, refreshPush, setPush } from './push';
import { call, ensureSession, info, isFail, isStandalone, keepPics, lsGet, lsSet, openPrev, prevCred, savedPics, setHasCode, type Fail } from './session';
import { cloudState, onCloud, pushAll, scan } from './sync';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const fig = (n: (typeof FIGURES)[number]) => figureSvg(FIGURES.indexOf(n));
const tap = () => (haptics.tap('light'), audio.click());
const isIPhone = /iPhone|iPad/.test(navigator.userAgent);

function why(f: Fail): string {
  if (f.error === 'rate') return t('conta.wait', 'Muitas tentativas. Espere {n} min.', { n: Math.max(1, Math.ceil((f.wait ?? 60) / 60)) });
  if (f.error === 'offline' || f.error === 'server_error') return t('conta.net', 'Sem internet agora.');
  return t('conta.wrong', 'Não deu certo. Confira e tente de novo!');
}
function busy(): () => void {
  const el = document.createElement('div');
  el.className = 'ac-busy';
  el.innerHTML = '<i></i>';
  document.body.appendChild(el);
  return () => el.remove();
}
const reload = () => location.replace(location.pathname);

/* ============================== tela principal ============================== */

export function openAccount(): void {
  const s = openSheet(t('conta.title', 'Minha conta'), 'user', { id: 'account' });
  const name = getPlayer()?.name || profile.nick || 'Bloop';
  s.body.innerHTML = `
    <div class="ac-top"><div><b></b><span class="ac-st"><i></i><span></span></span></div></div>
    <div class="ac-grid">
      <button class="ac-tile pink" data-a="pics"><span class="ac-art">${fig('gato')}${fig('estrela')}${fig('foguete')}</span>${t('conta.pics', 'Minhas figuras')}${info.code ? '' : '<i class="ac-dot"></i>'}</button>
      <button class="ac-tile cyan" data-a="link"><span class="ac-art">${icon('link', { size: 48 })}</span>${t('conta.other', 'Outro aparelho')}</button>
      <button class="ac-tile green" data-a="have"><span class="ac-art">${fig('chave')}</span>${t('conta.have', 'Já tenho conta')}</button>
      <button class="ac-tile" data-a="copies"><span class="ac-art">${icon('clock', { size: 48 })}</span>${t('conta.copies', 'Cópias guardadas')}</button>
    </div>
    <div class="ac-more"></div>
    <button class="ac-row danger" data-a="del"><span>${t('conta.del', 'Apagar minha conta e meus dados')}</span></button>`;
  s.body.querySelector('.ac-top b')!.textContent = name + (profile.handle ? '  @' + profile.handle : '');
  s.body.querySelector('.ac-top')!.prepend(skinThumb(save.skin, 64, save.skin === 'custom' ? save.avatar : undefined));
  const st = s.body.querySelector<HTMLElement>('.ac-st')!;
  const paint = () => {
    const c = cloudState();
    st.className = 'ac-st ' + c;
    st.lastElementChild!.textContent = c === 'ok' ? t('conta.saved', 'Tudo salvo na nuvem') : c === 'busy' ? t('conta.saving', 'Salvando…') : c === 'full' ? t('conta.full', 'A nuvem encheu') : t('conta.offline', 'Sem internet: salva quando voltar');
  };
  paint();
  s.onClose(onCloud(paint));
  void scan().then(() => pushAll()).then(paint);
  const act: Record<string, () => void> = { pics: openPics, link: openLink, have: () => openHave(), copies: () => void openCopies(), del: openDelete };
  s.body.querySelectorAll<HTMLElement>('[data-a]').forEach((b) => (b.onclick = () => (tap(), act[b.dataset.a!]())));
  void more(s);
}

function row(parent: HTMLElement, art: string, text: string, sub: string, run: () => void, tog?: boolean): HTMLButtonElement {
  const b = document.createElement('button');
  b.className = 'ac-row' + (tog ? ' on' : '');
  b.innerHTML = `<i class="ac-ic">${art}</i><span>${esc(text)}${sub ? `<small>${esc(sub)}</small>` : ''}</span>${tog === undefined ? '' : '<b class="ac-tog"></b>'}`;
  if (tog !== undefined) b.setAttribute('aria-pressed', String(tog));
  b.onclick = () => (tap(), run());
  parent.appendChild(b);
  return b;
}

async function more(s: Sheet): Promise<void> {
  const box = s.body.querySelector<HTMLElement>('.ac-more')!;
  const can = await pushCan();
  if (!s.root.isConnected) return;
  box.innerHTML = '';
  if (can === 'yes' || can === 'blocked') {
    const p = pushState();
    const on = p.on && can === 'yes';
    const set = async (n: typeof p) => {
      if (can === 'blocked') return toast(t('conta.alertsNo', 'Os avisos estão bloqueados neste aparelho.'));
      const ok = await setPush(n);
      if (!ok) toast(t('conta.alertsNo', 'Os avisos estão bloqueados neste aparelho.'));
      void more(s);
    };
    row(box, icon('megaphone', { size: 36 }), t('conta.alerts', 'Avisos de convite'), t('conta.alertsHint', 'Quando um amigo chamar você para brincar.'), () => void set({ ...p, on: !on }), on);
    if (on) {
      row(box, fig('lua'), t('conta.sleep', 'Silêncio para dormir'), '21:00 – 8:00', () => void set({ ...p, sleep: !p.sleep }), p.sleep);
      const quiet = p.dnd > Date.now();
      row(box, fig('nuvem'), t('conta.dnd', 'Não perturbe hoje'), '', () => void set({ ...p, dnd: quiet ? 0 : new Date().setHours(23, 59, 59, 0) }), quiet);
    }
  }
  if (!isNative && isIPhone && !isStandalone()) row(box, icon('home', { size: 36 }), t('conta.home', 'Colocar na Tela de Início'), can === 'home' ? t('conta.alerts', 'Avisos de convite') : '', () => void openHome());
  if (info.devices > 1)
    row(box, icon('lock', { size: 36 }), t('conta.unlink', 'Desligar os outros aparelhos'), t('conta.devices', '{n} aparelhos', { n: info.devices }), () =>
      confirm(t('conta.unlink', 'Desligar os outros aparelhos'), t('conta.unlinkSure', 'Eles saem da sua conta agora.'), async () => {
        const r = await call('/unlink', {});
        if (isFail(r)) return toast(why(r));
        await ensureSession(true);
        toast('✓', 'check');
        openAccount();
      }),
    );
  if (prevCred())
    row(box, icon('refresh', { size: 36 }), t('conta.back', 'Voltar para a conta de antes'), '', () =>
      confirm(t('conta.back', 'Voltar para a conta de antes'), t('conta.switch', 'Este aparelho vai trocar de conta. A de agora fica guardada na nuvem.'), async () => {
        const off = busy();
        if (await backToPrev(openPrev)) return forcePushRefresh(), reload();
        off();
        toast(t('conta.net', 'Sem internet agora.'));
      }),
    );
}

function confirm(title: string, text: string, yes: () => void | Promise<void>): void {
  const s = openSheet(title, 'warning', { small: true, id: 'account-sure' });
  s.body.innerHTML = `<p class="ac-hint">${esc(text)}</p><div class="ac-foot"><button class="sc-btn ghost">${t('common.cancel', 'Cancelar')}</button><button class="sc-btn green">${icon('check', { size: 26 })}</button></div>`;
  const [no, ok] = s.body.querySelectorAll('button');
  no.onclick = s.close;
  ok.onclick = () => (tap(), s.close(), void yes());
}

/* ============================== minhas figuras ============================== */

const grid = (p: number[], six = false) => `<div class="ac-pics${six ? ' six' : ''}">${p.map((x, i) => `<div class="ac-pic" data-f="${x}">${figureSvg(x)}<em>${i + 1}</em></div>`).join('')}</div>`;

export function openPics(): void {
  const s = openSheet(t('conta.pics', 'Minhas figuras'), 'lock', { id: 'account-pics' });
  const show = (p: number[]) => {
    s.body.innerHTML = `<p class="ac-hint">${t('conta.picsHint', 'Com elas você volta em qualquer aparelho. Tire uma foto e não mostre para ninguém!')}</p>${grid(p)}
      <div class="ac-foot"><button class="sc-btn ghost sq" aria-label="${esc(t('conta.newPics', 'Trocar as figuras'))}">${icon('refresh', { size: 28 })}</button><button class="sc-btn green">${icon('check', { size: 26 })}</button></div>`;
    const [again, ok] = s.body.querySelectorAll('button');
    again.onclick = () => confirm(t('conta.newPics', 'Trocar as figuras'), t('conta.newPicsSure', 'As figuras antigas param de funcionar.'), make);
    ok.onclick = () => (tap(), s.close());
  };
  const make = async () => {
    const off = busy();
    const r = (await ensureSession()) ? await call<{ pics: number[] }>('/code', {}) : { error: 'offline' };
    off();
    if (isFail(r)) return toast(why(r));
    keepPics(r.pics);
    setHasCode();
    document.querySelector('#account .ac-dot')?.remove();
    if (s.root.isConnected) show(r.pics);
  };
  const p = savedPics();
  if (p) return show(p);
  // já tem figuras, mas elas foram criadas em outro aparelho (só o hash fica no servidor): dá para trocar
  s.body.innerHTML = `<p class="ac-hint">${info.code ? t('conta.picsElsewhere', 'Suas figuras estão guardadas em outro aparelho.') : t('conta.picsHint', 'Com elas você volta em qualquer aparelho. Tire uma foto e não mostre para ninguém!')}</p>
    <div class="ac-pics">${'<div class="ac-ghost"></div>'.repeat(9)}</div>
    <div class="ac-foot"><button class="sc-btn ${info.code ? 'violet' : 'green'} wide">${info.code ? t('conta.newPics', 'Trocar as figuras') : t('conta.makePics', 'Criar minhas figuras')}</button></div>`;
  s.body.querySelector('button')!.onclick = () => (tap(), info.code ? confirm(t('conta.newPics', 'Trocar as figuras'), t('conta.newPicsSure', 'As figuras antigas param de funcionar.'), make) : void make());
}

/* ============================== ligar outro aparelho ============================== */

export function openLink(): void {
  const s = openSheet(t('conta.other', 'Outro aparelho'), 'link', { id: 'account-link' });
  let timer = 0;
  s.onClose(() => clearInterval(timer));
  const load = async () => {
    clearInterval(timer);
    s.body.innerHTML = `<p class="ac-hint">${t('conta.otherHint', 'No outro aparelho, toque em “Já tenho conta” e aponte a câmera ou toque nas 6 figuras.')}</p>`;
    // o outro aparelho precisa achar tudo lá em cima
    void scan().then(() => pushAll());
    const r = (await ensureSession()) ? await call<{ token: string; pics: number[]; exp: number }>('/link', { kind: 'dev' }) : { error: 'offline' };
    if (!s.root.isConnected) return;
    if (isFail(r)) return void s.body.insertAdjacentHTML('beforeend', `<div class="ac-msg">${esc(why(r))}</div>`);
    s.body.insertAdjacentHTML('beforeend', `<canvas class="ac-qr"></canvas><div class="ac-bar"><i></i></div>${grid(r.pics, true)}`);
    const url = `${(isNative ? ONLINE.nativeApiBase : location.origin + location.pathname).replace(/\/+$/, '')}/?ligar=${r.token}`;
    s.body.querySelector('canvas')!.dataset.url = url;
    void drawBloopQr(s.body.querySelector('canvas')!, url, 210);
    const bar = s.body.querySelector<HTMLElement>('.ac-bar i')!;
    const t0 = Date.now();
    timer = window.setInterval(() => {
      const k = 1 - (Date.now() - t0) / 295_000;
      bar.style.transform = `scaleX(${Math.max(0, k)})`;
      if (k <= 0) void load();
    }, 500);
  };
  void load();
}

/* ============================== já tenho conta ============================== */

async function enter(how: { pics: number[] } | { token: string }, fail: (m: string) => void): Promise<void> {
  const off = busy();
  const r = await switchTo(how).catch(() => ({ error: 'offline' }) as Fail);
  if (r === 'ok') return forcePushRefresh(), reload();
  off();
  fail(why(r));
}

/** `first` = onboarding (ainda não há o que perder aqui): entra sem perguntar. */
export function openHave(first = false): void {
  const s = openSheet(t('conta.have', 'Já tenho conta'), 'user', { id: 'account-have' });
  const sel: number[] = [];
  s.body.innerHTML = `<p class="ac-hint">${t('conta.haveHint', 'Toque nas suas figuras, na ordem.')}</p>
    <div class="ac-slots">${Array.from({ length: REC_LEN }, () => '<button class="ac-slot" tabindex="-1"></button>').join('')}</div>
    <div class="ac-msg" role="status"></div>
    <div class="ac-keys">${FIGURES.map((n, i) => `<button class="ac-key" data-i="${i}" aria-label="${n}">${figureSvg(i)}</button>`).join('')}</div>
    <div class="ac-foot"><button class="sc-btn violet sq" data-x="scan" aria-label="${esc(t('conta.scan', 'Ler o QR'))}">${icon('camera', { size: 30 })}</button><button class="sc-btn violet sq" data-x="code" aria-label="${esc(t('conta.code', 'Código do Bloop'))}">${icon('mail', { size: 30 })}</button><button class="sc-btn green" data-x="go" disabled>${t('conta.enter', 'Entrar')}</button></div>`;
  const slots = [...s.body.querySelectorAll<HTMLElement>('.ac-slot')];
  const msg = s.body.querySelector<HTMLElement>('.ac-msg')!;
  const go = s.body.querySelector<HTMLButtonElement>('[data-x=go]')!;
  const paint = () => {
    slots.forEach((el, i) => {
      el.classList.toggle('on', i < sel.length);
      el.innerHTML = i < sel.length ? figureSvg(sel[i]) : '';
    });
    go.disabled = sel.length !== REC_LEN && sel.length !== LINK_LEN;
  };
  const say = (m: string) => {
    msg.textContent = m;
    if (m) haptics.tap('heavy');
  };
  const ask = (how: { pics: number[] } | { token: string }) => {
    if (first) return void enter(how, say);
    confirm(t('conta.have', 'Já tenho conta'), t('conta.switch', 'Este aparelho vai trocar de conta. A de agora fica guardada na nuvem.'), () => enter(how, say));
  };
  s.body.querySelectorAll<HTMLElement>('.ac-key').forEach(
    (b) =>
      (b.onclick = () => {
        if (sel.length >= REC_LEN) return;
        tap();
        sel.push(Number(b.dataset.i));
        say('');
        paint();
      }),
  );
  // tocar numa figura já escolhida tira ela e as seguintes
  slots.forEach((el, i) => (el.onclick = () => i < sel.length && (tap(), sel.splice(i), paint())));
  go.onclick = () => (tap(), ask({ pics: [...sel] }));
  s.body.querySelector<HTMLElement>('[data-x=scan]')!.onclick = async () => {
    tap();
    const txt = await openScanner({ title: t('conta.scan', 'Ler o QR'), hint: t('conta.scanHint', 'Aponte para o QR do seu outro aparelho'), accept: (x) => !!tokenIn(x) });
    const tk = txt && tokenIn(txt);
    if (tk) ask({ token: tk });
  };
  s.body.querySelector<HTMLElement>('[data-x=code]')!.onclick = () => {
    tap();
    const c = openSheet(t('conta.code', 'Código do Bloop'), 'mail', { small: true, id: 'account-code' });
    c.body.innerHTML = `<input class="ac-in" maxlength="24" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXXX-XXXXX" aria-label="${esc(t('conta.code', 'Código do Bloop'))}"/><div class="ac-foot"><button class="sc-btn green wide">${t('conta.enter', 'Entrar')}</button></div>`;
    const inp = c.body.querySelector('input')!;
    inp.focus();
    c.body.querySelector('button')!.onclick = () => {
      const v = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (v.length >= 10) c.close(), ask({ token: v });
    };
  };
  paint();
}

/** Código de ligação dentro de um link/QR nosso ('' = não é). */
function tokenIn(txt: string): string {
  const m = /(?:[?&]ligar=|^bloopworld:\/\/ligar\/)([A-Z0-9]{10,24})(?:$|[&#])/i.exec(txt.trim());
  return m ? m[1].toUpperCase() : '';
}
/** bloopworld://ligar/… e https://…?ligar=… abertos no app instalado. */
export function openAccountLink(url: string): boolean {
  const tk = tokenIn(url);
  if (tk) askLink(tk);
  return !!tk;
}
function askLink(token: string): void {
  confirm(t('conta.have', 'Já tenho conta'), t('conta.switch', 'Este aparelho vai trocar de conta. A de agora fica guardada na nuvem.'), () => enter({ token }, (m) => toast(m)));
}

/* ============================== cópias guardadas ============================== */

const GAME_OF: [RegExp, string][] = [
  [/garimpo/, 'garimpo'], [/ouro/, 'ouro'], [/jangada/, 'jangada'], [/noites/, 'noites'], [/mundo|floresta|mveic/, 'mundo'], [/pink/, 'pink'], [/voo/, 'voo'], [/cavafala/, 'cavafala'], [/disaster|dz-/, 'disaster'], [/anomalias/, 'anomalias'], [/band/, 'band'], [/lugar/, 'lugar'], [/bw-cor$/, 'cor'], [/desenho/, 'desenho'], [/cozinha/, 'cozinha'], [/montaleva/, 'montaleva'], [/caca/, 'caca'], [/studio|^bs-/, 'studio'], [/cinema|cin-/, 'cinema'],
];

async function openCopies(): Promise<void> {
  const s = openSheet(t('conta.copies', 'Cópias guardadas'), 'clock', { id: 'account-copies' });
  s.body.innerHTML = `<p class="ac-hint">${t('conta.copiesHint', 'Quando um jogo muda muito, a versão antiga fica aqui.')}</p><div class="ac-list"></div>`;
  const list = s.body.querySelector<HTMLElement>('.ac-list')!;
  const [r, { listGames }] = await Promise.all([ensureSession().then((ok) => (ok ? call<{ copies: { id: number; k: string; at: number; why: string }[] }>('/save/copies') : { error: 'offline' })), import('../hub/registry')]);
  if (!s.root.isConnected) return;
  if (isFail(r)) return void (list.innerHTML = `<div class="ac-msg">${esc(why(r))}</div>`);
  const games = listGames();
  let n = 0;
  for (const c of r.copies) {
    const id = GAME_OF.find(([re]) => re.test(c.k))?.[1];
    const g = id && games.find((x) => x.id === id);
    if (!g) continue;
    n++;
    const slot = /-(\d)$/.exec(c.k);
    row(list, icon('clock', { size: 32 }), String(g.name) + (slot ? ' ' + (Number(slot[1]) + 1) : ''), new Date(c.at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }), () =>
      confirm(String(g.name), t('conta.copySure', 'Voltar para esta versão? A de agora vira uma cópia.'), async () => {
        const off = busy();
        const { flush, pull, unfreeze } = await import('./sync');
        if ((await flush()) && !isFail(await call('/save/revert', { id: c.id })) && (await pull(Date.now() + 15_000))) return reload();
        unfreeze();
        off();
        toast(t('conta.net', 'Sem internet agora.'));
      }),
    );
  }
  if (!n) list.innerHTML = `<div class="ac-msg">${t('conta.copiesNone', 'Nenhuma cópia ainda.')}</div>`;
}

/* ============================== apagar ============================== */

function openDelete(): void {
  const s = openSheet(t('conta.del', 'Apagar minha conta e meus dados'), 'warning', { small: true, id: 'account-del' });
  s.body.innerHTML = `<p class="ac-hint">${t('conta.delSure', 'Some tudo, para sempre: jogos, amigos, @ e criações. Chame um adulto!')}</p>
    <div class="ac-foot"><button class="sc-btn ghost">${t('common.cancel', 'Cancelar')}</button><button class="sc-btn ac-hold"><span>${t('conta.delHold', 'Segure para apagar')}</span></button></div>`;
  const [no, hold] = s.body.querySelectorAll('button');
  no.onclick = s.close;
  let tm = 0;
  const up = () => (clearTimeout(tm), hold.classList.remove('down'));
  hold.onpointerdown = () => {
    hold.classList.add('down');
    tm = window.setTimeout(async () => {
      haptics.tap('heavy');
      const off = busy();
      if ((await ensureSession()) && (await eraseAccount())) return reload();
      off();
      up();
      toast(t('conta.net', 'Sem internet agora.'));
    }, 3000);
  };
  hold.onpointerup = hold.onpointerleave = hold.onpointercancel = up;
}

/* ============================== iPhone: Tela de Início ============================== */

async function openHome(): Promise<void> {
  const s = openSheet(t('conta.home', 'Colocar na Tela de Início'), 'home', { small: true, id: 'account-home' });
  s.body.innerHTML = `<p class="ac-hint">${t('conta.homeHint', 'Toque em Compartilhar e depois em “Adicionar à Tela de Início”.')}</p>
    <div style="display:grid;place-items:center"><svg width="120" height="120" viewBox="0 0 48 48" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M16 19h-4v22h24V19h-4M24 30V6M16 13l8-8 8 8"/></svg></div>`;
  // o app da Tela de Início nasce com armazenamento vazio: leva uma passagem (1 uso) para abrir já na mesma conta
  void scan().then(() => pushAll());
  const r = (await ensureSession()) ? await call<{ token: string }>('/link', { kind: 'home' }) : { error: 'offline' };
  if (isFail(r)) return;
  const man = document.querySelector<HTMLLinkElement>('link[rel=manifest]');
  if (man) man.href = `/api/account/manifest?h=${r.token}`;
  const u = new URL(location.href);
  u.searchParams.set('ligar', r.token);
  history.replaceState(null, '', u.pathname + u.search);
  s.onClose(() => {
    u.searchParams.delete('ligar');
    history.replaceState(null, '', u.pathname + u.search);
  });
}

/* ============================== ao abrir o app ============================== */

/** Chamado pelo main depois do onboarding. */
export function initAccount(): void {
  if (pendingLink) askLink(pendingLink);
  else if (restored) toast(t('conta.welcome', 'Seus jogos voltaram!'), 'check');
  void refreshPush();
  // lembrete gentil, 1x por semana e só para quem já tem o que perder
  setTimeout(() => {
    const last = Number(lsGet('bw-acc-ask')) || 0;
    const old = Date.now() - save.firstSeen > 86_400_000;
    if (info.code || !old || Date.now() - last < 7 * 86_400_000 || !document.querySelector('#menu.on') || document.querySelector('.ob-root,.sc-overlay,.gh-game,.modal-screen.on')) return;
    lsSet('bw-acc-ask', String(Date.now()));
    openPics();
  }, 25_000);
}

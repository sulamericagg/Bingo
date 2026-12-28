/**
 * Roda antes do jogo (src/entry.ts): descobre quem é o jogador e traz os saves da nuvem se for preciso.
 * No caso comum (um aparelho só, nada apagado) não espera a rede.
 */
import { MAIN_KEY } from '../../shared/account';
import { adopt, call, cred, ensureSession, forgetCred, fromCookie, isFail, isStandalone, join, type Join, loadCred, localPid, lsGet, patchNet, whenKicked } from './session';
import { claimLocal, clearLocal, cloudNewer, flush, freeze, needsPull, pull, pushAll, scan, seedLocal, unfreeze, watch } from './sync';

/** ?ligar=<código>: QR de outro aparelho ou o app da Tela de Início do iPhone */
export let pendingLink = '';
/** o que a abertura trouxe da nuvem (a tela da conta avisa) */
export let restored = 0;

function takeLink(): string {
  const u = new URL(location.href);
  const v = (u.searchParams.get('ligar') ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!u.searchParams.has('ligar')) return '';
  u.searchParams.delete('ligar');
  history.replaceState(null, '', u.pathname + u.search + u.hash);
  return /^[A-Z0-9]{10,24}$/.test(v) ? v : '';
}

/** Depois de entrar numa conta: saves dela para cá. Conta resgatada pelo painel ainda não tem saves: usa o que o servidor sabe. */
export async function fill(j: Join, ms: number): Promise<void> {
  const r = await pull(Date.now() + ms);
  restored = r?.restored ?? 0;
  if (j.seed && !lsGet(MAIN_KEY)) seedLocal(MAIN_KEY, JSON.stringify(j.seed));
  if (!lsGet('bw-profile-v1')) seedLocal('bw-profile-v1', JSON.stringify({ onboarded: true, nick: /^Bloop#\d+$/.test(j.name ?? '') ? '' : (j.name ?? ''), handle: j.handle ?? '', handleStatus: j.handle ? 'ok' : 'none' }));
}

export async function bootAccount(): Promise<void> {
  watch();
  await loadCred();
  const link = takeLink();
  const fresh = !cred && !localPid() && !lsGet(MAIN_KEY);
  const online = navigator.onLine !== false;

  if (!cred && online) await fromCookie(2500);
  if (link && !cred && fresh && online) {
    const r = await join({ token: link });
    if (!isFail(r)) {
      await adopt(r.j, r.cred, false);
      await fill(r.j, 20_000);
    }
  } else if (link && !(isStandalone() && cred)) pendingLink = link; // já tem jogador aqui: a tela pergunta antes

  // conta que este aparelho já conhecia (ou o cookie trouxe de volta): só ela pode ter saves lá
  const known = !!cred;
  let started = false;
  // o id mudou com o jogo aberto (aparelho desligado da conta): recarrega para todo mundo usar o novo
  whenKicked(() => started && (freeze(), location.reload()));
  const ready = ensureSession(false, 6000);
  patchNet(ready);
  if (known && online && needsPull()) {
    // espera só o bastante; sem rede o jogo abre com o que tem
    const first = !lsGet(MAIN_KEY);
    await Promise.race([ready.then((ok) => (ok ? pull(Date.now() + (first ? 20_000 : 5000)) : null)).then((r) => (restored ||= r?.restored ?? 0)), new Promise((ok) => setTimeout(ok, first ? 20_000 : 6000))]).catch(() => {});
  }

  started = true;
  void ready.then(async (ok) => {
    if (!ok) return;
    claimLocal();
    await new Promise((r) => setTimeout(r, 15_000)); // o jogo abre primeiro
    await scan();
    await pushAll();
  });

  // voltou depois de um tempo e jogaram em outro aparelho: recarrega (só com o hub à mostra)
  let hid = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') hid = Date.now();
    else if (hid && Date.now() - hid > 10 * 60_000 && document.querySelector('#menu.on') && !document.querySelector('.ob-root,.sc-overlay,.gh-game'))
      void cloudNewer().then((y) => y && document.querySelector('#menu.on') && location.reload());
  });
}

/** Troca a conta deste aparelho. A atual sobe inteira antes; se não subir, nada muda. */
export async function switchTo(how: { pics: number[] } | { token: string }): Promise<'ok' | { error: string; wait?: number }> {
  const had = !!lsGet('bw-profile-v1') && !!cred;
  if (had && !(await flush())) return { error: 'offline' };
  const r = await join(how);
  if (isFail(r)) return unfreeze(), r;
  await clearLocal();
  await adopt(r.j, r.cred, had);
  await fill(r.j, 30_000);
  return 'ok';
}
export async function backToPrev(open: () => Promise<{ j: Join; cred: Parameters<typeof adopt>[1] } | { error: string }>): Promise<boolean> {
  if (!(await flush())) return false;
  const r = await open();
  if ('error' in r) return unfreeze(), false;
  await clearLocal();
  await adopt(r.j, r.cred, true);
  await fill(r.j, 30_000);
  return true;
}
export async function eraseAccount(): Promise<boolean> {
  const r = await call<{ ok: boolean }>('/delete', { sure: true }, 30_000);
  if (isFail(r)) return false;
  await clearLocal();
  await forgetCred();
  try {
    for (const d of ['bw-account', 'bloop-studio', 'bloop-cinema', 'bw-caca-osm']) indexedDB.deleteDatabase(d);
    await caches?.delete('bloop-orbit-v1');
    Storage.prototype.clear.call(localStorage);
  } catch {
    /* */
  }
  return true;
}

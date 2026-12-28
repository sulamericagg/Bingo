/**
 * GRUPO — porta de entrada do painel único (online-panel.ts) + QR/link do grupo.
 */
import { t } from '../i18n';
import { icon } from '../ui/icons';
import { openSheet, toast } from '../social/sheet';
import { social } from '../social/store';
import { openOnlinePanel } from './online-panel';
import { inviteToSquad, squadLink } from './squad';

function btn(label: string, ic: Parameters<typeof icon>[0] | null, cls = ''): HTMLButtonElement {
  const b = document.createElement('button');
  b.className = 'sc-btn sm ' + cls;
  b.innerHTML = (ic ? icon(ic, { size: 18 }) : '') + '<span></span>';
  (b.lastElementChild as HTMLElement).textContent = label;
  return b;
}

export function openSquadPanel(focus?: 'invite' | 'chat'): void {
  openOnlinePanel({ tab: focus === 'chat' ? 'say' : focus === 'invite' ? 'call' : undefined });
}

/** lê o QR do grupo de um amigo e entra (aceita também QR de sala/amigo e leva para o lugar certo) */
export async function scanGroup(): Promise<void> {
  const { scanBloopLink } = await import('../ui/scan');
  const l = await scanBloopLink({ title: t('scan.title', 'Escanear'), hint: t('sq.scan.hint', 'Aponte para o QR do grupo do seu amigo') });
  if (!l) return;
  const { openBloopLink } = await import('../ui/links');
  await openBloopLink(l);
}

export async function openGroupQr(): Promise<void> {
  const link = squadLink();
  if (!link) return;
  const s = openSheet(t('sq.qr.title', 'Entrar no grupo'), 'link', { small: true, id: 'sq-qr' });
  s.body.innerHTML = `<div class="fr-qr"><canvas></canvas><p class="sc-note"></p><div class="fr-qr-acts"></div></div>`;
  (s.body.querySelector('.sc-note') as HTMLElement).textContent = t('sq.qr.hint', 'Quem escanear entra direto no seu grupo. Mande só para amigos!');
  try {
    const { drawBloopQr } = await import('../ui/scan');
    await drawBloopQr(s.body.querySelector('canvas')!, link, 230);
  } catch {
    /* sem QR: fica o link */
  }
  const cp = btn(t('fr.copylink', 'Copiar link'), 'link', 'violet');
  cp.onclick = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast(t('fr.copied', 'Copiado!'), 'check');
    } catch {
      toast(link, 'link', 5000);
    }
  };
  s.body.querySelector('.fr-qr-acts')!.appendChild(cp);
}

/** Atalho usado pela lista de amigos ("Convidar" → "Chamar para o grupo"). */
export async function inviteFriendToSquad(id: string, handle: string): Promise<void> {
  const r = await inviteToSquad(id);
  toast(r === 'sent' ? t('fr.inv.sent', 'Convite enviado para @{h}!', { h: handle }) : r === 'off' ? t('sq.inv.off', '@{h} não está aceitando convites agora.', { h: handle }) : t('friends.offline', 'Sem conexão. Tente de novo.'), r === 'sent' ? 'party' : 'warning');
}
export const socialMuted = (): string[] => social.muted;

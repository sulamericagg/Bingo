/* Resposta da revisão que chega no sino: motivo, foto, vídeo, OK e "Corrigir" (abre no editor). Leve: roda no hub. */
import { t } from '../i18n';
import { openSheet, toast } from '../social/sheet';
import { myReviews, okReview, reviewFile, type UgcReviewNote } from './review-api';
import './review-note.css';

/** `edit`: quando já está dentro do Estúdio (senão o hub abre o Estúdio) */
export async function openReviewNote(rid: string, edit?: (id: string, v: number) => void): Promise<void> {
  const list = await myReviews().catch(() => null);
  const n = list?.find((x) => x.rid === rid);
  if (!n) return toast(list ? t('studio.code.gone', 'Não encontrado ou expirado') : t('studio.code.off', 'Sem internet agora. Tente de novo.'), 'warning');
  showReviewNote(n, edit);
}

const title = (n: UgcReviewNote): string =>
  n.status === 'approved' ? t('studio.note.ok', 'Aprovada! Já está no ar.') : n.status === 'hidden' ? t('studio.note.hidden', 'Saiu do ar') : t('studio.note.bad', 'Não aprovada: dá para corrigir');

export function showReviewNote(n: UgcReviewNote, edit?: (id: string, v: number) => void): void {
  const s = openSheet(t('studio.note.title', 'Resposta da revisão'), n.status === 'approved' ? 'check' : 'pencil', { small: true, id: 'rn-sheet' });
  s.root.classList.add('rn');
  const add = (cls: string, text: string, tagName = 'p') => {
    const x = document.createElement(tagName);
    x.className = cls;
    x.textContent = text;
    s.body.appendChild(x);
    return x;
  };
  add('rn-name', `${n.name}${n.v ? ' · V' + n.v : ''}`, 'b');
  add('rn-st ' + (n.status === 'approved' ? 'ok' : 'bad'), title(n));
  if (n.reason) add('rn-why', n.reason);
  const urls: string[] = [];
  if (n.files.length) {
    const g = add('rn-files', '', 'div');
    for (const f of n.files) {
      const box = document.createElement('div');
      box.className = 'rn-file';
      if (f.w && f.h) box.style.aspectRatio = `${f.w}/${f.h}`;
      g.appendChild(box);
      void reviewFile(f).then(
        (u) => {
          urls.push(u);
          const m = document.createElement(f.kind === 'image' ? 'img' : 'video') as HTMLImageElement & HTMLVideoElement;
          if (f.kind === 'video') (m.controls = true), (m.playsInline = true);
          m.src = u;
          box.appendChild(m);
        },
        () => (box.textContent = t('studio.note.nofile', 'O arquivo não abriu')),
      );
    }
  }
  if (n.status !== 'approved') add('rn-live', n.live ? t('studio.note.live', 'A V{n} continua no ar enquanto você corrige.', { n: n.live }) : t('studio.note.nolive', 'Corrija e envie de novo quando quiser.'));
  const row = document.createElement('div');
  row.className = 'rn-row';
  const ok = document.createElement('button');
  ok.className = 'sc-btn green';
  ok.textContent = t('studio.note.okbtn', 'OK');
  const done = () => void okReview(n.rid).catch(() => {});
  ok.onclick = () => (done(), s.close());
  row.appendChild(ok);
  if (n.status !== 'approved' && n.type === 'criacao') {
    const fix = document.createElement('button');
    fix.className = 'sc-btn';
    fix.textContent = t('studio.note.fix', 'Corrigir');
    fix.onclick = () => {
      done();
      s.close();
      if (edit) edit(n.item, n.v);
      else void import('./register').then((r) => r.editCreation(n.item, n.v));
    };
    row.appendChild(fix);
  }
  s.sheet.appendChild(row);
  s.onClose(() => urls.forEach((u) => URL.revokeObjectURL(u)));
}

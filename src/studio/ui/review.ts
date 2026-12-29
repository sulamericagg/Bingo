/* ============================================================
 *  BLOOP STUDIO — REVISÃO DO ADM dentro do jogo: fila, código, versões lado a
 *  lado, jogar qualquer versão, print com risco, vídeo, aprovar/recusar/voltar.
 *  Só abre com sessão de dono ou moderador; o servidor confere em toda chamada.
 *  Textos só em português, como o painel /admin (jogador não vê esta tela).
 * ============================================================ */
import './review.css';
import { UGC } from '../../../shared/ugc';
import { notify } from '../../ui/notify';
import { validate } from '../format';
import { AGES } from '../format';
import { admFile, admItem, admLogin, admLogout, admOpen, admQueue, admReview, admToken, admUpload, ApiErr, type AdmItem, type AdmRow, type UgcFile } from '../review-api';
import { esc, type Studio } from '../studio';
import { markImage } from './mark';
import { sicon } from './sicons';

const ST: Record<string, [string, string]> = { approved: ['Aprovada', 'ok'], pending: ['Em revisão', 'wait'], rejected: ['Recusada', 'bad'], hidden: ['Fora do ar', 'bad'], replaced: ['Substituída', ''] };
const tag = (s: string): string => `<i class="rv-tag ${ST[s]?.[1] ?? ''}">${ST[s]?.[0] ?? esc(s)}</i>`;
const REASONS = ['Conteúdo +18', 'Violência', 'Ofensa', 'Dado pessoal (nome, telefone…)', 'Não dá para jogar', 'Cópia de outra criação', 'Foto da capa imprópria'];
const errText = (x: unknown): string => (x instanceof ApiErr ? (x.code === 'offline' ? 'Sem conexão com o servidor.' : x.message) : '') || 'Não deu certo. Tente de novo.';
const fail = (x: unknown): void => void notify(errText(x), { icon: 'warning', kind: 'warn' });
const day = (t: number): string => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** o que o autor respondeu, para o ADM conferir jogando */
const rateText = (it: AdmItem): string => {
  const r = it.meta?.game?.rate;
  if (!it.meta?.game) return '';
  if (!r) return 'o autor não respondeu as perguntas';
  return `o autor disse: susto ${['não', 'um pouco', 'muito'][r.scare]}, luta ${['não', 'de brincadeira', 'muito'][r.fight]}, conversa ${r.chat ? 'sim' : 'não'}`;
};

interface Draft {
  files: (UgcFile & { url: string })[];
  reason: string;
  /** idade que o ADM vai confirmar (sem mexer: a que veio) */
  age?: number;
}

export class AdmReview {
  private el: HTMLElement | null = null;
  private bar: HTMLElement | null = null;
  private status = 'review';
  private rows: AdmRow[] = [];
  private item: AdmItem | null = null;
  private v = 0;
  private drafts = new Map<string, Draft>();
  private rec: { stop(): void } | null = null;
  private busy = false;

  constructor(private s: Studio) {}

  private get draft(): Draft {
    const k = this.item!.id + ':' + this.v;
    let d = this.drafts.get(k);
    if (!d) this.drafts.set(k, (d = { files: [], reason: '' }));
    return d;
  }

  async open(code = ''): Promise<void> {
    this.mount();
    if (!admToken()) return this.login(code);
    if (code) await this.goCode(code);
    else await this.load();
  }

  private mount(): void {
    if (this.el) return;
    this.el = document.createElement('div');
    this.el.className = 'rv-full';
    this.el.setAttribute('data-touch-ignore', '');
    this.el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a]');
      if (b) void this.act(b.dataset.a!, b);
    });
    this.s.el.appendChild(this.el);
    this.s.overlay = () => {
      this.close();
      return true;
    };
  }
  close(): void {
    this.el?.remove();
    this.el = null;
    this.s.overlay = null;
  }

  private login(code: string): void {
    this.el!.innerHTML = `<div class="rv-top"><button class="rv-b ic" data-a="close" aria-label="Voltar">${sicon('back', 20)}</button><h2>Entrada do ADM</h2></div>
      <form class="rv-login"><input name="who" placeholder="Seu nome" autocomplete="username" maxlength="24"><input name="pw" type="password" placeholder="Senha do painel" autocomplete="current-password"><button class="rv-b hi">Entrar</button><p class="rv-note" data-err></p></form>`;
    const f = this.el!.querySelector('form')!;
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const d = new FormData(f);
      admLogin(String(d.get('who') ?? ''), String(d.get('pw') ?? '')).then(
        () => this.open(code),
        (x) => (f.querySelector('[data-err]')!.textContent = errText(x)),
      );
    });
  }

  /** erro de uma chamada: sessão vencida volta para a entrada */
  private oops(x: unknown): void {
    fail(x);
    if (x instanceof ApiErr && x.status === 401) {
      this.mount();
      this.login('');
    }
  }

  private async load(): Promise<void> {
    try {
      this.rows = await admQueue(this.status);
      if (!this.item && this.rows[0]) await this.pick(this.rows[0].id, this.rows[0].v);
      else this.draw();
    } catch (x) {
      this.oops(x);
    }
  }
  private async pick(id: string, v: number): Promise<void> {
    this.item = await admItem(id, v);
    this.v = this.item.v;
    this.draw();
  }
  private async goCode(code: string): Promise<void> {
    try {
      const r = await admOpen({ code });
      this.rows = this.rows.length ? this.rows : await admQueue(this.status);
      await this.pick(r.listing.id, r.v);
    } catch (x) {
      this.draw();
      this.oops(x);
    }
  }

  private draw(): void {
    if (!this.el) return;
    const it = this.item;
    const F: [string, string][] = [['review', 'Fila'], ['approved', 'No ar'], ['rejected', 'Recusadas'], ['all', 'Todas']];
    const old = this.el.querySelector('.rv-col1')?.scrollTop ?? 0;
    this.el.innerHTML = `<div class="rv-top"><button class="rv-b ic" data-a="close" aria-label="Voltar">${sicon('back', 20)}</button><h2>Revisão</h2>
      ${F.map(([k, n]) => `<button class="rv-b${this.status === k ? ' on' : ''}" data-a="tab" data-k="${k}">${n}</button>`).join('')}<span class="rv-sp"></span>
      <input class="rv-code" placeholder="CÓDIGO-V2" maxlength="24" autocomplete="off" spellcheck="false"><button class="rv-b hi" data-a="code">Abrir</button><button class="rv-b ic" data-a="out" aria-label="Sair da conta de ADM">${sicon('lock', 18)}</button></div>
      <div class="rv-main"><div class="rv-col1">${this.rows.map((r) => `<button class="rv-it${r.id === it?.id ? ' on' : ''}" data-a="pick" data-id="${esc(r.id)}" data-v="${r.v}"><div class="rv-th" style="${r.thumbs[0] ? `background-image:url(${esc(r.thumbs[0])})` : ''}"></div><div><b>${esc(r.title)}</b><small>${esc(r.aname)} · V${r.v}</small>${tag(r.status)}</div></button>`).join('') || '<p class="rv-note">Nada para revisar agora.</p>'}</div>
      <div class="rv-col2">${it ? this.itemHtml(it) : '<p class="rv-note">Escolha uma criação da lista ou cole um código.</p>'}</div></div>`;
    this.el.querySelector('.rv-col1')!.scrollTop = old;
    this.el.querySelector('.rv-code')!.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if ((e as KeyboardEvent).key === 'Enter') void this.act('code');
    });
    this.el.querySelector('.rv-v.on')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    this.el.querySelectorAll('textarea').forEach((x) => {
      x.addEventListener('keydown', (e) => e.stopPropagation());
      x.addEventListener('input', () => (this.draft.reason = x.value));
    });
    void this.fillHistory();
  }

  private itemHtml(it: AdmItem): string {
    const cur = it.versions.find((x) => x.v === this.v);
    const back = it.versions.filter((x) => x.v !== this.v && x.status === 'approved');
    const d = this.draft;
    return `<div class="rv-row"><b>${esc(it.title)}</b><span class="rv-note">por ${esc(it.aname)} · ${esc(it.code)} · ${it.meta?.parts ?? 0} peças</span>${it.vis === 'private' ? '<i class="rv-tag">Particular</i>' : ''}${it.reports ? `<i class="rv-tag bad">${it.reports} denúncia(s)</i>` : ''}</div>
      ${it.descr ? `<p class="rv-note">${esc(it.descr)}</p>` : ''}${it.flags.length ? `<p class="rv-note">Filtro de texto: ${it.flags.map(esc).join('; ')}</p>` : ''}
      <div class="rv-vers">${it.versions.map((x) => `<div class="rv-v${x.v === this.v ? ' on' : ''}" data-v="${x.v}"><header>V${x.v} ${tag(x.status)}${x.live ? '<i class="rv-tag ok">No ar</i>' : ''}</header><div class="rv-th" style="${x.thumb ? `background-image:url(${esc(x.thumb)})` : ''}"></div><p>${esc(x.title)}</p><p>${day(x.created)}</p><div class="rv-row"><button class="rv-b hi" data-a="play" data-v="${x.v}">${sicon('play', 16)}Jogar</button>${x.v !== this.v ? `<button class="rv-b" data-a="ver" data-v="${x.v}">Revisar</button>` : ''}</div></div>`).join('')}</div>
      <b>Decidir a V${this.v}</b>
      <div class="rv-row"><span class="rv-note">Idade indicada:</span>${AGES.map((n) => `<button class="rv-chip${n === (d.age ?? it.age) ? ' on' : ''}" data-a="age" data-n="${n}">${n ? n + '+' : 'Todos'}</button>`).join('')}<span class="rv-note">${rateText(it)}</span></div>
      <div class="rv-row">${REASONS.map((r) => `<button class="rv-chip" data-a="why" data-r="${esc(r)}">${esc(r)}</button>`).join('')}</div>
      <textarea maxlength="${UGC.review.maxReason}" placeholder="Motivo e o que mudar (quem criou vai ler)">${esc(d.reason)}</textarea>
      <div class="rv-atts">${d.files.map((f, i) => `<div class="rv-att">${f.kind === 'image' ? `<img src="${f.url}" alt="">` : `<video src="${f.url}" muted playsinline></video>`}<button data-a="unfile" data-i="${i}" aria-label="Tirar anexo">${sicon('close', 16)}</button></div>`).join('')}</div>
      <div class="rv-row"><button class="rv-b" data-a="file">${sicon('upload', 16)}Foto ou vídeo</button>
        ${cur?.status !== 'approved' || !cur.live ? `<button class="rv-b go" data-a="yes">${sicon('check', 16)}${cur?.status === 'approved' ? `Voltar a V${this.v} para o ar` : 'Aprovar'}</button>` : `${d.age !== undefined && d.age !== it.age ? `<button class="rv-b go" data-a="yes">${sicon('check', 16)}Salvar idade</button>` : ''}<button class="rv-b" data-a="hide">${sicon('eyeoff', 16)}Tirar do ar</button>`}
        ${cur?.status !== 'rejected' ? `<button class="rv-b no" data-a="no">${sicon('close', 16)}Recusar</button>` : ''}
        ${cur?.status !== 'rejected' ? back.map((x) => `<button class="rv-b no" data-a="no" data-back="${x.v}">Recusar e deixar a V${x.v} no ar</button>`).join('') : ''}</div>
      ${it.history.length ? `<b>Histórico</b>${it.history.map((h) => `<p class="rv-note">V${h.v} ${tag(h.status)} ${esc(h.by)} · ${day(h.t)}${h.seen ? ' · lida' : ''}${h.reason ? ' — ' + esc(h.reason) : ''}</p>${h.files.length ? `<div class="rv-atts">${h.files.map((f) => `<div class="rv-att" data-hf="${f.id}" data-k="${f.kind}"></div>`).join('')}</div>` : ''}`).join('')}` : ''}`;
  }
  private urls = new Map<string, string>();
  private async fillHistory(): Promise<void> {
    for (const n of this.el?.querySelectorAll<HTMLElement>('[data-hf]') ?? []) {
      const id = n.dataset.hf!;
      try {
        const u = this.urls.get(id) ?? (await admFile(id));
        this.urls.set(id, u);
        n.innerHTML = n.dataset.k === 'image' ? `<img src="${u}" alt="">` : `<video src="${u}" controls playsinline></video>`;
      } catch {
        n.textContent = '—';
      }
    }
  }

  private async act(a: string, b?: HTMLElement): Promise<void> {
    if (this.busy) return;
    if (a === 'close') return this.close();
    if (a === 'out') {
      admLogout();
      return this.login('');
    }
    if (a === 'why') {
      const x = this.el!.querySelector('textarea')!;
      x.value = this.draft.reason = (x.value.trim() ? x.value.trim() + ' ' : '') + b!.dataset.r + '.';
      return;
    }
    if (a === 'age') {
      this.draft.age = Number(b!.dataset.n);
      return this.draw();
    }
    if (a === 'unfile') {
      this.draft.files.splice(Number(b!.dataset.i), 1);
      return this.draw();
    }
    if (a === 'file') return this.pickFile();
    this.busy = true;
    try {
      if (a === 'tab') {
        this.status = b!.dataset.k!;
        this.item = null;
        this.rows = [];
        await this.load();
      } else if (a === 'code') {
        const c = this.el!.querySelector<HTMLInputElement>('.rv-code')!.value.trim();
        if (c) await this.goCode(c);
      } else if (a === 'pick') await this.pick(b!.dataset.id!, Number(b!.dataset.v));
      else if (a === 'ver') await this.pick(this.item!.id, Number(b!.dataset.v));
      else if (a === 'play') await this.play(Number(b!.dataset.v));
      else if (a === 'yes') await this.decide('approved');
      else if (a === 'hide' || a === 'no') await this.decide(a === 'no' ? 'rejected' : 'hidden', Number(b!.dataset.back) || 0);
    } catch (x) {
      this.oops(x);
    } finally {
      this.busy = false;
    }
  }

  private async decide(status: 'approved' | 'rejected' | 'hidden', back = 0): Promise<void> {
    const it = this.item!;
    const d = this.draft;
    const reason = d.reason.trim();
    if (status !== 'approved' && !reason) {
      this.el!.querySelector('textarea')?.focus();
      return void notify('Escreva o motivo: quem criou precisa saber o que mudar.', { icon: 'warning', kind: 'warn' });
    }
    const r = await admReview(it.id, { v: this.v, status, reason, attach: d.files.map((f) => f.id), ...(back ? { back } : {}), ...(status === 'approved' ? { age: d.age ?? it.age } : {}) });
    for (const f of d.files) URL.revokeObjectURL(f.url);
    this.drafts.delete(it.id + ':' + this.v);
    notify(`${ST[status][0]}. ${r.live ? `No ar: V${r.live}.` : 'Nenhuma versão no ar.'}`, { icon: 'check', kind: 'good' });
    this.rows = await admQueue(this.status);
    await this.pick(it.id, this.v);
  }

  /* ---------------- anexos ---------------- */

  private pickFile(): void {
    const i = document.createElement('input');
    i.type = 'file';
    i.accept = 'image/jpeg,image/png,image/webp,video/mp4,video/webm';
    i.onchange = () => i.files?.[0] && void this.attach(i.files[0]);
    i.click();
  }
  private async attach(b: Blob): Promise<void> {
    const it = this.item!;
    const d = this.draft;
    if (d.files.length >= UGC.review.maxFiles) return void notify(`No máximo ${UGC.review.maxFiles} anexos.`, { icon: 'warning', kind: 'warn' });
    notify('Enviando anexo…', { icon: 'clock', key: 'rv-up' });
    try {
      const f = await admUpload(it.id, this.v, b);
      d.files.push({ ...f, url: URL.createObjectURL(b) });
      notify('Anexo pronto para a resposta.', { icon: 'check', kind: 'good', key: 'rv-up' });
      if (this.el) this.draw();
      else this.drawBar();
    } catch (x) {
      this.oops(x);
    }
  }

  /* ---------------- jogar a versão ---------------- */

  private async play(v: number): Promise<void> {
    const it = this.item!;
    const r = await admOpen({ id: it.id, v });
    const c = validate(r.creation).creation;
    if (!c) return void notify('Esta versão não abre (conteúdo inválido).', { icon: 'warning', kind: 'warn' });
    if (this.v !== v) await this.pick(it.id, v);
    this.close();
    this.s.afterPlay = () => {
      this.rec?.stop();
      this.bar?.remove();
      this.bar = null;
      this.mount();
      this.draw();
    };
    await this.s.playStoreMap(c.kind === 'map' ? c : { ...c, worldKind: c.kind === 'vehicle' ? 'infinite' : c.worldKind ?? 'flat' }, false);
    this.drawBar();
  }
  private drawBar(): void {
    const it = this.item!;
    if (this.s.mode !== 'play') return;
    this.bar?.remove();
    const b = (this.bar = document.createElement('div'));
    b.className = 'rv-bar';
    b.setAttribute('data-touch-ignore', '');
    const n = this.draft.files.length;
    const vs = [...it.versions].reverse().slice(-4);
    b.innerHTML = `${vs.map((x) => `<button class="rv-b${x.v === this.v ? ' on' : ''}" data-b="v" data-v="${x.v}">V${x.v}</button>`).join('')}<button class="rv-b" data-b="shot" aria-label="Tirar print">${sicon('camera', 18)}</button>${'MediaRecorder' in window ? `<button class="rv-b${this.rec ? ' rec' : ''}" data-b="rec" aria-label="Gravar vídeo">${sicon('film', 18)}</button>` : ''}<button class="rv-b go" data-b="end" aria-label="Decidir">${sicon('check', 18)}${n || ''}</button>`;
    b.addEventListener('click', (e) => {
      const x = (e.target as HTMLElement).closest<HTMLElement>('[data-b]');
      if (!x) return;
      const k = x.dataset.b;
      if (k === 'shot') void this.shot();
      else if (k === 'rec') this.record();
      else if (k === 'end') this.s.stopPlay();
      else if (Number(x.dataset.v) !== this.v) {
        const v = Number(x.dataset.v);
        this.s.stopPlay();
        void this.act('play', mk(v));
      }
    });
    this.s.el.appendChild(b);
  }
  private async shot(): Promise<void> {
    const img = this.s.snap(1600);
    this.s.pause();
    this.s.overlay = () => true;
    const b = await markImage(this.s.el, img, { pen: 'Risco', arrow: 'Seta', ring: 'Círculo', undo: 'Desfazer', cancel: 'Descartar', ok: 'Anexar' });
    this.s.overlay = null;
    this.s.resumeLoop();
    if (b) await this.attach(b);
  }
  /** grava o jogo (sem som) por até 20 s */
  private record(): void {
    if (this.rec) return this.rec.stop();
    const type = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find((x) => MediaRecorder.isTypeSupported(x));
    if (!type) return void notify('Este aparelho não grava vídeo. Anexe um do celular.', { icon: 'warning', kind: 'warn' });
    const st = this.s.canvas.captureStream(24);
    const m = new MediaRecorder(st, { mimeType: type, videoBitsPerSecond: 2_500_000 });
    const parts: Blob[] = [];
    m.ondataavailable = (e) => e.data.size && parts.push(e.data);
    const timer = window.setTimeout(() => this.rec?.stop(), 20_000);
    const stop = () => {
      clearTimeout(timer);
      this.rec = null;
      if (m.state !== 'inactive') m.stop();
    };
    m.onstop = () => {
      st.getTracks().forEach((x) => x.stop());
      this.drawBar();
      if (parts.length) void this.attach(new Blob(parts, { type: type.split(';')[0] }));
    };
    m.start(500);
    this.rec = { stop };
    notify('Gravando… toque de novo para parar.', { icon: 'video' });
    this.drawBar();
  }
}
const mk = (v: number): HTMLElement => {
  const x = document.createElement('i');
  x.dataset.v = String(v);
  return x;
};

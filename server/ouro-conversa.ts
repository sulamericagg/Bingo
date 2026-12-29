/**
 * OURO TRUCK — CONVERSA DO COMBOIO (rádio PX, frases prontas, texto) e a segurança dela. Só no aplicativo próprio:
 * salas 'rota' do relé (server/raft.ts). As salas do Bloop World ('ouro', 'pink', jangada) não passam por aqui.
 *
 *   aparelho → {t:'ouve', on}      ligou ou desligou o rádio: desligado não fala nem recebe voz
 *              {t:'px', d}         0,2 s de voz (ADPCM 8 kHz em base64) · {t:'px', fim:1} soltou o botão
 *              {t:'fr', n}         frase pronta (número; cada aparelho mostra no seu idioma)
 *              {t:'tx', x}         texto livre: passa pelo filtro (shared/moderation.ts + palavras do painel)
 *              {t:'blk', id} · {t:'blk0'}   bloquear uma pessoa · desbloquear todas
 *              {t:'rep', id, why}  denunciar: cai no painel (Moderação), na mesma lista do chat
 *   servidor → os mesmos 'px' 'fr' 'tx' com `from` · {t:'nao', why} só para quem mandou · {t:'blks', ids, n} · {t:'rok'}
 *
 * A voz só passa de um aparelho para o outro: nunca é gravada nem guardada. Um fala por vez.
 * Sala que nasceu do mural (código com X na frente) junta desconhecidos: lá só existem as frases prontas.
 * `dev` é o número do aparelho, que só o servidor vê: é nele que valem o bloqueio e o castigo do painel
 * (chatban:/chatmute:), porque o id muda de sala para sala.
 */
import { banKey, buildExtra, filterMessage, loadExtraWords, muteKey, type Extra } from './moderation';
import { randomId } from './util';

export const DEV_RE = /^[0-9a-f]{32}$/;
/** comboio aberto pelo mural */
export const publica = (code: string): boolean => code[0] === 'X';
export interface Fala {
  id: string;
  name: string;
  host: boolean;
  dev?: string;
  /** sala (código) */
  sala?: string;
  /** rádio ligado */
  voz?: boolean;
  /** calado ou banido pelo painel */
  mudo?: boolean;
}
export interface Gente {
  ws: WebSocket;
  a: Fala;
}
const FRASES = 5;
const VOZ_RE = /^[A-Za-z0-9+/]{8,1600}={0,2}$/;
/** cada pedaço tem 0,2 s: folga para a rede juntar alguns */
const VOZ_S = 9;
/** quem parou de mandar solta o canal */
const SOLTA = 900;
/** ninguém segura o canal para sempre */
const TURNO = 25_000;
const WORDS_MS = 60_000;
const BLOQ_MAX = 200;
const MOTIVOS = new Set(['voz', 'texto', 'nome', 'outro']);
const bloqKey = (dev: string): string => 'ouro:blk:' + dev;

export class Conversa {
  private bloq = new Map<string, Set<string>>();
  private ex: Extra | null = null;
  private exAt = 0;
  private canal: { id: string; de: number; at: number } | null = null;
  private falas = new Map<string, { n: number; at: number }>();
  private vozes = new Map<string, { n: number; at: number }>();
  /** últimos textos de cada um, só para a denúncia levar junto */
  private ditos = new Map<string, string[]>();
  constructor(
    private env: Env,
    private ctx: DurableObjectState,
  ) {}
  private async de(dev: string): Promise<Set<string>> {
    let s = this.bloq.get(dev);
    if (!s) {
      const l = await this.env.DATA.get(bloqKey(dev), 'json').catch(() => null);
      this.bloq.set(dev, (s = new Set(Array.isArray(l) ? l.map(String) : [])));
    }
    return s;
  }
  /** quem abriu a sala bloqueou esta pessoa? (só nas salas por código) */
  async barrado(host: Fala | undefined, dev: string, code: string): Promise<boolean> {
    return !!host?.dev && !publica(code) && (await this.de(host.dev)).has(dev);
  }
  async castigo(dev: string): Promise<boolean> {
    const [b, m] = await Promise.all([this.env.DATA.get(banKey(dev)), this.env.DATA.get(muteKey(dev))]).catch(() => [null, null]);
    return !!(b || m);
  }
  /** lembra quem passou pela sala: dá para denunciar quem já saiu */
  async entrou(a: Fala, todos: Gente[], send: (ws: WebSocket, m: unknown) => void): Promise<void> {
    await this.ctx.storage.put('q:' + a.id, [a.dev, a.name]);
    for (const x of todos) await this.conta(x, todos, send);
  }
  private async conta(x: Gente, todos: Gente[], send: (ws: WebSocket, m: unknown) => void): Promise<void> {
    if (!x.a.dev) return;
    const s = await this.de(x.a.dev);
    if (s.size || x.a.dev === this.mudou) send(x.ws, { t: 'blks', from: x.a.id, ids: todos.filter((y) => y.a.dev && s.has(y.a.dev)).map((y) => y.a.id), n: s.size });
  }
  private mudou = '';
  private async separados(a: Fala, b: Fala): Promise<boolean> {
    if (!a.dev || !b.dev) return false;
    return (await this.de(a.dev)).has(b.dev) || (await this.de(b.dev)).has(a.dev);
  }
  private conto(m: Map<string, { n: number; at: number }>, id: string, max: number, ms: number): boolean {
    const now = Date.now();
    const r = m.get(id) ?? { n: 0, at: now };
    if (now - r.at > ms) (r.n = 0), (r.at = now);
    m.set(id, r);
    return ++r.n <= max;
  }
  saiu(id: string): void {
    this.falas.delete(id);
    this.vozes.delete(id);
    if (this.canal?.id === id) this.canal = null;
  }

  /** verdadeiro = era conversa e já foi tratada (não segue pelo relé comum) */
  async trata(eu: Gente, m: Record<string, unknown>, todos: Gente[], send: (ws: WebSocket, m: unknown) => void, expulsa: (g: Gente) => void): Promise<boolean> {
    const { a } = eu;
    const code = a.sala ?? '';
    const nao = (why: string): true => (send(eu.ws, { t: 'nao', from: a.id, why }), true);
    const espalha = async (msg: unknown, so?: (x: Fala) => boolean): Promise<void> => {
      for (const x of todos) if (x.ws !== eu.ws && (!so || so(x.a)) && !(await this.separados(a, x.a))) send(x.ws, msg);
    };
    switch (m.t) {
      case 'ouve':
        a.voz = m.on === true && !publica(code);
        eu.ws.serializeAttachment(a);
        return true;
      case 'px': {
        if (publica(code) || !a.voz) return true;
        if (a.mudo) return m.fim ? true : nao('muted');
        const now = Date.now();
        const c = this.canal && now - this.canal.at < SOLTA ? this.canal : null;
        if (m.fim) {
          if (c?.id !== a.id) return true;
          this.canal = null;
          await espalha({ t: 'px', fim: 1, from: a.id }, (x) => !!x.voz);
          return true;
        }
        if (typeof m.d !== 'string' || !VOZ_RE.test(m.d) || !this.conto(this.vozes, a.id, VOZ_S, 1000)) return true;
        if (c && c.id !== a.id) return nao('busy');
        if (c && now - c.de > TURNO) return nao('turno');
        this.canal = { id: a.id, de: c?.de ?? now, at: now };
        await espalha({ t: 'px', d: m.d, from: a.id }, (x) => !!x.voz);
        return true;
      }
      case 'fr': {
        const n = Number(m.n);
        if (!Number.isInteger(n) || n < 0 || n >= FRASES) return true;
        if (a.mudo) return nao('muted');
        if (!this.conto(this.falas, a.id, 5, 10_000)) return nao('rate');
        await espalha({ t: 'fr', n, from: a.id });
        send(eu.ws, { t: 'fr', n, from: a.id });
        return true;
      }
      case 'tx': {
        if (publica(code)) return nao('pub');
        if (a.mudo) return nao('muted');
        if (!this.conto(this.falas, a.id, 5, 10_000)) return nao('rate');
        if (!this.ex || Date.now() - this.exAt > WORDS_MS) {
          this.exAt = Date.now();
          this.ex = buildExtra(await loadExtraWords(this.env));
        }
        const f = filterMessage(m.x, this.ex);
        if (!f.ok) return f.reason === 'empty' ? true : nao(f.reason ?? 'bad');
        this.ditos.set(a.id, [...(this.ditos.get(a.id) ?? []), f.text].slice(-4));
        await espalha({ t: 'tx', x: f.text, from: a.id });
        send(eu.ws, { t: 'tx', x: f.text, from: a.id });
        return true;
      }
      case 'blk': {
        const dev = await this.quem(String(m.id ?? ''));
        if (!dev || !a.dev || dev[0] === a.dev || !this.conto(this.falas, 'b' + a.id, 12, 60_000)) return true;
        const s = await this.de(a.dev);
        s.add(dev[0]);
        await this.env.DATA.put(bloqKey(a.dev), JSON.stringify([...s].slice(-BLOQ_MAX)));
        await this.conta(eu, todos, send);
        // quem manda na sala não precisa dividir a estrada com quem bloqueou
        if (a.host && !publica(code)) for (const x of todos) if (x.a.dev === dev[0]) expulsa(x);
        return true;
      }
      case 'blk0': {
        if (!a.dev || !this.conto(this.falas, 'b' + a.id, 12, 60_000)) return true;
        this.bloq.set(a.dev, new Set());
        await this.env.DATA.delete(bloqKey(a.dev));
        this.mudou = a.dev;
        await this.conta(eu, todos, send);
        this.mudou = '';
        return true;
      }
      case 'rep': {
        const id = String(m.id ?? '');
        const q = await this.quem(id);
        if (!q || !a.dev || q[0] === a.dev) return true;
        const rl = 'rl:report:' + a.dev;
        const n = Number((await this.env.DATA.get(rl)) ?? 0);
        if (n >= 10) return nao('rate');
        const why = MOTIVOS.has(String(m.why)) ? String(m.why) : 'outro';
        const meta = { reporter: a.dev, pid: q[0], name: q[1].slice(0, 20), text: (this.ditos.get(id) ?? []).join(' | ').slice(-90), room: 'ouro', msgId: '', reason: why, t: Date.now() };
        await this.env.DATA.put(`report:${Date.now().toString().padStart(14, '0')}:${randomId(6)}`, '1', { metadata: meta, expirationTtl: 30 * 86400 });
        await this.env.DATA.put(rl, String(n + 1), { expirationTtl: 3600 });
        send(eu.ws, { t: 'rok', from: a.id });
        return true;
      }
    }
    return false;
  }
  private async quem(id: string): Promise<[string, string] | null> {
    return /^[A-Za-z0-9-]{8,64}$/.test(id) ? ((await this.ctx.storage.get<[string, string]>('q:' + id)) ?? null) : null;
  }
}

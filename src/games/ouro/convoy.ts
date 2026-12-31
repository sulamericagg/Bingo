/* ============================================================
 *  COMBOIO ONLINE — sala de até 6 pelo relé comum (server/raft.ts, espaço 'ouro'). Quem está há mais tempo na
 *  sala lidera: escolhe o frete e todos rodam a mesma estrada (mesma semente). Mensagens (campo t):
 *   'hi'   {look}            o caminhão de quem fala (ao entrar, e de novo quando alguém entra)
 *   'yard' {day, town}       líder no pátio escolhendo o frete
 *   'job'  {job, s}          líder pegou o frete (s = onde ele está, para quem chega no meio)
 *   'p'    {k, a, f, j}      posição, 10 por segundo (k = relógio de quem manda)
 *   'vai'  {l}               o caminho do último minuto, 2 pontos por segundo com horário: vai quando alguém volta de uma
 *                            queda (eu ou ele), e quem recebe refaz a pista em vez de saltar
 *   'pg'   {k}               o servidor devolve só para quem mandou (demora da rede)
 *   'bye'                    saiu porque quis: o caminhão some na hora; sem isto, espera um minuto parado
 * ============================================================ */
import { linkState } from '../../party/hud';
import { reportPlaying, stopPlaying } from '../../party/join';
import { conteudo } from './conteudo';
import { openOwned, type OwnedNet } from '../../party/relay';
import { displayName } from '../../services/leaderboard';
import { me as socialMe } from '../../social/net';
import { t } from '../../i18n';
import { LOOK_GOLD, type TruckLook } from '../../3d/vehicle/custom/look';
import { cleanLook } from '../../3d/vehicle/skin/guard';
import type { Me, Peer } from '../jangada/net';
import { CARGO, TOWNS, type Job } from './freight';

export const MAX = 6;
// sem /api: o wsUrl já põe
const PATH = conteudo.sala ?? '/ouro/room/';
const HZ = 0.1;
/** queda: quanto se espera antes de tirar o caminhão, e o caminho guardado (s) */
const ESPERA = 60;
const PASSO = 0.5;

export interface Offer {
  day: number;
  town: number;
  job: Job | null;
  /** onde o líder está na estrada */
  s: number;
}
const num = (v: unknown, a: number, b: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : a);
/** o que vem da rede é conferido antes de virar estrada */
export function readJob(o: unknown): Job | null {
  const j = o as Partial<Job> | null;
  if (!j || typeof j !== 'object' || typeof j.cargo !== 'string' || !Object.hasOwn(CARGO, j.cargo)) return null;
  const sky = j.sky === 'rain' || j.sky === 'cloudy' ? j.sky : 'clear';
  return { id: num(j.id, 0, 1e9), cargo: j.cargo, from: Math.floor(num(j.from, 0, TOWNS.length - 1)), to: Math.floor(num(j.to, 0, TOWNS.length - 1)), km: num(j.km, 2, conteudo.completo ? 2000 : 60), pay: num(j.pay, 0, 200000), hour: num(j.hour, 0, 24), sky, seed: Math.floor(num(j.seed, 1, 2e9)), ...(j.paper ? { paper: num(j.paper, 1, 9999) } : {}), ...(j.max ? { max: num(j.max, 40, 90) } : {}), ...(j.gold ? { gold: true } : {}), ...(j.crew ? { crew: true } : {}), ...(typeof j.firm === 'string' ? { firm: j.firm.replace(/[^\p{L}\p{N} .'-]/gu, '').slice(0, 32) } : {}) };
}
const HEX = /^#[0-9a-f]{6}$/i;
const WORD = /^[a-zA-Z0-9_-]{1,16}$/;
export function readLook(o: unknown): TruckLook {
  const out = { ...LOOK_GOLD } as unknown as Record<string, unknown>;
  const src = (o && typeof o === 'object' ? o : {}) as Record<string, unknown>;
  for (const k of Object.keys(LOOK_GOLD)) {
    const was = String(out[k]);
    const v = src[k];
    if (typeof v === 'string' && (was.startsWith('#') ? HEX : WORD).test(v)) out[k] = v;
  }
  // adesivos, placa e letreiro: textos pelo filtro (o servidor também passa); reprovado chega liso
  out.skin = src.skin;
  cleanLook(out);
  return out as unknown as TruckLook;
}

export class Convoy {
  offer: Offer | null = null;
  onOffer: (() => void) | null = null;
  onPos: ((id: string, a: number[], f: number, job: number) => void) | null = null;
  onLook: ((id: string) => void) | null = null;
  onGone: ((id: string) => void) | null = null;
  onRoster: ((why: 'join' | 'leave', name: string) => void) | null = null;
  onEnd: (() => void) | null = null;
  /** Pix por QR: quem está com o código na tela agora, e o dinheiro que chega */
  readonly qr = new Set<string>();
  onPix: ((de: string, v: number) => void) | null = null;
  private pixes = new Map<number, (ok: boolean) => void>();
  private pixVi = new Set<string>();
  mostraQr(on: boolean): void {
    this.send({ t: 'qr', on: on ? 1 : 0 });
  }
  /** só vale quando o outro aparelho confirma que recebeu */
  pix(para: string, v: number): Promise<boolean> {
    const n = Math.floor(Math.random() * 2e9);
    return new Promise((ok) => {
      this.pixes.set(n, (r) => (this.pixes.delete(n), ok(r)));
      this.send({ t: 'px', to: para, v, n });
      setTimeout(() => this.pixes.get(n)?.(false), 6000);
    });
  }
  readonly looks = new Map<string, TruckLook>();
  private wait = 0;
  /** mensagens mandadas e recebidas (testes) */
  tx = 0;
  rx = 0;
  private constructor(
    readonly net: OwnedNet,
    private look: () => TruckLook,
  ) {
    net.onRoster((why, id) => {
      if (why === 'host') return;
      const name = this.name(id);
      if (why === 'join') {
        // se EU voltei de uma queda, os outros também precisam do meu caminhão de novo
        this.hello();
        if (this.lead && this.offer) this.say(this.offer);
        this.names.set(id, name);
        if (this.looks.has(id)) {
          // ele voltou: não é gente nova
          clearTimeout(this.fora.get(id));
          this.fora.delete(id);
          this.conta();
          this.onOffer?.();
          return;
        }
      } else if (!this.saiu.delete(id)) {
        clearTimeout(this.fora.get(id));
        this.fora.set(id, window.setTimeout(() => this.some(id), ESPERA * 1000));
        this.onOffer?.();
        return;
      } else this.tira(id);
      this.onRoster?.(why, this.names.get(id) ?? name);
      this.onOffer?.();
    });
    net.onEvent((from, e) => {
      this.rx++;
      if (e.t === 'p') {
        if (Array.isArray(e.a) && e.a.length === 6 && typeof e.k === 'number') this.onPos?.(from, [e.k, ...(e.a as number[])], num(e.f, 0, 255), num(e.j, 0, 2e9));
      } else if (e.t === 'vai') {
        if (Array.isArray(e.l)) this.onPath?.(from, (e.l as unknown[]).slice(0, 80).filter((a): a is number[] => Array.isArray(a) && a.length === 7));
      } else if (e.t === 'pg') {
        if (from === this.net.me.id && typeof e.k === 'number') this.ping = Math.max(1, Math.round(performance.now() - e.k));
      } else if (e.t === 'qr') {
        if (from !== this.net.me.id) this.qr[e.on ? 'add' : 'delete'](from);
      } else if (e.t === 'px') {
        const v = Math.floor(num(e.v, 0, 9999999)), n = num(e.n, 0, 2e9), k = `${from}:${n}`;
        // o mesmo Pix nunca entra duas vezes
        if (e.to !== this.net.me.id || from === this.net.me.id || v < 1 || !this.onPix) return;
        if (!this.pixVi.has(k)) this.pixVi.add(k), this.onPix(from, v);
        this.send({ t: 'pxok', to: from, n });
      } else if (e.t === 'pxok') {
        if (e.to === this.net.me.id) this.pixes.get(num(e.n, 0, 2e9))?.(true);
      } else if (e.t === 'bye') {
        this.saiu.add(from);
      } else if (e.t === 'hi') {
        this.looks.set(from, readLook(e.look));
        this.onLook?.(from);
      } else if ((e.t === 'yard' || e.t === 'job') && from === this.boss?.id) {
        const job = e.t === 'job' ? readJob(e.job) : null;
        if (e.t === 'job' && !job) return;
        this.offer = { day: Math.floor(num(e.day, 1, 1e6)), town: Math.floor(num(e.town, 0, TOWNS.length - 1)), job, s: num(e.s, 0, 1e6) };
        this.onOffer?.();
      }
    });
    net.onLink((s) => {
      linkState(s === 'lost' ? t('on.lost', 'Voltando…') : '');
      if (s === 'lost') this.ping = 0;
      if (s !== 'back') return;
      // a sala pode ter esvaziado e o servidor esquecido tudo: conto de novo quem sou e por onde andei
      this.hello();
      if (this.lead && this.offer) this.say(this.offer);
      this.conta();
    });
    net.onClose(() => {
      this.limpa();
      linkState('');
      stopPlaying();
      this.onEnd?.();
    });
    for (const p of net.peers) this.names.set(p.id, p.name);
    reportPlaying('ouro', net.code);
    this.pgH = window.setInterval(() => this.pulso(), 2000);
    this.pulso();
    this.hello();
  }
  /** demora da rede em ms (0 = não se sabe) */
  ping = 0;
  onPath: ((id: string, l: number[][]) => void) | null = null;
  /** quem caiu e ainda pode voltar */
  private fora = new Map<string, number>();
  private saiu = new Set<string>();
  /** por onde andei: [relógio, s, v, lado, rumo, articulação, volante] */
  private trilha: number[][] = [];
  private naEstrada = 0;
  private pgH = 0;
  private tira(id: string): void {
    this.looks.delete(id);
    this.qr.delete(id);
    this.onGone?.(id);
  }
  private some(id: string): void {
    this.fora.delete(id);
    this.tira(id);
    this.onRoster?.('leave', this.names.get(id) ?? '');
  }
  private limpa(): void {
    clearInterval(this.pgH);
    for (const h of this.fora.values()) clearTimeout(h);
    this.fora.clear();
  }
  /** manda o caminho do último minuto, em pedaços que cabem no limite do servidor */
  private conta(): void {
    for (let i = 0; i < this.trilha.length; i += 60) this.send({ t: 'vai', l: this.trilha.slice(i, i + 60) });
  }
  private names = new Map<string, string>();
  name(id: string): string {
    return this.net.peers.find((p) => p.id === id)?.name ?? this.names.get(id) ?? '';
  }
  get peers(): Peer[] {
    return this.net.peers;
  }
  /** quem manda no frete: o mais antigo que está na sala */
  get boss(): Peer | undefined {
    return this.net.peers[0];
  }
  get lead(): boolean {
    return !this.boss || this.boss.id === this.net.me.id;
  }
  private send(e: Record<string, unknown> & { t: string }): void {
    this.tx++;
    this.net.send(e);
  }
  hello(): void {
    this.send({ t: 'hi', look: this.look() });
  }
  /** líder: conta o que está acontecendo */
  say(o: Offer): void {
    this.offer = o;
    if (this.lead) this.send(o.job ? { t: 'job', job: o.job, day: o.day, town: o.town, s: Math.round(o.s) } : { t: 'yard', day: o.day, town: o.town });
  }
  pos(dt: number, job: number, a: () => number[], f: () => number): void {
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = Math.max(0, this.wait + HZ);
    const k = Math.round(performance.now()) / 1000;
    const p = a();
    // caiu a rede? a trilha continua crescendo e conta o caminho na volta
    if (job !== this.naEstrada) (this.naEstrada = job), (this.trilha.length = 0);
    const u = this.trilha[this.trilha.length - 1];
    if (!u || k - u[0] >= PASSO) {
      this.trilha.push([k, ...p]);
      if (this.trilha.length > ESPERA / PASSO) this.trilha.shift();
    }
    if (this.net.peers.length > 1) this.send({ t: 'p', k, a: p, f: f(), j: job });
  }
  /** de tempo em tempo: mede a demora e atualiza o selo do canto */
  private pulso(): void {
    this.send({ t: 'pg', k: Math.round(performance.now()) });
    conteudo.sinal?.(this.net.peers.length, MAX, this.ping);
  }
  close(): void {
    this.send({ t: 'bye' });
    this.limpa();
    linkState('');
    stopPlaying();
    this.net.close();
  }
  static async open(code: string, how: 'own' | 'join' | 'create', look: () => TruckLook, until = 0, alive: () => boolean = () => true): Promise<Convoy> {
    const m = await (conteudo.eu?.(code) ?? socialMe());
    if (!m.id) throw new Error('offline');
    let h = 7;
    for (const c of m.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const who: Me = { id: m.id, name: m.name || displayName() || `${t('ouro.anon', 'Anônimo')} ${1000 + (h % 9000)}`, skin: m.skin };
    for (;;) {
      try {
        return new Convoy(await openOwned(code, how, who, PATH, true), look);
      } catch (e) {
        // o líder ainda está abrindo a sala, ou a rede piscou bem na hora
        if (!['no_room', 'offline', 'timeout'].includes((e as Error).message) || Date.now() > until || !alive()) throw e;
        await new Promise((r) => setTimeout(r, 1200));
      }
    }
  }
}

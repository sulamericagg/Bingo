/**
 * OURO TRUCK — filtro dos textos do caminhão no relé (server/raft.ts). Quem usa um aplicativo mexido não consegue
 * mandar palavrão, telefone nem link: a superfície reprovada chega aos outros sem as letras, só com os desenhos.
 * É a mesma regra do aplicativo (skin/guard.ts) mais as palavras extras do painel de moderação.
 */
import { cleanLook } from './ouro-src/3d/vehicle/skin/guard';
import { buildExtra, loadExtraWords, type Extra } from './moderation';

const WORDS_MS = 60_000;
/** aparências novas por pessoa: 8 de uma vez, depois 1 por segundo (repetida não conta) */
const BURST = 8;

export class LookGuard {
  private ex: Promise<Extra> | null = null;
  private exAt = 0;
  private by = new Map<string, { raw: string; out: unknown; n: number; at: number }>();
  constructor(private env: Env) {}
  private words(): Promise<Extra> {
    const now = Date.now();
    if (!this.ex || now - this.exAt > WORDS_MS) {
      this.exAt = now;
      this.ex = loadExtraWords(this.env).then(buildExtra);
    }
    return this.ex;
  }
  /** aparência limpa, ou null se a pessoa está mandando rápido demais (a mensagem não segue) */
  async clean(id: string, look: Record<string, unknown>): Promise<unknown> {
    const raw = JSON.stringify(look);
    const now = Date.now();
    const b = this.by.get(id) ?? { raw: '', out: null, n: BURST, at: now };
    this.by.set(id, b);
    if (raw === b.raw) return b.out;
    b.n = Math.min(BURST, b.n + (now - b.at) / 1000);
    b.at = now;
    if (b.n < 1) return null;
    b.n--;
    const ex = await this.words();
    const o = { ...look };
    cleanLook(o, ex);
    b.raw = raw;
    b.out = o;
    return o;
  }
  forget(id: string): void {
    this.by.delete(id);
  }
}

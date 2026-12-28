/**
 * RECONEXÃO COM ESPERA CRESCENTE — a mesma regra para tudo que é online (grupo, partida, presença, duelo, relés).
 * 0,4 s → 0,8 → 1,6 → ... até 15 s, com um pouco de sorteio (30 crianças não voltam no mesmo instante).
 * Internet voltou ou o app voltou para a frente → tenta na hora.
 */
export interface Retry {
  /** agenda a próxima tentativa (cada chamada espera mais); depois de `giveUpMs` chama giveUp() */
  next(): void;
  /** conectou: zera a espera */
  ok(): void;
  stop(): void;
  /** está tentando voltar */
  readonly waiting: boolean;
}
export function makeRetry(go: () => void, o: { giveUpMs?: number; giveUp?: () => void; min?: number; max?: number } = {}): Retry {
  let n = 0;
  let timer = 0;
  let since = 0;
  let dead = false;
  const fire = () => {
    clearTimeout(timer);
    timer = 0;
    if (!dead) go();
  };
  const now = () => {
    if (timer && !document.hidden) fire();
  };
  window.addEventListener('online', now);
  document.addEventListener('visibilitychange', now);
  const stop = () => {
    dead = true;
    clearTimeout(timer);
    timer = 0;
    window.removeEventListener('online', now);
    document.removeEventListener('visibilitychange', now);
  };
  return {
    next() {
      if (dead) return;
      since ||= performance.now();
      if (o.giveUpMs && performance.now() - since > o.giveUpMs) {
        stop();
        o.giveUp?.();
        return;
      }
      const ms = Math.min(o.max ?? 15_000, (o.min ?? 400) * 2 ** n++) * (0.8 + Math.random() * 0.4);
      clearTimeout(timer);
      timer = window.setTimeout(fire, ms);
    },
    ok() {
      n = 0;
      since = 0;
    },
    stop,
    get waiting() {
      return !!timer || since > 0;
    },
  };
}

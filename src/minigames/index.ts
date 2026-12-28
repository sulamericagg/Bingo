/* ============================================================
 *  MINIJOGOS — biblioteca compartilhada (Noites, Garimpo, Mundo…)
 *
 *    import { openMinigame } from '../../minigames';
 *    const r = await openMinigame('fios', { seed, difficulty: 2, host });
 *    if (r.ok) abrirPorta();
 *
 *  Veja docs/MINIGAMES.md.
 * ============================================================ */
import { t } from '../i18n';
import { runStage } from './stage';
import type { Diff, MechDef, MinigameOpts, MinigameResult } from './types';
import { aneis } from './games/aneis';
import { balanca } from './games/balanca';
import { canos } from './games/canos';
import { chave } from './games/chave';
import { cofre } from './games/cofre';
import { engrenagens } from './games/engrenagens';
import { esfregar } from './games/esfregar';
import { fios } from './games/fios';
import { labirinto } from './games/labirinto';
import { luzes } from './games/luzes';
import { manivela } from './games/manivela';
import { memoria } from './games/memoria';
import { pinos } from './games/pinos';
import { pontos } from './games/pontos';
import { sequencia } from './games/sequencia';
import { trilho } from './games/trilho';

export type { Diff, MinigameOpts, MinigameResult, Theme } from './types';

/** frase curta falada ao abrir (o resto é ícone, cor e a mãozinha de exemplo) */
const SAY: Record<string, () => string> = {
  fios: () => t('mg.say.fios', 'Ligue cada fio na tomada igual.'),
  manivela: () => t('mg.say.manivela', 'Gire a manivela para o lado da seta.'),
  cofre: () => t('mg.say.cofre', 'Gire o disco até o desenho pedido ficar na seta.'),
  canos: () => t('mg.say.canos', 'Toque nos canos para a água chegar na flor.'),
  memoria: () => t('mg.say.memoria', 'Ache os pares iguais.'),
  sequencia: () => t('mg.say.sequencia', 'Olhe as luzes e repita na mesma ordem.'),
  chave: () => t('mg.say.chave', 'Qual chave encaixa? Leve até a fechadura.'),
  labirinto: () => t('mg.say.labirinto', 'Leve a bolinha até a estrela.'),
  trilho: () => t('mg.say.trilho', 'Empurre os blocos e tire a chave dourada.'),
  balanca: () => t('mg.say.balanca', 'Ponha pesos até a balança ficar reta.'),
  pinos: () => t('mg.say.pinos', 'Aperte quando o ponteiro passar no verde.'),
  esfregar: () => t('mg.say.esfregar', 'Esfregue até limpar tudo.'),
  pontos: () => t('mg.say.pontos', 'Ligue os pontos na ordem dos números.'),
  luzes: () => t('mg.say.luzes', 'Acenda todas as luzes.'),
  engrenagens: () => t('mg.say.engrenagens', 'Ponha a engrenagem do tamanho certo em cada eixo.'),
  aneis: () => t('mg.say.aneis', 'Gire os anéis até o desenho ficar inteiro.'),
};
const ALL: MechDef[] = [fios, manivela, cofre, canos, memoria, sequencia, chave, labirinto, trilho, balanca, pinos, esfregar, pontos, luzes, engrenagens, aneis].map((d) => ({ ...d, say: SAY[d.id] }));
const BY = new Map(ALL.map((d) => [d.id, d]));

export type MinigameId = string;

/** todos os minijogos (id, tipo de interação e nome de trabalho) */
export function listMinigames(): { id: MinigameId; kind: MechDef['kind']; name: string }[] {
  return ALL.map((d) => ({ id: d.id, kind: d.kind, name: d.name }));
}

/** escolhe um minijogo pela semente (mesma semente = mesmo minijogo); `skip` evita repetir os últimos */
export function pickMinigame(seed: number, skip: readonly MinigameId[] = [], only?: readonly MinigameId[]): MinigameId {
  const pool = (only ? ALL.filter((d) => only.includes(d.id)) : ALL).filter((d) => !skip.includes(d.id));
  const src = pool.length ? pool : ALL;
  let h = (seed ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return src[((h ^ (h >>> 16)) >>> 0) % src.length].id;
}

let busy: Promise<MinigameResult> | null = null;
/**
 * Abre um minijogo por cima do jogo e resolve quando a criança ganha (`ok: true`) ou fecha (`ok: false`).
 * Não existe "perder": errar só treme e deixa tentar de novo. Um por vez — chamar com outro aberto
 * devolve o resultado do que já está aberto.
 */
export function openMinigame(id: MinigameId, opts: MinigameOpts = {}): Promise<MinigameResult> {
  if (busy) return busy;
  const def = BY.get(id) ?? BY.get(pickMinigame(opts.seed ?? 0))!;
  const p = runStage(def, opts).finally(() => {
    if (busy === p) busy = null;
  });
  busy = p;
  return p;
}
/** fecha o minijogo aberto (resolve `ok: false`) — para quando o jogo que chamou sai da tela */
export function closeMinigame(): void {
  (window as unknown as { __mg?: { close(): void } }).__mg?.close();
}
export function isMinigameOpen(): boolean {
  return !!busy;
}
export const DIFFS: readonly Diff[] = [1, 2, 3];

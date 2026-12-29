/* ============================================================
 *  JORNADA — o fio da sobrevivência: um passo por vez, do primeiro
 *  tronco ao chefe. Cada passo olha o estado do jogo (mochila, obra,
 *  fome, noites), paga um prêmio que serve no passo seguinte e mostra o
 *  próximo no botão de objetivo do topo. O último aponta para o covil
 *  mais perto. Mundo antigo começa no primeiro passo que ainda falta.
 * ============================================================ */
import { t } from '../../../i18n';
import { ITEM, itemName } from './items';
import { lairAt, LAIR_CELL } from './content/mobs/boss';
import type { Lair, MobHost } from './content/mobs/types';
import type { Inventory } from './inv';

export interface JornadaHost {
  inv: Inventory;
  food: number;
  /** noites dormidas ou vencidas */
  nights: number;
  slept: boolean;
  ate: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  has(piece: string): boolean;
  blocksBuilt: number;
  host: MobHost;
  defeated(key: string): boolean;
  anyBossDown: boolean;
}
interface Step {
  id: string;
  text: () => string;
  /** o que falta (0..1); 1 = feito */
  done: (h: JornadaHost) => number;
  prize: [string, number][];
}
const n = (h: JornadaHost, ids: string[], k: number) => Math.min(1, ids.reduce((a, id) => a + h.inv.count(id), 0) / k);
/** tem (na mochila ou vestido) algum item destes, daqui para cima */
const tierAt = (h: JornadaHost, kind: string, min: number) =>
  [...h.inv.s].some((s) => {
    const d = s && ITEM.get(s.id);
    return !!d && d.tool === kind && (d.tier ?? 0) >= min;
  });

const STEPS: Step[] = [
  { id: 'tora', text: () => t('mundo.j.tora', 'Segure o dedo numa árvore: junte 4 toras'), done: (h) => Math.max(n(h, ['tora'], 4), h.inv.count('bancada') || h.has('bancada') ? 1 : 0), prize: [['graveto', 4]] },
  { id: 'bancada', text: () => t('mundo.j.bancada', 'Abra a mochila, faça tábuas e uma bancada, e ponha no chão'), done: (h) => (h.has('bancada') ? 1 : 0), prize: [['fruta', 3]] },
  { id: 'pedra', text: () => t('mundo.j.pedra', 'Com a picareta na mão, junte 8 pedras'), done: (h) => Math.max(n(h, ['pedra'], 8), tierAt(h, 'pick', 2) ? 1 : 0), prize: [['graveto', 6]] },
  { id: 'pick2', text: () => t('mundo.j.pick2', 'Na bancada, faça uma picareta de pedra'), done: (h) => (tierAt(h, 'pick', 2) ? 1 : 0), prize: [['fruta', 3]] },
  { id: 'comer', text: () => t('mundo.j.comer', 'Barriga vazia não anda: coma uma fruta'), done: (h) => (h.ate ? 1 : 0), prize: [['la', 3], ['tabua', 12]] },
  { id: 'casa', text: () => t('mundo.j.casa', 'Faça sua casa: ponha 12 blocos ou paredes'), done: (h) => Math.min(1, h.blocksBuilt / 12), prize: [['tocha', 6]] },
  { id: 'cama', text: () => t('mundo.j.cama', 'Na bancada, faça uma cama e ponha dentro de casa'), done: (h) => (h.has('cama') ? 1 : 0), prize: [['pao', 2]] },
  { id: 'dormir', text: () => t('mundo.j.dormir', 'Quando escurecer, fuja dos bichos bravos e durma na cama'), done: (h) => (h.slept ? 1 : 0), prize: [['carvao', 4]] },
  { id: 'fornalha', text: () => t('mundo.j.fornalha', 'Com 8 pedras e 1 carvão, faça uma fornalha'), done: (h) => (h.has('fornalha') ? 1 : 0), prize: [['tocha', 8]] },
  { id: 'cobre', text: () => t('mundo.j.cobre', 'Cave, ache pedra de cobre, asse 3 barras e faça uma picareta de cobre'), done: (h) => (tierAt(h, 'pick', 3) ? 1 : 0), prize: [['tocha', 8], ['pao', 2]] },
  { id: 'ferro', text: () => t('mundo.j.ferro', 'Mais fundo tem ferro: asse 6 barras'), done: (h) => Math.max(n(h, ['barra_ferro'], 6), h.has('bigorna') ? 1 : 0), prize: [['barra_ferro', 4]] },
  { id: 'bigorna', text: () => t('mundo.j.bigorna', 'Na bancada, faça uma bigorna'), done: (h) => (h.has('bigorna') ? 1 : 0), prize: [['barra_ferro', 8]] },
  { id: 'arma', text: () => t('mundo.j.arma', 'Na bigorna, faça uma espada de ferro'), done: (h) => (tierAt(h, 'sword', 4) ? 1 : 0), prize: [['barra_ferro', 5]] },
  { id: 'armadura', text: () => t('mundo.j.armadura', 'Vista uma armadura (mochila)'), done: (h) => (h.inv.armor.s.some(Boolean) ? 1 : 0), prize: [['torta', 4], ['estilingue', 1], ['pedrinha', 64]] },
  { id: 'chefe', text: () => t('mundo.j.chefe', 'Siga a seta até o covil e vença o chefão'), done: (h) => (h.anyBossDown ? 1 : 0), prize: [['gema', 5], ['bolo', 2]] },
];

export class Jornada {
  /** passo atual (STEPS.length = terminou) */
  at = 0;
  private wait = 0;
  private lair: Lair | null = null;
  private lairT = 0;
  constructor(
    private host: () => JornadaHost,
    private ui: { goal(s: string | null): void; prize(msg: string): void; give(id: string, n: number): void; end(): void },
  ) {}
  get step(): string {
    return STEPS[this.at]?.id ?? 'fim';
  }
  save(): number {
    return this.at;
  }
  load(v: unknown): void {
    this.at = Math.max(0, Math.min(STEPS.length, Math.floor(+(v as number) || 0)));
  }
  /** covil para onde a seta aponta (o mais perto que ainda tem chefe) */
  private findLair(h: JornadaHost): Lair | null {
    const ci = Math.round(h.x / LAIR_CELL);
    const cj = Math.round(h.z / LAIR_CELL);
    let best: Lair | null = null;
    let bd = Infinity;
    for (let r = 0; r <= 4 && (!best || r < 2); r++)
      for (let i = ci - r; i <= ci + r; i++)
        for (let j = cj - r; j <= cj + r; j++) {
          if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r) continue;
          const l = lairAt(h.host, i, j);
          if (!l || h.defeated(l.key)) continue;
          // o Colosso mora 34 m abaixo do chão: só vale se for bem mais perto
          const d = Math.hypot(l.x - h.x, l.z - h.z) * (l.boss === 'colosso_geodo' ? 2 : 1);
          if (d < bd) (bd = d), (best = l);
        }
    return best;
  }
  get target(): Lair | null {
    return this.lair;
  }
  /** quatro vezes por segundo já basta */
  update(dt: number): void {
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = 0.25;
    const s = STEPS[this.at];
    if (!s) return this.ui.goal(null);
    const h = this.host();
    if (s.done(h) >= 1) {
      this.at++;
      this.wait = 1.6;
      for (const [id, k] of s.prize) this.ui.give(id, k);
      this.ui.prize(t('mundo.j.ok', 'Feito! Você ganhou {l}', { l: s.prize.map(([id, k]) => `${k} ${itemName(id)}`).join(' + ') }));
      if (this.at >= STEPS.length) this.ui.end();
      return;
    }
    this.lairT -= 0.25;
    if (s.id === 'chefe' && this.lairT <= 0) {
      this.lairT = 5;
      this.lair = this.findLair(h);
    }
    this.ui.goal(s.text());
  }
}

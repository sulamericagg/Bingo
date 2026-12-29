/**
 * CONTRATO DO HUB DE JOGOS — todos os minigames e painéis se registram aqui.
 * O hub (menu com setas entre jogos) lê este registro; cada jogo é um módulo
 * carregado sob demanda (dynamic import) para manter a abertura rápida.
 */
import type { IconName } from '../ui/icons';
import { bus } from '../core/events';
import { CAPAS, fotoShowcase } from './capas';

export interface HubTheme {
  /** gradiente do fundo do menu desse jogo */
  bg: [string, string];
  /** cor de destaque (botão JOGAR, abas) */
  accent: string;
  accent2: string;
  /** cor do texto do título */
  title: [string, string];
}

export interface MiniGameHandle {
  /** remove canvas/DOM/listeners e para loops */
  destroy(): void;
  pause?(): void;
  resume?(): void;
  /** grava a partida agora (o app está indo para o fundo e pode ser morto) */
  saveNow?(): void;
  /**
   * Há uma partida em andamento agora? Com true, o "Sair do jogo?" avisa que o progresso pode ser
   * perdido; sem o método (ou false: menu, garagem, resultado) o texto é neutro.
   */
  inMatch?(): boolean;
}

export interface MiniGameDef {
  id: string; // 'orbit' | 'tubo' | 'rally' | 'tycoon' | ...
  name: string; // já traduzido via t()
  tagline: string;
  icon: IconName;
  theme: HubTheme;
  /** Desenha a vitrine do jogo no menu (personagem/cenário animado). Opcional. */
  drawShowcase?(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void;
  /** Abre o jogo em tela cheia dentro de `root`. Ao sair, o jogo chama `exit()`. */
  launch(root: HTMLElement, exit: () => void): Promise<MiniGameHandle>;
  /** true se tiver modo online opcional (jogadores entram/saem a qualquer momento) */
  online?: boolean;
  /** true: sem o botão manual de girar tela do hub (.gh-rot) — o jogo é sempre paisagem automática */
  noRotate?: boolean;
}

/** Painéis globais acessíveis do hub (Loja, Passe, Bichinho, Social, Campeonatos...). */
export interface HubPanelDef {
  id: string;
  label: string;
  icon: IconName;
  open(): void;
  /** número/texto para badge vermelho, ou 0/'' */
  badge?(): number | string;
  /** ordem na barra inferior (menor = mais à esquerda); undefined = só em menus secundários */
  navOrder?: number;
  /** destaque pulsante na barra inferior (ex.: novidade) */
  highlight?(): boolean;
}

const games: MiniGameDef[] = [];
const panels: HubPanelDef[] = [];

/** Jogos fora do ar a pedido do dono (o código continua no projeto): nem aparecem no menu, nem abrem por link. */
const OFF = new Set(['cavafala', 'caca']);
/** Vitrine: os jogos mais completos primeiro. Quem não está na lista vem depois, na ordem de registro. */
const ORDER = ['ouro', 'garimpo', 'noites', 'jangada', 'mundo', 'mercadinho', 'pink', 'fabrica', 'disaster', 'volei', 'voo', 'anomalias', 'montaleva', 'cozinha', 'rally', 'orbit', 'tubo'];
const rank = (id: string): number => {
  const i = ORDER.indexOf(id);
  return i < 0 ? ORDER.length : i;
};

export function registerGame(g: MiniGameDef): void {
  if (OFF.has(g.id)) return;
  const foto = CAPAS.has(g.id) ? fotoShowcase(`capas/${g.id}.webp`, g.drawShowcase) : null;
  if (foto) g.drawShowcase = foto;
  if (!games.find((x) => x.id === g.id)) {
    games.push(g);
    games.sort((a, b) => rank(a.id) - rank(b.id)); // sort é estável: empate mantém a ordem de registro
  }
  bus.emit('hub-registry');
}
export function registerPanel(p: HubPanelDef): void {
  if (!panels.find((x) => x.id === p.id)) panels.push(p);
  bus.emit('hub-registry');
}
export const listGames = (): readonly MiniGameDef[] => games;
export const listPanels = (): readonly HubPanelDef[] => panels;

/**
 * TODO jogo chama ao terminar uma partida. Passe de batalha (XP/desafios),
 * missões, bichinho (fome/humor) e campeonatos escutam 'run-end'.
 * As moedas da partida o próprio jogo credita com addCoins() ANTES de chamar.
 */
export interface RunReport {
  game: string;
  score: number;
  coins: number;
  durationSec: number;
  won?: boolean; // modos versus/corrida
  place?: number; // colocação em corrida/campeonato (1 = primeiro)
  stats?: Record<string, number>; // ex.: { perfects: 3, asteroids: 2, distance: 840 }
}
export function reportRun(r: RunReport): void {
  bus.emit('run-end', r);
}

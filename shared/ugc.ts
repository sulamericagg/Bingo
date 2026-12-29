/**
 * Conteúdo dos jogadores (UGC): Loja de Criações do Bloop Studio + TV Bloop (filmes do Bloop Cinema).
 * Regras compartilhadas entre o app (src/) e o Worker (server/). O servidor é a fonte da verdade.
 * Documentação: docs/LOJA-TV.md.
 */

export type UgcType = 'criacao' | 'filme';
/** pending = na fila de revisão; hidden = escondida por denúncias (volta para a fila); rejected = recusada;
 *  needs-changes = o admin pediu mudanças (Bloop Engine; o autor corrige e reenvia). */
export type UgcStatus = 'pending' | 'approved' | 'rejected' | 'hidden' | 'needs-changes';
/** Estado de UMA versão: `replaced` = o autor mandou outra antes de esta ser revisada (o ADM ainda pode aprová-la). */
export type UgcVersionStatus = UgcStatus | 'replaced';
/** `private` = só o autor e o ADM abrem, mesmo depois de aprovada. */
export type UgcVis = 'public' | 'private';
/** Código que se digita para abrir: `K7QM2PXA` ou `K7QM2PXA-V2`. */
export const UGC_CODE_RE = /^([A-Z0-9]{8})(?:-?V([1-9]\d{0,4}))?$/;

/** Gêneros dos jogos (o autor escolhe até 5) */
export const GAME_TAGS = ['corrida', 'obstaculos', 'fisica', 'captura', 'enigma', 'festa', 'aventura', 'coleta', 'terror', 'tiro', 'magnata', 'historia', 'sobrevivencia'] as const;

/**
 * Jogos e criações da equipe que já vêm no app (src/studio/starters.ts). O servidor só guarda as contagens deles.
 * A ordem não muda: é dela que sai o código (`ROSS0001`…; os códigos sorteados nunca têm o 0).
 */
export const TEAM_ITEMS = [
  'st_course', 'st_coins', 'st_rampark',
  'st_car', 'st_kart', 'st_rocket', 'st_truck', 'st_house', 'st_treehouse', 'st_tower', 'st_bridge', 'st_catapult', 'st_seesaw', 'st_windmill', 'st_elevator', 'st_chair', 'st_table', 'st_lamp', 'st_tree', 'st_pine', 'st_fountain', 'st_doodle',
] as const;
export const teamCode = (id: string): string => {
  const i = (TEAM_ITEMS as readonly string[]).indexOf(id);
  return i < 0 ? '' : 'ROSS' + String(i + 1).padStart(4, '0');
};
export const teamByCode = (code: string): string => (/^ROSS\d{4}$/.test(code) ? TEAM_ITEMS[Number(code.slice(4)) - 1] ?? '' : '');
/** Contagens reais de um item da equipe */
export interface TeamCount {
  likes: number;
  uses: number;
  plays: number;
  favs: number;
  liked?: boolean;
  fav?: boolean;
}

export const UGC = {
  /** JSON da criação (sem compressão) — igual a LIMITS.bytes do formato */
  maxCreationBytes: 512 * 1024,
  /** JSON de um JOGO v4 (fases/cenas/NPCs) — igual a LIMITS.gameBytes e ENGINE.maxGameBytes */
  maxGameBytes: 1024 * 1024,
  /** cada miniatura (data URL JPEG/WebP) */
  maxThumbBytes: 60 * 1024,
  maxThumbs: 3,
  /** teto do servidor por autor/dia (o app pede menos para quem não é Pro) */
  maxPublishPerDay: 20,
  /** novas versões de criações que já existem, por autor/dia */
  maxVersionsPerDay: 30,
  /** resposta da revisão: motivo (letras), anexos e tamanho de cada um */
  review: {
    maxReason: 500,
    maxFiles: 4,
    maxImageBytes: 3 * 1024 * 1024,
    /** o KV aceita até 25 MB por valor */
    maxVideoBytes: 20 * 1024 * 1024,
    /** anexos saem do servidor: não usados em 1 dia; 30 dias depois do OK do autor; 90 dias em qualquer caso */
    keepDraftDays: 1,
    keepSeenDays: 30,
    keepDays: 90,
  },
  /** denúncias de pessoas diferentes que escondem um item aprovado até a revisão */
  reportHide: 3,
  reward: {
    /** moedas por pessoa diferente que curte (1× por pessoa, para sempre) */
    perLike: 1,
    /** "Usar no meu mapa" (1× por pessoa por criação) */
    perUse: 5,
    /** "Jogar mapa" (1× por pessoa por dia) */
    perPlay: 2,
    /** o Correio recebe um presente quando o acumulado chega a isso */
    payoutMin: 10,
    dailyCapPerCreation: 150,
    dailyCapPerAuthor: 400,
    /** contas mais novas que isso não geram moedas para ninguém (anti-contas falsas) */
    minAccountAgeH: 72,
  },
} as const;

export const TV = {
  /** corpo do envio: projeto + vozes (base64) + miniaturas */
  maxBytes: 3 * 1024 * 1024,
  maxDurSec: 300,
  minDurSec: 3,
  maxFilmsPerDay: 3,
  maxClips: 64,
  /** intervalo entre filmes (vinheta) */
  gapMs: 4000,
  /** a cada N votos (de contas diferentes e confiáveis) o criador ganha `coinsPerReward` */
  votesPerReward: 10,
  coinsPerReward: 20,
  dailyCapPerAuthor: 200,
  /** quantos filmes ficam agendados à frente */
  queue: 4,
} as const;

/** Um filme na grade da TV. `start` = ms do relógio do servidor. */
export interface TvSlot {
  id: string;
  title: string;
  author: string;
  start: number;
  /** duração em ms */
  dur: number;
  votes: number;
  /** filme oficial do Estúdio Bloop (o app desenha do catálogo embutido; dá para Remixar) */
  official?: boolean;
}

export interface TvNow {
  /** relógio do servidor (ms) no momento da resposta */
  now: number;
  cur: TvSlot | null;
  next: TvSlot[];
  /** total de filmes no canal */
  films: number;
}

/** Envio de filme: gravações de voz em base64 (webm/opus ou o que o aparelho gravar). */
export interface TvClip {
  mime: string;
  b64: string;
  dur: number;
  /** transcrição feita no aparelho durante a gravação (melhor esforço; o servidor transcreve de novo com a IA) */
  tx?: string;
}

/* ---------------- moderação por IA das vozes e balões (antes da fila humana) ---------------- */

/** Uma fala apontada pela IA (n = número da fala no filme, 1..). */
export interface TvAiLine {
  id: string;
  n: number;
  text: string;
}
/**
 * Motivo da recusa automática: palavra proibida / dado pessoal na VOZ gravada ou no BALÃO,
 * ou a IA de texto (Claude) achou bullying/conteúdo sexual/etc.
 */
export type TvAiWhy = 'voice-bad' | 'voice-pii' | 'text-bad' | 'text-pii' | 'ai';
export interface TvAiReject {
  why: TvAiWhy;
  lines: TvAiLine[];
}
/** De onde veio a transcrição das vozes: IA da Cloudflare, aparelho, simulação (teste local) ou nenhuma. */
export type TvSttSrc = 'whisper' | 'device' | 'mock' | 'none';
export interface TvPayload {
  project: unknown;
  clips: Record<string, TvClip>;
}

export type UgcReportReason = 'offensive' | 'scary' | 'copy' | 'spam' | 'other';
export const UGC_REPORT_REASONS: UgcReportReason[] = ['offensive', 'scary', 'copy', 'spam', 'other'];

/** Anexo de uma resposta da revisão. O arquivo vem de /api/ugc/review/file (só para o autor). */
export interface UgcFile {
  id: string;
  kind: 'image' | 'video';
  mime: string;
  bytes: number;
  w: number;
  h: number;
}
/** Resposta da revisão que o autor recebe no sino. Nunca diz quem revisou. */
export interface UgcReviewNote {
  rid: string;
  item: string;
  type: UgcType;
  code: string;
  name: string;
  /** versão a que a resposta se refere (0 = filme) */
  v: number;
  status: UgcStatus;
  reason: string;
  /** versão que ficou no ar depois da decisão (0 = nenhuma) */
  live: number;
  t: number;
  seen: boolean;
  files: UgcFile[];
}
/** Uma versão na lista do autor. */
export interface UgcVersionInfo {
  v: number;
  status: UgcVersionStatus;
  reason: string;
  title: string;
  created: number;
  live: boolean;
  thumb?: string;
}

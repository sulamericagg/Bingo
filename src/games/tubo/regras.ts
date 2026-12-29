/* ============================================================
 *  QUEDA GIRATÓRIA — REGRAS (sem three nem DOM: roda igual no jogo, no duelo e no teste).
 *  O Bloop desce por um tubo e a criança gira para os lados. A cada trecho há um ANEL:
 *    · arco verde  = caminho livre (setas verdes no chão levam até ele);
 *    · parede inflável vermelha e branca, com pontas = batida.
 *  Ângulo `a`: 0 = fundo do tubo, cresce para a DIREITA de quem desce. Posição `s`: metros ao longo do tubo.
 * ============================================================ */
export const TAU = Math.PI * 2;
/** raio interno do tubo e do Bloop com a boia (m) */
export const RAIO = 4.2;
export const CORPO = 0.8;
/** larguras (rad) das paredes: poucas medidas, malhas prontas e reaproveitadas */
export const PAREDES = [1.0, 1.6, 2.2, 2.9, 3.6, 4.3, 4.9];
/** meia largura (rad) dos arcos verdes */
export const ARCOS = [0.7, 0.6, 0.5];
/** anéis em cada bioma (16 a 20 s de descida) */
export const ZONA = 8;
/** arcos seguidos que ligam o Turbo, e quanto ele dura (s) */
export const TURBO_EM = 5;
export const TURBO_T = 4.5;
/** giro máximo segurando o lado (rad/s) */
export const GIRO = 2.8;

export type Rnd = () => number;
/** ângulo em (-π, π] */
export const volta = (a: number): number => {
  a = (a + Math.PI) % TAU;
  return (a < 0 ? a + TAU : a) - Math.PI;
};

export interface Parede {
  a: number;
  /** índice em PAREDES */
  w: number;
}
export interface Item {
  s: number;
  a: number;
  escudo: boolean;
  pego: boolean;
}
export interface Anel {
  idx: number;
  s: number;
  /** centro e tamanho do arco verde */
  c: number;
  arco: number;
  paredes: Parede[];
  /** rad por metro de distância: gira enquanto chega e para no lugar certo na hora de passar */
  gira: number;
  itens: Item[];
  passou: boolean;
  quebrou: boolean;
}

/** velocidade de descida (m/s) e distância até o próximo anel, só pela profundidade (igual para todos no duelo) */
export const ritmoBase = (idx: number): number => 12.5 + 13.5 * (1 - Math.exp(-idx / 40)) + Math.min(8, idx * 0.032);
/** respiro na entrada de cada bioma: começa 16 % mais lento e volta ao ritmo em 3 anéis */
export const respiro = (idx: number): number => (idx < ZONA ? 1 : 1 - 0.16 * Math.max(0, 1 - (idx % ZONA) / 3));
export const veloc = (idx: number): number => ritmoBase(idx) * respiro(idx);
export const passo = (idx: number): number => 25 + Math.min(9, idx * 0.22) + Math.min(5, idx * 0.02);
/** quanto dá para girar com folga até o anel seguinte */
export const alcance = (idx: number): number => (passo(idx) / ritmoBase(idx) - 0.3) * GIRO * 0.68;

export function novoAnel(idx: number, s: number, antes: number, rnd: Rnd): Anel {
  const d = idx;
  // distância entre um arco e o outro: cresce aos poucos e nunca passa do que dá para girar
  const max = Math.min(0.75 + d * 0.05, 2.5, alcance(d));
  const delta = d === 0 ? 0 : (rnd() < 0.5 ? -1 : 1) * max * (0.45 + rnd() * 0.55);
  const c = volta(antes + delta);
  const paredes: Parede[] = [];
  let arco = 0;
  // os 4 primeiros anéis só têm arco, setas e moedas: impossível errar
  // e o 1º de cada bioma também é livre: dá para olhar a paisagem nova
  if (d >= 4 && d % ZONA !== 0) {
    const duas = d >= 14 && rnd() < 0.3;
    if (duas) {
      arco = 1;
      const w = d > 30 && rnd() < 0.5 ? 1 : 0;
      paredes.push({ a: volta(c + Math.PI / 2), w }, { a: volta(c - Math.PI / 2), w });
    } else {
      const top = d < 7 ? 0 : d < 11 ? 1 : d < 16 ? 2 : d < 23 ? 3 : d < 32 ? 4 : d < 46 ? 5 : 6;
      const w = Math.max(0, top - Math.floor(rnd() * 2.4));
      arco = w >= 6 ? 2 : w >= 4 ? 1 : 0;
      // a parede tapa, se couber, o lugar de onde o Bloop vem: é preciso girar para o arco
      const sobra = Math.max(0, (TAU - PAREDES[w]) / 2 - ARCOS[arco] - 0.12);
      const op = volta(c + Math.PI);
      paredes.push({ a: volta(op + Math.max(-sobra, Math.min(sobra, volta(antes - op)))), w });
    }
  }
  const gira = d >= 18 && rnd() < Math.min(0.45, (d - 18) * 0.02 + 0.15) ? (rnd() < 0.5 ? -1 : 1) * (0.03 + rnd() * 0.03) : 0;
  const itens: Item[] = [];
  if (d > 6 && rnd() < 0.08) itens.push({ s, a: c, escudo: true, pego: false });
  else if (d < 4 ? d > 0 : rnd() < 0.42) for (let i = 0; i < 3; i++) itens.push({ s: s - 7 + i * 3.2, a: c, escudo: false, pego: false });
  return { idx, s, c, arco, paredes, gira, itens, passou: false, quebrou: false };
}

/** folga a favor do jogador na beirada da parede (rad) */
const FOLGA = 0.12;
const MEIO = CORPO / (RAIO - CORPO);
export interface Toque {
  bateu: boolean;
  noArco: boolean;
  /** encostou na ponta macia: empurrão (rad) para o lado livre */
  empurra: number;
}
export function testa(g: Anel, a: number, out: Toque): Toque {
  out.bateu = false;
  out.empurra = 0;
  out.noArco = Math.abs(volta(a - g.c)) <= ARCOS[g.arco] + 0.05;
  for (const p of g.paredes) {
    const da = volta(a - p.a);
    const fora = Math.abs(da) - PAREDES[p.w] / 2;
    if (fora < -FOLGA) out.bateu = true;
    else if (fora < MEIO) out.empurra = (da < 0 ? -1 : 1) * (MEIO - fora);
  }
  return out;
}

/** sorteio com semente (duelo: mesmos anéis para todos) */
export function semente(seed: number): Rnd {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/* ============================================================
 *  A CARA DO LUGAR — o que muda na beira da estrada quando muda a região: relevo, mata, faixas da beira,
 *  cor do chão e árvores. Tudo é função do lugar `s`, então um bioma vira outro aos poucos, sem corte.
 *  Quem não passa `look` no plano da estrada continua com a paisagem de sempre.
 * ============================================================ */
import type * as THREE from 'three';
import type { Belt, Crop } from './belts';
import type { TreeSpec } from '../nature';

type RGB = [number, number, number];
/** `tree` = número em `species`; com PECA somado, número em `pecas` (giro em relação à pista, tom) */
export type Put = (tree: number, s: number, lat: number, size: number, giro?: number, tom?: number) => void;
export const PECA = 1000;
/** cor e textura do chão (0..1, espaço linear) */
export interface Soil {
  grass: RGB;
  /** capim seco e quanto dele */
  dry: RGB;
  dryK: number;
  /** barranco, terreiro e beira da pista */
  dirt: RGB;
  /** falhas de terra no pasto: 0 nenhuma … 1 as de sempre */
  bald: number;
  /** pedra solta no acostamento (1 = a de sempre; 0 = estrada de terra) */
  brita?: number;
  /** largura da faixa de terra na beira da pista (1 = a de sempre; menor = o capim chega mais perto) */
  beira?: number;
  /** terra parda (sem isto, a vermelha de sempre) */
  parda?: boolean;
  /** quanto da textura de palha entra no capim seco (sem isto, acompanha dryK) */
  palha?: number;
  /** chão embaixo da mata */
  litter: RGB;
  /** morro visto de longe e quanto a cor dele cobre o pasto (0 = campo aberto até o horizonte) */
  far: RGB;
  farK: number;
}
export interface Tree {
  /** nome fixo: a mesma árvore em dois lugares é modelada uma vez só */
  id: string;
  spec: TreeSpec;
  /** quanto aparece na mata fechada e no aberto */
  wet: number;
  open: number;
}
export interface RoadLook {
  /** altura do morro (m) no ponto do mundo x,z, a `a` m da pista, no lugar s */
  relief(x: number, z: number, a: number, s: number): number;
  /** quanto de mata tem ali (0 campo … 1 mata fechada) */
  woods(x: number, z: number, s: number): number;
  belt(s: number, side: number): Belt;
  /** quanto do sorteio de árvore, moita e capim alto entra (1 = o de sempre) */
  dense(s: number): { tree: number; shrub: number; tuft: number; /** árvore solta no campo aberto (sem isto, quase nenhuma) */ solta?: number; /** quanto da borda da mata é parede fechada (0..1) */ parede?: number };
  soil(s: number): Soil;
  /** todas as árvores e lavouras da viagem: modeladas no carregamento, nunca no meio da estrada */
  species: Tree[];
  crops: Crop[];
  /** peso de cada árvore de `species` no lugar (mata e aberto), na mesma ordem */
  trees(s: number, wet: Float32Array, open: Float32Array): void;
  /** cor da grama de perto e altura dela */
  /** (n, d = ruídos 0..1 do ponto) */
  blade(s: number, n: number, d: number, out: Float32Array): void;
  /** casas e outras peças repetidas do lugar: entram no mesmo campo das árvores (nível de detalhe e cartaz) */
  pecas?: { id: string; mat: THREE.Material; malha: (nivel: 0 | 1 | 2) => THREE.BufferGeometry }[];
  /** o que é posto de propósito no pedaço (fileira de eucalipto, coqueiro da avenida, casa) */
  rows?(s0: number, s1: number, put: Put): void;
  /** lavoura: 0 na borda da roça … 1 no meio (borda que respira, em vez de régua) */
  roca?(s: number, lat: number): number;
  /** tem casa, açude ou outra coisa ali? (nada é plantado em cima) */
  ocupado?(s: number, lat: number): boolean;
  /** touceira ao pé da cerca */
  cerca?: boolean;
  /** mata fechada até a beira: sem cerca de arame no trecho */
  semCerca?(s: number): boolean;
  /** tem rede elétrica no trecho? (sem isto: sempre) */
  power?(s: number): boolean;
  /** pista de terra: 0 asfalto … 1 barro (sem isto, tudo asfalto) */
  piso?(s: number): number;
  /** pista de terra: quanto ali é atoleiro (0..1) */
  barral?(s: number): number;
  /** a malha do atoleiro neste pedaço, com o material da pista (ground.ts já abaixou o chão embaixo dela) */
  malhaBarral?(s0: number, s1: number, tier: number): Generator<void, THREE.BufferGeometry | null>;
  /** massas de mata do fundo: espécies de cada uma (até 4) e qual vale em cada lugar (-1 = campo aberto). `d` = distância da pista */
  readonly massas?: number[][];
  massa?(x: number, z: number, s: number, d: number): number;
  /** água cor de barro */
  readonly barrenta?: boolean;
  /** capim alto na beira: 0 roçado … 1 fechado */
  capim?(s: number): number;
  /** quem monta o lugar põe as próprias placas de velocidade */
  ownSigns?: boolean;
}
/** o chão de sempre (Garimpo e demonstração) */
export const SOIL: Soil = {
  grass: [0.19, 0.345, 0.075], dry: [0.5, 0.46, 0.17], dryK: 0.7, dirt: [0.62, 0.3, 0.15], bald: 1, litter: [0.17, 0.2, 0.075], far: [0.195, 0.324, 0.09], farK: 0.75,
};

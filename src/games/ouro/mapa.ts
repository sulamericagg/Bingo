/* OURO TRUCK — ENCAIXE DE UM MAPA GRANDE. O jogo só conhece este formato; quem traz o mapa é conteudo.ts (nulo na
 * demonstração). Sem mapa, valem as cidades de freight.ts e a estrada de route.ts. */
import type * as THREE from 'three';
import type { GpuParticles } from '../../3d/gfx/particles';
import type { Traffic } from '../../3d/road/traffic';
import type { Tier } from '../../core/quality';
import type { Places } from '../../3d/road/places';
import type { Road } from '../../3d/road/road';
import type { Solids } from '../../3d/road/solids';
import type { RoadWorld } from '../../3d/road/world';
import type { Job } from './freight';

/** o que o mapa pode saber e usar do jogo */
export interface Jogo {
  fx: GpuParticles | null;
  hora(): number;
  chuva(): number;
  trafego(): Traffic | null;
  /** quem dirige */
  eu(): { s: number; lat: number; v: number };
}
/** uma viagem aberta: a estrada e o que vai na beira dela */
export interface Trajeto {
  road: Road;
  /** limite da placa em s (km/h) */
  limite(s: number): number;
  /** quilômetros de placa que faltam em s */
  falta(s: number): number;
  /** densidade do ar da região (1 = a do jogo) */
  ar(s: number): number;
  /** paredes que seguram o caminhão */
  solidos(p: Solids): void;
  /** o que vai na beira entre a e b, em fatias */
  passos(a: number, b: number, g: THREE.Group, casas: Places): Generator<void, void>;
  /** o mundo existe: bicho, gente e máquina podem entrar */
  mundo(land: RoadWorld, cena: THREE.Object3D, nivel: Tier, jogo: Jogo): void;
  /** a cada passo da física: onde o caminhão está (abre o que vem pela frente) */
  anda(s: number): void;
  quadro(cam: THREE.PerspectiveCamera, dt: number, s: number, t: number): void;
  /** a origem do desenho andou */
  shift(dx: number, dz: number): void;
  fecha(): void;
}
export interface Mapa {
  cidades: { nome: string; uf: string }[];
  /** quilômetros de estrada entre duas cidades */
  km(a: number, b: number): number;
  /** km do papel → km dirigidos */
  dirige(km: number): number;
  abre(job: Job, s: number): Trajeto;
}
let atual: Mapa | null = null;
export const mapa = (): Mapa | null => atual;
export const usaMapa = (m: Mapa | null): void => void (atual = m);

/* OURO TRUCK — o que uma viagem no mapa grande entrega ao jogo (só tipos; separado de mapa.ts porque o servidor lê os fretes e não tem tela). */
import type * as THREE from 'three';
import type { Lugar } from './clima';
import type { GpuParticles } from '../../3d/gfx/particles';
import type { Traffic } from '../../3d/road/traffic';
import type { Tier } from '../../core/quality';
import type { Places } from '../../3d/road/places';
import type { Road } from '../../3d/road/road';
import type { Solids } from '../../3d/road/solids';
import type { RoadWorld } from '../../3d/road/world';
import type { Rig } from '../../3d/vehicle/rig';

/** o que o mapa pode saber e usar do jogo */
export interface Jogo {
  fx: GpuParticles | null;
  hora(): number;
  chuva(): number;
  trafego(): Traffic | null;
  /** relógio de verdade em segundos (o mesmo para todo o comboio); sem isto, o do aparelho */
  relogio?(): number;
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
  /** relevo, rios e região para o clima (clima.ts) */
  lugar?: Lugar;
  /** onde fica o ponto s: estado e a cidade do mapa mais perto (para o preço do combustível) */
  onde?(s: number): { uf: string; cidade: string };
  /** densidade do ar da região (1 = a do jogo) */
  ar(s: number): number;
  /** chão que não é asfalto debaixo de quem dirige: escreve aderência e arrasto, mexe na velocidade; falso = asfalto. Pode levar o caminhão (balsa) */
  piso?(rig: Rig, dt: number, out: { grip: number; drag: number }): boolean;
  /** paredes que seguram o caminhão */
  solidos(p: Solids): void;
  /** o que vai na beira entre a e b, em fatias */
  passos(a: number, b: number, g: THREE.Group, casas: Places): Generator<void, void>;
  /** o mundo existe: bicho, gente e máquina podem entrar */
  mundo(land: RoadWorld, cena: THREE.Object3D, nivel: Tier, jogo: Jogo): void;
  /** a cada passo da física: onde o caminhão está (abre o que vem pela frente) */
  anda(s: number): void;
  quadro(cam: THREE.PerspectiveCamera, dt: number, s: number, t: number): void;
  /** o que vem pela frente e merece aviso no telefone e no mapa */
  avisos?(s: number): { s: number; kind: 'sinistro' | 'obra'; falta?: number }[];
  /** há um helicóptero filmando aqui e dá para ver pela câmera dele? */
  helicoptero?(): boolean;
  /** põe a câmera nele; devolve a abertura da lente, ou nulo quando acabou */
  filma?(cam: THREE.PerspectiveCamera, yaw: number, pitch: number): number | null;
  /** há alguém quebrado aqui para comunicar pelo rádio? rodovia e quilômetro */
  /** rodovia e km de um ponto da estrada */
  trecho?(s: number): { br: string; km: number };
  comunica?(): { br: string; km: number } | null;
  /** comunicou: o guincho vem */
  chama?(): void;
  /** a origem do desenho andou */
  shift(dx: number, dz: number): void;
  fecha(): void;
}

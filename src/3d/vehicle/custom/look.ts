/** APARÊNCIA de um caminhão: só dados (vai no save e na rede). Cada campo é uma peça ou cor trocável. */
import type { Grille } from '../../../games/garimpo/models/semi';
import type { Trinket } from './interior';
import type { FinishKind, Livery } from './paint';
import type { Quilt } from './soft';
import type { SteerModel } from './steer';
import type { Layer } from './trim';
import type { RimModel, TyreModel } from './tyre';

export interface TruckLook {
  // por fora
  finish: FinishKind;
  body: string;
  trim: string;
  livery: Livery;
  grille: Grille;
  tyre: TyreModel;
  rim: RimModel;
  rimColor: string;
  rimFinish: FinishKind;
  /** cor do farol e das luzes de teto */
  head: string;
  // por dentro
  steer: SteerModel;
  steerColor: string;
  quilt: Quilt;
  seatMat: Layer;
  seat: string;
  core: string;
  stitch: string;
  piping: string;
  dash: string;
  dash2: string;
  wood: Layer;
  woodColor: string;
  roof: string;
  floor: string;
  curtain: string;
  /** números, ponteiros e luz do painel */
  nums: string;
  needle: string;
  led: string;
  trinket: Trinket;
}
export const LOOK_OLD: TruckLook = {
  finish: 'brilho', body: '#2f6f8f', trim: '#efe6d0', livery: 'faixas', grille: 'laminas', tyre: 'estrada', rim: 'aco', rimColor: '#d8d4c8', rimFinish: 'brilho', head: '#ffe2a8',
  steer: 'classico', steerColor: '#1c1d1f', quilt: 'gomos', seatMat: 'tecido', seat: '#4a4640', core: '#8a6a48', stitch: '#d9c9a4', piping: '#c79a4a', dash: '#2c2a28', dash2: '#4d4740', wood: 'plastico', woodColor: '#5c5348',
  roof: '#a89f90', floor: '#26282a', curtain: '#7a4a34', nums: '#f2ead2', needle: '#ff6a2a', led: '#ffb45a', trinket: 'nenhum',
};
export const LOOK_GOLD: TruckLook = {
  finish: 'metalica', body: '#e8a01c', trim: '#101013', livery: 'nobre', grille: 'colmeia', tyre: 'estrada', rim: 'liga', rimColor: '#e9ecee', rimFinish: 'espelho', head: '#fff6e4',
  steer: 'classico', steerColor: '#17181a', quilt: 'losango', seatMat: 'couro', seat: '#1a1a1c', core: '#5a2f18', stitch: '#f0a92a', piping: '#e8a01c', dash: '#242325', dash2: '#3a3735', wood: 'madeira', woodColor: '#b8693a',
  roof: '#c9bda8', floor: '#202224', curtain: '#5a1f18', nums: '#fff1cf', needle: '#ff7a1a', led: '#ffb032', trinket: 'pepita',
};

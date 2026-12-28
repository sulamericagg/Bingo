/* ============================================================
 *  Ferramentas, máquinas e melhorias (puro). Preços calibrados com o robô:
 *    node scripts/dev/quintal-robo.mjs
 * ============================================================ */
export type HandId = 'tesourinha' | 'tesourao' | 'foice' | 'rocadeira' | 'rastelo' | 'soprador';
export type MachId = 'empurrar' | 'motor' | 'trator' | 'giro' | 'capinzila';
export type ToolId = HandId | MachId;

export interface HandDef {
  id: HandId;
  mach?: false;
  name: string;
  price: number;
  /** precisa ter antes (só esconde na loja) */
  after?: ToolId;
  act: 'disco' | 'setor' | 'fio' | 'rastelo' | 'sopro';
  /** golpes por segundo */
  rate: number;
  /** alcance a partir do jogador e raio do corte */
  reach: number;
  r: number;
  /** setor: meio ângulo */
  half?: number;
  /** 0 = não corta cana/bambu */
  pow: number;
}
export interface MachDef {
  id: MachId;
  mach: true;
  act?: undefined;
  name: string;
  price: number;
  after?: ToolId;
  /** meia largura de corte */
  hw: number;
  /** velocidade máxima, aceleração, giro (rad/s) */
  v: number;
  acc: number;
  turn: number;
  /** kg a mais que cabem enquanto está nela */
  bag: number;
  /** anda sentado */
  ride: boolean;
  /** distância do eixo do jogador/centro até a lâmina */
  front: number;
  /** raio de colisão */
  r: number;
  /** motor: som */
  eng: 'mao' | 'kart' | 'diesel' | 'gigante';
}
export type ToolDef = HandDef | MachDef;

export const TOOLS: ToolDef[] = [
  { id: 'tesourinha', name: 'Tesourinha sem ponta', price: 0, act: 'disco', rate: 3.4, reach: 1.75, r: 0.21, pow: 0 },
  { id: 'tesourao', name: 'Tesoura de jardim', price: 30, act: 'disco', rate: 2.4, reach: 1.9, r: 0.36, pow: 0, after: 'tesourinha' },
  { id: 'foice', name: 'Foice de banana', price: 190, act: 'setor', rate: 1.5, reach: 2, r: 1.75, half: 0.72, pow: 0, after: 'tesourao' },
  { id: 'rastelo', name: 'Rastelo', price: 90, act: 'rastelo', rate: 1.5, reach: 2.6, r: 0.9, pow: 0, after: 'tesourao' },
  { id: 'empurrar', mach: true, name: 'Cortador de empurrar', price: 650, hw: 0.4, v: 3, acc: 9, turn: 0, bag: 110, ride: false, front: 1.15, r: 0.5, eng: 'mao', after: 'foice' },
  { id: 'rocadeira', name: 'Roçadeira de fio', price: 1500, act: 'fio', rate: 9, reach: 1.9, r: 0.44, pow: 1, after: 'foice' },
  { id: 'soprador', name: 'Soprador de folhas', price: 1100, act: 'sopro', rate: 9, reach: 4.6, r: 0.5, pow: 0, after: 'rastelo' },
  { id: 'motor', mach: true, name: 'Cortador a motor', price: 3400, hw: 0.55, v: 4.1, acc: 9, turn: 0, bag: 260, ride: false, front: 1.2, r: 0.55, eng: 'kart', after: 'empurrar' },
  { id: 'trator', mach: true, name: 'Tratorzinho', price: 10500, hw: 0.95, v: 5.6, acc: 4.5, turn: 1.5, bag: 900, ride: true, front: 0.25, r: 0.9, eng: 'diesel', after: 'motor' },
  { id: 'giro', mach: true, name: 'Giro-Zero', price: 26000, hw: 1.2, v: 7.6, acc: 7, turn: 2.6, bag: 1800, ride: true, front: 0.7, r: 0.95, eng: 'diesel', after: 'trator' },
  { id: 'capinzila', mach: true, name: 'Capinzila', price: 72000, hw: 2.6, v: 7.2, acc: 3.5, turn: 1.15, bag: 7000, ride: true, front: 2.6, r: 1.5, eng: 'gigante', after: 'giro' },
];
export const toolDef = (id: string): ToolDef => TOOLS.find((t) => t.id === id) ?? TOOLS[0];
export const isMach = (id: string): id is MachId => !!toolDef(id).mach;

export type UpId = 'cesto' | 'luva' | 'tenis' | 'ima' | 'adubo' | 'motorx' | 'lamina';
export interface UpDef {
  id: UpId;
  name: string;
  /** preço de cada nível */
  prices: number[];
  /** só aparece com a ferramenta */
  after?: ToolId;
}
export const UPS: UpDef[] = [
  { id: 'cesto', name: 'Cesto maior', prices: [45, 280, 1100, 3600, 11000, 30000] },
  { id: 'luva', name: 'Luvas ligeiras', prices: [60, 260, 900, 2600, 7000] },
  { id: 'ima', name: 'Braço comprido', prices: [80, 420, 1700, 6000] },
  { id: 'adubo', name: 'Adubo caprichado', prices: [130, 520, 1500, 4200, 12000, 34000] },
  { id: 'tenis', name: 'Tênis de jardim', prices: [100, 480, 1900, 7000] },
  { id: 'motorx', name: 'Motor turbinado', prices: [2200, 5200, 12500, 30000], after: 'motor' },
  { id: 'lamina', name: 'Lâmina mais larga', prices: [2600, 6400, 15000, 36000], after: 'motor' },
];
export const upDef = (id: UpId): UpDef => UPS.find((u) => u.id === id)!;

export type Ups = Partial<Record<UpId, number>>;
const L = (u: Ups, id: UpId): number => u[id] ?? 0;
export const bagCap = (u: Ups, mach?: MachDef | null): number => [40, 90, 190, 400, 800, 1600, 3200][L(u, 'cesto')] + (mach?.bag ?? 0);
export const handRate = (u: Ups): number => 1 + 0.16 * L(u, 'luva');
export const walkMul = (u: Ups): number => 1 + 0.09 * L(u, 'tenis');
export const scoopR = (u: Ups): number => 1.15 + 0.35 * L(u, 'ima');
/** moedas por kg de capim */
export const kgPrice = (u: Ups): number => 1 + 0.25 * L(u, 'adubo');
export const machV = (u: Ups): number => 1 + 0.1 * L(u, 'motorx');
export const machW = (u: Ups): number => 1 + 0.12 * L(u, 'lamina');
/** quanto o capim em pé segura quem anda nele */
export const grassDrag = (h: number, mach: boolean): number => 1 - Math.min(mach ? 0.32 : 0.48, h * (mach ? 0.26 : 0.5));
export const WALK = 3.2;
